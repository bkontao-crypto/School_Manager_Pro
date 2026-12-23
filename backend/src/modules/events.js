// Module Calendrier et événements (ordonnance Art. 31).
// Routes : GET /api/events?from=&to=&category=&class_id=&audience= · GET /api/events/upcoming
//          POST (écriture) · PATCH /:id (écriture) · DELETE /:id (écriture)
// Les dates sont stockées en TIMESTAMPTZ ; les filtres from/to sont des dates civiles (AAAA-MM-JJ) comparées
// au début de l'événement, ce qui rend la vue « mois » et la vue « semaine » triviales côté interface.

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');
const { loadClassScope, assertClassInScope, classClause } = require('../utils/scopes');

const router = express.Router();
router.use(loadClassScope('events'));

const CATEGORIES = ['reunion', 'examen', 'sortie', 'vacances', 'ceremonie', 'autre'];
const AUDIENCES = ['tous', 'enseignants', 'parents', 'eleves'];

const FIELDS = {
  title: { type: 'string', required: true, max: 200 },
  description: { type: 'text', max: 2000, nullable: true },
  category: { type: 'enum', values: CATEGORIES, default: 'autre' },
  starts_at: { type: 'string', required: true, max: 40 },
  ends_at: { type: 'string', nullable: true, max: 40 },
  all_day: { type: 'boolean', default: false },
  location: { type: 'string', max: 200, nullable: true },
  class_id: { type: 'uuid', nullable: true },
  audience: { type: 'enum', values: AUDIENCES, default: 'tous' }
};

const SELECT = `e.id, e.title, e.description, e.category, e.starts_at, e.ends_at, e.all_day, e.location,
  e.class_id, c.name AS class_name, e.audience, e.created_at, u.full_name AS created_by_name`;

const FROM = `school_events e
  LEFT JOIN classes c ON c.id = e.class_id AND c.tenant_id = e.tenant_id
  LEFT JOIN users u ON u.id = e.created_by AND u.tenant_id = e.tenant_id`;

// Horodatage ISO 8601 accepté (avec ou sans fuseau) ; une date seule devient minuit.
function checkTimestamp(value, field) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new HttpError(400, 'Données invalides', { errors: [{ field, message: 'Date et heure invalides (format ISO 8601)' }] });
  }
  return d.toISOString();
}

function buildWhere(req) {
  const { values: f, errors } = validate(req.query, {
    from: { type: 'date' },
    to: { type: 'date' },
    category: { type: 'enum', values: CATEGORIES },
    class_id: { type: 'uuid' },
    audience: { type: 'enum', values: AUDIENCES }
  }, { partial: true });
  if (errors.length) return { errors };

  const where = ['e.tenant_id = $1'];
  const params = [req.tenantId];
  if (f.from) { params.push(f.from); where.push(`e.starts_at >= $${params.length}::date`); }
  // « to » est inclusif : on compare au lendemain à minuit exclu.
  if (f.to) { params.push(f.to); where.push(`e.starts_at < ($${params.length}::date + INTERVAL '1 day')`); }
  if (f.category) { params.push(f.category); where.push(`e.category = $${params.length}`); }
  if (f.class_id) { params.push(f.class_id); where.push(`(e.class_id = $${params.length} OR e.class_id IS NULL)`); }
  if (f.audience) { params.push(f.audience); where.push(`(e.audience = $${params.length} OR e.audience = 'tous')`); }
  const scoped = classClause(req.classScope, 'e.class_id', (value) => { params.push(value); return `$${params.length}`; });
  if (scoped) where.push(`(e.class_id IS NULL OR ${scoped})`);
  return { where, params };
}

// Prochains événements (30 jours), pour le tableau de bord et le portail parent.
router.get('/upcoming', wrap(async (req, res) => {
  const params = [req.tenantId]; let scopeSql = '';
  if (req.classScope !== null && req.classScope !== undefined) { params.push(req.classScope); scopeSql = ` AND (e.class_id IS NULL OR e.class_id = ANY($${params.length}::uuid[]))`; }
  const r = await db.query(
    `SELECT ${SELECT} FROM ${FROM}
      WHERE e.tenant_id = $1 AND e.starts_at >= now() AND e.starts_at < now() + INTERVAL '30 days'${scopeSql}
      ORDER BY e.starts_at LIMIT 20`, params
  );
  res.json({ data: r.rows });
}));

