// Droits par action : lecture des dérogations en base et garde Express.

const db = require('./db');
const { ACTIONS, isActionAllowed } = require('./actionRules');
const { isModuleAllowed } = require('./contract');
const { contractModules } = require('./permissions');

async function loadActionOverrides(tenantId) {
  const r = await db.query('SELECT role, action, allowed FROM action_permissions WHERE tenant_id = $1', [tenantId]);
  const map = {};
  for (const row of r.rows) (map[row.role] = map[row.role] || {})[row.action] = row.allowed;
  return map;
}

// Garde : l'action doit exister, son module doit être au contrat, et le rôle doit y avoir droit.
// À placer APRÈS requireWrite(module) : le droit sur l'action s'ajoute à l'accès au module.
const requireAction = (action) => async (req, res, next) => {
  try {
    const def = ACTIONS[action];
    if (!def) return res.status(500).json({ error: 'Action inconnue.' });
    if (!isModuleAllowed(await contractModules(req.tenantId), def.module)) {
      return res.status(403).json({ error: 'Ce module n’est pas inclus dans le contrat de votre établissement.', code: 'module_not_in_contract' });
    }
    const overrides = req.user.role === 'admin' ? {} : await loadActionOverrides(req.tenantId);
    if (isActionAllowed(overrides, req.user.role, action)) return next();
    return res.status(403).json({ error: 'Cette action est réservée à un profil autorisé par l’administrateur.', code: 'action_forbidden', action });
  } catch (e) { return next(e); }
};

module.exports = { loadActionOverrides, requireAction };
