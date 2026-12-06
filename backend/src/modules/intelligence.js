// Intelligence : alertes intelligentes, analyse comparative, performance des enseignants, assistant IA.
//
// L'assistant IA est un ADAPTATEUR : si AI_API_URL / AI_API_KEY sont définis, la question est envoyée au
// fournisseur ; sinon le module répond par une synthèse calculée localement à partir des données réelles
// de l'établissement (aucune invention de chiffres). Le mode est indiqué dans la réponse.
//
// Routes :
//   GET  /api/intelligence/alerts            : alertes ouvertes · POST /:id/ack
//   POST /api/intelligence/alerts/scan       : recalculer les alertes (impayés, absences, échéances)
//   GET  /api/intelligence/comparative       : comparaison entre classes / périodes
//   GET  /api/intelligence/teachers          : performance des enseignants
//   GET  /api/intelligence/finance           : indicateurs financiers et prévision
//   GET  /api/intelligence/hr                : indicateurs RH
//   POST /api/intelligence/assistant         : poser une question · GET /assistant/history

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');

const router = express.Router();

const aiConfigured = () => !!(process.env.AI_API_URL && process.env.AI_API_KEY);

// ------------------------------------------------------------------ Alertes
router.get('/alerts', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'tenant_id = $1';
  if (['nouveau', 'vu', 'traite', 'ignore'].includes(req.query.status)) { params.push(req.query.status); where += ` AND status = $${params.length}`; }
  const r = await db.query(
    `SELECT id, kind, severity, title, detail, entity, entity_id, status, created_at, acknowledged_at
       FROM smart_alerts WHERE ${where} ORDER BY CASE severity WHEN 'critique' THEN 0 WHEN 'attention' THEN 1 ELSE 2 END, created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]);
  res.json({ data: r.rows });
}));

router.post('/alerts/:id/ack', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const status = ['vu', 'traite', 'ignore'].includes(req.body && req.body.status) ? req.body.status : 'vu';
  const r = await db.query(
    'UPDATE smart_alerts SET status = $3, acknowledged_by = $4, acknowledged_at = now() WHERE id = $1 AND tenant_id = $2 RETURNING id, status',
    [req.params.id, req.tenantId, status, req.user.id]);
  if (!r.rows.length) throw new HttpError(404, 'Alerte introuvable.');
  await audit(req, { action: 'smart_alert.ack', entity: 'smart_alert', entityId: req.params.id, details: { status } });
  res.json({ data: r.rows[0] });
}));

// Détection : impayés anciens, absences répétées, échéances de flotte, stock bas, congés en attente.
router.post('/alerts/scan', requireRole('admin', 'gerant'), wrap(async (req, res) => {
  const found = [];
  const add = (kind, severity, title, detail, entity, entityId) => found.push({ kind, severity, title, detail, entity, entityId });

  const unpaid = await db.query(
    `SELECT s.id, s.first_name || ' ' || s.last_name AS name, COALESCE(SUM(p.amount), 0)::float8 AS due
       FROM students s JOIN payments p ON p.student_id = s.id AND p.tenant_id = s.tenant_id
      WHERE s.tenant_id = $1 AND s.deleted_at IS NULL AND p.status <> 'paye' AND p.created_at < CURRENT_DATE - 30
      GROUP BY s.id, s.first_name, s.last_name HAVING COALESCE(SUM(p.amount), 0) > 0
      ORDER BY due DESC LIMIT 50`, [req.tenantId]);
  for (const u of unpaid.rows) add('impaye', 'attention', `Impayé de ${u.name}`, `${u.due} en retard de plus de 30 jours.`, 'student', u.id);

  const absences = await db.query(
    `SELECT a.student_id, s.first_name || ' ' || s.last_name AS name, count(*)::int AS n
       FROM attendances a JOIN students s ON s.id = a.student_id AND s.tenant_id = a.tenant_id
      WHERE a.tenant_id = $1 AND a.status = 'absent' AND a.date >= CURRENT_DATE - 30
      GROUP BY a.student_id, s.first_name, s.last_name HAVING count(*) >= 5 ORDER BY n DESC LIMIT 50`, [req.tenantId]);
  for (const a of absences.rows) add('absences', 'attention', `Absences répétées : ${a.name}`, `${a.n} absences sur 30 jours.`, 'student', a.student_id);

  const fleet = await db.query(
    `SELECT id, plate, insurance_expiry, technical_control_expiry FROM fleet_vehicles
      WHERE tenant_id = $1 AND status <> 'hors_service'
        AND ((insurance_expiry IS NOT NULL AND insurance_expiry <= CURRENT_DATE + 15)
          OR (technical_control_expiry IS NOT NULL AND technical_control_expiry <= CURRENT_DATE + 15))`, [req.tenantId]);
  for (const v of fleet.rows) add('echeance_vehicule', 'critique', `Échéance véhicule ${v.plate}`, 'Assurance ou contrôle technique à renouveler sous 15 jours.', 'fleet_vehicle', v.id);

  const lowStock = await db.query(
    'SELECT id, name, quantity, threshold FROM stock_items WHERE tenant_id = $1 AND threshold IS NOT NULL AND quantity <= threshold LIMIT 50',
    [req.tenantId]);
  for (const s of lowStock.rows) add('stock_bas', 'info', `Stock bas : ${s.name}`, `Reste ${s.quantity} (seuil ${s.threshold}).`, 'stock_item', s.id);

  const leaves = await db.query("SELECT count(*)::int AS n FROM leave_requests WHERE tenant_id = $1 AND status = 'demande'", [req.tenantId]);
  if (leaves.rows[0].n > 0) add('conges', 'info', 'Demandes de congé en attente', `${leaves.rows[0].n} demande(s) à traiter.`, 'leave_request', null);

  let created = 0;
  for (const f of found) {
    const dup = await db.query(
      `SELECT 1 FROM smart_alerts WHERE tenant_id = $1 AND kind = $2 AND entity_id IS NOT DISTINCT FROM $3 AND status IN ('nouveau', 'vu') LIMIT 1`,
      [req.tenantId, f.kind, f.entityId]);
    if (dup.rows.length) continue;
    await db.query(
      `INSERT INTO smart_alerts (tenant_id, kind, severity, title, detail, entity, entity_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [req.tenantId, f.kind, f.severity, f.title, f.detail, f.entity, f.entityId]);
    created += 1;
  }
  await audit(req, { action: 'smart_alert.scan', entity: 'smart_alert', details: { detected: found.length, created } });
  res.json({ data: { detected: found.length, created } });
}));