router.get('/', wrap(async (req, res) => {
  const built = buildWhere(req);
  if (built.errors) return invalid(res, built.errors);
  const { limit, offset } = pageParams(req.query, { defaultLimit: 100, maxLimit: 500 });
  const clause = built.where.join(' AND ');
  const [rows, count] = await Promise.all([
    db.query(`SELECT ${SELECT} FROM ${FROM} WHERE ${clause} ORDER BY e.starts_at
              LIMIT $${built.params.length + 1} OFFSET $${built.params.length + 2}`, [...built.params, limit, offset]),
    db.query(`SELECT count(*) AS total FROM ${FROM} WHERE ${clause}`, built.params)
  ]);
  res.json({ data: rows.rows, meta: { total: Number(count.rows[0].total), limit, offset } });
}));

async function checkClass(req, classId) {
  if (!classId) return;
  const c = await db.query('SELECT 1 FROM classes WHERE id = $1 AND tenant_id = $2', [classId, req.tenantId]);
  if (!c.rows.length) throw new HttpError(422, 'Classe introuvable dans cet établissement.');
  await assertClassInScope(req, classId, 'events');
}

router.post('/', requireWrite('events'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, FIELDS);
  if (errors.length) return invalid(res, errors);
  const startsAt = checkTimestamp(values.starts_at, 'starts_at');
  const endsAt = values.ends_at ? checkTimestamp(values.ends_at, 'ends_at') : null;
  if (endsAt && endsAt < startsAt) {
    throw new HttpError(400, 'Données invalides', { errors: [{ field: 'ends_at', message: 'La fin doit suivre le début' }] });
  }
  if (!values.class_id && req.classScope !== null && req.classScope !== undefined) throw new HttpError(404, 'Ressource introuvable.');
  await checkClass(req, values.class_id);
  const r = await db.query(
    `INSERT INTO school_events (tenant_id, created_by, title, description, category, starts_at, ends_at, all_day, location, class_id, audience)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [req.tenantId, req.user.id, values.title, values.description || null, values.category, startsAt, endsAt,
      values.all_day === true, values.location || null, values.class_id || null, values.audience]
  );
  await audit(req, { action: 'event.create', entity: 'school_event', entityId: r.rows[0].id, details: { title: values.title } });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE e.id = $1 AND e.tenant_id = $2`, [r.rows[0].id, req.tenantId]);
  res.status(201).json({ data: row.rows[0] });
}));

router.patch('/:id', requireWrite('events'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, FIELDS, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  if (values.starts_at) values.starts_at = checkTimestamp(values.starts_at, 'starts_at');
  if (values.ends_at) values.ends_at = checkTimestamp(values.ends_at, 'ends_at');
  if (Object.prototype.hasOwnProperty.call(values, 'class_id')) {
    if (!values.class_id && req.classScope !== null && req.classScope !== undefined) throw new HttpError(404, 'Ressource introuvable.');
    if (values.class_id) await checkClass(req, values.class_id);
  }
  const existing = await db.query('SELECT class_id FROM school_events WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!existing.rows.length) throw new HttpError(404, 'Événement introuvable.');
  await assertClassInScope(req, existing.rows[0].class_id, 'events', { allowNull: true });
  if (existing.rows[0].class_id === null && req.classScope !== null && req.classScope !== undefined) throw new HttpError(404, 'Événement introuvable.');
  const r = await db.query(
    `UPDATE school_events SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}
      WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]
  );
  if (!r.rows.length) throw new HttpError(404, 'Événement introuvable.');
  await audit(req, { action: 'event.update', entity: 'school_event', entityId: req.params.id, details: { fields: cols } });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE e.id = $1 AND e.tenant_id = $2`, [req.params.id, req.tenantId]);
  res.json({ data: row.rows[0] });
}));

router.delete('/:id', requireWrite('events'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const existing = await db.query('SELECT class_id FROM school_events WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!existing.rows.length) throw new HttpError(404, 'Événement introuvable.');
  await assertClassInScope(req, existing.rows[0].class_id, 'events', { allowNull: true });
  if (existing.rows[0].class_id === null && req.classScope !== null && req.classScope !== undefined) throw new HttpError(404, 'Événement introuvable.');
  const r = await db.query('DELETE FROM school_events WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Événement introuvable.');
  await audit(req, { action: 'event.delete', entity: 'school_event', entityId: req.params.id });
  res.json({ data: { id: r.rows[0].id } });
}));

module.exports = router;
module.exports.CATEGORIES = CATEGORIES;
module.exports.AUDIENCES = AUDIENCES;
