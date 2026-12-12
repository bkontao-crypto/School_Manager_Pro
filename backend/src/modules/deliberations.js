// Délibération et conseil de classe (ordonnance Art. 16 et 45).
//
// Routes :
//   GET/POST /api/deliberations/councils              : conseils · GET /:id (décisions + comptes rendus)
//   POST     /api/deliberations/councils/:id/prepare  : pré-remplir les décisions depuis les moyennes
//   POST     /api/deliberations/councils/:id/decisions: enregistrer une décision par élève
//   POST     /api/deliberations/councils/:id/close    : clore (fige les décisions)
//   GET/POST /api/deliberations/councils/:id/minutes  : comptes rendus de réunion
//   GET/POST /api/deliberations/actions               : suivi des actions · PATCH /:id
//   GET/POST /api/deliberations/retakes               : rattrapages · PATCH /:id
//   GET      /api/deliberations/admissibility         : admissibilité (moyenne >= seuil)

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const write = requireWrite('grades');

// Moyenne pondérée par coefficient des notes validées d'un élève sur une période (facultative).
async function averageFor(tenantId, studentId, periodId) {
  const params = [tenantId, studentId];
  let extra = '';
  if (periodId && isUuid(periodId)) { params.push(periodId); extra = ` AND g.period_id = $${params.length}`; }
  const r = await db.query(
    `SELECT COALESCE(SUM(g.score * g.coefficient) / NULLIF(SUM(g.coefficient), 0), 0)::float8 AS avg
       FROM grades g WHERE g.tenant_id = $1 AND g.student_id = $2 AND g.status <> 'annulee'${extra}`,
    params);
  return Math.round(Number(r.rows[0].avg) * 100) / 100;
}

