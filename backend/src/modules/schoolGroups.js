// Multi-établissements (groupes scolaires) : regroupement, statistiques consolidées, personnel partagé,
// transferts d'élèves entre établissements, stocks mutualisés.
//
// Contrôles de l'audit (N-001 à N-004) :
//  - le rattachement d'un établissement à un groupe est réservé au superadmin (routes /api/platform/groups), qui agit au titre du
//    contrat : un administrateur ne peut plus lire les chiffres d'un établissement qui n'a pas consenti ;
//  - toutes les routes du groupe sont réservées à l'administrateur et au gérant (chiffres financiers) ;
//  - un membre du personnel partagé doit appartenir à l'établissement d'origine ;
//  - un transfert d'élève exige que les deux établissements soient dans un même groupe ; l'établissement d'accueil accepte ou refuse,
//    l'établissement d'origine constate le transfert effectué (l'élève passe au statut « transferred » dans l'origine).
//
// Routes établissement :
//   GET/POST /api/groups                       : groupes dont l'établissement est membre · créer (admin)
//   GET      /api/groups/:id/overview          : statistiques consolidées
//   GET/POST /api/groups/:id/staff             : personnel partagé
//   GET/POST /api/groups/:id/stock-pools       : stocks mutualisés
//   GET /api/groups/transfers/list · GET /transfers/incoming · POST /transfers · POST /transfers/:id/respond · POST /transfers/:id/decide
// Routes plateforme (superadmin) : GET /api/platform/groups · POST /groups/:id/members · DELETE /groups/:id/members/:tenantId

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');

const router = express.Router();
router.use(requireRole('admin', 'gerant'));