// ------------------------------------------------------------------ Analyse comparative
router.get('/comparative', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT c.id AS class_id, c.name AS class_name, c.level,
            count(DISTINCT s.id)::int AS students,
            COALESCE(AVG(g.score), 0)::float8 AS average,
            COALESCE(AVG(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) * 100, 0)::float8 AS absence_rate
       FROM classes c
       LEFT JOIN students s ON s.class_id = c.id AND s.tenant_id = c.tenant_id AND s.deleted_at IS NULL
       LEFT JOIN grades g ON g.student_id = s.id AND g.tenant_id = c.tenant_id AND g.status <> 'annulee'
       LEFT JOIN attendances a ON a.student_id = s.id AND a.tenant_id = c.tenant_id
      WHERE c.tenant_id = $1
      GROUP BY c.id, c.name, c.level ORDER BY average DESC`, [req.tenantId]);
  const monthly = await db.query(
    `SELECT to_char(date_trunc('month', paid_at), 'YYYY-MM') AS month, COALESCE(SUM(amount), 0)::float8 AS collected
       FROM payments WHERE tenant_id = $1 AND status = 'paye' AND paid_at >= date_trunc('month', CURRENT_DATE) - interval '5 months'
      GROUP BY 1 ORDER BY 1`, [req.tenantId]);
  res.json({ data: { classes: r.rows, monthly_collections: monthly.rows } });
}));

// ------------------------------------------------------------------ Performance des enseignants
router.get('/teachers', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT t.id, t.first_name || ' ' || t.last_name AS teacher_name, t.specialties,
            (SELECT count(*)::int FROM timetable_slots ts WHERE ts.teacher_id = t.id AND ts.tenant_id = t.tenant_id) AS weekly_slots,
            (SELECT count(*)::int FROM grades g WHERE g.tenant_id = t.tenant_id AND g.created_at >= CURRENT_DATE - 90) AS grades_entered,
            (SELECT COALESCE(AVG(g.score), 0)::float8 FROM grades g WHERE g.tenant_id = t.tenant_id AND g.status <> 'annulee') AS class_average,
            (SELECT count(*)::int FROM lms_courses lc WHERE lc.teacher_id = t.id AND lc.tenant_id = t.tenant_id) AS courses
       FROM teachers t WHERE t.tenant_id = $1 AND t.status = 'active' ORDER BY teacher_name`, [req.tenantId]);
  res.json({ data: r.rows });
}));

