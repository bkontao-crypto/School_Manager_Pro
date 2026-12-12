// Sécurité avancée : MFA (TOTP), sessions révocables, sauvegardes planifiées et contrôle d'intégrité.
//
// MFA : secret TOTP base32 généré côté serveur, vérification à 6 chiffres (fenêtre ±1 pas de 30 s),
// codes de secours à usage unique. Aucune dépendance externe : HMAC-SHA1 implémenté ici.
//
// Routes :
//   POST /api/security/mfa/setup      : générer un secret (non activé)
//   POST /api/security/mfa/enable     : activer avec un code valide (renvoie les codes de secours)
//   POST /api/security/mfa/disable    : désactiver (mot de passe + code)
//   GET  /api/security/sessions       : sessions actives · DELETE /sessions/:id (révoquer)
//   GET  /api/security/backups        : historique · POST /backups (lancer) · GET /backups/:id/verify

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');
const { verify: verifyPassword } = require('../utils/password');

const router = express.Router();

// ------------------------------------------------------------------ TOTP
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0; let value = 0; let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  let bits = 0; let value = 0; const out = [];
  for (const ch of String(str).toUpperCase().replace(/=+$/, '')) {
    const idx = B32.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

function totp(secret, step = Math.floor(Date.now() / 30000)) {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(step / 2 ** 32), 0);
  buf.writeUInt32BE(step % 2 ** 32, 4);
  const h = crypto.createHmac('sha1', key).update(buf).digest();
  const off = h[h.length - 1] & 0x0f;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 1000000).padStart(6, '0');
}

function verifyTotp(secret, code) {
  const step = Math.floor(Date.now() / 30000);
  for (const d of [-1, 0, 1]) if (totp(secret, step + d) === String(code)) return true;
  return false;
}

router.post('/mfa/setup', wrap(async (req, res) => {
  const secret = base32Encode(crypto.randomBytes(20));
  await db.query('UPDATE users SET mfa_secret = $2, mfa_enabled = FALSE WHERE id = $1', [req.user.id, secret]);
  const label = encodeURIComponent(`School Manager Pro:${req.user.name || req.user.id}`);
  res.json({ data: { secret, otpauth_url: `otpauth://totp/${label}?secret=${secret}&issuer=School%20Manager%20Pro` } });
}));

router.post('/mfa/enable', wrap(async (req, res) => {
  const code = String((req.body && req.body.code) || '');
  if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'Code à 6 chiffres attendu.');
  const u = await db.query('SELECT mfa_secret FROM users WHERE id = $1', [req.user.id]);
  if (!u.rows[0] || !u.rows[0].mfa_secret) throw new HttpError(409, 'Aucun secret en attente : lancez d\u2019abord la configuration.');
  if (!verifyTotp(u.rows[0].mfa_secret, code)) throw new HttpError(401, 'Code invalide.');
  const recovery = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex'));
  await db.query('UPDATE users SET mfa_enabled = TRUE, mfa_recovery_codes = $2 WHERE id = $1', [req.user.id, recovery]);
  await audit(req, { action: 'mfa.enable', entity: 'user', entityId: req.user.id });
  res.json({ data: { enabled: true, recovery_codes: recovery } });
}));

router.post('/mfa/disable', wrap(async (req, res) => {
  const password = String((req.body && req.body.password) || '');
  const code = String((req.body && req.body.code) || '');
  const u = await db.query('SELECT password_hash, mfa_secret, mfa_enabled FROM users WHERE id = $1', [req.user.id]);
  if (!u.rows.length) throw new HttpError(404, 'Compte introuvable.');
  if (!(await verifyPassword(password, u.rows[0].password_hash))) throw new HttpError(401, 'Mot de passe incorrect.');
  if (u.rows[0].mfa_enabled && !verifyTotp(u.rows[0].mfa_secret, code)) throw new HttpError(401, 'Code invalide.');
  await db.query('UPDATE users SET mfa_enabled = FALSE, mfa_secret = NULL, mfa_recovery_codes = NULL WHERE id = $1', [req.user.id]);
  await audit(req, { action: 'mfa.disable', entity: 'user', entityId: req.user.id });
  res.json({ data: { enabled: false } });
}));