// Un utilisateur ne voit que les groupes auxquels son établissement appartient.
async function assertGroupAccess(req, groupId) {
  const r = await db.query(
    `SELECT g.id, g.name, g.code FROM school_groups g
       JOIN school_group_members m ON m.group_id = g.id AND m.tenant_id = $2
      WHERE g.id = $1`, [groupId, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Groupe introuvable.');
  return r.rows[0];
}

router.get('/', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT g.id, g.name, g.code, m.role,
            (SELECT count(*)::int FROM school_group_members x WHERE x.group_id = g.id) AS schools
       FROM school_groups g JOIN school_group_members m ON m.group_id = g.id AND m.tenant_id = $1
      ORDER BY g.name`, [req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    name: { type: 'string', required: true, max: 200 },
    code: { type: 'string', required: true, max: 50, pattern: /^[A-Za-z0-9_-]+$/, patternMessage: 'Lettres, chiffres, - et _ uniquement' }
  });
  if (errors.length) return invalid(res, errors);
  const out = await db.withTransaction(async (client) => {
    const g = await client.query('INSERT INTO school_groups (name, code, owner_user_id) VALUES ($1, $2, $3) RETURNING id, name, code',
      [values.name, values.code, req.user.id]);
    await client.query("INSERT INTO school_group_members (group_id, tenant_id, role) VALUES ($1, $2, 'siege')", [g.rows[0].id, req.tenantId]);
    return g.rows[0];
  });
  await audit(req, { action: 'school_group.create', entity: 'school_group', entityId: out.id });
  res.status(201).json({ data: out });
}));

// Le rattachement d'un établissement se fait par le superadmin, avec l'accord contractuel de l'établissement concerné.
router.post('/:id/members', requireRole('admin'), wrap(async () => {
  throw new HttpError(403, 'Le rattachement d’un établissement à un groupe est réalisé par l’éditeur du logiciel, avec l’accord de cet établissement. Contactez le support.', { code: 'superadmin_only' });
}));

// Consolidation : agrégats par établissement du groupe (aucune donnée nominative).
router.get('/:id/overview', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertGroupAccess(req, req.params.id);
  const r = await db.query(
    `SELECT t.id AS tenant_id, t.name, t.code,
            (SELECT count(*)::int FROM students s WHERE s.tenant_id = t.id AND s.deleted_at IS NULL AND s.status = 'active') AS students,
            (SELECT count(*)::int FROM teachers x WHERE x.tenant_id = t.id AND x.status = 'active') AS teachers,
            (SELECT count(*)::int FROM classes c WHERE c.tenant_id = t.id) AS classes,
            (SELECT COALESCE(SUM(p.amount), 0)::float8 FROM payments p WHERE p.tenant_id = t.id AND p.status = 'paye'
               AND p.paid_at >= date_trunc('month', CURRENT_DATE)) AS collected_month
       FROM school_group_members m JOIN tenants t ON t.id = m.tenant_id
      WHERE m.group_id = $1 ORDER BY t.name`, [req.params.id]);
  const totals = r.rows.reduce((a, x) => ({
    students: a.students + x.students, teachers: a.teachers + x.teachers,
    classes: a.classes + x.classes, collected_month: a.collected_month + Number(x.collected_month)
  }), { students: 0, teachers: 0, classes: 0, collected_month: 0 });
  res.json({ data: { schools: r.rows, totals } });
}));

router.get('/:id/staff', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertGroupAccess(req, req.params.id);
  const r = await db.query(
    `SELECT a.id, a.user_id, u.full_name, a.home_tenant_id, ht.name AS home_school,
            a.target_tenant_id, tt.name AS target_school, a.role, a.created_at
       FROM staff_assignments a
       JOIN users u ON u.id = a.user_id AND u.tenant_id = a.home_tenant_id
       JOIN tenants ht ON ht.id = a.home_tenant_id
       JOIN tenants tt ON tt.id = a.target_tenant_id
      WHERE a.group_id = $1 ORDER BY u.full_name`, [req.params.id]);
  res.json({ data: r.rows });
}));

router.post('/:id/staff', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertGroupAccess(req, req.params.id);
  const { values, errors } = validate(req.body, {
    user_id: { type: 'uuid', required: true },
    target_tenant_id: { type: 'uuid', required: true },
    role: { type: 'enum', values: ['teacher', 'staff', 'accountant', 'gerant'], default: 'teacher' }
  });
  if (errors.length) return invalid(res, errors);
  // L'agent affecté doit appartenir à l'établissement d'origine (celui de l'administrateur qui l'affecte).
  const own = await db.query("SELECT 1 FROM users WHERE id = $1 AND tenant_id = $2 AND is_active = TRUE AND role <> 'parent'", [values.user_id, req.tenantId]);
  if (!own.rows.length) throw new HttpError(422, 'Utilisateur introuvable dans votre établissement.');
  const member = await db.query('SELECT 1 FROM school_group_members WHERE group_id = $1 AND tenant_id = $2', [req.params.id, values.target_tenant_id]);
  if (!member.rows.length) throw new HttpError(422, 'L\u2019établissement cible n\u2019appartient pas au groupe.');
  const r = await db.query(
    `INSERT INTO staff_assignments (group_id, user_id, home_tenant_id, target_tenant_id, role)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (group_id, user_id, target_tenant_id) DO UPDATE SET role = EXCLUDED.role
     RETURNING id, user_id, target_tenant_id, role`,
    [req.params.id, values.user_id, req.tenantId, values.target_tenant_id, values.role]);
  await audit(req, { action: 'staff_assignment.create', entity: 'staff_assignment', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.get('/:id/stock-pools', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertGroupAccess(req, req.params.id);
  const r = await db.query('SELECT id, name, quantity, unit, created_at FROM shared_stock_pools WHERE group_id = $1 ORDER BY name', [req.params.id]);
  res.json({ data: r.rows });
}));

router.post('/:id/stock-pools', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertGroupAccess(req, req.params.id);
  const { values, errors } = validate(req.body, {
    name: { type: 'string', required: true, max: 200 },
    quantity: { type: 'int', min: 0, max: 10000000 },
    unit: { type: 'string', max: 50, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    'INSERT INTO shared_stock_pools (group_id, name, quantity, unit) VALUES ($1, $2, $3, $4) RETURNING id, name, quantity, unit',
    [req.params.id, values.name, values.quantity || 0, values.unit || null]);
  await audit(req, { action: 'stock_pool.create', entity: 'shared_stock_pool', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

// ------------------------------------------------------------------ Transferts d'élèves
// Deux établissements d'un même groupe.
async function sameGroup(a, b) {
  const r = await db.query(
    `SELECT 1 FROM school_group_members x JOIN school_group_members y ON y.group_id = x.group_id
      WHERE x.tenant_id = $1 AND y.tenant_id = $2 LIMIT 1`, [a, b]);
  return r.rows.length > 0;
}

// Demandes émises par l'établissement.
router.get('/transfers/list', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT tr.id, tr.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
            tr.target_tenant_id, t.name AS target_school, tr.status, tr.requested_at, tr.completed_at, tr.note
       FROM student_transfers tr
       JOIN students s ON s.id = tr.student_id AND s.tenant_id = tr.tenant_id
       JOIN tenants t ON t.id = tr.target_tenant_id
      WHERE tr.tenant_id = $1 ORDER BY tr.requested_at DESC LIMIT 200`, [req.tenantId]);
  res.json({ data: r.rows });
}));