// ------------------------------------------------------------------ Finance
router.get('/finance', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT
       COALESCE(SUM(CASE WHEN status = 'paye' THEN amount END), 0)::float8 AS collected,
       COALESCE(SUM(CASE WHEN status <> 'paye' THEN amount END), 0)::float8 AS outstanding,
       count(*) FILTER (WHERE status = 'paye')::int AS paid_count,
       count(*) FILTER (WHERE status <> 'paye')::int AS unpaid_count
     FROM payments WHERE tenant_id = $1`, [req.tenantId]);
  const trend = await db.query(
    `SELECT to_char(date_trunc('month', paid_at), 'YYYY-MM') AS month, COALESCE(SUM(amount), 0)::float8 AS collected
       FROM payments WHERE tenant_id = $1 AND status = 'paye' AND paid_at >= date_trunc('month', CURRENT_DATE) - interval '5 months'
      GROUP BY 1 ORDER BY 1`, [req.tenantId]);
  const values = trend.rows.map((x) => Number(x.collected));
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  res.json({ data: { ...r.rows[0], trend: trend.rows, forecast_next_month: Math.round(avg) } });
}));

// ------------------------------------------------------------------ RH
router.get('/hr', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT
       (SELECT count(*)::int FROM staff WHERE tenant_id = $1 AND status = 'actif') AS active_staff,
       (SELECT count(*)::int FROM leave_requests WHERE tenant_id = $1 AND status = 'demande') AS pending_leaves,
       (SELECT count(*)::int FROM job_openings WHERE tenant_id = $1 AND status = 'ouvert') AS open_positions,
       (SELECT COALESCE(SUM(net), 0)::float8 FROM payroll_lines l JOIN payroll_runs p ON p.id = l.run_id AND p.tenant_id = l.tenant_id
         WHERE l.tenant_id = $1 AND p.period = to_char(CURRENT_DATE, 'YYYY-MM')) AS payroll_month`,
    [req.tenantId]);
  res.json({ data: r.rows[0] });
}));

