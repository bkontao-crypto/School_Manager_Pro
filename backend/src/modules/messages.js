// Messagerie interne : conversations et messages, réservés aux participants de chaque conversation (ordonnance §4.1).
// Règles (décision D3, option A) :
//  - l'administrateur de l'établissement voit toutes les conversations de son établissement et peut y écrire ;
//  - toute lecture par l'administrateur d'une conversation dont il n'est PAS participant est journalisée (N-024, Art. 28 et 60) ;
//  - un utilisateur ne voit que les conversations auxquelles il participe ; une conversation inaccessible est traitée comme inexistante (404) ;
//  - le créateur d'une nouvelle conversation en devient participant gestionnaire ;
//  - les conversations antérieures n'ont pour participants que leurs expéditeurs connus (migration 026).
// Routes : GET/POST /api/messages/conversations · GET/POST /api/messages/messages (?conversation_id= obligatoire en lecture)
//          GET /api/messages/conversations/:id/participants · POST (ajout) · DELETE /:userId (retrait) — gestionnaires seulement

const express = require('express');
const db = require('../utils/db');
const { HttpError, wrap } = require('../utils/http');
const { makeResource } = require('../utils/resource');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const isAdmin = (req) => req.user.role === 'admin';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Clause SQL : l'utilisateur courant participe à la conversation désignée par l'expression donnée.
const participantOf = (conversationExpr, req, ph) => `EXISTS (
  SELECT 1 FROM conversation_participants cp
  WHERE cp.conversation_id = ${conversationExpr} AND cp.tenant_id = ${ph(req.tenantId)} AND cp.user_id = ${ph(req.user.id)})`;

router.use('/conversations', makeResource({
  entity: 'conversation',
  table: 'conversations',
  select: 'id, title, type, created_at',
  orderBy: 'created_at DESC',
  scope: (req, ph) => (isAdmin(req) ? null : participantOf('conversations.id', req, ph)),
  fields: {
    title: { type: 'string', max: 255 },
    type: { type: 'enum', values: ['private', 'group'], default: 'private' }
  },
  // Création et ajout du créateur comme participant gestionnaire, dans une seule transaction.
  create: (req, all) => db.withTransaction(async (client) => {
    const conv = await client.query(
      'INSERT INTO conversations (tenant_id, title, type) VALUES ($1, $2, $3) RETURNING id, title, type, created_at',
      [req.tenantId, all.title || null, all.type || 'private']
    );
    const row = conv.rows[0];
    await client.query(
      'INSERT INTO conversation_participants (tenant_id, conversation_id, user_id, is_manager, added_by) VALUES ($1, $2, $3, TRUE, $3)',
      [req.tenantId, row.id, req.user.id]
    );
    return row;
  }),
  module: 'messages'
}));

// Lecture des messages par l'administrateur hors de ses propres conversations : accès journalisé.
router.use('/messages', wrap(async (req, res, next) => {
  if (req.method === 'GET' && isAdmin(req) && UUID.test(String(req.query.conversation_id || ''))) {
    const p = await db.query(
      'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND tenant_id = $2 AND user_id = $3',
      [req.query.conversation_id, req.tenantId, req.user.id]
    );
    if (!p.rows.length) await audit(req, { action: 'message.admin_read', entity: 'conversation', entityId: req.query.conversation_id });
  }
  return next();
}));

