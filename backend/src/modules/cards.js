// Cartes scolaires et QR codes d'authenticité (ordonnance Art. 13, 21, 41).
//
// Deux usages distincts :
//  1. Carte d'élève : numéro + jeton QR opaque, vérifiable publiquement (nom, classe, validité) sans
//     révéler d'autre donnée. Un jeton révoqué (carte perdue) ne renvoie plus rien.
//  2. Authenticité d'un document (reçu, bulletin, attestation) : on émet un jeton lié à une référence ;
//     la vérification publique confirme l'existence et l'état, jamais le contenu.
//
// Routes :
//   GET/POST /api/cards                       : cartes · POST /:id/revoke
//   GET      /api/cards/verify/:token         : vérification publique d'une carte (sans authentification)
//   POST     /api/cards/documents             : émettre un jeton d'authenticité de document
//   GET      /api/cards/documents/verify/:token : vérification publique d'un document
//   GET      /api/cards/documents             : jetons émis (interne)

const crypto = require('node:crypto');
const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const write = requireWrite('students');
const token = () => crypto.randomBytes(24).toString('base64url');

// ------------------------------------------------------------------ Cartes d'élève
router.get('/', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'c.tenant_id = $1';
  if (req.query.student_id && isUuid(req.query.student_id)) { params.push(req.query.student_id); where += ` AND c.student_id = $${params.length}`; }
  const r = await db.query(
    `SELECT c.id, c.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
            cl.name AS class_name, c.card_number, c.school_year, c.issued_on, c.expires_on, c.status
       FROM student_cards c
       JOIN students s ON s.id = c.student_id AND s.tenant_id = c.tenant_id
       LEFT JOIN classes cl ON cl.id = s.class_id AND cl.tenant_id = s.tenant_id
      WHERE ${where} ORDER BY c.issued_on DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  res.json({ data: r.rows });
}));

router.post('/', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    student_id: { type: 'uuid', required: true },
    school_year: { type: 'string', max: 20, nullable: true },
    expires_on: { type: 'date', nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const s = await db.query('SELECT matricule FROM students WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL', [values.student_id, req.tenantId]);
  if (!s.rows.length) throw new HttpError(422, 'Élève introuvable.');
  const cardNumber = `C-${s.rows[0].matricule}-${Date.now().toString(36).toUpperCase()}`;
  const qr = token();
  const r = await db.query(
    `INSERT INTO student_cards (tenant_id, student_id, card_number, qr_token, school_year, expires_on)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, student_id, card_number, qr_token, issued_on, expires_on, status`,
    [req.tenantId, values.student_id, cardNumber, qr, values.school_year || null, values.expires_on || null]);
  await audit(req, { action: 'student_card.issue', entity: 'student_card', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.post('/:id/revoke', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const status = req.body && req.body.status === 'remplacee' ? 'remplacee' : 'perdue';
  const r = await db.query('UPDATE student_cards SET status = $3 WHERE id = $1 AND tenant_id = $2 RETURNING id, status',
    [req.params.id, req.tenantId, status]);
  if (!r.rows.length) throw new HttpError(404, 'Carte introuvable.');
  await audit(req, { action: 'student_card.revoke', entity: 'student_card', entityId: req.params.id, details: { status } });
  res.json({ data: r.rows[0] });
}));

// Vérification publique : ne renvoie que ce qui figure sur la carte.
router.get('/verify/:token', wrap(async (req, res) => {
  const t = String(req.params.token || '');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(t)) throw new HttpError(400, 'Jeton invalide.');
  const r = await db.query(
    `SELECT c.card_number, c.status, c.issued_on, c.expires_on, c.school_year,
            s.first_name, s.last_name, cl.name AS class_name, t.name AS school_name
       FROM student_cards c
       JOIN students s ON s.id = c.student_id AND s.tenant_id = c.tenant_id
       JOIN tenants t ON t.id = c.tenant_id
       LEFT JOIN classes cl ON cl.id = s.class_id AND cl.tenant_id = s.tenant_id
      WHERE c.qr_token = $1`, [t]);
  if (!r.rows.length) return res.status(404).json({ data: { valid: false, reason: 'Carte inconnue.' } });
  const c = r.rows[0];
  const expired = c.expires_on && new Date(c.expires_on) < new Date();
  const valid = c.status === 'active' && !expired;
  res.json({
    data: {
      valid,
      reason: valid ? null : (c.status !== 'active' ? `Carte ${c.status}.` : 'Carte expirée.'),
      card_number: c.card_number,
      student: `${c.first_name} ${c.last_name}`,
      class_name: c.class_name,
      school: c.school_name,
      school_year: c.school_year,
      issued_on: c.issued_on,
      expires_on: c.expires_on
    }
  });
}));

// ------------------------------------------------------------------ Authenticité de documents
router.get('/documents', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const r = await db.query(
    `SELECT id, document_type, document_ref, token, issued_at, revoked_at FROM document_verifications
      WHERE tenant_id = $1 ORDER BY issued_at DESC LIMIT $2 OFFSET $3`, [req.tenantId, limit, offset]);
  res.json({ data: r.rows });
}));

router.post('/documents', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    document_type: { type: 'enum', required: true, values: ['recu', 'bulletin', 'attestation', 'certificat', 'autre'] },
    document_ref: { type: 'string', required: true, max: 120 },
    payload: { type: 'text', max: 4000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  let payload = null;
  if (values.payload) { try { payload = JSON.parse(values.payload); } catch (e) { throw new HttpError(400, '« payload » doit être un JSON valide.'); } }
  const t = token();
  const r = await db.query(
    `INSERT INTO document_verifications (tenant_id, document_type, document_ref, token, payload, issued_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, document_type, document_ref, token, issued_at`,
    [req.tenantId, values.document_type, values.document_ref, t, payload, req.user.id]);
  await audit(req, { action: 'document_verification.issue', entity: 'document_verification', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.get('/documents/verify/:token', wrap(async (req, res) => {
  const t = String(req.params.token || '');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(t)) throw new HttpError(400, 'Jeton invalide.');
  const r = await db.query(
    `SELECT v.document_type, v.document_ref, v.issued_at, v.revoked_at, t.name AS school_name
       FROM document_verifications v JOIN tenants t ON t.id = v.tenant_id WHERE v.token = $1`, [t]);
  if (!r.rows.length) return res.status(404).json({ data: { valid: false, reason: 'Document inconnu.' } });
  const v = r.rows[0];
  res.json({
    data: {
      valid: !v.revoked_at,
      reason: v.revoked_at ? 'Document révoqué.' : null,
      document_type: v.document_type,
      document_ref: v.document_ref,
      school: v.school_name,
      issued_at: v.issued_at
    }
  });
}));

module.exports = router;

// Vérification publique montée hors authentification : /api/verify/card/:token et /api/verify/document/:token.
const publicVerify = express.Router();
publicVerify.get('/card/:token', (req, res, next) => {
  req.url = `/verify/${req.params.token}`;
  router.handle(req, res, next);
});
publicVerify.get('/document/:token', (req, res, next) => {
  req.url = `/documents/verify/${req.params.token}`;
  router.handle(req, res, next);
});
module.exports.publicVerify = publicVerify;