router.get('/councils', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'c.tenant_id = $1';
  if (req.query.class_id && isUuid(req.query.class_id)) { params.push(req.query.class_id); where += ` AND c.class_id = $${params.length}`; }
  const r = await db.query(
    `SELECT c.id, c.class_id, cl.name AS class_name, c.period_id, c.held_on, c.status, c.chair_name, c.closed_at,
            (SELECT count(*)::int FROM council_decisions d WHERE d.council_id = c.id AND d.tenant_id = c.tenant_id) AS decisions
       FROM class_councils c LEFT JOIN classes cl ON cl.id = c.class_id AND cl.tenant_id = c.tenant_id
      WHERE ${where} ORDER BY c.held_on DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  res.json({ data: r.rows });
}));

router.get('/councils/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const c = await db.query(
    `SELECT c.*, cl.name AS class_name FROM class_councils c
       LEFT JOIN classes cl ON cl.id = c.class_id AND cl.tenant_id = c.tenant_id
      WHERE c.id = $1 AND c.tenant_id = $2`, [req.params.id, req.tenantId]);
  if (!c.rows.length) throw new HttpError(404, 'Conseil introuvable.');
  const [decisions, minutes] = await Promise.all([
    db.query(
      `SELECT d.id, d.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name, d.decision,
              d.average::float8 AS average, d.comment
         FROM council_decisions d JOIN students s ON s.id = d.student_id AND s.tenant_id = d.tenant_id
        WHERE d.council_id = $1 AND d.tenant_id = $2 ORDER BY s.last_name, s.first_name`, [req.params.id, req.tenantId]),
    db.query('SELECT id, title, body, attendees, created_at FROM meeting_minutes WHERE council_id = $1 AND tenant_id = $2 ORDER BY created_at DESC',
      [req.params.id, req.tenantId])
  ]);
  res.json({ data: { ...c.rows[0], decisions: decisions.rows, minutes: minutes.rows } });
}));

router.post('/councils', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    class_id: { type: 'uuid', required: true },
    period_id: { type: 'uuid', nullable: true },
    held_on: { type: 'date' },
    chair_name: { type: 'string', max: 200, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const cl = await db.query('SELECT 1 FROM classes WHERE id = $1 AND tenant_id = $2', [values.class_id, req.tenantId]);
  if (!cl.rows.length) throw new HttpError(422, 'Classe introuvable dans cet établissement.');
  const r = await db.query(
    `INSERT INTO class_councils (tenant_id, class_id, period_id, held_on, chair_name, created_by)
     VALUES ($1, $2, $3, COALESCE($4, CURRENT_DATE), $5, $6) RETURNING id, class_id, held_on, status`,
    [req.tenantId, values.class_id, values.period_id || null, values.held_on || null, values.chair_name || null, req.user.id]);
  await audit(req, { action: 'council.create', entity: 'class_council', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

// Pré-remplissage : une ligne « en_attente » par élève actif de la classe, avec sa moyenne calculée.
router.post('/councils/:id/prepare', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const c = await db.query('SELECT id, class_id, period_id, status FROM class_councils WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!c.rows.length) throw new HttpError(404, 'Conseil introuvable.');
  if (c.rows[0].status === 'clos') throw new HttpError(409, 'Conseil déjà clos.');
  const students = await db.query(
    "SELECT id FROM students WHERE tenant_id = $1 AND class_id = $2 AND deleted_at IS NULL AND status = 'active' ORDER BY last_name",
    [req.tenantId, c.rows[0].class_id]);
  let created = 0;
  for (const s of students.rows) {
    const avg = await averageFor(req.tenantId, s.id, c.rows[0].period_id);
    const r = await db.query(
      `INSERT INTO council_decisions (tenant_id, council_id, student_id, decision, average)
       VALUES ($1, $2, $3, 'en_attente', $4)
       ON CONFLICT (tenant_id, council_id, student_id) DO UPDATE SET average = EXCLUDED.average
       RETURNING id`,
      [req.tenantId, req.params.id, s.id, avg]);
    if (r.rows.length) created += 1;
  }
  await audit(req, { action: 'council.prepare', entity: 'class_council', entityId: req.params.id, details: { students: created } });
  res.json({ data: { prepared: created } });
}));

router.post('/councils/:id/decisions', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const c = await db.query('SELECT status FROM class_councils WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!c.rows.length) throw new HttpError(404, 'Conseil introuvable.');
  if (c.rows[0].status === 'clos') throw new HttpError(409, 'Conseil clos : les décisions ne peuvent plus changer.');
  const { values, errors } = validate(req.body, {
    student_id: { type: 'uuid', required: true },
    decision: { type: 'enum', required: true, values: ['admis', 'admis_rattrapage', 'redouble', 'exclu', 'en_attente'] },
    comment: { type: 'text', max: 1000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const avg = await averageFor(req.tenantId, values.student_id, null);
  const r = await db.query(
    `INSERT INTO council_decisions (tenant_id, council_id, student_id, decision, average, comment)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (tenant_id, council_id, student_id) DO UPDATE SET decision = EXCLUDED.decision, comment = EXCLUDED.comment
     RETURNING id, student_id, decision, average::float8 AS average`,
    [req.tenantId, req.params.id, values.student_id, values.decision, avg, values.comment || null]);
  await audit(req, { action: 'council.decision', entity: 'council_decision', entityId: r.rows[0].id, details: { decision: values.decision } });
  res.json({ data: r.rows[0] });
}));

router.post('/councils/:id/close', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query(
    `UPDATE class_councils SET status = 'clos', closed_at = now(), minutes = COALESCE($3, minutes)
      WHERE id = $1 AND tenant_id = $2 AND status <> 'clos' RETURNING id, status, closed_at`,
    [req.params.id, req.tenantId, (req.body && req.body.minutes) || null]);
  if (!r.rows.length) throw new HttpError(404, 'Conseil introuvable ou déjà clos.');
  await audit(req, { action: 'council.close', entity: 'class_council', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

router.get('/councils/:id/minutes', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('SELECT id, title, body, attendees, created_at FROM meeting_minutes WHERE council_id = $1 AND tenant_id = $2 ORDER BY created_at DESC',
    [req.params.id, req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/councils/:id/minutes', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    title: { type: 'string', required: true, max: 200 },
    body: { type: 'text', required: true, max: 20000 },
    attendees: { type: 'stringArray', maxItems: 50 }
  });
  if (errors.length) return invalid(res, errors);
  const c = await db.query('SELECT 1 FROM class_councils WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!c.rows.length) throw new HttpError(404, 'Conseil introuvable.');
  const r = await db.query(
    `INSERT INTO meeting_minutes (tenant_id, council_id, title, body, attendees, created_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, created_at`,
    [req.tenantId, req.params.id, values.title, values.body, values.attendees || [], req.user.id]);
  await audit(req, { action: 'minutes.create', entity: 'meeting_minutes', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.get('/actions', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'a.tenant_id = $1';
  if (['a_faire', 'en_cours', 'fait', 'annule'].includes(req.query.status)) { params.push(req.query.status); where += ` AND a.status = $${params.length}`; }
  const r = await db.query(
    `SELECT a.id, a.minutes_id, a.label, a.owner_id, u.full_name AS owner_name, a.due_on, a.status, a.created_at
       FROM action_items a LEFT JOIN users u ON u.id = a.owner_id AND u.tenant_id = a.tenant_id
      WHERE ${where} ORDER BY a.due_on NULLS LAST, a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  res.json({ data: r.rows });
}));