router.use('/messages', makeResource({
  entity: 'message',
  table: 'messages',
  from: 'messages m LEFT JOIN users u ON u.id = m.sender_id',
  tenantCol: 'm.tenant_id',
  select: `m.id, m.conversation_id, m.sender_id, u.full_name AS sender_name, m.content, m.status, m.sent_at,
           (SELECT count(*) FROM message_receipts r WHERE r.message_id = m.id)::int AS recipients_count,
           (SELECT count(*) FROM message_receipts r WHERE r.message_id = m.id AND r.read_at IS NOT NULL)::int AS read_count`,
  orderBy: 'm.sent_at DESC',
  filters: { conversation_id: { type: 'uuid', column: 'm.conversation_id' } },
  requireFilters: ['conversation_id'],
  scope: (req, ph) => (isAdmin(req) ? null : participantOf('m.conversation_id', req, ph)),
  fields: {
    conversation_id: { type: 'uuid', required: true },
    content: { type: 'text', required: true, max: 5000 }
  },
  // Envoi : la conversation doit appartenir à l'établissement et l'expéditeur doit y participer (sauf administrateur).
  create: async (req, all) => {
    const conv = await db.query('SELECT 1 FROM conversations WHERE id = $1 AND tenant_id = $2', [all.conversation_id, req.tenantId]);
    if (!conv.rows.length) throw new HttpError(404, 'Conversation introuvable.');
    if (!isAdmin(req)) {
      const member = await db.query(
        'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND tenant_id = $2 AND user_id = $3',
        [all.conversation_id, req.tenantId, req.user.id]
      );
      if (!member.rows.length) throw new HttpError(404, 'Conversation introuvable.');
    }
    // Message et accusés en attente (un par destinataire présent à l'envoi) : une seule transaction.
    return db.withTransaction(async (client) => {
      const result = await client.query(
        'INSERT INTO messages (tenant_id, conversation_id, sender_id, content) VALUES ($1, $2, $3, $4) RETURNING *',
        [req.tenantId, all.conversation_id, req.user.id, all.content]
      );
      const msg = result.rows[0];
      await client.query(
        `INSERT INTO message_receipts (tenant_id, message_id, user_id)
         SELECT tenant_id, $1, user_id FROM conversation_participants
          WHERE conversation_id = $2 AND tenant_id = $3 AND user_id <> $4`,
        [msg.id, all.conversation_id, req.tenantId, req.user.id]
      );
      return msg;
    });
  },
  module: 'messages'
}));

// ---- Participants d'une conversation (ordonnance §4.1, point 2) ----
const checkUuid = (...names) => (req, res, next) => {
  if (names.every((n) => UUID.test(req.params[n] || ''))) return next();
  return res.status(400).json({ error: 'Identifiant invalide.' });
};

// Accès visible : administrateur (conversation de l'établissement) ou participant. Sinon, la conversation n'existe pas pour l'utilisateur.
async function requireVisible(req, convId) {
  if (isAdmin(req)) {
    const c = await db.query('SELECT 1 FROM conversations WHERE id = $1 AND tenant_id = $2', [convId, req.tenantId]);
    if (!c.rows.length) throw new HttpError(404, 'Conversation introuvable.');
    return { manager: true };
  }
  const m = await db.query(
    'SELECT is_manager FROM conversation_participants WHERE conversation_id = $1 AND tenant_id = $2 AND user_id = $3',
    [convId, req.tenantId, req.user.id]
  );
  if (!m.rows.length) throw new HttpError(404, 'Conversation introuvable.');
  return { manager: m.rows[0].is_manager };
}

const notManager = () => new HttpError(403, 'Seul un gestionnaire de la conversation peut gérer ses participants.');

router.get('/conversations/:id/participants', checkUuid('id'), wrap(async (req, res) => {
  await requireVisible(req, req.params.id);
  const rows = await db.query(
    `SELECT cp.user_id, u.full_name, cp.is_manager, cp.added_at, cp.last_read_at
       FROM conversation_participants cp
       JOIN users u ON u.id = cp.user_id AND u.tenant_id = cp.tenant_id
      WHERE cp.conversation_id = $1 AND cp.tenant_id = $2
      ORDER BY cp.added_at`,
    [req.params.id, req.tenantId]
  );
  res.json({ data: rows.rows });
}));

