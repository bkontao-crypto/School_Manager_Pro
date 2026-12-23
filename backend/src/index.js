// SCHOOL MANAGER PRO — point d'entrée du serveur.
// createApp() construit l'application (réutilisée telle quelle par les tests) ; le serveur ne démarre que si ce fichier est lancé directement.

const express = require('express');
const path = require('path');
const config = require('./config');
const db = require('./utils/db');
const { authenticate, requireAuth, requireActiveAccount, enforceReadOnlyLicense, requireSuperAdmin, requireTenant } = require('./middleware/auth');
const { issueSessionCookie, logout } = require('./middleware/session');
const { gateRead } = require('./utils/permissions');
const { logStudentConsultation } = require('./utils/consultationLog');
const { enforceQuota } = require('./middleware/quota');
const { securityHeaders, cors, rateLimit } = require('./middleware/security');
const { errorHandler, apiNotFound } = require('./utils/http');

const FRONTEND_DIR = path.join(__dirname, '../../frontend');
const PWA_DIR = path.join(__dirname, '../../pwa');

function buildApi() {
  const api = express.Router();
  api.use(rateLimit({ windowMs: 60 * 1000, max: config.rateLimitApiPerMinute }));

  // Public : sonde de disponibilité (aucune donnée métier)
  api.get('/health', async (req, res) => {
    let database = true;
    try { await db.query('SELECT 1'); } catch (e) { database = false; }
    res.status(database ? 200 : 503).json({ status: database ? 'ok' : 'degraded', service: 'SCHOOL MANAGER PRO', version: config.version, database });
  });

  // Public : identité de la plateforme (nom, slogan, logo) pour la page de connexion.
  api.use('/identity', require('./modules/identity').publicRouter);

  // Public : vitrine d'un établissement et préinscription en ligne (aucune donnée d'élève).
  api.use('/public', require('./modules/publicSite').publicRouter);

  // Public : vérification d'authenticité d'une carte ou d'un document par son jeton QR.
  api.use('/verify', require('./modules/cards').publicVerify);

  api.use(authenticate);
  // Session par cookie HttpOnly : posé à la connexion, effacé à la déconnexion (avant le routeur /auth).
  api.post('/auth/login', issueSessionCookie);
  api.post('/auth/logout', logout);
  api.use('/auth', require('./modules/auth')); // /login public ; /me protégé dans le module

  // Tout ce qui suit exige un jeton valide.
  api.use(requireAuth);
  api.use(requireActiveAccount);

  // Espace superadmin : établissements, packs, licences, quotas. Aucune donnée privée d'établissement.
  const platformRouter = express.Router();
  platformRouter.use(requireSuperAdmin);
  platformRouter.use('/identity', require('./modules/identity').platformEdit);
  platformRouter.use(require('./modules/identity').platformTenantIdentity);
  platformRouter.use(require('./modules/platformBanner'));
  platformRouter.use(require('./modules/platformMail'));
  platformRouter.use(require('./modules/platformContract')); // modules du contrat, résiliation (avant platform : garde de réactivation)
  platformRouter.use(require('./modules/schoolGroups').platformRouter); // rattachement des établissements aux groupes (superadmin)
  platformRouter.use(require('./modules/platform'));
  // Tableau de bord du superadmin (additif 2026-12) : agrégats de plateforme uniquement.
  platformRouter.use('/stats', require('./modules/statsHome'));
  api.use('/platform', platformRouter);

  // Routes métier : l'établissement vient uniquement du jeton ; le superadmin n'y a pas accès.
  const scoped = express.Router();
  scoped.use(requireTenant);
  // Licence expirée : consultation seule (les écritures sont refusées, code license_read_only).
  scoped.use(enforceReadOnlyLicense);

  // Cloisonnement strict : une requête ne peut jamais désigner un autre établissement que celui du jeton.
  // Toute tentative (en-tête x-tenant-id, ?tenant_id=, corps tenant_id) est refusée explicitement.
  // (Le webhook des opérateurs de paiement n'est plus ici : il est public et monté dans createApp.)
  scoped.use((req, res, next) => {
    const claimed = [req.headers['x-tenant-id'], req.query.tenant_id, req.query.tenantId,
      req.body && req.body.tenant_id, req.body && req.body.tenantId]
      .filter((v) => v !== undefined && v !== null && v !== '');
    if (claimed.some((v) => String(v) !== String(req.tenantId))) {
      return res.status(403).json({ error: 'Accès refusé : cet établissement n’est pas le vôtre.', code: 'foreign_tenant' });
    }
    return next();
  });
  // Cloisonnement du portail parent : un compte « parent » n'atteint que /portal et la lecture des paramètres d'affichage.
  scoped.use((req, res, next) => {
    if (req.user && req.user.role === 'parent') {
      const ok = req.path.startsWith('/portal') || req.path.startsWith('/help')
        || (req.method === 'GET' && (req.path.startsWith('/settings') || req.path.startsWith('/events')
             || req.path.startsWith('/stats/home')));
      if (!ok) return res.status(403).json({ error: 'Accès réservé au portail parent.', code: 'parent_portal_only' });
    }
    next();
  });
  scoped.post('/students', enforceQuota('students'));
  scoped.post('/users', enforceQuota('users'));
  scoped.use('/license', require('./modules/license')); // état de la licence et modules du contrat (consultation)

  scoped.post('/parents', enforceQuota('contacts'));
  scoped.use('/broadcasts', gateRead('notifications'), require('./modules/broadcasts'));
  scoped.use('/portal', require('./modules/portal'));
  scoped.use('/parents', require('./modules/parents'));
  scoped.use('/students', gateRead('students'), logStudentConsultation, require('./modules/students')); // consultation des dossiers tracée
  scoped.use('/classes', gateRead('classes'), require('./modules/classes'));
  scoped.use('/teachers', gateRead('teachers'), require('./modules/teachers'));
  scoped.use('/attendances', gateRead('attendances'), require('./modules/attendances'));
  scoped.use('/grades', gateRead('grades'), require('./modules/grades'));
  scoped.use('/payments', gateRead('payments'), require('./modules/payments'));
  scoped.use('/invoices', gateRead('payments'), require('./modules/invoices'));
  scoped.use('/messages', gateRead('messages'), require('./modules/messages'));
  scoped.use('/documents', gateRead('documents'), require('./modules/documents'));
  scoped.use('/stocks', gateRead('stocks'), require('./modules/stocks'));
  scoped.use('/notifications', gateRead('notifications'), require('./modules/notifications'));
  scoped.use('/hr', gateRead('hr'), require('./modules/hr'));
  scoped.use('/stats', require('./modules/stats'));
  // Tableau de bord multi-profils (additif 2026-12) : /api/stats/home.
  scoped.use('/stats', require('./modules/statsHome'));
  scoped.use('/library', gateRead('library'), require('./modules/library'));
  scoped.use('/canteen', gateRead('canteen'), require('./modules/canteen'));
  scoped.use('/transport', gateRead('transport'), require('./modules/transport'));
  scoped.use('/periods', gateRead('periods'), require('./modules/periods'));
  // Conformité (ordonnance Art. 60 et 71) : consentements et journal des consultations de dossiers de mineurs.
  scoped.use('/consents', gateRead('consents'), require('./modules/consents'));
  scoped.use('/timetable', gateRead('timetable'), require('./modules/timetable'));
  scoped.use('/reports', gateRead('reports'), require('./modules/reports'));
  // Vie scolaire (ordonnance Art. 22, 31, 34) : discipline, calendrier, tickets.
  scoped.use('/discipline', gateRead('discipline'), require('./modules/discipline'));
  scoped.use('/events', gateRead('events'), require('./modules/events'));
  scoped.use('/tickets', gateRead('tickets'), require('./modules/tickets'));
  // Aide & Support : version + coordonnées de support (aucune donnée métier). Ouvert à tous les rôles connectés.
  scoped.use('/help', require('./modules/help'));

  // ---------------------------------------------------------------------------------------------
  // Compléments (migration 040) : fonctionnalités partielles ou non faites du suivi.
  // ---------------------------------------------------------------------------------------------
  // Accès et profils : 19 profils, droits par action, périmètres, validation hiérarchique.
  scoped.use('/access', require('./modules/access'));
  // Paiement en ligne Orange Money / Moov Money (adaptateur configurable ; le webhook signé est public, voir createApp).
  scoped.use('/online-payments', gateRead('payments'), require('./modules/onlinePayments'));
  // Notifications : modèles, file de reprise, fournisseurs, abonnements push.
  scoped.use('/notification-center', gateRead('notifications'), require('./modules/notificationCenter'));
  // Messagerie : pièces jointes, notes vocales, présence, modération, mises à jour incrémentales.
  scoped.use('/messaging', gateRead('messages'), require('./modules/messaging'));
  // RH : paie, congés, recrutement.
  scoped.use('/hr-extras', gateRead('hr'), require('./modules/hrExtras'));
  // Stocks : achats, mouvements, inventaire, équipement durable.
  scoped.use('/stocks-extras', gateRead('stocks'), require('./modules/stocksExtras'));
  // Transport : flotte détaillée (carburant, assurance, maintenance, contrôle technique).
  scoped.use('/fleet', gateRead('transport'), require('./modules/fleet'));
  // Délibérations : conseil de classe, rattrapages, comptes rendus, actions, admissibilité.
  scoped.use('/deliberations', gateRead('grades'), require('./modules/deliberations'));
  // Emploi du temps intelligent : disponibilités, volumes horaires, génération, publication.
  scoped.use('/timetable-planner', gateRead('timetable'), require('./modules/timetablePlanner'));
  // Multi-établissements : groupes, consolidation, personnel partagé, transferts, stocks mutualisés (option du contrat « groups »).
  scoped.use('/groups', gateRead('groups'), require('./modules/schoolGroups'));
  // LMS : cours en ligne, leçons, inscriptions, progression.
  scoped.use('/lms', gateRead('grades'), require('./modules/lms'));
  // Portefeuille scolaire : solde, crédits, débits, remboursements.
  scoped.use('/wallets', gateRead('payments'), require('./modules/wallets'));
  // Cartes d'élève et QR d'authenticité de documents.
  scoped.use('/cards', gateRead('students'), require('./modules/cards'));
  // Import en masse, passage / redoublement, historique des lots.
  scoped.use('/bulk', gateRead('students'), require('./modules/bulk'));
  // Vitrine publique (paramétrage interne) et préinscriptions.
  scoped.use('/public-site', require('./modules/publicSite'));
  // Assistant de configuration guidé (18 étapes).
  scoped.use('/setup', require('./modules/setupWizard'));
  // Intelligence : alertes, analyse comparative, performance enseignants, finance, RH, assistant IA (option du contrat « intelligence »).
  scoped.use('/intelligence', gateRead('intelligence'), require('./modules/intelligence'));
  // Sécurité : MFA, sessions révocables, sauvegardes et contrôle d'intégrité.
  scoped.use('/security', require('./modules/securityCenter'));
  // Préférences : thème et langue.
  scoped.use('/preferences', require('./modules/preferences'));
  const accounts = require('./modules/settings');
  scoped.use('/settings/banner/images', require('./modules/bannerImages'));
  scoped.use('/settings/action-permissions', require('./modules/actionPermissions')); // droits par action (administrateur)
  scoped.use('/settings', accounts.settings);
  scoped.use('/users', accounts.users);
  api.use(scoped);

  api.use(apiNotFound); // toute route /api inconnue répond en JSON 404 (jamais la page HTML)
  return api;
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(securityHeaders);
  app.use(cors);

  // Webhook des opérateurs de paiement : PUBLIC (l'opérateur n'a pas de jeton) et lu en octets bruts, donc monté
  // AVANT l'analyseur JSON global ; l'authenticité est garantie par la signature HMAC de chaque établissement.
  app.use('/api/online-payments/webhook',
    rateLimit({ windowMs: 60 * 1000, max: config.rateLimitApiPerMinute }),
    require('./modules/onlinePayments').webhookRouter);

  app.use(express.json({ limit: '100kb' }));

  app.use('/api', buildApi());

  // Fichiers statiques : interface, puis manifeste PWA et service worker servis à la racine (portée « / »).
  app.use(express.static(FRONTEND_DIR));
  app.use(express.static(PWA_DIR));

  // Repli vers l'application pour les pages (pas pour les fichiers : un .js ou .png manquant doit répondre 404).
  app.get('*', (req, res) => {
    if (path.extname(req.path)) return res.status(404).type('text/plain').send('Fichier introuvable');
    return res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
  });

  app.use(errorHandler);
  return app;
}