router.post('/actions', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    label: { type: 'string', required: true, max: 300 },
    minutes_id: { type: 'uuid', nullable: true },
    owner_id: { type: 'uuid', nullable: true },
    due_on: { type: 'date', nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO action_items (tenant_id, minutes_id, label, owner_id, due_on) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, label, status, due_on`,
    [req.tenantId, values.minutes_id || null, values.label, values.owner_id || null, values.due_on || null]);
  await audit(req, { action: 'action_item.create', entity: 'action_item', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/actions/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const status = req.body && req.body.status;
  if (!['a_faire', 'en_cours', 'fait', 'annule'].includes(status)) throw new HttpError(400, 'Statut invalide.');
  const r = await db.query('UPDATE action_items SET status = $3 WHERE id = $1 AND tenant_id = $2 RETURNING id, status',
    [req.params.id, req.tenantId, status]);
  if (!r.rows.length) throw new HttpError(404, 'Action introuvable.');
  await audit(req, { action: 'action_item.update', entity: 'action_item', entityId: req.params.id, details: { status } });
  res.json({ data: r.rows[0] });
}));

router.get('/retakes', wrap(async (req, res) => {
  const params = [req.tenantId];
  let where = 'r.tenant_id = $1';
  if (req.query.student_id && isUuid(req.query.student_id)) { params.push(req.query.student_id); where += ` AND r.student_id = $${params.length}`; }
  const r = await db.query(
    `SELECT r.id, r.student_id, s.first_name || ' ' || s.last_name AS student_name, r.subject, r.scheduled_on,
            r.score::float8 AS score, r.status
       FROM retake_sessions r JOIN students s ON s.id = r.student_id AND s.tenant_id = r.tenant_id
      WHERE ${where} ORDER BY r.scheduled_on DESC NULLS LAST LIMIT 200`, params);
  res.json({ data: r.rows });
}));

router.post('/retakes', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    student_id: { type: 'uuid', required: true },
    council_id: { type: 'uuid', nullable: true },
    subject: { type: 'string', required: true, max: 100 },
    scheduled_on: { type: 'date', nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO retake_sessions (tenant_id, council_id, student_id, subject, scheduled_on)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, student_id, subject, scheduled_on, status`,
    [req.tenantId, values.council_id || null, values.student_id, values.subject, values.scheduled_on || null]);
  await audit(req, { action: 'retake.create', entity: 'retake_session', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/retakes/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    score: { type: 'number', min: 0, max: 100, nullable: true },
    status: { type: 'enum', values: ['planifie', 'reussi', 'echoue'] }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  const r = await db.query(
    `UPDATE retake_sessions SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}
      WHERE id = $1 AND tenant_id = $2 RETURNING id, status, score::float8 AS score`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]);
  if (!r.rows.length) throw new HttpError(404, 'Rattrapage introuvable.');
  await audit(req, { action: 'retake.update', entity: 'retake_session', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

// Admissibilité : élèves dont la moyenne atteint le seuil (10 par défaut, ou barème/2).
router.get('/admissibility', wrap(async (req, res) => {
  const threshold = Number(req.query.threshold) || 10;
  const r = await db.query(
    `SELECT s.id, s.matricule, s.first_name || ' ' || s.last_name AS student_name, c.name AS class_name,
            COALESCE(SUM(g.score * g.coefficient) / NULLIF(SUM(g.coefficient), 0), 0)::float8 AS average
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id AND c.tenant_id = s.tenant_id
       LEFT JOIN grades g ON g.student_id = s.id AND g.tenant_id = s.tenant_id AND g.status <> 'annulee'
      WHERE s.tenant_id = $1 AND s.deleted_at IS NULL AND s.status = 'active'
      GROUP BY s.id, s.matricule, s.first_name, s.last_name, c.name
      HAVING COALESCE(SUM(g.score * g.coefficient) / NULLIF(SUM(g.coefficient), 0), 0) >= $2
      ORDER BY average DESC LIMIT 500`, [req.tenantId, threshold]);
  res.json({ data: r.rows, meta: { threshold } });
}));

module.exports = router;
