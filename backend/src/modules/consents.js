// Module Consentements (ordonnance Art. 60).
// Routes : GET /api/consents?student_id=&kind=&active=1 · GET /api/consents/summary
//          POST (écriture) · POST /:id/withdraw (écriture) · GET /api/consents/access-log (journal des consultations)
//
// Un consentement n'est jamais supprimé : le retrait le date (`withdrawn_at`), ce qui conserve la preuve.
// Un seul consentement actif par (élève, type) — garanti par un index unique partiel en base.
//
// Contrôle d'accès (N-011) : le journal des consultations de mineurs (qui, quand, depuis quelle adresse) est réservé à
// l'administrateur et au gérant. Les consentements « soins » (santé) ainsi que les notes et justificatifs des consentements
// ne sont visibles que de l'administrateur et du gérant ; les autres rôles voient les autres types, sans notes.

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');

const router = express.Router();

const KINDS = ['image', 'sortie', 'soins', 'donnees', 'transport', 'autre'];
const privileged = (req) => ['admin', 'gerant'].includes(req.user.role);

const SELECT = `c.id, c.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
  c.kind, c.granted, c.granted_by, c.relationship, c.evidence, c.granted_at, c.withdrawn_at, c.notes,
  (c.withdrawn_at IS NULL) AS active`;

const FROM = `consents c JOIN students s ON s.id = c.student_id AND s.tenant_id = c.tenant_id`;