router.post('/conversations/:id/participants', requireWrite('messages'), checkUuid('id'), wrap(async (req, res) => {
  const { manager } = await requireVisible(req, req.params.id);
  if (!manager) throw notManager();
  const userId = req.body && req.body.user_id;
  if (typeof userId !== 'string' || !UUID.test(userId)) throw new HttpError(400, 'Identifiant d’utilisateur invalide.');
  const u = await db.query('SELECT role FROM users WHERE id = $1 AND tenant_id = $2', [userId, req.tenantId]);
  if (!u.rows.length) throw new HttpError(404, 'Utilisateur introuvable dans cet établissement.');
  // Le portail parent n'accède qu'à /portal (cloisonnement d'index.js) : pas de messagerie pour ce rôle avant la Phase 5.
  if (u.rows[0].role === 'parent') throw new HttpError(400, 'Les comptes parent ne peuvent pas être ajoutés à la messagerie.');
  await db.query(
    `INSERT INTO conversation_participants (tenant_id, conversation_id, user_id, is_manager, added_by)
     VALUES ($1, $2, $3, FALSE, $4) ON CONFLICT (conversation_id, user_id) DO NOTHING`,
    [req.tenantId, req.params.id, userId, req.user.id]
  );
  await audit(req, { action: 'conversation.participant_add', entity: 'conversation', entityId: req.params.id, details: { user_id: userId } });
  res.status(201).json({ data: { conversation_id: req.params.id, user_id: userId } });
}));

router.delete('/conversations/:id/participants/:userId', requireWrite('messages'), checkUuid('id', 'userId'), wrap(async (req, res) => {
  const { manager } = await requireVisible(req, req.params.id);
  if (!manager) throw notManager();
  const del = await db.query(
    'DELETE FROM conversation_participants WHERE conversation_id = $1 AND tenant_id = $2 AND user_id = $3 RETURNING user_id',
    [req.params.id, req.tenantId, req.params.userId]
  );
  if (!del.rows.length) throw new HttpError(404, 'Participant introuvable.');
  await audit(req, { action: 'conversation.participant_remove', entity: 'conversation', entityId: req.params.id, details: { user_id: req.params.userId } });
  res.json({ data: { conversation_id: req.params.id, user_id: req.params.userId } });
}));

// Date de dernière lecture : seul le participant lui-même peut la mettre à jour (l'administrateur, non inscrit, ne lit pas).
router.post('/conversations/:id/read', checkUuid('id'), wrap(async (req, res) => {
  const r = await db.query(
    `UPDATE conversation_participants SET last_read_at = NOW()
      WHERE conversation_id = $1 AND tenant_id = $2 AND user_id = $3
      RETURNING last_read_at`,
    [req.params.id, req.tenantId, req.user.id]
  );
  if (!r.rows.length) throw new HttpError(404, 'Conversation introuvable.');
  // Lecture : marque lus les messages reçus dans la conversation (l'expéditeur n'a pas d'accusé sur ses propres messages).
  const rec = await db.query(
    `UPDATE message_receipts r SET read_at = now(), delivered_at = COALESCE(r.delivered_at, now())
       FROM messages m
      WHERE m.id = r.message_id AND m.tenant_id = r.tenant_id AND m.conversation_id = $1
        AND r.tenant_id = $2 AND r.user_id = $3 AND r.read_at IS NULL
      RETURNING r.message_id`,
    [req.params.id, req.tenantId, req.user.id]
  );
  res.json({ data: { conversation_id: req.params.id, last_read_at: r.rows[0].last_read_at, marked: rec.rows.length } });
}));

// Réception : le destinataire a reçu la conversation (accusé de réception, distinct de la lecture).
router.post('/conversations/:id/receive', checkUuid('id'), wrap(async (req, res) => {
  await requireVisible(req, req.params.id);
  const r = await db.query(
    `UPDATE message_receipts r SET delivered_at = now()
       FROM messages m
      WHERE m.id = r.message_id AND m.tenant_id = r.tenant_id AND m.conversation_id = $1
        AND r.tenant_id = $2 AND r.user_id = $3 AND r.delivered_at IS NULL
      RETURNING r.message_id`,
    [req.params.id, req.tenantId, req.user.id]
  );
  res.json({ data: { conversation_id: req.params.id, delivered: r.rows.length } });
}));

module.exports = router;