// Demandes reçues par l'établissement d'accueil : nom, matricule et établissement d'origine seulement.
router.get('/transfers/incoming', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT tr.id, s.matricule, s.first_name || ' ' || s.last_name AS student_name, o.name AS origin_school,
            tr.status, tr.requested_at, tr.note
       FROM student_transfers tr
       JOIN students s ON s.id = tr.student_id AND s.tenant_id = tr.tenant_id
       JOIN tenants o ON o.id = tr.tenant_id
      WHERE tr.target_tenant_id = $1 ORDER BY tr.requested_at DESC LIMIT 200`, [req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/transfers', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    student_id: { type: 'uuid', required: true },
    target_tenant_id: { type: 'uuid', required: true },
    note: { type: 'string', max: 300, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  if (values.target_tenant_id === req.tenantId) throw new HttpError(400, 'L\u2019établissement cible doit être différent.');
  const s = await db.query('SELECT 1 FROM students WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL', [values.student_id, req.tenantId]);
  if (!s.rows.length) throw new HttpError(422, 'Élève introuvable.');
  if (!(await sameGroup(req.tenantId, values.target_tenant_id))) {
    throw new HttpError(422, 'Le transfert n’est possible qu’entre établissements d’un même groupe.');
  }
  const r = await db.query(
    `INSERT INTO student_transfers (tenant_id, student_id, target_tenant_id, requested_by, note)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, student_id, target_tenant_id, status, requested_at`,
    [req.tenantId, values.student_id, values.target_tenant_id, req.user.id, values.note || null]);
  await audit(req, { action: 'student_transfer.create', entity: 'student_transfer', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

// Réponse de l'établissement d'accueil : accepte ou refuse une demande en attente.
router.post('/transfers/:id/respond', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const decision = req.body && req.body.decision;
  if (!['accepte', 'refuse'].includes(decision)) throw new HttpError(400, 'Décision invalide : accepte ou refuse.');
  const r = await db.query(
    `UPDATE student_transfers SET status = $3 WHERE id = $1 AND target_tenant_id = $2 AND status = 'demande' RETURNING id, status, tenant_id`,
    [req.params.id, req.tenantId, decision]);
  if (!r.rows.length) throw new HttpError(404, 'Demande introuvable ou déjà traitée.');
  await audit(req, { action: 'student_transfer.respond', entity: 'student_transfer', entityId: req.params.id, details: { decision, origin_tenant: r.rows[0].tenant_id } });
  res.json({ data: { id: r.rows[0].id, status: r.rows[0].status } });
}));

// Établissement d'origine : annule une demande en attente (« refuse ») ou constate un transfert accepté (« effectue »).
router.post('/transfers/:id/decide', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const decision = req.body && req.body.decision;
  if (!['refuse', 'effectue'].includes(decision)) throw new HttpError(400, 'Décision invalide : refuse (annulation) ou effectue.');
  const from = decision === 'effectue' ? 'accepte' : 'demande';
  const out = await db.withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE student_transfers SET status = $3, completed_at = CASE WHEN $3 = 'effectue' THEN now() ELSE completed_at END
        WHERE id = $1 AND tenant_id = $2 AND status = $4 RETURNING id, status, student_id`,
      [req.params.id, req.tenantId, decision, from]);
    if (!r.rows.length) throw new HttpError(409, decision === 'effectue' ? 'Le transfert doit d’abord être accepté par l’établissement d’accueil.' : 'Demande introuvable ou déjà traitée.');
    if (decision === 'effectue') {
      await client.query("UPDATE students SET status = 'transferred' WHERE id = $1 AND tenant_id = $2", [r.rows[0].student_id, req.tenantId]);
    }
    return r.rows[0];
  });
  await audit(req, { action: 'student_transfer.decide', entity: 'student_transfer', entityId: req.params.id, details: { decision } });
  res.json({ data: { id: out.id, status: out.status } });
}));

// ------------------------------------------------------------------ Plateforme (superadmin)
const platformRouter = express.Router();

platformRouter.get('/groups', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT g.id, g.name, g.code,
            COALESCE(json_agg(json_build_object('tenant_id', t.id, 'name', t.name, 'role', m.role) ORDER BY t.name)
                     FILTER (WHERE t.id IS NOT NULL), '[]') AS members
       FROM school_groups g
       LEFT JOIN school_group_members m ON m.group_id = g.id
       LEFT JOIN tenants t ON t.id = m.tenant_id
      GROUP BY g.id ORDER BY g.name`);
  res.json({ data: r.rows });
}));

platformRouter.post('/groups/:id/members', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    tenant_id: { type: 'uuid', required: true },
    role: { type: 'enum', values: ['siege', 'membre'], default: 'membre' }
  });
  if (errors.length) return invalid(res, errors);
  const g = await db.query('SELECT 1 FROM school_groups WHERE id = $1', [req.params.id]);
  if (!g.rows.length) throw new HttpError(404, 'Groupe introuvable.');
  const t = await db.query('SELECT 1 FROM tenants WHERE id = $1', [values.tenant_id]);
  if (!t.rows.length) throw new HttpError(422, 'Établissement introuvable.');
  await db.query(
    `INSERT INTO school_group_members (group_id, tenant_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (group_id, tenant_id) DO UPDATE SET role = EXCLUDED.role`,
    [req.params.id, values.tenant_id, values.role]);
  await audit(req, { action: 'school_group.member.add', entity: 'school_group', entityId: req.params.id, details: { tenant_id: values.tenant_id, role: values.role } });
  res.status(201).json({ data: { group_id: req.params.id, tenant_id: values.tenant_id, role: values.role } });
}));

platformRouter.delete('/groups/:id/members/:tenantId', wrap(async (req, res) => {
  if (!isUuid(req.params.id) || !isUuid(req.params.tenantId)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('DELETE FROM school_group_members WHERE group_id = $1 AND tenant_id = $2 RETURNING tenant_id', [req.params.id, req.params.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Rattachement introuvable.');
  await audit(req, { action: 'school_group.member.remove', entity: 'school_group', entityId: req.params.id, details: { tenant_id: req.params.tenantId } });
  res.json({ data: { removed: true } });
}));

module.exports = router;
module.exports.platformRouter = platformRouter;
