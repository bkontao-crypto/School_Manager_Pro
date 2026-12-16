// Vitrine publique et préinscription en ligne (ordonnance Art. 32).
//
// La vitrine est PUBLIQUE (aucune authentification) : elle ne lit que la table public_site_settings
// et n'expose aucune donnée d'élève. La préinscription est ouverte au public, limitée par un quota
// horaire par adresse IP pour éviter le spam.
//
// Routes publiques (montées hors authentification) :
//   GET  /api/public/site/:slug            : contenu de la vitrine
//   POST /api/public/site/:slug/pre-register : déposer une préinscription
// Routes internes :
//   GET/PUT /api/public-site               : paramètres de la vitrine (admin)
//   GET     /api/public-site/pre-registrations · POST /:id/decide
//
// Contrôles de l'audit : la liste des préinscriptions (données d'enfants et de responsables) est réservée à
// l'administrateur, au gérant et au personnel (N-005) ; référence de préinscription aléatoire et unique, limitation bornée,
// champ piège anti-robot, couleur de thème validée (N-006).

const express = require('express');
const crypto = require('node:crypto');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');

const publicRouter = express.Router();
const router = express.Router();

// Limitation simple en mémoire : 5 préinscriptions par IP et par heure ; table purgée pour rester bornée.
const hits = new Map();
function allow(ip) {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [k, list] of hits) { if (!list.some((t) => now - t < 3600000)) hits.delete(k); }
    if (hits.size > 5000) hits.clear();
  }
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  if (list.length >= 5) { hits.set(ip, list); return false; }
  list.push(now); hits.set(ip, list);
  return true;
}

publicRouter.get('/site/:slug', wrap(async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) throw new HttpError(400, 'Adresse invalide.');
  const r = await db.query(
    `SELECT s.slug, s.headline, s.about, s.address, s.phone, s.email, s.logo_url, s.theme_color, t.name AS school_name
       FROM public_site_settings s JOIN tenants t ON t.id = s.tenant_id
      WHERE s.slug = $1 AND s.published = TRUE`, [slug]);
  if (!r.rows.length) throw new HttpError(404, 'Établissement introuvable.');
  res.json({ data: r.rows[0] });
}));

