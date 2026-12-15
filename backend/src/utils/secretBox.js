// Chiffrement des secrets stockés en base (clés d'opérateurs de paiement, secrets MFA) : AES-256-GCM, sans dépendance.
//
// Format : « enc:v1: » + base64url( IV 12 octets | étiquette 16 octets | texte chiffré ).
// Clé : variable DATA_ENCRYPTION_KEY (toute chaîne ; dérivée par SHA-256) ou, à défaut, dérivée de JWT_SECRET.
// En production, définir DATA_ENCRYPTION_KEY : changer la clé rend les secrets déjà chiffrés illisibles.
//
// Compatibilité (Art. 68) : une valeur SANS le préfixe « enc:v1: » est une ancienne valeur en clair ; elle est lue telle quelle
// et sera chiffrée à sa prochaine écriture. Aucune donnée existante n'est modifiée par ce module.

const crypto = require('node:crypto');
const config = require('../config');

const PREFIX = 'enc:v1:';

function key() {
  const material = process.env.DATA_ENCRYPTION_KEY || `smp-secrets|${config.jwtSecret}`;
  return crypto.createHash('sha256').update(String(material)).digest();
}

const isEncrypted = (v) => typeof v === 'string' && v.startsWith(PREFIX);

function encrypt(plain) {
  if (plain === null || plain === undefined || plain === '') return plain;
  if (isEncrypted(plain)) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

// Retourne le texte en clair ; une valeur non chiffrée (ancienne donnée) est rendue telle quelle.
// Une valeur chiffrée illisible (mauvaise clé, donnée altérée) renvoie une chaîne vide : jamais le texte chiffré.
function decrypt(stored) {
  if (!isEncrypted(stored)) return stored;
  try {
    const raw = Buffer.from(stored.slice(PREFIX.length), 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  } catch (e) {
    return '';
  }
}

module.exports = { encrypt, decrypt, isEncrypted };
