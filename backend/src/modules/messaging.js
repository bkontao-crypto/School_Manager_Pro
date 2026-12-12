// Messagerie — compléments : pièces jointes contrôlées, notes vocales, présence / « en train d'écrire »,
// signalement et modération, et interrogation « temps réel » par sondage incrémental.
//
// Le fil de messages et les accusés délivré/lu existent déjà (modules/messages.js, migration 031).
// Ce module ajoute ce qui manquait, sans modifier les routes existantes.
//
// Routes :
//   POST   /api/messaging/messages/:id/attachments   : joindre un fichier (multipart « file »)
//   GET    /api/messaging/attachments/:id            : télécharger une pièce jointe
//   POST   /api/messaging/messages/:id/voice         : note vocale (multipart « file », audio)
//   POST   /api/messaging/presence                   : déclarer en_ligne / absent / ecrit
//   GET    /api/messaging/presence?conversation_id=  : qui est en ligne / écrit
//   GET    /api/messaging/updates?conversation_id=&since= : nouveaux messages depuis un instant
//   POST   /api/messaging/messages/:id/report        : signaler un message
//   GET    /api/messaging/reports                    : file de modération (admin)
//   POST   /api/messaging/reports/:id/handle         : traiter un signalement (admin)

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');

const router = express.Router();

const MAX_MB = Number(process.env.MESSAGE_ATTACHMENT_MAX_MB) || 10;
const STORAGE_DIR = path.resolve(process.env.MESSAGES_DIR || path.join(process.cwd(), 'storage', 'messages'));
const STORAGE_NAME = /^[a-f0-9]{48}\.(bin|mp3|ogg|wav|m4a|webm)$/;

