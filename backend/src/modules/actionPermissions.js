// Droits par action (actions sensibles) : consultation et réglage par l'administrateur de l'établissement.
// Monté sous /api/settings/action-permissions. Réservé au rôle « admin ».
// Un droit ne peut jamais dépasser le contrat : une action dont le module n'est pas au contrat ne peut pas être accordée.

const express = require('express');
const { validate } = require('../utils/validate');
const { wrap, invalid } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');
const db = require('../utils/db');
const { ACTIONS, ACTION_KEYS, isActionAllowed, defaultActionAllowed } = require('../utils/actionRules');
const { loadActionOverrides } = require('../utils/actions');
const { ROLES, contractModules } = require('../utils/permissions');
const { isModuleAllowed } = require('../utils/contract');

const router = express.Router();
router.use(requireRole('admin'));

router.get('/', wrap(async (req, res) => {
  const [overrides, contract] = await Promise.all([loadActionOverrides(req.tenantId), contractModules(req.tenantId)]);
  res.json({
    data: ACTION_KEYS.map((key) => ({
      key,
      label: ACTIONS[key].label,
      module: ACTIONS[key].module,
      in_contract: isModuleAllowed(contract, ACTIONS[key].module),
      roles: Object.fromEntries(ROLES.map((r) => [r, { allowed: isActionAllowed(overrides, r, key), default: defaultActionAllowed(r, key) }]))
    }))
  });
}));

// Corps : { role, action, allowed: true | false | null } ; null rétablit le défaut.
router.put('/', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    role: { type: 'enum', values: ROLES, required: true },
    action: { type: 'enum', values: ACTION_KEYS, required: true }
  });
  const body = req.body || {};
  if (!Object.prototype.hasOwnProperty.call(body, 'allowed') || ![true, false, null].includes(body.allowed)) {
    errors.push({ field: 'allowed', message: 'Valeur attendue : true, false ou null (rétablir le défaut).' });
  }
  if (errors.length) return invalid(res, errors);
  const def = ACTIONS[values.action];
  if (!isModuleAllowed(await contractModules(req.tenantId), def.module)) {
    return res.status(422).json({ error: 'Ce module n’est pas inclus dans le contrat de votre établissement.', code: 'module_not_in_contract' });
  }
  if (body.allowed === null) {
    await db.query('DELETE FROM action_permissions WHERE tenant_id = $1 AND role = $2 AND action = $3', [req.tenantId, values.role, values.action]);
  } else {
    await db.query(
      `INSERT INTO action_permissions (tenant_id, role, action, allowed) VALUES ($1, $2, $3, $4)
       ON CONFLICT (tenant_id, role, action) DO UPDATE SET allowed = EXCLUDED.allowed, updated_at = now()`,
      [req.tenantId, values.role, values.action, body.allowed]);
  }
  await audit(req, { action: 'permission.action_update', entity: 'role', details: { role: values.role, action: values.action, allowed: body.allowed } });
  const overrides = await loadActionOverrides(req.tenantId);
  res.json({ data: { role: values.role, action: values.action, allowed: isActionAllowed(overrides, values.role, values.action) } });
}));

module.exports = router;
