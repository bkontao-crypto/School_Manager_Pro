// Module Discipline (ordonnance Art. 22) : incidents, sanctions et historique par élève.
// Routes : GET /api/discipline?student_id=&class_id=&status=&severity=&from=&to= · GET /api/discipline/summary
//          POST (écriture) · PATCH /:id (écriture) · DELETE /:id (écriture)
// Un incident est toujours rattaché à un élève de l'établissement du jeton ; la classe est facultative.

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid, isRealDate } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');
const { loadClassScope, classClause, assertStudentInScope } = require('../utils/scopes');

const router = express.Router();
router.use(loadClassScope('discipline'));

const CATEGORIES = ['retard', 'absence_non_justifiee', 'indiscipline', 'violence', 'materiel', 'autre'];
const SEVERITIES = ['mineur', 'moyen', 'grave'];
const STATUSES = ['ouvert', 'traite', 'clos'];

const FIELDS = {
  student_id: { type: 'uuid', required: true },
  class_id: { type: 'uuid', nullable: true },
  occurred_on: { type: 'date' },
  category: { type: 'enum', values: CATEGORIES, default: 'autre' },
  severity: { type: 'enum', values: SEVERITIES, default: 'mineur' },
  description: { type: 'text', required: true, max: 2000 },
  sanction: { type: 'text', max: 1000, nullable: true },
  sanction_start: { type: 'date', nullable: true },
  sanction_end: { type: 'date', nullable: true },
  status: { type: 'enum', values: STATUSES, default: 'ouvert' }
};

const SELECT = `d.id, d.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
  d.class_id, c.name AS class_name, d.occurred_on, d.category, d.severity, d.description,
  d.sanction, d.sanction_start, d.sanction_end, d.status, d.created_at, d.updated_at,
  u.full_name AS reported_by_name`;

const FROM = `discipline_incidents d
  JOIN students s ON s.id = d.student_id AND s.tenant_id = d.tenant_id
  LEFT JOIN classes c ON c.id = d.class_id AND c.tenant_id = d.tenant_id
  LEFT JOIN users u ON u.id = d.reported_by AND u.tenant_id = d.tenant_id`;

// Filtres communs à la liste et au résumé : construit la clause WHERE paramétrée.
function buildWhere(req) {
  const { values: f, errors } = validate(req.query, {
    student_id: { type: 'uuid' },
    class_id: { type: 'uuid' },
    status: { type: 'enum', values: STATUSES },
    severity: { type: 'enum', values: SEVERITIES },
    category: { type: 'enum', values: CATEGORIES },
    from: { type: 'date' },
    to: { type: 'date' }
  }, { partial: true });
  if (errors.length) return { errors };

  const where = ['d.tenant_id = $1'];
  const params = [req.tenantId];
  const scope = classClause(req.classScope, 's.class_id', (value) => { params.push(value); return `$${params.length}`; });
  if (scope) where.push(scope);
  const eq = { student_id: 'd.student_id', class_id: 'd.class_id', status: 'd.status', severity: 'd.severity', category: 'd.category' };
  for (const [name, column] of Object.entries(eq)) {
    if (f[name] !== undefined) { params.push(f[name]); where.push(`${column} = $${params.length}`); }
  }
  if (f.from) { params.push(f.from); where.push(`d.occurred_on >= $${params.length}`); }
  if (f.to) { params.push(f.to); where.push(`d.occurred_on <= $${params.length}`); }
  return { where, params };
}

// Résumé par élève : nombre d'incidents, dont graves, et dernière date. Déclaré avant /:id.
router.get('/summary', wrap(async (req, res) => {
  const built = buildWhere(req);
  if (built.errors) return invalid(res, built.errors);
  const r = await db.query(
    `SELECT d.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
            count(*)::int AS incidents,
            count(*) FILTER (WHERE d.severity = 'grave')::int AS serious,
            count(*) FILTER (WHERE d.status = 'ouvert')::int AS open,
            max(d.occurred_on) AS last_incident
       FROM ${FROM}
      WHERE ${built.where.join(' AND ')}
      GROUP BY d.student_id, s.matricule, s.first_name, s.last_name
      ORDER BY count(*) FILTER (WHERE d.severity = 'grave') DESC, count(*) DESC, s.last_name
      LIMIT 200`,
    built.params
  );
  res.json({ data: r.rows });
}));

router.get('/', wrap(async (req, res) => {
  const built = buildWhere(req);
  if (built.errors) return invalid(res, built.errors);
  const { limit, offset } = pageParams(req.query);
  const clause = built.where.join(' AND ');
  const [rows, count] = await Promise.all([
    db.query(`SELECT ${SELECT} FROM ${FROM} WHERE ${clause} ORDER BY d.occurred_on DESC, d.created_at DESC
              LIMIT $${built.params.length + 1} OFFSET $${built.params.length + 2}`, [...built.params, limit, offset]),
    db.query(`SELECT count(*) AS total FROM ${FROM} WHERE ${clause}`, built.params)
  ]);
  res.json({ data: rows.rows, meta: { total: Number(count.rows[0].total), limit, offset } });
}));

