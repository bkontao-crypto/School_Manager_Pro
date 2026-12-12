// Permissions par module et par rôle (aucun, lecture, écriture), personnalisables par l'administrateur de chaque établissement.
//
//  - « admin » a toujours tous les droits sur les modules de son contrat (non configurable) : impossible de se verrouiller hors de son propre établissement ;
//  - Art. 9 : une permission ne dépasse JAMAIS les modules prévus au contrat de l'établissement (tenants.modules ; NULL = tous les modules),
//    y compris pour l'administrateur : un module hors contrat est refusé quelles que soient les dérogations stockées ;
//  - la matrice par défaut reprend le comportement historique, sauf les modules Paiements et RH (décisions D1 et D2 de la Phase 1) ;
//  - seules les dérogations sont stockées ;
//  - « écriture » inclut « lecture » ; la lecture d'un module est exigée sur toutes ses routes GET, l'écriture sur ses actions ;
//  - les comptes, paramètres, identité et facturation de l'abonnement restent réservés à l'administrateur.

const db = require('./db');
const { MODULES, isModuleAllowed } = require('./contract');

const LEVELS = ['none', 'read', 'write'];
const RANK = { none: 0, read: 1, write: 2 };
const ROLES = ['gerant', 'teacher', 'accountant', 'staff', 'user']; // « gerant » : peut rouvrir une période ; « parent » : accès fixe au portail, hors matrice
const MESSAGE_ROLES = ROLES;

lot-a-contrat-licence
const MODULES = {
  students: 'Élèves', classes: 'Classes', teachers: 'Enseignants', timetable: 'Emploi du temps', grades: 'Notes',
  attendances: 'Présences', payments: 'Paiements', messages: 'Messages', library: 'Bibliothèque', canteen: 'Cantine',
  transport: 'Transport', hr: 'Personnel (RH)', documents: 'Documents', stocks: 'Stocks', reports: 'Rapports',
  periods: 'Périodes scolaires', notifications: 'Notifications',
  discipline: 'Discipline', events: 'Calendrier et événements', tickets: 'Tickets et incidents',
  consents: 'Consentements et journal des mineurs'
};

main
// Écriture par défaut, par module (le reste du monde : lecture, sauf « rapports »).
const DEFAULT_WRITE = {
  attendances: ['teacher'], documents: ['teacher'], grades: ['teacher'], payments: ['accountant'],
  messages: MESSAGE_ROLES, // tout le monde peut écrire dans la messagerie
  // Discipline : l'enseignant signale un incident ; le gérant peut aussi le traiter.
  discipline: ['teacher', 'gerant'],
  // Tickets : tout le monde peut ouvrir un ticket (Art. 34), y compris le personnel et les utilisateurs.
  tickets: MESSAGE_ROLES,
  // Consentements : acte administratif, réservé au gérant (l'administrateur a toujours tous les droits).
  consents: ['gerant']
};
const DEFAULT_READ_ONLY_ROLES = { reports: ['accountant'] }; // rapports : comptable seulement (en plus de l'administrateur)
// Aucun accès par défaut hors administrateur (D1 : paiements sauf comptable ; D2 : RH réservées à l'administrateur).
const DEFAULT_HIDDEN = {
  payments: ['gerant', 'teacher', 'staff', 'user'],
  hr: ['gerant', 'teacher', 'accountant', 'staff', 'user']
};

function defaultLevel(role, module) {
  if (role === 'admin') return 'write';
  if (role === 'parent') return 'none';
  if ((DEFAULT_WRITE[module] || []).includes(role)) return 'write';
  if ((DEFAULT_HIDDEN[module] || []).includes(role)) return 'none';
  if (DEFAULT_READ_ONLY_ROLES[module]) return DEFAULT_READ_ONLY_ROLES[module].includes(role) ? 'read' : 'none';
  return 'read';
}

async function loadOverrides(tenantId) {
  const r = await db.query('SELECT role, module, level FROM role_permissions WHERE tenant_id = $1', [tenantId]);
  const map = {};
  for (const row of r.rows) (map[row.role] = map[row.role] || {})[row.module] = row.level;
  return map;
}

// Modules du contrat de l'établissement : liste de clés, ou null = tous les modules.
async function contractModules(tenantId) {
  const r = await db.query('SELECT modules FROM tenants WHERE id = $1', [tenantId]);
  const m = r.rows[0] && r.rows[0].modules;
  return Array.isArray(m) ? m : null;
}

function levelFrom(overrides, role, module, contract = null) {
  if (role === 'parent') return 'none';
  if (!Object.prototype.hasOwnProperty.call(MODULES, module)) return 'none';
  if (!isModuleAllowed(contract, module)) return 'none';
  if (role === 'admin') return 'write';
  const o = overrides[role] && overrides[role][module];
  return LEVELS.includes(o) ? o : defaultLevel(role, module);
}

// Matrice complète effective d'un établissement : { rôle: { module: niveau } }.
async function matrix(tenantId) {
  const [overrides, contract] = await Promise.all([loadOverrides(tenantId), contractModules(tenantId)]);
  const out = {};
  for (const role of ROLES) { out[role] = {}; for (const m of Object.keys(MODULES)) out[role][m] = levelFrom(overrides, role, m, contract); }
  return { matrix: out, overrides, contract_modules: contract };
}

async function permissionsFor(tenantId, role) {
  const [overrides, contract] = await Promise.all([loadOverrides(tenantId), contractModules(tenantId)]);
  const out = {};
  for (const m of Object.keys(MODULES)) out[m] = levelFrom(overrides, role, m, contract);
  return out;
}

// Le niveau est mis en cache sur la requête : une seule lecture en base même si plusieurs gardes s'enchaînent.
async function requestContract(req) {
  if (req._contractModules === undefined) req._contractModules = await contractModules(req.tenantId);
  return req._contractModules;
}

async function requestLevel(req, module) {
  if (!req.user) return 'none';
  if (!isModuleAllowed(await requestContract(req), module)) return 'none';
  if (req.user.role === 'admin') return 'write';
  if (!req._permOverrides) req._permOverrides = await loadOverrides(req.tenantId);
  return levelFrom(req._permOverrides, req.user.role, module);
}

function deny(res, need) {
  return res.status(403).json({ error: need === 'write' ? 'Droits insuffisants pour modifier ce module.' : 'Vous n’avez pas accès à ce module.', code: 'module_forbidden' });
}

function denyContract(res) {
  return res.status(403).json({ error: 'Ce module n’est pas inclus dans le contrat de votre établissement.', code: 'module_not_in_contract' });
}

// Garde de lecture à monter devant un module : toute requête GET/HEAD exige au moins « lecture ».
const gateRead = (module) => async (req, res, next) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.user && !isModuleAllowed(await requestContract(req), module)) return denyContract(res);
    if (RANK[await requestLevel(req, module)] >= RANK.read) return next();
    return deny(res, 'read');
  } catch (e) { return next(e); }
};

// Garde d'écriture (remplace requireRole sur les actions de modification).
const requireWrite = (module) => async (req, res, next) => {
  try {
    if (req.user && !isModuleAllowed(await requestContract(req), module)) return denyContract(res);
    if (RANK[await requestLevel(req, module)] >= RANK.write) return next();
    return deny(res, 'write');
  } catch (e) { return next(e); }
};

module.exports = { LEVELS, ROLES, MODULES, defaultLevel, levelFrom, contractModules, matrix, permissionsFor, gateRead, requireWrite };
