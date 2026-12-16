// Contrat : modules des packs et des établissements, résiliation, statut de contrat.
// Monté sous /api/platform AVANT le module platform (réservé au superadmin, voir index.js).
//
//  - modules d'un pack = modèle copié sur l'établissement quand le pack lui est attribué (trigger de la migration 036) ;
//    modifier un pack ne change donc PAS les établissements existants (Art. 7) ;
//  - modules d'un établissement = liste effective ; null = tous les modules ;
//  - résilié = statut final : la réactivation est refusée ;
//  - la résiliation (irréversible) exige le mot de passe du superadmin et un motif (N-018, Art. 53) ;
//  - toutes les actions sont journalisées (tenant_id NULL, visibles du superadmin).

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { HttpError, wrap, invalid } = require('../utils/http');
const { audit } = require('../utils/audit');
const { verify: verifyPassword } = require('../utils/password');
const { MODULES, MODULE_KEYS, normalizeModules } = require('../utils/contract');

const router = express.Router();

const checkId = (id) => { if (!isUuid(id)) throw new HttpError(400, 'Identifiant invalide.'); };
const present = (m) => ({ modules: Array.isArray(m) ? m : null, effective: Array.isArray(m) ? m : MODULE_KEYS });

// Catalogue des modules que le contrat peut inclure.
router.get('/modules', (req, res) => {
  res.json({ data: MODULE_KEYS.map((key) => ({ key, label: MODULES[key] })) });
});

// ---- Pack : modèle de modules ---------------------------------------------------------------
router.get('/plans/:id/modules', wrap(async (req, res) => {
  checkId(req.params.id);
  const r = await db.query('SELECT modules FROM plans WHERE id = $1', [req.params.id]);
  if (!r.rows.length) throw new HttpError(404, 'Pack introuvable.');
  res.json({ data: present(r.rows[0].modules) });
}));

router.put('/plans/:id/modules', wrap(async (req, res) => {
  checkId(req.params.id);
  if (!req.body || !Object.prototype.hasOwnProperty.call(req.body, 'modules')) return invalid(res, [{ field: 'modules', message: 'Champ requis (liste ou null).' }]);
  const n = normalizeModules(req.body.modules);
  if (n.error) return invalid(res, [{ field: 'modules', message: n.error }]);
  const r = await db.query('UPDATE plans SET modules = $2 WHERE id = $1 RETURNING modules', [req.params.id, n.value]);
  if (!r.rows.length) throw new HttpError(404, 'Pack introuvable.');
  await audit(req, { action: 'platform.plan_modules', entity: 'plan', entityId: req.params.id, details: { modules: n.value } });
  res.json({ data: present(r.rows[0].modules), message: 'Les établissements déjà abonnés ne sont pas modifiés.' });
}));

// ---- Établissement : modules du contrat -----------------------------------------------------
router.get('/tenants/:id/modules', wrap(async (req, res) => {
  checkId(req.params.id);
  const r = await db.query('SELECT modules FROM tenants WHERE id = $1', [req.params.id]);
  if (!r.rows.length) throw new HttpError(404, 'Établissement introuvable.');
  res.json({ data: present(r.rows[0].modules) });
}));

router.put('/tenants/:id/modules', wrap(async (req, res) => {
  checkId(req.params.id);
  if (!req.body || !Object.prototype.hasOwnProperty.call(req.body, 'modules')) return invalid(res, [{ field: 'modules', message: 'Champ requis (liste ou null).' }]);
  const n = normalizeModules(req.body.modules);
  if (n.error) return invalid(res, [{ field: 'modules', message: n.error }]);
  const r = await db.query('UPDATE tenants SET modules = $2, updated_at = now() WHERE id = $1 RETURNING modules', [req.params.id, n.value]);
  if (!r.rows.length) throw new HttpError(404, 'Établissement introuvable.');
  await audit(req, { action: 'platform.tenant_modules', entity: 'tenant', entityId: req.params.id, details: { modules: n.value } });
  res.json({ data: present(r.rows[0].modules) });
}));

// ---- Statut de contrat ----------------------------------------------------------------------
// Résiliation : statut final (données conservées, accès bloqué, réactivation impossible).
// Opération sensible : le superadmin confirme par son mot de passe (champ « password ») et indique un motif d'au moins 5 caractères.
router.post('/tenants/:id/terminate', wrap(async (req, res) => {
  checkId(req.params.id);
  const { values, errors } = validate(req.body || {}, { reason: { type: 'string', required: true, max: 300 } });
  if (errors.length) return invalid(res, errors);
  if (String(values.reason).trim().length < 5) return invalid(res, [{ field: 'reason', message: 'Motif obligatoire (5 caractères minimum).' }]);
  const pwd = String((req.body && req.body.password) || '');
  const me = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!pwd || !me.rows.length || !(await verifyPassword(pwd, me.rows[0].password_hash))) {
    await audit(req, { action: 'platform.tenant_terminate_denied', entity: 'tenant', entityId: req.params.id });
    throw new HttpError(401, 'Confirmez la résiliation avec votre mot de passe de superadmin.', { code: 'reauth_required' });
  }
  const r = await db.query(
    `UPDATE tenants SET status = 'terminated', suspended_at = COALESCE(suspended_at, now()), suspended_reason = COALESCE($2, suspended_reason), updated_at = now()
      WHERE id = $1 RETURNING id, status`, [req.params.id, values.reason || null]);
  if (!r.rows.length) throw new HttpError(404, 'Établissement introuvable.');
  await audit(req, { action: 'platform.tenant_terminate', entity: 'tenant', entityId: req.params.id, details: { reason: values.reason || null } });
  res.json({ data: r.rows[0] });
}));

// Passage entre préparation, essai et actif. La suspension et la résiliation ont leurs propres actions ; un contrat résilié ne change plus.
router.put('/tenants/:id/contract-status', wrap(async (req, res) => {
  checkId(req.params.id);
  const { values, errors } = validate(req.body, { status: { type: 'enum', values: ['preparation', 'trial', 'active'], required: true } });
  if (errors.length) return invalid(res, errors);
  const cur = await db.query('SELECT status FROM tenants WHERE id = $1', [req.params.id]);
  if (!cur.rows.length) throw new HttpError(404, 'Établissement introuvable.');
  if (cur.rows[0].status === 'terminated') throw new HttpError(409, 'Contrat résilié : statut final, aucun changement possible.');
  if (cur.rows[0].status === 'suspended') throw new HttpError(409, 'Établissement suspendu : utilisez « Réactiver » avant de changer le statut.');
  const r = await db.query('UPDATE tenants SET status = $2, updated_at = now() WHERE id = $1 RETURNING id, status', [req.params.id, values.status]);
  await audit(req, { action: 'platform.tenant_status', entity: 'tenant', entityId: req.params.id, details: { status: values.status } });
  res.json({ data: r.rows[0] });
}));

// Garde : la réactivation (gérée par le module platform) est refusée pour un contrat résilié.
router.post('/tenants/:id/reactivate', wrap(async (req, res, next) => {
  if (isUuid(req.params.id)) {
    const r = await db.query('SELECT status FROM tenants WHERE id = $1', [req.params.id]);
    if (r.rows.length && r.rows[0].status === 'terminated') throw new HttpError(409, 'Contrat résilié : statut final, réactivation impossible.');
  }
  return next();
}));

module.exports = router;
