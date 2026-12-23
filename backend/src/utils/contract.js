// Modules du contrat : catalogue des modules et règles pures (sans base de données, testables sans PostgreSQL).
// Une valeur NULL / undefined pour les modules d'un établissement signifie « tous les modules » (comportement historique).

const MODULES = {
  students: 'Élèves', classes: 'Classes', teachers: 'Enseignants', timetable: 'Emploi du temps', grades: 'Notes',
  attendances: 'Présences', payments: 'Paiements', messages: 'Messages', library: 'Bibliothèque', canteen: 'Cantine',
  transport: 'Transport', hr: 'Personnel (RH)', documents: 'Documents', stocks: 'Stocks', reports: 'Rapports',
  periods: 'Périodes scolaires', notifications: 'Notifications',
  // Vie scolaire (Art. 22, 31, 34) et conformité (Art. 60, 71) : modules ajoutés par les lots v2.24.0 et v2.26.0.
  discipline: 'Discipline', events: 'Calendrier et événements', tickets: 'Tickets et incidents',
  consents: 'Consentements et journal des mineurs',
  // Options commerciales (Art. 8) : multi-établissements et analyses avancées / assistant IA.
  groups: 'Gestion multi-établissements', intelligence: 'Analyses avancées et assistant IA'
};
const MODULE_KEYS = Object.keys(MODULES);

function isModuleAllowed(contractModules, module) {
  if (contractModules === null || contractModules === undefined) return true;
  return contractModules.includes(module);
}

// Valide une liste de modules saisie par le superadmin. null = tous les modules.
// Retourne { value } (liste dédoublonnée, dans l'ordre du catalogue) ou { error }.
function normalizeModules(input) {
  if (input === null) return { value: null };
  if (!Array.isArray(input)) return { error: 'La liste des modules doit être un tableau ou null (tous les modules).' };
  if (input.some((m) => typeof m !== 'string')) return { error: 'Chaque module doit être une chaîne de caractères.' };
  const unknown = [...new Set(input.filter((m) => !MODULE_KEYS.includes(m)))];
  if (unknown.length) return { error: `Module(s) inconnu(s) : ${unknown.join(', ')}.` };
  const set = new Set(input);
  return { value: MODULE_KEYS.filter((k) => set.has(k)) };
}

module.exports = { MODULES, MODULE_KEYS, isModuleAllowed, normalizeModules };
