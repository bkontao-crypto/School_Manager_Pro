// Assistant de configuration guidé en 18 étapes (ordonnance Art. 58).
//
// Chaque étape est déclarative : un identifiant, un titre, et une fonction qui dit si elle est satisfaite
// d'après les données réelles de l'établissement. L'avancement est enregistré dans setup_wizard_progress.
//
// Routes :
//   GET  /api/setup            : les 18 étapes, leur état et le pourcentage
//   POST /api/setup/step       : enregistrer une étape terminée (+ données facultatives)
//   POST /api/setup/reset      : repartir de zéro (admin)

const express = require('express');
const db = require('../utils/db');
const { validate } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');

const router = express.Router();

const STEPS = [
  { n: 1, code: 'identite', title: 'Identité de l\u2019établissement', check: async (t) => (await db.query('SELECT name, address FROM tenants WHERE id = $1', [t])).rows[0]?.address },
  { n: 2, code: 'annee', title: 'Année scolaire et périodes', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM academic_periods WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 3, code: 'niveaux', title: 'Niveaux et classes', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM classes WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 4, code: 'personnel', title: 'Comptes du personnel', check: async (t) => (await db.query("SELECT count(*)::int AS n FROM users WHERE tenant_id = $1 AND role <> 'parent'", [t])).rows[0].n > 1 },
  { n: 5, code: 'enseignants', title: 'Enseignants', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM teachers WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 6, code: 'eleves', title: 'Élèves', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM students WHERE tenant_id = $1 AND deleted_at IS NULL', [t])).rows[0].n > 0 },
  { n: 7, code: 'parents', title: 'Parents / tuteurs', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM parents WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 8, code: 'matieres', title: 'Matières et coefficients', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM grades WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 9, code: 'emploi_temps', title: 'Emploi du temps', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM timetable_slots WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 10, code: 'frais', title: 'Frais de scolarité', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM fee_structures WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 11, code: 'paiement', title: 'Moyens de paiement', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM payment_provider_config WHERE tenant_id = $1 AND enabled = TRUE', [t])).rows[0].n > 0 },
  { n: 12, code: 'notifications', title: 'Modèles de notification', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM notification_templates WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 13, code: 'documents', title: 'Documents et modèles', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM documents WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 14, code: 'bibliotheque', title: 'Bibliothèque', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM books WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 15, code: 'cantine', title: 'Cantine', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM menus WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 16, code: 'transport', title: 'Transport', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM transport_routes WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 17, code: 'stocks', title: 'Stocks', check: async (t) => (await db.query('SELECT count(*)::int AS n FROM stock_items WHERE tenant_id = $1', [t])).rows[0].n > 0 },
  { n: 18, code: 'vitrine', title: 'Vitrine publique', check: async (t) => (await db.query('SELECT published FROM public_site_settings WHERE tenant_id = $1', [t])).rows[0]?.published === true }
];

router.get('/', wrap(async (req, res) => {
  const progress = (await db.query('SELECT current_step, completed_steps, data, completed_at FROM setup_wizard_progress WHERE tenant_id = $1', [req.tenantId])).rows[0]
    || { current_step: 1, completed_steps: [], data: {}, completed_at: null };
  const done = new Set(progress.completed_steps || []);
  const steps = [];
  for (const s of STEPS) {
    let satisfied = false;
    try { satisfied = !!(await s.check(req.tenantId)); } catch (e) { satisfied = false; }
    steps.push({ n: s.n, code: s.code, title: s.title, satisfied, marked: done.has(s.n) });
  }
  const completed = steps.filter((s) => s.satisfied || s.marked).length;
  res.json({
    data: {
      steps,
      completed,
      total: STEPS.length,
      percent: Math.round((completed / STEPS.length) * 100),
      current_step: progress.current_step,
      completed_at: progress.completed_at
    }
  });
}));

router.post('/step', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    step: { type: 'int', required: true, min: 1, max: 18 },
    data: { type: 'text', max: 4000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  let extra = {};
  if (values.data) { try { extra = JSON.parse(values.data); } catch (e) { throw new HttpError(400, '« data » doit être un JSON valide.'); } }
  const cur = (await db.query('SELECT completed_steps, data FROM setup_wizard_progress WHERE tenant_id = $1', [req.tenantId])).rows[0]
    || { completed_steps: [], data: {} };
  const steps = Array.from(new Set([...(cur.completed_steps || []), values.step])).sort((a, b) => a - b);
  const merged = { ...(cur.data || {}), ...extra };
  const next = Math.min(18, values.step + 1);
  const allDone = steps.length >= 18;
  await db.query(
    `INSERT INTO setup_wizard_progress (tenant_id, current_step, completed_steps, data, completed_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (tenant_id) DO UPDATE SET current_step = EXCLUDED.current_step, completed_steps = EXCLUDED.completed_steps,
       data = EXCLUDED.data, completed_at = EXCLUDED.completed_at, updated_at = now()`,
    [req.tenantId, next, steps, JSON.stringify(merged), allDone ? new Date() : null]);
  await audit(req, { action: 'setup.step', entity: 'setup_wizard_progress', details: { step: values.step } });
  res.json({ data: { step: values.step, completed_steps: steps, current_step: next, finished: allDone } });
}));

router.post('/reset', requireRole('admin'), wrap(async (req, res) => {
  await db.query('DELETE FROM setup_wizard_progress WHERE tenant_id = $1', [req.tenantId]);
  await audit(req, { action: 'setup.reset', entity: 'setup_wizard_progress' });
  res.json({ data: { reset: true } });
}));

module.exports = router;
module.exports.STEPS = STEPS;
