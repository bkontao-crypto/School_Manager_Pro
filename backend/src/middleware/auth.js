// Authentification et isolation des établissements.
//
// Règle d'or : l'établissement (tenant) d'une requête vient UNIQUEMENT du jeton signé.
// Le superadmin n'a pas d'établissement : il gère la plateforme (/api/platform) mais n'a AUCUN accès
// aux données privées des établissements (élèves, notes, paiements, RH...). L'en-tête x-tenant-id est ignoré.
//
// Le jeton est lu dans l'en-tête « Authorization: Bearer » (comportement historique) ou, à défaut, dans le cookie
// de session HttpOnly. Une requête authentifiée par cookie qui modifie des données doit passer la protection CSRF
// (en-tête X-Requested-With et origine identique, voir utils/cookies.js).
//
// Sessions révocables : à la connexion, le jeton porte un identifiant de session (« sid ») lié à une ligne de user_sessions.
// Une session révoquée (déconnexion, révocation, changement de mot de passe) n'est plus acceptée, même si le jeton n'a pas expiré.
// Les anciens jetons sans « sid » restent acceptés jusqu'à leur expiration.

const config = require('../config');
const jwt = require('../utils/jwt');
const { accessProblem, isReadOnly } = require('../utils/license');
const { COOKIE_NAME, parseCookies, cookieRequestAllowed } = require('../utils/cookies');
const db = require('../utils/db');

// Lit le jeton ; renseigne req.user et req.tenantId s'il est valide. Ne bloque jamais.
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const m = header.match(/^Bearer\s+(.+)$/i);
  let raw = m ? m[1] : null;
  let viaCookie = false;
  if (!raw) {
    const cookie = parseCookies(req.headers.cookie)[COOKIE_NAME];
    if (cookie) { raw = cookie; viaCookie = true; }
  }
  if (raw) {
    if (viaCookie && !cookieRequestAllowed(req)) {
      req.authError = 'csrf';
      return next();
    }
    try {
      const payload = jwt.verify(raw, { secret: config.jwtSecret });
      req.user = {
        id: payload.sub,
        role: payload.role,
        tenantId: payload.tid || null,
        name: payload.name || null,
        sessionId: payload.sid || null
      };
      req.tenantId = req.user.role === 'superadmin' ? null : req.user.tenantId;
      req.authVia = viaCookie ? 'cookie' : 'bearer';
    } catch (err) {
      req.authError = err.code === 'expired' ? 'expired' : 'invalid';
    }
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    if (req.authError === 'csrf') {
      return res.status(403).json({ error: 'Requête refusée par la protection contre les requêtes intersites.', code: 'csrf' });
    }
    const message = req.authError === 'expired' ? 'Session expirée, reconnectez-vous.' : 'Authentification requise.';
    return res.status(401).json({ error: message, code: req.authError || 'missing' });
  }
  return next();
}

// Vérifie en base, à chaque requête, que le compte existe toujours et est actif, et applique son rôle ACTUEL :
// désactiver un compte ou changer son rôle prend effet immédiatement, sans attendre l'expiration du jeton.
// Vérifie aussi que la session du jeton (« sid ») n'a pas été révoquée.
async function requireActiveAccount(req, res, next) {
  try {
    const r = await db.query(
      `SELECT u.role, u.tenant_id, u.is_active, t.status, t.license_end,
              (SELECT (s.revoked_at IS NULL AND s.expires_at > now()) FROM user_sessions s
                WHERE s.id = $2::uuid AND s.user_id = u.id) AS session_ok
         FROM users u LEFT JOIN tenants t ON t.id = u.tenant_id WHERE u.id = $1`, [req.user.id, req.user.sessionId || null]);
    const u = r.rows[0];
    if (!u || !u.is_active) return res.status(401).json({ error: 'Compte désactivé ou introuvable.', code: 'invalid' });
    if (req.user.sessionId && u.session_ok !== true) {
      return res.status(401).json({ error: 'Session terminée ou révoquée, reconnectez-vous.', code: 'session_revoked' });
    }
    req.user.role = u.role;
    if (u.role === 'superadmin') { req.tenantId = null; req.user.tenantId = null; }
    else {
      // Établissement suspendu ou résilié : accès coupé immédiatement, données conservées.
      const problem = accessProblem(u);
      if (problem) return res.status(403).json({ error: problem.message, code: problem.code });
      // Licence expirée : accès limité à la consultation (voir enforceReadOnlyLicense).
      req.licenseReadOnly = isReadOnly(u);
      req.user.tenantId = u.tenant_id; req.tenantId = u.tenant_id;
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

// Licence expirée : consultation seule. Toute écriture est refusée ; les routes d'authentification
// (changement de son mot de passe, mot de passe oublié) ne passent pas par ce contrôle.
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
function enforceReadOnlyLicense(req, res, next) {
  if (req.licenseReadOnly && !READ_METHODS.has(req.method)) {
    return res.status(403).json({
      error: 'Licence expirée : votre établissement est en consultation seule. Contactez l’éditeur du logiciel pour renouveler la licence.',
      code: 'license_read_only'
    });
  }
  return next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Réservé au superadmin.' });
  }
  return next();
}

// Les routes métier exigent un établissement. Le superadmin n'en a pas : accès refusé aux données privées.
function requireTenant(req, res, next) {
  if (req.user && req.user.role === 'superadmin') {
    return res.status(403).json({ error: 'Le super administrateur n’a pas accès aux données des établissements.', code: 'superadmin_no_tenant_data' });
  }
  if (!req.tenantId) return res.status(400).json({ error: 'Établissement introuvable pour ce compte.' });
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (req.user && roles.includes(req.user.role)) return next();
    return res.status(403).json({ error: 'Droits insuffisants pour cette action.' });
  };
}

module.exports = { authenticate, requireAuth, requireActiveAccount, enforceReadOnlyLicense, requireSuperAdmin, requireTenant, requireRole };
