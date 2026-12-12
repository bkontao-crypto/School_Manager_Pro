// Profils de l'ordonnance (19) et droits par action.
//
// Un « profil » est un rôle métier nommé, adossé à un rôle technique existant (gerant, teacher,
// accountant, staff, user) : il hérite de la matrice par module et peut la restreindre par action.
// Les profils personnalisés (table custom_roles) suivent le même mécanisme.
//
// Règle : l'administrateur garde toujours tous les droits ; un profil ne peut jamais élargir
// au-delà du rôle technique de base (on ne fait que restreindre).

const PROFILES = [
  { code: 'directeur', name: 'Directeur / Proviseur', base: 'gerant' },
  { code: 'directeur_adjoint', name: 'Directeur adjoint', base: 'gerant' },
  { code: 'censeur', name: 'Censeur / Surveillant général', base: 'gerant' },
  { code: 'secretaire_general', name: 'Secrétaire général', base: 'staff' },
  { code: 'comptable', name: 'Comptable', base: 'accountant' },
  { code: 'caissier', name: 'Caissier', base: 'accountant' },
  { code: 'enseignant', name: 'Enseignant', base: 'teacher' },
  { code: 'professeur_principal', name: 'Professeur principal', base: 'teacher' },
  { code: 'surveillant', name: 'Surveillant', base: 'staff' },
  { code: 'bibliothecaire', name: 'Bibliothécaire', base: 'staff' },
  { code: 'intendant', name: 'Intendant', base: 'staff' },
  { code: 'infirmier', name: 'Infirmier scolaire', base: 'staff' },
  { code: 'assistante_sociale', name: 'Assistante sociale', base: 'staff' },
  { code: 'responsable_transport', name: 'Responsable transport', base: 'staff' },
  { code: 'responsable_cantine', name: 'Responsable cantine', base: 'staff' },
  { code: 'rh', name: 'Responsable RH', base: 'staff' },
  { code: 'informaticien', name: 'Informaticien', base: 'staff' },
  { code: 'parent', name: 'Parent / Tuteur', base: 'parent' },
  { code: 'eleve', name: 'Élève', base: 'user' }
];

const PROFILE_BY_CODE = Object.fromEntries(PROFILES.map((p) => [p.code, p]));

// Actions sensibles : elles ne sont pas couvertes par le niveau lecture/écriture du module.
// Par défaut, seuls l'administrateur et le gérant les exercent ; une dérogation peut les ouvrir.
const ACTIONS = {
  'payments.validate': 'Valider un paiement',
  'payments.cancel': 'Annuler un paiement',
  'payments.export': 'Exporter les paiements',
  'grades.validate': 'Valider des notes',
  'grades.cancel': 'Annuler des notes',
  'grades.export': 'Exporter les notes',
  'students.delete': 'Supprimer un élève',
  'students.export': 'Exporter les élèves',
  'documents.publish': 'Publier un document',
  'documents.delete': 'Supprimer un document',
  'invoices.cancel': 'Annuler une facture',
  'payroll.validate': 'Valider la paie',
  'council.close': 'Clore un conseil de classe',
  'settings.write': 'Modifier les paramètres',
  'users.manage': 'Gérer les comptes'
};

const DEFAULT_ACTION_ROLES = {
  'payments.validate': ['gerant'],
  'payments.cancel': ['gerant'],
  'payments.export': ['accountant', 'gerant'],
  'grades.validate': ['gerant'],
  'grades.cancel': ['gerant'],
  'grades.export': ['teacher', 'gerant'],
  'students.delete': ['gerant'],
  'students.export': ['gerant', 'staff'],
  'documents.publish': ['teacher', 'gerant'],
  'documents.delete': ['gerant'],
  'invoices.cancel': ['gerant'],
  'payroll.validate': ['gerant'],
  'council.close': ['gerant'],
  'settings.write': [],
  'users.manage': []
};

// Vérifie un droit d'action pour le rôle effectif de la requête.
// req.user.profile (facultatif) restreint encore : un profil peut avoir une dérogation propre.
async function canDo(req, action) {
  if (!req.user) return false;
  if (req.user.role === 'admin') return true;
  if (!ACTIONS[action]) return false;
  const db = require('./db');
  const r = await db.query(
    'SELECT allowed FROM role_action_permissions WHERE tenant_id = $1 AND role = $2 AND module = $3 AND action = $4',
    [req.tenantId, req.user.profile || req.user.role, action.split('.')[0], action]
  );
  if (r.rows.length) return r.rows[0].allowed;
  return (DEFAULT_ACTION_ROLES[action] || []).includes(req.user.role);
}

// Garde Express : refuse (403) si le droit d'action n'est pas accordé.
function requireAction(action) {
  return async (req, res, next) => {
    try {
      if (await canDo(req, action)) return next();
      return res.status(403).json({ error: 'Droit insuffisant pour cette action.', code: 'action_forbidden', action });
    } catch (e) { return next(e); }
  };
}

// Périmètre de lecture : restreint une requête à certaines classes / niveaux / périodes.
// Retourne une clause SQL paramétrée, ou null si aucun périmètre n'est défini (accès complet).
async function scopeClause(req, { classColumn = 'class_id', levelColumn = null, ph }) {
  if (!req.user || req.user.role === 'admin') return null;
  const db = require('./db');
  const r = await db.query(
    'SELECT scope_type, scope_value FROM permission_scopes WHERE tenant_id = $1 AND role = $2',
    [req.tenantId, req.user.profile || req.user.role]
  );
  if (!r.rows.length) return null;
  const classes = r.rows.filter((x) => x.scope_type === 'classe').map((x) => x.scope_value);
  const levels = r.rows.filter((x) => x.scope_type === 'niveau').map((x) => x.scope_value);
  const parts = [];
  if (classes.length) parts.push(`${classColumn} = ANY(${ph(classes)}::uuid[])`);
  if (levels.length && levelColumn) parts.push(`${levelColumn} = ANY(${ph(levels)}::text[])`);
  return parts.length ? `(${parts.join(' OR ')})` : null;
}

module.exports = { PROFILES, PROFILE_BY_CODE, ACTIONS, DEFAULT_ACTION_ROLES, canDo, requireAction, scopeClause };