// ------------------------------------------------------------------ Sessions
router.get('/sessions', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT id, ip, user_agent, created_at, expires_at FROM user_sessions
      WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC`, [req.user.id]);
  res.json({ data: r.rows });
}));

router.delete('/sessions/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('UPDATE user_sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.user.id]);
  if (!r.rows.length) throw new HttpError(404, 'Session introuvable.');
  await audit(req, { action: 'session.revoke', entity: 'user_session', entityId: req.params.id });
  res.json({ data: { id: req.params.id, revoked: true } });
}));

// ------------------------------------------------------------------ Sauvegardes
const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), 'storage', 'backups'));

router.get('/backups', requireRole('admin'), wrap(async (req, res) => {
  const r = await db.query(
    'SELECT id, kind, status, file_name, size_bytes, sha256, started_at, finished_at, error FROM backup_runs ORDER BY started_at DESC LIMIT 50');
  res.json({ data: r.rows });
}));

// Sauvegarde logique : export JSON des tables de l'établissement, empreinte SHA-256, vérifiable ensuite.
router.post('/backups', requireRole('admin'), wrap(async (req, res) => {
  const run = await db.query("INSERT INTO backup_runs (tenant_id, kind) VALUES ($1, 'complet') RETURNING id", [req.tenantId]);
  const id = run.rows[0].id;
  try {
    const tables = ['students', 'classes', 'teachers', 'grades', 'attendances', 'payments', 'documents', 'staff'];
    const dump = {};
    for (const t of tables) {
      const r = await db.query(`SELECT * FROM ${t} WHERE tenant_id = $1`, [req.tenantId]);
      dump[t] = r.rows;
    }
    const body = JSON.stringify({ tenant_id: req.tenantId, generated_at: new Date().toISOString(), tables: dump });
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const fileName = `backup-${req.tenantId}-${Date.now()}.json`;
    fs.writeFileSync(path.join(BACKUP_DIR, fileName), body);
    const sha = crypto.createHash('sha256').update(body).digest('hex');
    await db.query(
      `UPDATE backup_runs SET status = 'reussi', file_name = $2, size_bytes = $3, sha256 = $4, finished_at = now() WHERE id = $1`,
      [id, fileName, Buffer.byteLength(body), sha]);
    await audit(req, { action: 'backup.create', entity: 'backup_run', entityId: id, details: { size: Buffer.byteLength(body) } });
    res.status(201).json({ data: { id, status: 'reussi', file_name: fileName, size_bytes: Buffer.byteLength(body), sha256: sha } });
  } catch (e) {
    await db.query("UPDATE backup_runs SET status = 'echec', error = $2, finished_at = now() WHERE id = $1", [id, String(e.message).slice(0, 500)]);
    throw e;
  }
}));

// Contrôle d'intégrité : recalcule l'empreinte du fichier et la compare à celle enregistrée.
router.get('/backups/:id/verify', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('SELECT file_name, sha256, status FROM backup_runs WHERE id = $1', [req.params.id]);
  if (!r.rows.length) throw new HttpError(404, 'Sauvegarde introuvable.');
  const b = r.rows[0];
  if (b.status !== 'reussi' || !b.file_name) return res.json({ data: { intact: false, reason: 'Sauvegarde non aboutie.' } });
  const full = path.join(BACKUP_DIR, path.basename(b.file_name));
  if (!fs.existsSync(full)) return res.json({ data: { intact: false, reason: 'Fichier absent du stockage.' } });
  const sha = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  res.json({ data: { intact: sha === b.sha256, expected: b.sha256, actual: sha } });
}));

module.exports = router;
module.exports.totp = totp;
module.exports.verifyTotp = verifyTotp;
module.exports.base32Encode = base32Encode;
