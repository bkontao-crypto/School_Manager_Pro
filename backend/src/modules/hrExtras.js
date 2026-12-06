// Ressources humaines — compléments : paie, congés, recrutement.
//
// Routes :
//   GET/POST /api/hr/payroll                 : cycles de paie · GET /:id (lignes) · POST /:id/validate
//   GET/POST /api/hr/leaves                  : demandes de congé · POST /:id/decide
//   GET/POST /api/hr/openings                : postes ouverts · PATCH /:id
//   GET/POST /api/hr/openings/:id/applications · PATCH /api/hr/applications/:id

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const write = requireWrite('hr');

// ------------------------------------------------------------------ Paie
router.get('/payroll', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT p.id, p.period, p.status, p.total_gross::float8 AS total_gross, p.total_net::float8 AS total_net,
            p.created_at, p.validated_at,
            (SELECT count(*)::int FROM payroll_lines l WHERE l.run_id = p.id AND l.tenant_id = p.tenant_id) AS lines
       FROM payroll_runs p WHERE p.tenant_id = $1 ORDER BY p.period DESC LIMIT 60`, [req.tenantId]);
  res.json({ data: r.rows });
}));

router.get('/payroll/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const run = await db.query('SELECT * FROM payroll_runs WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!run.rows.length) throw new HttpError(404, 'Cycle de paie introuvable.');
  const lines = await db.query(
    'SELECT id, staff_id, employee_name, gross::float8 AS gross, deductions::float8 AS deductions, net::float8 AS net FROM payroll_lines WHERE run_id = $1 AND tenant_id = $2 ORDER BY employee_name',
    [req.params.id, req.tenantId]);
  res.json({ data: { ...run.rows[0], lines: lines.rows } });
}));

// Création d'un cycle : les lignes sont calculées à partir du personnel actif (salaire de base facultatif).
router.post('/payroll', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    period: { type: 'string', required: true, max: 7, pattern: /^\d{4}-(0[1-9]|1[0-2])$/, patternMessage: 'Format AAAA-MM' },
    default_gross: { type: 'number', min: 0, max: 100000000 }
  });
  if (errors.length) return invalid(res, errors);
  const exists = await db.query('SELECT 1 FROM payroll_runs WHERE tenant_id = $1 AND period = $2', [req.tenantId, values.period]);
  if (exists.rows.length) throw new HttpError(409, 'Un cycle de paie existe déjà pour cette période.');
  const staff = await db.query("SELECT id, first_name, last_name FROM staff WHERE tenant_id = $1 AND status = 'actif' ORDER BY last_name", [req.tenantId]);
  const gross = Number(values.default_gross) || 0;
  const result = await db.withTransaction(async (client) => {
    const run = await client.query(
      `INSERT INTO payroll_runs (tenant_id, period, created_by) VALUES ($1, $2, $3) RETURNING id, period, status`,
      [req.tenantId, values.period, req.user.id]);
    let totalGross = 0; let totalNet = 0;
    for (const s of staff.rows) {
      const deductions = Math.round(gross * 0.05 * 100) / 100; // retenue forfaitaire de démonstration, ajustable
      const net = Math.round((gross - deductions) * 100) / 100;
      totalGross += gross; totalNet += net;
      await client.query(
        `INSERT INTO payroll_lines (tenant_id, run_id, staff_id, employee_name, gross, deductions, net)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [req.tenantId, run.rows[0].id, s.id, `${s.first_name} ${s.last_name}`, gross, deductions, net]);
    }
    await client.query('UPDATE payroll_runs SET total_gross = $2, total_net = $3 WHERE id = $1 AND tenant_id = $4',
      [run.rows[0].id, totalGross, totalNet, req.tenantId]);
    return { ...run.rows[0], lines: staff.rows.length, total_gross: totalGross, total_net: totalNet };
  });
  await audit(req, { action: 'payroll.create', entity: 'payroll_run', entityId: result.id, details: { period: values.period } });
  res.status(201).json({ data: result });
}));

