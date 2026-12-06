// Préférences d'affichage : thème (clair / sombre / auto) et langue (français / anglais).
// Ordonnance Art. 47 (accessibilité, thème) et Art. 49 (langues).
//
// Routes :
//   GET  /api/preferences        : préférences de l'utilisateur connecté
//   PUT  /api/preferences        : enregistrer thème et langue
//   GET  /api/preferences/i18n   : dictionnaire de l'interface pour la langue choisie

const express = require('express');
const db = require('../utils/db');
const { validate } = require('../utils/validate');
const { wrap, invalid } = require('../utils/http');
const { audit } = require('../utils/audit');

const router = express.Router();

// Dictionnaire minimal mais réel : les libellés de navigation et des actions courantes.
const I18N = {
  fr: {
    dashboard: 'Tableau de bord', students: 'Élèves', classes: 'Classes', teachers: 'Enseignants',
    timetable: 'Emploi du temps', grades: 'Notes', attendances: 'Présences', payments: 'Paiements',
    messages: 'Messages', library: 'Bibliothèque', canteen: 'Cantine', transport: 'Transport',
    hr: 'Personnel', documents: 'Documents', stocks: 'Stocks', reports: 'Rapports',
    discipline: 'Discipline', events: 'Calendrier', tickets: 'Tickets', consents: 'Consentements',
    settings: 'Paramètres', logout: 'Déconnexion', save: 'Enregistrer', cancel: 'Annuler',
    search: 'Rechercher', add: 'Ajouter', edit: 'Modifier', delete: 'Supprimer', close: 'Fermer',
    theme: 'Thème', language: 'Langue', light: 'Clair', dark: 'Sombre', auto: 'Automatique'
  },
  en: {
    dashboard: 'Dashboard', students: 'Students', classes: 'Classes', teachers: 'Teachers',
    timetable: 'Timetable', grades: 'Grades', attendances: 'Attendance', payments: 'Payments',
    messages: 'Messages', library: 'Library', canteen: 'Canteen', transport: 'Transport',
    hr: 'Staff', documents: 'Documents', stocks: 'Inventory', reports: 'Reports',
    discipline: 'Discipline', events: 'Calendar', tickets: 'Tickets', consents: 'Consents',
    settings: 'Settings', logout: 'Sign out', save: 'Save', cancel: 'Cancel',
    search: 'Search', add: 'Add', edit: 'Edit', delete: 'Delete', close: 'Close',
    theme: 'Theme', language: 'Language', light: 'Light', dark: 'Dark', auto: 'Automatic'
  }
};

router.get('/', wrap(async (req, res) => {
  const r = await db.query('SELECT theme, language FROM users WHERE id = $1', [req.user.id]);
  res.json({ data: r.rows[0] || { theme: 'clair', language: 'fr' } });
}));

router.put('/', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    theme: { type: 'enum', values: ['clair', 'sombre', 'auto'] },
    language: { type: 'enum', values: ['fr', 'en'] }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) return res.json({ data: { unchanged: true } });
  const r = await db.query(
    `UPDATE users SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING theme, language`,
    [req.user.id, ...cols.map((c) => values[c])]);
  await audit(req, { action: 'preferences.update', entity: 'user', entityId: req.user.id, details: values });
  res.json({ data: r.rows[0] });
}));

router.get('/i18n', wrap(async (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'fr';
  res.json({ data: { language: lang, strings: I18N[lang] } });
}));

module.exports = router;
module.exports.I18N = I18N;