if (require.main === module) {
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`SCHOOL MANAGER PRO v${config.version} démarré sur le port ${config.port}`);
  });
  require('./utils/reminders').startScheduler();

  // Garde-fou de démarrage : prévient immédiatement si le schéma est incomplet,
  // au lieu de laisser chaque écran renvoyer « Erreur interne du serveur ».
  (async () => {
    try {
      const r = await db.query("SELECT to_regclass('public.schema_migrations') AS t");
      if (!r.rows[0].t) {
        console.warn('[schéma] table schema_migrations absente : aucune migration appliquée. Lancez « npm run migrate ».');
        return;
      }
      const applied = await db.query('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1');
      const last = applied.rows[0] && applied.rows[0].version;
      const fs = require('fs');
      const dir = path.join(__dirname, '../../database/migrations');
      const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
      const expected = files[files.length - 1];
      if (last !== expected) {
        console.warn(`[schéma] base non à jour : dernière migration appliquée = ${last || 'aucune'}, attendue = ${expected}. Lancez « npm run migrate ».`);
      } else {
        console.log(`[schéma] à jour (${last}).`);
      }
    } catch (e) {
      console.warn('[schéma] vérification impossible :', e.message);
    }
  })();

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.log(`${signal} reçu : arrêt en cours…`);
    server.close(() => db.close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = { createApp };
