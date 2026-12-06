// État de la licence et modules du contrat, pour l'établissement connecté (consultation).
// Monté sous /api/license : sert à l'interface pour afficher la bannière « consultation seule » et masquer les modules hors contrat.

const express = require('express');
const db = require('../utils/db');
const { wrap, HttpError } = require('../utils/http');
const { licenseInfo } = require('../utils/license');

const router = express.Router();

router.get('/', wrap(async (req, res) => {
  const r = await db.query('SELECT status, license_start, license_end, modules FROM tenants WHERE id = $1', [req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Établissement introuvable.');
  const t = r.rows[0];
  res.json({
    data: {
      ...licenseInfo(t),
      status: t.status,
      start: t.license_start || null,
      contract_modules: Array.isArray(t.modules) ? t.modules : null // null = tous les modules
    }
  });
}));

module.exports = router;
