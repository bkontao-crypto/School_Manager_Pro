// Droits par action : registre des actions sensibles et règles pures (sans base de données, testables sans PostgreSQL).
//
// Une action sensible (ex. annuler un paiement encaissé) est réservée par défaut à l'administrateur local ;
// l'administrateur peut l'accorder à un rôle précis ou la retirer, dans la limite des modules du contrat (Art. 9).
// Le droit sur une action s'ajoute à l'accès au module (écriture) : il ne le remplace pas.

const ACTIONS = {
  'payments.cancel': {
    module: 'payments',
    label: 'Annuler un paiement encaissé (motif obligatoire)',
    defaultRoles: [] // administrateur seulement par défaut
  }
};
const ACTION_KEYS = Object.keys(ACTIONS);

function defaultActionAllowed(role, action) {
  if (!ACTIONS[action]) return false;
  if (role === 'admin') return true;
  return ACTIONS[action].defaultRoles.includes(role);
}

// overrides : { rôle: { action: true | false } }
function isActionAllowed(overrides, role, action) {
  if (!ACTIONS[action]) return false;
  if (role === 'parent' || role === 'superadmin') return false;
  if (role === 'admin') return true; // jamais retirable : pas de verrouillage de l'établissement
  const o = overrides && overrides[role] && overrides[role][action];
  return typeof o === 'boolean' ? o : defaultActionAllowed(role, action);
}

module.exports = { ACTIONS, ACTION_KEYS, defaultActionAllowed, isActionAllowed };