const TYPES = {
  'application/pdf': { ext: ['.pdf'], magic: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  'image/png': { ext: ['.png'], magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/jpeg': { ext: ['.jpg', '.jpeg'], magic: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'audio/mpeg': { ext: ['.mp3'], magic: (b) => b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  'audio/ogg': { ext: ['.ogg'], magic: (b) => b.subarray(0, 4).toString('latin1') === 'OggS' },
  'audio/wav': { ext: ['.wav'], magic: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' },
  'audio/webm': { ext: ['.webm'], magic: (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) }
};

function detectType(buf, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  for (const [mime, spec] of Object.entries(TYPES)) {
    if (spec.ext.includes(ext) && spec.magic(buf)) return mime;
  }
  return null;
}

const safeOriginalName = (name) => path.basename(String(name || 'fichier')).replace(/[\u0000-\u001f\u007f"\\/]/g, '_').slice(0, 255) || 'fichier';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 } });
const uploadOne = (req, res, next) => upload.single('file')(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, `Fichier trop volumineux (maximum ${MAX_MB} Mo).`));
  return next(new HttpError(400, 'Téléversement invalide.'));
});

// L'utilisateur doit participer à la conversation du message (l'administrateur voit tout).
async function assertMessageAccess(req, messageId) {
  const r = await db.query(
    `SELECT m.id, m.conversation_id FROM messages m WHERE m.id = $1 AND m.tenant_id = $2`, [messageId, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Message introuvable.');
  if (req.user.role === 'admin') return r.rows[0];
  const p = await db.query(
    'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND tenant_id = $2 AND user_id = $3',
    [r.rows[0].conversation_id, req.tenantId, req.user.id]);
  if (!p.rows.length) throw new HttpError(404, 'Message introuvable.');
  return r.rows[0];
}

async function storeAttachment(req, messageId, kind) {
  if (!req.file) throw new HttpError(400, 'Aucun fichier reçu (champ « file »).');
  const mime = detectType(req.file.buffer, req.file.originalname);
  if (!mime) throw new HttpError(415, 'Type de fichier non autorisé (PDF, PNG, JPEG, MP3, OGG, WAV, WEBM).');
  if (kind === 'vocal' && !mime.startsWith('audio/')) throw new HttpError(415, 'Une note vocale doit être un fichier audio.');
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  const ext = path.extname(req.file.originalname || '').toLowerCase() || '.bin';
  const storageName = `${crypto.randomBytes(24).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(STORAGE_DIR, storageName), req.file.buffer);
  const sha = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
  const r = await db.query(
    `INSERT INTO message_attachments (tenant_id, message_id, kind, original_name, mime_type, size_bytes, storage_name, duration_seconds, sha256)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, kind, original_name, mime_type, size_bytes, duration_seconds, created_at`,
    [req.tenantId, messageId, kind, safeOriginalName(req.file.originalname), mime, req.file.size, storageName,
      kind === 'vocal' ? Number(req.body && req.body.duration_seconds) || null : null, sha]
  );
  await audit(req, { action: `message.${kind}.upload`, entity: 'message_attachment', entityId: r.rows[0].id, details: { message_id: messageId } });
  return r.rows[0];
}

router.post('/messages/:id/attachments', uploadOne, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertMessageAccess(req, req.params.id);
  const row = await storeAttachment(req, req.params.id, 'fichier');
  res.status(201).json({ data: row });
}));

router.post('/messages/:id/voice', uploadOne, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertMessageAccess(req, req.params.id);
  const row = await storeAttachment(req, req.params.id, 'vocal');
  res.status(201).json({ data: row });
}));

router.get('/attachments/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query(
    `SELECT a.storage_name, a.original_name, a.mime_type, a.message_id FROM message_attachments a
      WHERE a.id = $1 AND a.tenant_id = $2`, [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Pièce jointe introuvable.');
  await assertMessageAccess(req, r.rows[0].message_id);
  const name = r.rows[0].storage_name;
  if (!STORAGE_NAME.test(name)) throw new HttpError(500, 'Stockage invalide.');
  const full = path.join(STORAGE_DIR, name);
  if (!fs.existsSync(full)) throw new HttpError(404, 'Fichier introuvable sur le disque.');
  res.setHeader('Content-Type', r.rows[0].mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(r.rows[0].original_name || 'fichier')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(full).pipe(res);
}));

// La colonne « conversation_id » appartient à la clé primaire de message_presence : elle n'accepte pas NULL.
// La présence globale (hors conversation) est stockée sous l'UUID nul et relue comme null.
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

router.post('/presence', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    state: { type: 'enum', required: true, values: ['en_ligne', 'absent', 'ecrit'] },
    conversation_id: { type: 'uuid', nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  await db.query(
    `INSERT INTO message_presence (tenant_id, user_id, conversation_id, state, last_seen_at)
     VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (tenant_id, user_id, conversation_id) DO UPDATE SET state = EXCLUDED.state, last_seen_at = now()`,
    [req.tenantId, req.user.id, values.conversation_id || NIL_UUID, values.state]
  );
  res.json({ data: { state: values.state } });
}));

router.get('/presence', wrap(async (req, res) => {
  const params = [req.tenantId];
  let where = 'p.tenant_id = $1 AND p.last_seen_at > now() - interval \'5 minutes\'';
  if (req.query.conversation_id && isUuid(req.query.conversation_id)) {
    params.push(req.query.conversation_id); where += ` AND p.conversation_id = $${params.length}`;
  }
  const r = await db.query(
    `SELECT p.user_id, u.full_name, NULLIF(p.conversation_id, '00000000-0000-0000-0000-000000000000') AS conversation_id,
            p.state, p.last_seen_at FROM message_presence p
       JOIN users u ON u.id = p.user_id AND u.tenant_id = p.tenant_id
      WHERE ${where} ORDER BY p.last_seen_at DESC LIMIT 200`, params);
  res.json({ data: r.rows });
}));

// Sondage incrémental : messages créés après « since » (ISO 8601). Remplace un WebSocket sans en ajouter la charge.
router.get('/updates', wrap(async (req, res) => {
  const conversationId = req.query.conversation_id;
  if (!isUuid(conversationId)) throw new HttpError(400, '« conversation_id » obligatoire.');
  const since = req.query.since && !Number.isNaN(Date.parse(req.query.since)) ? new Date(req.query.since) : new Date(Date.now() - 60000);
  if (req.user.role !== 'admin') {
    const p = await db.query('SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND tenant_id = $2 AND user_id = $3',
      [conversationId, req.tenantId, req.user.id]);
    if (!p.rows.length) throw new HttpError(404, 'Conversation introuvable.');
  }
  const r = await db.query(
    `SELECT m.id, m.sender_id, u.full_name AS sender_name, m.content, m.sent_at,
            (SELECT count(*)::int FROM message_attachments a WHERE a.message_id = m.id AND a.tenant_id = m.tenant_id) AS attachments
       FROM messages m LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.tenant_id = $1 AND m.conversation_id = $2 AND m.sent_at > $3
      ORDER BY m.sent_at ASC LIMIT 200`,
    [req.tenantId, conversationId, since]
  );
  res.json({ data: r.rows, meta: { server_time: new Date().toISOString() } });
}));

router.post('/messages/:id/report', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertMessageAccess(req, req.params.id);
  const { values, errors } = validate(req.body, { reason: { type: 'text', required: true, max: 300 } });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO message_reports (tenant_id, message_id, reported_by, reason) VALUES ($1, $2, $3, $4)
     RETURNING id, status, created_at`,
    [req.tenantId, req.params.id, req.user.id, values.reason]
  );
  await audit(req, { action: 'message.report', entity: 'message_report', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.get('/reports', requireRole('admin'), wrap(async (req, res) => {
  const r = await db.query(
    `SELECT r.id, r.message_id, r.reason, r.status, r.created_at, r.handled_at,
            u.full_name AS reported_by_name, m.content AS message_content, m.sender_id
       FROM message_reports r
       LEFT JOIN users u ON u.id = r.reported_by AND u.tenant_id = r.tenant_id
       LEFT JOIN messages m ON m.id = r.message_id AND m.tenant_id = r.tenant_id
      WHERE r.tenant_id = $1 ORDER BY r.created_at DESC LIMIT 200`, [req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/reports/:id/handle', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const status = req.body && req.body.status;
  if (!['traite', 'rejete'].includes(status)) throw new HttpError(400, 'Statut invalide : traite ou rejete.');
  const r = await db.query(
    `UPDATE message_reports SET status = $3, handled_by = $4, handled_at = now()
      WHERE id = $1 AND tenant_id = $2 AND status = 'ouvert' RETURNING id, status`,
    [req.params.id, req.tenantId, status, req.user.id]
  );
  if (!r.rows.length) throw new HttpError(404, 'Signalement introuvable ou déjà traité.');
  await audit(req, { action: 'message.report.handle', entity: 'message_report', entityId: req.params.id, details: { status } });
  res.json({ data: r.rows[0] });
}));

module.exports = router;