// Journal des consultations de dossiers de mineurs. Déclaré avant /:id pour ne pas être capté par lui.
router.get('/access-log', requireRole('admin', 'gerant'), wrap(async (req, res) => {
  const { values: f, errors } = validate(req.query, {
    student_id: { type: 'uuid' },
    user_id: { type: 'uuid' },
    from: { type: 'date' },
    to: { type: 'date' }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const where = ['m.tenant_id = $1'];
  const params = [req.tenantId];
  if (f.student_id) { params.push(f.student_id); where.push(`m.student_id = $${params.length}`); }
  if (f.user_id) { params.push(f.user_id); where.push(`m.user_id = $${params.length}`); }
  if (f.from) { params.push(f.from); where.push(`m.created_at >= $${params.length}::date`); }
  if (f.to) { params.push(f.to); where.push(`m.created_at < ($${params.length}::date + INTERVAL '1 day')`); }
  const { limit, offset } = pageParams(req.query, { defaultLimit: 100, maxLimit: 500 });
  const clause = where.join(' AND ');
  const [rows, count] = await Promise.all([
    db.query(`SELECT m.id, m.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
                     m.user_id, u.full_name AS user_name, m.action, m.route, m.ip, m.created_at
                FROM minor_record_access m
                JOIN students s ON s.id = m.student_id AND s.tenant_id = m.tenant_id
                LEFT JOIN users u ON u.id = m.user_id AND u.tenant_id = m.tenant_id
               WHERE ${clause} ORDER BY m.created_at DESC
               LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
    db.query(`SELECT count(*) AS total FROM minor_record_access m WHERE ${clause}`, params)
  ]);
  res.json({ data: rows.rows, meta: { total: Number(count.rows[0].total), limit, offset } });
}));

// Synthèse par élève : consentements actifs et manquants, pour repérer les dossiers incomplets.
router.get('/summary', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT s.id AS student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
            count(c.id) FILTER (WHERE c.withdrawn_at IS NULL)::int AS active,
            count(c.id) FILTER (WHERE c.withdrawn_at IS NOT NULL)::int AS withdrawn,
            array_remove(array_agg(DISTINCT c.kind) FILTER (WHERE c.withdrawn_at IS NULL), NULL) AS kinds
       FROM students s
       LEFT JOIN consents c ON c.student_id = s.id AND c.tenant_id = s.tenant_id
      WHERE s.tenant_id = $1 AND s.deleted_at IS NULL
      GROUP BY s.id, s.matricule, s.first_name, s.last_name
      ORDER BY count(c.id) FILTER (WHERE c.withdrawn_at IS NULL) ASC, s.last_name
      LIMIT 200`,
    [req.tenantId]
  );
  // Les consentements « soins » (santé) n'apparaissent pas dans la synthèse des autres rôles.
  const rows = privileged(req) ? r.rows : r.rows.map((x) => ({ ...x, kinds: (x.kinds || []).filter((k) => k !== 'soins') }));
  res.json({ data: rows });
}));

router.get('/', wrap(async (req, res) => {
  const { values: f, errors } = validate(req.query, {
    student_id: { type: 'uuid' },
    kind: { type: 'enum', values: KINDS },
    active: { type: 'enum', values: ['1', 'true', '0', 'false'] }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const where = ['c.tenant_id = $1'];
  const params = [req.tenantId];
  if (!privileged(req)) where.push("c.kind <> 'soins'");
  if (f.student_id) { params.push(f.student_id); where.push(`c.student_id = $${params.length}`); }
  if (f.kind) { params.push(f.kind); where.push(`c.kind = $${params.length}`); }
  if (f.active !== undefined) where.push(f.active === '1' || f.active === 'true' ? 'c.withdrawn_at IS NULL' : 'c.withdrawn_at IS NOT NULL');
  const { limit, offset } = pageParams(req.query);
  const clause = where.join(' AND ');
  const [rows, count] = await Promise.all([
    db.query(`SELECT ${SELECT} FROM ${FROM} WHERE ${clause} ORDER BY c.granted_at DESC
              LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
    db.query(`SELECT count(*) AS total FROM ${FROM} WHERE ${clause}`, params)
  ]);
  const data = privileged(req) ? rows.rows : rows.rows.map((x) => ({ ...x, notes: null, evidence: null }));
  res.json({ data, meta: { total: Number(count.rows[0].total), limit, offset } });
}));

router.post('/', requireWrite('consents'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    student_id: { type: 'uuid', required: true },
    kind: { type: 'enum', values: KINDS, required: true },
    granted: { type: 'boolean', default: true },
    granted_by: { type: 'string', max: 200, nullable: true },
    relationship: { type: 'string', max: 60, nullable: true },
    evidence: { type: 'string', max: 300, nullable: true },
    notes: { type: 'text', max: 1000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  if (values.kind === 'soins' && !privileged(req)) throw new HttpError(403, 'Les consentements de soins sont réservés à l’administrateur et au gérant.');
  const s = await db.query('SELECT 1 FROM students WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL', [values.student_id, req.tenantId]);
  if (!s.rows.length) throw new HttpError(422, 'Élève introuvable dans cet établissement.');

  // Un consentement actif existe déjà pour ce type : on le refuse explicitement plutôt que de le dupliquer.
  const dup = await db.query('SELECT id FROM consents WHERE tenant_id = $1 AND student_id = $2 AND kind = $3 AND withdrawn_at IS NULL',
    [req.tenantId, values.student_id, values.kind]);
  if (dup.rows.length) throw new HttpError(409, 'Un consentement actif existe déjà pour ce type : retirez-le avant d’en enregistrer un nouveau.');

  const r = await db.query(
    `INSERT INTO consents (tenant_id, student_id, kind, granted, granted_by, relationship, evidence, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [req.tenantId, values.student_id, values.kind, values.granted !== false, values.granted_by || null,
      values.relationship || null, values.evidence || null, values.notes || null]
  );
  await audit(req, { action: 'consent.create', entity: 'consent', entityId: r.rows[0].id, details: { kind: values.kind } });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE c.id = $1 AND c.tenant_id = $2`, [r.rows[0].id, req.tenantId]);
  res.status(201).json({ data: row.rows[0] });
}));

// Retrait : la ligne reste, datée. Un second retrait est refusé (409) pour ne pas réécrire la preuve.
router.post('/:id/withdraw', requireWrite('consents'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body || {}, { notes: { type: 'text', max: 1000, nullable: true } }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const kindRow = await db.query('SELECT kind FROM consents WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (kindRow.rows[0] && kindRow.rows[0].kind === 'soins' && !privileged(req)) {
    throw new HttpError(403, 'Les consentements de soins sont réservés à l’administrateur et au gérant.');
  }
  const r = await db.query(
    `UPDATE consents SET withdrawn_at = now(), notes = COALESCE($3, notes)
      WHERE id = $1 AND tenant_id = $2 AND withdrawn_at IS NULL RETURNING id`,
    [req.params.id, req.tenantId, values.notes || null]
  );
  if (!r.rows.length) throw new HttpError(409, 'Consentement introuvable ou déjà retiré.');
  await audit(req, { action: 'consent.withdraw', entity: 'consent', entityId: req.params.id });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE c.id = $1 AND c.tenant_id = $2`, [req.params.id, req.tenantId]);
  res.json({ data: row.rows[0] });
}));

module.exports = router;
module.exports.KINDS = KINDS;
