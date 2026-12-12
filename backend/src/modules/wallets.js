// Portefeuille scolaire : solde par élève, crédits, débits (cantine, fournitures, sorties), remboursements.
//
// Routes :
//   GET  /api/wallets                     : soldes (filtre student_id)
//   GET  /api/wallets/:studentId          : solde + historique
//   POST /api/wallets/:studentId/credit   : créditer
//   POST /api/wallets/:studentId/debit    : débiter (refusé si solde insuffisant)
//   POST /api/wallets/:studentId/refund   : rembourser

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const write = requireWrite('payments');

async function ensureWallet(client, tenantId, studentId) {
  const s = await client.query('SELECT 1 FROM students WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL', [studentId, tenantId]);
  if (!s.rows.length) throw new HttpError(404, 'Élève introuvable.');
  const w = await client.query(
    `INSERT INTO student_wallets (tenant_id, student_id) VALUES ($1, $2)
     ON CONFLICT (tenant_id, student_id) DO UPDATE SET updated_at = student_wallets.updated_at
     RETURNING id, balance::float8 AS balance, currency`,
    [tenantId, studentId]);
  return w.rows[0];
}

router.get('/', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const r = await db.query(
    `SELECT w.id, w.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
            w.balance::float8 AS balance, w.currency, w.updated_at
       FROM student_wallets w JOIN students s ON s.id = w.student_id AND s.tenant_id = w.tenant_id
      WHERE w.tenant_id = $1 ORDER BY s.last_name LIMIT $2 OFFSET $3`, [req.tenantId, limit, offset]);
  res.json({ data: r.rows });
}));

router.get('/:studentId', wrap(async (req, res) => {
  if (!isUuid(req.params.studentId)) throw new HttpError(400, 'Identifiant invalide.');
  const w = await db.query(
    `SELECT w.id, w.student_id, w.balance::float8 AS balance, w.currency, w.updated_at
       FROM student_wallets w WHERE w.student_id = $1 AND w.tenant_id = $2`, [req.params.studentId, req.tenantId]);
  if (!w.rows.length) return res.json({ data: { student_id: req.params.studentId, balance: 0, currency: 'XOF', transactions: [] } });
  const t = await db.query(
    `SELECT id, kind, amount::float8 AS amount, label, created_at FROM wallet_transactions
      WHERE wallet_id = $1 AND tenant_id = $2 ORDER BY created_at DESC LIMIT 200`, [w.rows[0].id, req.tenantId]);
  res.json({ data: { ...w.rows[0], transactions: t.rows } });
}));

async function move(req, res, kind) {
  if (!isUuid(req.params.studentId)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    amount: { type: 'number', required: true, exclusiveMin: 0, max: 10000000 },
    label: { type: 'string', max: 200, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const out = await db.withTransaction(async (client) => {
    const w = await ensureWallet(client, req.tenantId, req.params.studentId);
    const delta = kind === 'debit' ? -values.amount : values.amount;
    const next = Math.round((Number(w.balance) + delta) * 100) / 100;
    if (next < 0) throw new HttpError(409, 'Solde insuffisant pour ce débit.');
    await client.query('UPDATE student_wallets SET balance = $2, updated_at = now() WHERE id = $1 AND tenant_id = $3',
      [w.id, next, req.tenantId]);
    const t = await client.query(
      `INSERT INTO wallet_transactions (tenant_id, wallet_id, kind, amount, label, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, kind, amount::float8 AS amount, created_at`,
      [req.tenantId, w.id, kind, values.amount, values.label || null, req.user.id]);
    return { ...t.rows[0], balance: next };
  });
  await audit(req, { action: `wallet.${kind}`, entity: 'student_wallet', entityId: out.id, details: { amount: values.amount } });
  res.status(201).json({ data: out });
}

router.post('/:studentId/credit', write, (req, res, next) => move(req, res, 'credit').catch(next));
router.post('/:studentId/debit', write, (req, res, next) => move(req, res, 'debit').catch(next));
router.post('/:studentId/refund', write, (req, res, next) => move(req, res, 'remboursement').catch(next));

module.exports = router;