// Vérifie que l'élève (et la classe, si fournie) appartient bien à l'établissement et au périmètre du rôle.
// En mise à jour partielle, un champ absent (null) n'est pas contrôlé : il ne change pas.
async function checkRefs(req, values) {
  if (values.student_id) {
    const s = await db.query('SELECT 1 FROM students WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL', [values.student_id, req.tenantId]);
    if (!s.rows.length) throw new HttpError(422, 'Élève introuvable dans cet établissement.');
  }
  if (values.class_id) {
    const c = await db.query('SELECT 1 FROM classes WHERE id = $1 AND tenant_id = $2', [values.class_id, req.tenantId]);
    if (!c.rows.length) throw new HttpError(422, 'Classe introuvable dans cet établissement.');
    if (req.classScope !== null && req.classScope !== undefined && !req.classScope.includes(values.class_id)) {
      throw new HttpError(403, 'Cette classe est hors de votre périmètre.');
    }
  }
  if (values.sanction_end && values.sanction_start && values.sanction_end < values.sanction_start) {
    throw new HttpError(400, 'Données invalides', { errors: [{ field: 'sanction_end', message: 'La fin de sanction doit suivre son début' }] });
  }
}

async function assertIncidentInScope(req, id) {
  const incident = await db.query('SELECT student_id FROM discipline_incidents WHERE id = $1 AND tenant_id = $2', [id, req.tenantId]);
  if (!incident.rows.length) throw new HttpError(404, 'Incident introuvable.');
  await assertStudentInScope(req, incident.rows[0].student_id, 'discipline');
}

// Contrôle des dates de sanction, appliqué à la création comme à la mise à jour partielle.
// En mise à jour, une seule des deux dates peut être fournie : on la compare à la valeur déjà en base.
async function checkSanctionDates(req, id, values) {
  let start = values.sanction_start;
  let end = values.sanction_end;
  if (id && (start === undefined || end === undefined)) {
    const cur = await db.query('SELECT sanction_start, sanction_end FROM discipline_incidents WHERE id = $1 AND tenant_id = $2', [id, req.tenantId]);
    if (cur.rows.length) {
      if (start === undefined) start = cur.rows[0].sanction_start;
      if (end === undefined) end = cur.rows[0].sanction_end;
    }
  }
  if (start && end && end < start) {
    throw new HttpError(400, 'Données invalides', { errors: [{ field: 'sanction_end', message: 'La fin de sanction doit suivre son début' }] });
  }
}

router.post('/', requireWrite('discipline'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, FIELDS);
  if (errors.length) return invalid(res, errors);
  await checkRefs(req, values);
  await assertStudentInScope(req, values.student_id, 'discipline');
  await checkSanctionDates(req, null, values);
  const cols = Object.keys(values);
  const r = await db.query(
    `INSERT INTO discipline_incidents (tenant_id, reported_by${cols.map((c) => `, ${c}`).join('')})
     VALUES ($1, $2${cols.map((_, i) => `, $${i + 3}`).join('')}) RETURNING id`,
    [req.tenantId, req.user.id, ...cols.map((c) => values[c])]
  );
  await audit(req, { action: 'discipline.create', entity: 'discipline_incident', entityId: r.rows[0].id, details: { severity: values.severity } });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE d.id = $1 AND d.tenant_id = $2`, [r.rows[0].id, req.tenantId]);
  res.status(201).json({ data: row.rows[0] });
}));

// Mise à jour partielle : seuls les champs fournis changent (statut, sanction, description…).
router.patch('/:id', requireWrite('discipline'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, FIELDS, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  await assertIncidentInScope(req, req.params.id);
  if (values.student_id) await assertStudentInScope(req, values.student_id, 'discipline');
  if (values.student_id || values.class_id) await checkRefs(req, { student_id: values.student_id || null, class_id: values.class_id || null });
  await checkSanctionDates(req, req.params.id, values);
  const r = await db.query(
    `UPDATE discipline_incidents SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}, updated_at = now()
      WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]
  );
  if (!r.rows.length) throw new HttpError(404, 'Incident introuvable.');
  await audit(req, { action: 'discipline.update', entity: 'discipline_incident', entityId: req.params.id, details: { fields: cols } });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE d.id = $1 AND d.tenant_id = $2`, [req.params.id, req.tenantId]);
  res.json({ data: row.rows[0] });
}));

router.delete('/:id', requireWrite('discipline'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertIncidentInScope(req, req.params.id);
  const r = await db.query('DELETE FROM discipline_incidents WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Incident introuvable.');
  await audit(req, { action: 'discipline.delete', entity: 'discipline_incident', entityId: req.params.id });
  res.json({ data: { id: r.rows[0].id } });
}));

module.exports = router;
module.exports.CATEGORIES = CATEGORIES;
module.exports.SEVERITIES = SEVERITIES;
module.exports.STATUSES = STATUSES;