// ------------------------------------------------------------------ Assistant IA
async function localAnswer(tenantId, question) {
  const q = String(question || '').toLowerCase();
  const stats = (await db.query(
    `SELECT
       (SELECT count(*)::int FROM students WHERE tenant_id = $1 AND deleted_at IS NULL AND status = 'active') AS students,
       (SELECT count(*)::int FROM classes WHERE tenant_id = $1) AS classes,
       (SELECT count(*)::int FROM teachers WHERE tenant_id = $1 AND status = 'active') AS teachers,
       (SELECT COALESCE(SUM(amount), 0)::float8 FROM payments WHERE tenant_id = $1 AND status = 'paye') AS collected,
       (SELECT COALESCE(SUM(amount), 0)::float8 FROM payments WHERE tenant_id = $1 AND status <> 'paye') AS outstanding,
       (SELECT COALESCE(AVG(score), 0)::float8 FROM grades WHERE tenant_id = $1 AND status <> 'annulee') AS average,
       (SELECT count(*)::int FROM smart_alerts WHERE tenant_id = $1 AND status = 'nouveau') AS alerts`,
    [tenantId])).rows[0];
  const parts = [];
  if (/eleve|élève|effectif|inscrit/.test(q)) parts.push(`L\u2019établissement compte ${stats.students} élèves actifs répartis dans ${stats.classes} classes.`);
  if (/enseignant|professeur|prof\b/.test(q)) parts.push(`Il y a ${stats.teachers} enseignants actifs.`);
  if (/paiement|recette|financ|impay|argent/.test(q)) parts.push(`Encaissé : ${stats.collected} ; restant dû : ${stats.outstanding}.`);
  if (/note|moyenne|resultat|résultat/.test(q)) parts.push(`Moyenne générale des notes validées : ${Math.round(stats.average * 100) / 100}.`);
  if (/alerte|probl/.test(q)) parts.push(`${stats.alerts} alerte(s) non traitée(s).`);
  if (!parts.length) {
    parts.push(`Synthèse : ${stats.students} élèves, ${stats.classes} classes, ${stats.teachers} enseignants, `
      + `${stats.collected} encaissés, ${stats.outstanding} en attente, moyenne ${Math.round(stats.average * 100) / 100}, ${stats.alerts} alerte(s).`);
  }
  return parts.join(' ');
}

router.post('/assistant', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    question: { type: 'text', required: true, max: 2000 },
    conversation_id: { type: 'uuid', nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  let convId = values.conversation_id;
  if (!convId) {
    const c = await db.query('INSERT INTO ai_conversations (tenant_id, user_id, title) VALUES ($1, $2, $3) RETURNING id',
      [req.tenantId, req.user.id, values.question.slice(0, 80)]);
    convId = c.rows[0].id;
  }
  await db.query('INSERT INTO ai_messages (tenant_id, conversation_id, role, content) VALUES ($1, $2, $3, $4)',
    [req.tenantId, convId, 'user', values.question]);

  let answer; let mode = 'local';
  if (aiConfigured()) {
    try {
      const r = await fetch(process.env.AI_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AI_API_KEY}` },
        body: JSON.stringify({ model: process.env.AI_MODEL || 'default', messages: [{ role: 'user', content: values.question }] }),
        signal: AbortSignal.timeout(30000)
      });
      const data = await r.json();
      answer = data.choices?.[0]?.message?.content || data.output || data.answer;
      if (answer) mode = 'fournisseur';
    } catch (e) { answer = null; }
  }
  if (!answer) answer = await localAnswer(req.tenantId, values.question);
  await db.query('INSERT INTO ai_messages (tenant_id, conversation_id, role, content) VALUES ($1, $2, $3, $4)',
    [req.tenantId, convId, 'assistant', answer]);
  await audit(req, { action: 'ai.assistant', entity: 'ai_conversation', entityId: convId, details: { mode } });
  res.json({ data: { conversation_id: convId, answer, mode } });
}));

router.get('/assistant/history', wrap(async (req, res) => {
  const convId = req.query.conversation_id;
  if (!isUuid(convId)) throw new HttpError(400, '« conversation_id » obligatoire.');
  const r = await db.query(
    'SELECT role, content, created_at FROM ai_messages WHERE conversation_id = $1 AND tenant_id = $2 ORDER BY created_at',
    [convId, req.tenantId]);
  res.json({ data: r.rows });
}));

module.exports = router;
module.exports.localAnswer = localAnswer;
