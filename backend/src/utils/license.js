// État de licence d'un établissement (suspension, résiliation, expiration) : règle unique partagée par la connexion,
// le contrôle de chaque requête et l'écran superadmin.
//
// Statuts stockés (tenants.status) : preparation, trial (essai), active, suspended, terminated (résilié, final).
// Statuts calculés à partir de license_end : expiring (en attente de renouvellement, ≤ 30 jours) et expired.
//  - suspended, terminated : accès bloqué (données conservées) ;
//  - expired : accès LIMITÉ, consultation seule (les écritures sont refusées par enforceReadOnlyLicense) ;
//  - « preparation » n'est pas encore bloquant : à activer après revue du seed et des tests (voir docs/LOT_A_CONTRAT_LICENCE.md).

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// -> 'terminated' | 'suspended' | 'expired' | 'expiring' (≤ 30 jours) | 'trial' | 'unlimited' | 'ok'
function licenseState(t, now = today()) {
  if (t.status === 'terminated') return 'terminated';
  if (t.status === 'suspended') return 'suspended';
  if (!t.license_end) return t.status === 'trial' ? 'trial' : 'unlimited';
  if (t.license_end < now) return 'expired';
  if (t.license_end <= addDays(now, 30)) return 'expiring';
  return t.status === 'trial' ? 'trial' : 'ok';
}

// Retourne null si l'établissement peut se connecter, sinon { code, message }.
// Une licence expirée ne bloque plus la connexion : elle limite l'accès à la consultation (voir isReadOnly).
function accessProblem(t, now = today()) {
  const state = licenseState(t, now);
  if (state === 'suspended') return { code: 'tenant_suspended', message: 'Établissement suspendu. Contactez l’éditeur du logiciel.' };
  if (state === 'terminated') return { code: 'tenant_terminated', message: 'Contrat résilié. Contactez l’éditeur du logiciel.' };
  return null;
}

// Vrai si l'établissement est en accès limité (consultation seule, renouvellement à demander à l'éditeur).
function isReadOnly(t, now = today()) {
  return licenseState(t, now) === 'expired';
}

// Résumé destiné à l'interface (connexion et /auth/me).
function licenseInfo(t, now = today()) {
  return { state: licenseState(t, now), read_only: isReadOnly(t, now), end: t.license_end || null };
}

module.exports = { licenseState, accessProblem, isReadOnly, licenseInfo, today, addDays };
