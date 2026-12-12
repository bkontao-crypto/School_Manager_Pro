// Module « Accès et profils » : profils de l'ordonnance, profils personnalisés, droits par action,
// périmètres (classe / niveau / période) et validation hiérarchique.
//
//  GET    /api/access/profiles                 : les 19 profils + profils personnalisés de l'établissement
//  GET    /api/access/actions                  : catalogue des actions sensibles et droits effectifs
//  PUT    /api/access/actions                  : dérogations par profil (admin)
//  GET    /api/access/scopes                   : périmètres définis
//  POST   /api/access/scopes                   : ajouter un périmètre (admin)
//  DELETE /api/access/scopes/:id               : retirer un périmètre (admin)
//  GET    /api/access/custom-roles             : profils personnalisés
//  POST   /api/access/custom-roles             : créer un profil personnalisé (admin)
//  DELETE /api/access/custom-roles/:id         : supprimer (admin)
//  GET    /api/access/approvals                : demandes de validation en attente
//  POST   /api/access/approvals                : demander une validation
//  POST   /api/access/approvals/:id/decide     : approuver / refuser (admin ou gérant)

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');
const { PROFILES, ACTIONS, DEFAULT_ACTION_ROLES, canDo } = require('../utils/profiles');

const router = express.Router();

router.get('/profiles', wrap(async (req, res) => {
  const custom = await db.query(
    'SELECT id, code, name, base_role, description FROM custom_roles WHERE tenant_id = $1 ORDER BY name',
    [req.tenantId]
  );
  res.json({
    data: {
      standard: PROFILES,
      custom: custom.rows,
      current: req.user.profile || req.user.role
    }
  });
}));

router.get('/actions', wrap(async (req, res) => {
  const r = await db.query(
    'SELECT role, module, action, allowed FROM role_action_permissions WHERE tenant_id = $1',
    [req.tenantId]
  );
  const overrides = {};
  for (const row of r.rows) (overrides[row.role] = overrides[row.role] || {})[row.action] = row.allowed;
  const effective = {};
  for (const action of Object.keys(ACTIONS)) effective[action] = await canDo(req, action);
  res.json({ data: { catalogue: ACTIONS, defaults: DEFAULT_ACTION_ROLES, overrides, effective } });
}));

router.put('/actions', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body || {};
  const role = String(body.role || '').trim();
  const action = String(body.action || '').trim();
  if (!role || !ACTIONS[action]) throw new HttpError(400, 'Profil ou action invalide.');
  if (typeof body.allowed !== 'boolean') throw new HttpError(400, '« allowed » doit être vrai ou faux.');
  await db.query(
    `INSERT INTO role_action_permissions (tenant_id, role, module, action, allowed) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (tenant_id, role, module, action) DO UPDATE SET allowed = EXCLUDED.allowed`,
    [req.tenantId, role, action.split('.')[0], action, body.allowed]
  );
  await audit(req, { action: 'access.action.update', entity: 'role_action_permission', details: { role, action, allowed: body.allowed } });
  res.json({ data: { role, action, allowed: body.allowed } });
}));

router.get('/scopes', wrap(async (req, res) => {
  const r = await db.query(
    'SELECT id, role, module, scope_type, scope_value, created_at FROM permission_scopes WHERE tenant_id = $1 ORDER BY role, module',
    [req.tenantId]
  );
  res.json({ data: r.rows });
}));

router.post('/scopes', requireRole('admin'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    role: { type: 'string', required: true, max: 40 },
    module: { type: 'string', required: true, max: 40 },
    scope_type: { type: 'enum', required: true, values: ['classe', 'niveau', 'periode', 'etablissement'] },
    scope_value: { type: 'string', max: 120, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO permission_scopes (tenant_id, role, module, scope_type, scope_value)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, role, module, scope_type, scope_value`,
    [req.tenantId, values.role, values.module, values.scope_type, values.scope_value || null]
  );
  await audit(req, { action: 'access.scope.create', entity: 'permission_scope', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.delete('/scopes/:id', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('DELETE FROM permission_scopes WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Périmètre introuvable.');
  await audit(req, { action: 'access.scope.delete', entity: 'permission_scope', entityId: req.params.id });
  res.json({ data: { id: req.params.id } });
}));

router.get('/custom-roles', wrap(async (req, res) => {
  const r = await db.query('SELECT id, code, name, base_role, description, created_at FROM custom_roles WHERE tenant_id = $1 ORDER BY name', [req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/custom-roles', requireRole('admin'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    code: { type: 'string', required: true, max: 40, pattern: /^[a-z0-9_]+$/, patternMessage: 'Minuscules, chiffres et _ uniquement' },
    name: { type: 'string', required: true, max: 120 },
    base_role: { type: 'enum', values: ['gerant', 'teacher', 'accountant', 'staff', 'user'], default: 'user' },
    description: { type: 'string', max: 300, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO custom_roles (tenant_id, code, name, base_role, description) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, code, name, base_role, description`,
    [req.tenantId, values.code, values.name, values.base_role, values.description || null]
  );
  await audit(req, { action: 'access.custom_role.create', entity: 'custom_role', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.delete('/custom-roles/:id', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('DELETE FROM custom_roles WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Profil introuvable.');
  await audit(req, { action: 'access.custom_role.delete', entity: 'custom_role', entityId: req.params.id });
  res.json({ data: { id: req.params.id } });
}));

router.get('/approvals', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const status = ['en_attente', 'approuve', 'refuse'].includes(req.query.status) ? req.query.status : null;
  const params = [req.tenantId];
  let where = 'a.tenant_id = $1';
  if (status) { params.push(status); where += ` AND a.status = $${params.length}`; }
  const r = await db.query(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.payload, a.status, a.comment, a.created_at, a.decided_at,
            u.full_name AS requested_by_name, d.full_name AS decided_by_name
       FROM approval_requests a
       LEFT JOIN users u ON u.id = a.requested_by AND u.tenant_id = a.tenant_id
       LEFT JOIN users d ON d.id = a.decided_by AND d.tenant_id = a.tenant_id
      WHERE ${where} ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  res.json({ data: r.rows });
}));

router.post('/approvals', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    action: { type: 'string', required: true, max: 60 },
    entity: { type: 'string', max: 40, nullable: true },
    entity_id: { type: 'uuid', nullable: true },
    payload: { type: 'text', max: 4000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO approval_requests (tenant_id, action, entity, entity_id, payload, requested_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, action, status, created_at`,
    [req.tenantId, values.action, values.entity || null, values.entity_id || null,
      values.payload ? JSON.stringify({ note: values.payload }) : null, req.user.id]
  );
  await audit(req, { action: 'access.approval.request', entity: 'approval_request', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.post('/approvals/:id/decide', requireRole('admin', 'gerant'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const decision = req.body && req.body.decision;
  if (!['approuve', 'refuse'].includes(decision)) throw new HttpError(400, 'Décision invalide : approuve ou refuse.');
  const r = await db.query(
    `UPDATE approval_requests SET status = $3, decided_by = $4, decided_at = now(), comment = $5
      WHERE id = $1 AND tenant_id = $2 AND status = 'en_attente' RETURNING id, action, status`,
    [req.params.id, req.tenantId, decision, req.user.id, (req.body.comment || '').slice(0, 300) || null]
  );
  if (!r.rows.length) throw new HttpError(404, 'Demande introuvable ou déjà traitée.');
  await audit(req, { action: 'access.approval.decide', entity: 'approval_request', entityId: req.params.id, details: { decision } });
  res.json({ data: r.rows[0] });
}));

module.exports = router;