router.post('/payroll/:id/validate', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query(
    `UPDATE payroll_runs SET status = 'valide', validated_at = now()
      WHERE id = $1 AND tenant_id = $2 AND status = 'brouillon' RETURNING id, period, status`,
    [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Cycle introuvable ou déjà validé.');
  await audit(req, { action: 'payroll.validate', entity: 'payroll_run', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

// ------------------------------------------------------------------ Congés
router.get('/leaves', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'l.tenant_id = $1';
  if (['demande', 'approuve', 'refuse', 'annule'].includes(req.query.status)) {
    params.push(req.query.status); where += ` AND l.status = $${params.length}`;
  }
  const r = await db.query(
    `SELECT l.id, l.staff_id, l.user_id, l.kind, l.start_date, l.end_date, l.days, l.reason, l.status,
            l.created_at, l.decided_at, s.first_name || ' ' || s.last_name AS staff_name, u.full_name AS user_name
       FROM leave_requests l
       LEFT JOIN staff s ON s.id = l.staff_id AND s.tenant_id = l.tenant_id
       LEFT JOIN users u ON u.id = l.user_id AND u.tenant_id = l.tenant_id
      WHERE ${where} ORDER BY l.start_date DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  res.json({ data: r.rows });
}));

router.post('/leaves', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    staff_id: { type: 'uuid', nullable: true },
    kind: { type: 'enum', values: ['conge', 'maladie', 'maternite', 'formation', 'autre'], default: 'conge' },
    start_date: { type: 'date', required: true },
    end_date: { type: 'date', required: true },
    reason: { type: 'text', max: 1000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  if (values.end_date < values.start_date) throw new HttpError(400, 'La fin doit suivre le début.');
  const days = Math.round((Date.parse(values.end_date) - Date.parse(values.start_date)) / 86400000) + 1;
  const r = await db.query(
    `INSERT INTO leave_requests (tenant_id, staff_id, user_id, kind, start_date, end_date, days, reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, kind, start_date, end_date, days, status`,
    [req.tenantId, values.staff_id || null, req.user.id, values.kind, values.start_date, values.end_date, days, values.reason || null]);
  await audit(req, { action: 'leave.create', entity: 'leave_request', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.post('/leaves/:id/decide', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const decision = req.body && req.body.decision;
  if (!['approuve', 'refuse'].includes(decision)) throw new HttpError(400, 'Décision invalide : approuve ou refuse.');
  const r = await db.query(
    `UPDATE leave_requests SET status = $3, decided_by = $4, decided_at = now()
      WHERE id = $1 AND tenant_id = $2 AND status = 'demande' RETURNING id, status`,
    [req.params.id, req.tenantId, decision, req.user.id]);
  if (!r.rows.length) throw new HttpError(404, 'Demande introuvable ou déjà traitée.');
  await audit(req, { action: 'leave.decide', entity: 'leave_request', entityId: req.params.id, details: { decision } });
  res.json({ data: r.rows[0] });
}));

// ------------------------------------------------------------------ Recrutement
router.get('/openings', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT o.id, o.title, o.contract_type, o.status, o.opened_on, o.closed_on,
            (SELECT count(*)::int FROM job_applications a WHERE a.opening_id = o.id AND a.tenant_id = o.tenant_id) AS applications
       FROM job_openings o WHERE o.tenant_id = $1 ORDER BY o.opened_on DESC`, [req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/openings', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    title: { type: 'string', required: true, max: 200 },
    description: { type: 'text', max: 4000, nullable: true },
    contract_type: { type: 'enum', values: ['cdi', 'cdd', 'stage', 'vacation'], default: 'cdi' }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO job_openings (tenant_id, title, description, contract_type) VALUES ($1, $2, $3, $4)
     RETURNING id, title, contract_type, status, opened_on`,
    [req.tenantId, values.title, values.description || null, values.contract_type]);
  await audit(req, { action: 'job_opening.create', entity: 'job_opening', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/openings/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const status = req.body && req.body.status;
  if (!['ouvert', 'clos', 'pourvu'].includes(status)) throw new HttpError(400, 'Statut invalide.');
  const r = await db.query(
    `UPDATE job_openings SET status = $3, closed_on = CASE WHEN $3 = 'ouvert' THEN NULL ELSE CURRENT_DATE END
      WHERE id = $1 AND tenant_id = $2 RETURNING id, status`,
    [req.params.id, req.tenantId, status]);
  if (!r.rows.length) throw new HttpError(404, 'Poste introuvable.');
  await audit(req, { action: 'job_opening.update', entity: 'job_opening', entityId: req.params.id, details: { status } });
  res.json({ data: r.rows[0] });
}));

router.get('/openings/:id/applications', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query(
    `SELECT id, candidate_name, email, phone, stage, notes, created_at FROM job_applications
      WHERE opening_id = $1 AND tenant_id = $2 ORDER BY created_at DESC`, [req.params.id, req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/openings/:id/applications', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    candidate_name: { type: 'string', required: true, max: 200 },
    email: { type: 'string', max: 255, nullable: true },
    phone: { type: 'string', max: 40, nullable: true },
    notes: { type: 'text', max: 2000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const o = await db.query('SELECT 1 FROM job_openings WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!o.rows.length) throw new HttpError(404, 'Poste introuvable.');
  const r = await db.query(
    `INSERT INTO job_applications (tenant_id, opening_id, candidate_name, email, phone, notes)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, candidate_name, stage, created_at`,
    [req.tenantId, req.params.id, values.candidate_name, values.email || null, values.phone || null, values.notes || null]);
  await audit(req, { action: 'job_application.create', entity: 'job_application', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/applications/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const stage = req.body && req.body.stage;
  if (!['recu', 'entretien', 'offre', 'embauche', 'refuse'].includes(stage)) throw new HttpError(400, 'Étape invalide.');
  const r = await db.query(
    'UPDATE job_applications SET stage = $3 WHERE id = $1 AND tenant_id = $2 RETURNING id, stage',
    [req.params.id, req.tenantId, stage]);
  if (!r.rows.length) throw new HttpError(404, 'Candidature introuvable.');
  await audit(req, { action: 'job_application.stage', entity: 'job_application', entityId: req.params.id, details: { stage } });
  res.json({ data: r.rows[0] });
}));

module.exports = router;
