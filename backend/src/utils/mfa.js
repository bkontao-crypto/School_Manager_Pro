// MFA (TOTP) : fonctions pures et vérification à la connexion. Sans dépendance externe (HMAC-SHA1 de node:crypto).
// Les secrets sont stockés chiffrés (utils/secretBox.js) ; les codes de secours le sont sous forme d'empreinte SHA-256.

const crypto = require('node:crypto');
const db = require('./db');
const { decrypt } = require('./secretBox');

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

const hashRecovery = (code) => crypto.createHash('sha256').update(String(code).trim().toLowerCase()).digest('hex');
const isHash = (v) => /^[0-9a-f]{64}$/.test(v);

// Vérifie un code MFA à la connexion : code TOTP à 6 chiffres, ou code de secours à usage unique (consommé).
// `user` doit porter id, mfa_secret, mfa_recovery_codes. Les anciens codes de secours en clair restent acceptés.
async function verifyLoginCode(user, code) {
  const value = String(code || '').trim();
  if (!value) return false;
  if (/^\d{6}$/.test(value)) return verifyTotp(decrypt(user.mfa_secret) || '', value);
  const stored = user.mfa_recovery_codes || [];
  const wanted = hashRecovery(value);
  const hit = stored.find((c) => (isHash(c) ? c === wanted : String(c).toLowerCase() === value.toLowerCase()));
  if (!hit) return false;
  const r = await db.query('UPDATE users SET mfa_recovery_codes = array_remove(mfa_recovery_codes, $2) WHERE id = $1 AND $2 = ANY(mfa_recovery_codes) RETURNING id', [user.id, hit]);
  return r.rows.length === 1;
}

module.exports = { base32Encode, base32Decode, totp, verifyTotp, hashRecovery, verifyLoginCode };