publicRouter.post('/site/:slug/pre-register', wrap(async (req, res) => {
  const ip = req.ip || 'inconnu';
  if (!allow(ip)) throw new HttpError(429, 'Trop de demandes. Réessayez plus tard.');
  // Champ piège : invisible pour une personne, rempli par les robots. Réponse identique, rien n'est enregistré.
  if (req.body && typeof req.body.website === 'string' && req.body.website.trim()) {
    return res.status(201).json({ data: { reference: 'PRE-ENREGISTREE', status: 'recue', created_at: new Date().toISOString() } });
  }
  const slug = String(req.params.slug || '').toLowerCase();
  const site = await db.query('SELECT tenant_id FROM public_site_settings WHERE slug = $1 AND published = TRUE', [slug]);
  if (!site.rows.length) throw new HttpError(404, 'Établissement introuvable.');
  const { values, errors } = validate(req.body, {
    child_first_name: { type: 'string', required: true, max: 100 },
    child_last_name: { type: 'string', required: true, max: 100 },
    child_birth_date: { type: 'date', nullable: true },
    level_requested: { type: 'string', max: 60, nullable: true },
    guardian_name: { type: 'string', required: true, max: 200 },
    guardian_phone: { type: 'string', required: true, max: 40 },
    guardian_email: { type: 'string', max: 255, nullable: true },
    message: { type: 'text', max: 2000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const tenantId = site.rows[0].tenant_id;
  const ref = `PRE-${crypto.randomBytes(5).toString('hex').toUpperCase()}`; // aléatoire : non devinable, unique en pratique
  const r = await db.query(
    `INSERT INTO pre_registrations (tenant_id, reference, child_first_name, child_last_name, child_birth_date,
       level_requested, guardian_name, guardian_phone, guardian_email, message)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING reference, status, created_at`,
    [tenantId, ref, values.child_first_name, values.child_last_name, values.child_birth_date || null,
      values.level_requested || null, values.guardian_name, values.guardian_phone, values.guardian_email || null, values.message || null]);
  res.status(201).json({ data: r.rows[0] });
}));

// ------------------------------------------------------------------ Interne
router.get('/', wrap(async (req, res) => {
  const r = await db.query('SELECT * FROM public_site_settings WHERE tenant_id = $1', [req.tenantId]);
  res.json({ data: r.rows[0] || null });
}));

router.put('/', requireRole('admin'), wrap(async (req, res) => {
  // La photo du site (logo de la vitrine) est réservée au superadmin : un admin local ne peut pas la changer.
  if (Object.prototype.hasOwnProperty.call(req.body || {}, 'logo_url') && req.user.role !== 'superadmin') {
    throw new HttpError(403, 'La photo du site est réservée au super administrateur.');
  }
  const { values, errors } = validate(req.body, {
    slug: { type: 'string', required: true, max: 80, pattern: /^[a-z0-9-]{2,80}$/, patternMessage: 'Minuscules, chiffres et - uniquement' },
    headline: { type: 'string', max: 200, nullable: true },
    about: { type: 'text', max: 5000, nullable: true },
    address: { type: 'string', max: 300, nullable: true },
    phone: { type: 'string', max: 40, nullable: true },
    email: { type: 'string', max: 255, nullable: true },
    logo_url: { type: 'url', nullable: true },
    theme_color: { type: 'string', max: 20, nullable: true, pattern: /^#[0-9a-fA-F]{6}$/, patternMessage: 'Couleur au format #RRGGBB' },
    published: { type: 'boolean' }
  });
  if (errors.length) return invalid(res, errors);
  // Le logo n'est jamais effacé par une simple mise à jour de la vitrine : on conserve la valeur en base.
  const current = (await db.query('SELECT logo_url FROM public_site_settings WHERE tenant_id = $1', [req.tenantId])).rows[0];
  const logoUrl = Object.prototype.hasOwnProperty.call(req.body || {}, 'logo_url')
    ? (values.logo_url || null)
    : (current ? current.logo_url : null);
  const r = await db.query(
    `INSERT INTO public_site_settings (tenant_id, slug, headline, about, address, phone, email, logo_url, theme_color, published, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
     ON CONFLICT (tenant_id) DO UPDATE SET slug = EXCLUDED.slug, headline = EXCLUDED.headline, about = EXCLUDED.about,
       address = EXCLUDED.address, phone = EXCLUDED.phone, email = EXCLUDED.email, logo_url = EXCLUDED.logo_url,
       theme_color = EXCLUDED.theme_color, published = EXCLUDED.published, updated_at = now()
     RETURNING slug, published, updated_at`,
    [req.tenantId, values.slug, values.headline || null, values.about || null, values.address || null,
      values.phone || null, values.email || null, logoUrl, values.theme_color || '#1d4ed8', values.published === true]);
  await audit(req, { action: 'public_site.update', entity: 'public_site_settings', details: { slug: values.slug, published: values.published === true } });
  res.json({ data: r.rows[0] });
}));

// Données d'enfants et de responsables : réservées aux agents habilités (Art. 32, 60).
router.get('/pre-registrations', requireRole('admin', 'gerant', 'staff'), wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'tenant_id = $1';
  if (['recue', 'etudiee', 'acceptee', 'refusee', 'inscrite'].includes(req.query.status)) {
    params.push(req.query.status); where += ` AND status = $${params.length}`;
  }
  const r = await db.query(
    `SELECT id, reference, child_first_name, child_last_name, child_birth_date, level_requested,
            guardian_name, guardian_phone, guardian_email, message, status, created_at, processed_at
       FROM pre_registrations WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  await audit(req, { action: 'pre_registration.list', entity: 'pre_registration', details: { rows: r.rows.length } });
  res.json({ data: r.rows });
}));

router.post('/pre-registrations/:id/decide', requireRole('admin', 'gerant'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const status = req.body && req.body.status;
  if (!['etudiee', 'acceptee', 'refusee', 'inscrite'].includes(status)) throw new HttpError(400, 'Statut invalide.');
  const r = await db.query(
    'UPDATE pre_registrations SET status = $3, processed_at = now() WHERE id = $1 AND tenant_id = $2 RETURNING id, status',
    [req.params.id, req.tenantId, status]);
  if (!r.rows.length) throw new HttpError(404, 'Préinscription introuvable.');
  await audit(req, { action: 'pre_registration.decide', entity: 'pre_registration', entityId: req.params.id, details: { status } });
  res.json({ data: r.rows[0] });
}));

module.exports = router;
module.exports.publicRouter = publicRouter;
