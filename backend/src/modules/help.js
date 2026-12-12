// Aide & Support : coordonnées du support et informations de diagnostic.
//
//  GET /api/help : version de l'application + contact de support configuré par la plateforme.
//
// Aucune donnée métier n'est exposée ici (ni élève, ni note, ni paiement) : seulement la version
// et les coordonnées que l'exploitant renseigne dans son .env. Sans configuration, l'écran
// l'indique explicitement au lieu d'afficher un contact inventé.

const express = require('express');
const config = require('../config');
const { wrap } = require('../utils/http');

const router = express.Router();

// Contact de support : SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_HOURS (toutes facultatives).
function supportContact() {
  const e = process.env;
  const email = (e.SUPPORT_EMAIL || '').trim();
  const phone = (e.SUPPORT_PHONE || '').trim();
  const hours = (e.SUPPORT_HOURS || '').trim();
  return {
    email: email || null,
    phone: phone || null,
    hours: hours || null,
    configured: !!(email || phone)
  };
}

router.get('/', wrap(async (req, res) => {
  res.json({ data: { version: config.version, support: supportContact() } });
}));

module.exports = router;
