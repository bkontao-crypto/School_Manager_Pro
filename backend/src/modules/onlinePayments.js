// Paiement en ligne Orange Money / Moov Money — intégration réelle, activable par identifiants.
//
// Principe : le module ne dépend d'aucun SDK. Chaque opérateur est un ADAPTATEUR décrit par
//   - une URL de création de paiement (POST JSON) ;
//   - une signature HMAC-SHA256 des notifications entrantes (en-tête X-Signature) ;
//   - un mode « simulation » (PAYMENTS_SIMULATE=true) qui n'appelle rien et confirme localement,
//     pour tester de bout en bout sans compte marchand.
//
// Configuration par établissement (table payment_provider_config) ou, à défaut, par l'environnement :
//   ORANGE_MONEY_MERCHANT_ID / ORANGE_MONEY_API_KEY / ORANGE_MONEY_WEBHOOK_SECRET / ORANGE_MONEY_BASE_URL
//   MOOV_MONEY_MERCHANT_ID  / MOOV_MONEY_API_KEY  / MOOV_MONEY_WEBHOOK_SECRET  / MOOV_MONEY_BASE_URL
//
// Routes :
//   GET  /api/online-payments/providers        : état des opérateurs pour l'établissement
//   PUT  /api/online-payments/config           : enregistrer les identifiants (admin)
//   POST /api/online-payments/intents          : créer une intention (montant, payeur, élève)
//   GET  /api/online-payments/intents          : lister les intentions
//   GET  /api/online-payments/intents/:id      : détail
//   POST /api/online-payments/intents/:id/simulate : confirmer en mode simulation (admin)
//   POST /api/online-payments/webhook/:provider : notification opérateur (public, signée)
//   POST /api/online-payments/reconcile        : rapprocher les intentions en attente (admin)

const express = require('express');
const crypto = require('node:crypto');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');

const router = express.Router();

const PROVIDERS = {
  orange_money: { name: 'Orange Money', envPrefix: 'ORANGE_MONEY' },
  moov_money: { name: 'Moov Money', envPrefix: 'MOOV_MONEY' }
};

const simulate = () => String(process.env.PAYMENTS_SIMULATE || '').toLowerCase() === 'true';

// Identifiants effectifs : la ligne de l'établissement prime sur l'environnement.
async function providerConfig(tenantId, provider) {
  const p = PROVIDERS[provider];
  if (!p) throw new HttpError(400, 'Opérateur inconnu.');
  const row = (await db.query(
    'SELECT merchant_id, api_key, api_secret, webhook_secret, base_url, enabled FROM payment_provider_config WHERE tenant_id = $1 AND provider = $2',
    [tenantId, provider]
  )).rows[0] || {};
  const e = process.env;
  const cfg = {
    merchantId: row.merchant_id || e[`${p.envPrefix}_MERCHANT_ID`] || '',
    apiKey: row.api_key || e[`${p.envPrefix}_API_KEY`] || '',
    apiSecret: row.api_secret || e[`${p.envPrefix}_API_SECRET`] || '',
    webhookSecret: row.webhook_secret || e[`${p.envPrefix}_WEBHOOK_SECRET`] || '',
    baseUrl: (row.base_url || e[`${p.envPrefix}_BASE_URL`] || '').replace(/\/+$/, ''),
    enabled: row.enabled === true
  };
  cfg.configured = !!(cfg.merchantId && cfg.apiKey);
  cfg.available = simulate() || (cfg.enabled && cfg.configured);
  return cfg;
}

function sign(secret, raw) {
  return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''), 'utf8');
  const y = Buffer.from(String(b || ''), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function nextReference(client, tenantId) {
  const r = await client.query(
    `INSERT INTO tenant_counters (tenant_id, name, value) VALUES ($1, 'payment_intent', 1)
     ON CONFLICT (tenant_id, name) DO UPDATE SET value = tenant_counters.value + 1 RETURNING value`,
    [tenantId]
  );
  return `PAY-${String(Number(r.rows[0].value)).padStart(6, '0')}`;
}

// Appel de l'opérateur : création d'une demande de paiement. En simulation, rien n'est appelé.
async function requestPayment(cfg, { reference, amount, phone, currency }) {
  if (simulate()) return { providerTxnId: `SIM-${reference}`, payUrl: null, simulated: true };
  if (!cfg.baseUrl) throw new HttpError(503, 'URL de l\u2019opérateur non configurée.');
  const res = await fetch(`${cfg.baseUrl}/payments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
      'X-Merchant-Id': cfg.merchantId
    },
    body: JSON.stringify({ reference, amount, currency, msisdn: phone }),
    signal: AbortSignal.timeout(20000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, data.message || `Opérateur : erreur ${res.status}`);
  return { providerTxnId: data.transaction_id || data.id || null, payUrl: data.payment_url || null, simulated: false };
}

router.get('/providers', wrap(async (req, res) => {
  const out = [];
  for (const code of Object.keys(PROVIDERS)) {
    const cfg = await providerConfig(req.tenantId, code);
    out.push({
      code, name: PROVIDERS[code].name, available: cfg.available, configured: cfg.configured,
      enabled: cfg.enabled, simulated: simulate(),
      reason: cfg.available ? null : (simulate() ? null : 'Identifiants marchands non configurés ou opérateur désactivé.')
    });
  }
  res.json({ data: out });
}));

router.put('/config', requireRole('admin'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    provider: { type: 'enum', required: true, values: Object.keys(PROVIDERS) },
    merchant_id: { type: 'string', max: 120, nullable: true },
    api_key: { type: 'string', max: 300, nullable: true },
    api_secret: { type: 'string', max: 300, nullable: true },
    webhook_secret: { type: 'string', max: 300, nullable: true },
    base_url: { type: 'url', nullable: true },
    enabled: { type: 'boolean' }
  });
  if (errors.length) return invalid(res, errors);
  await db.query(
    `INSERT INTO payment_provider_config (tenant_id, provider, merchant_id, api_key, api_secret, webhook_secret, base_url, enabled, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
     ON CONFLICT (tenant_id) DO UPDATE SET provider = EXCLUDED.provider, merchant_id = EXCLUDED.merchant_id,
       api_key = EXCLUDED.api_key, api_secret = EXCLUDED.api_secret, webhook_secret = EXCLUDED.webhook_secret,
       base_url = EXCLUDED.base_url, enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [req.tenantId, values.provider, values.merchant_id || null, values.api_key || null, values.api_secret || null,
      values.webhook_secret || null, values.base_url || null, values.enabled === true, req.user.id]
  );
  await audit(req, { action: 'online_payment.config', entity: 'payment_provider_config', details: { provider: values.provider, enabled: values.enabled === true } });
  res.json({ data: { provider: values.provider, enabled: values.enabled === true } });
}));

router.post('/intents', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    provider: { type: 'enum', required: true, values: Object.keys(PROVIDERS) },
    amount: { type: 'number', required: true, exclusiveMin: 0, max: 100000000 },
    payer_phone: { type: 'string', required: true, max: 32 },
    student_id: { type: 'uuid', nullable: true },
    purpose: { type: 'string', max: 30, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const cfg = await providerConfig(req.tenantId, values.provider);
  if (!cfg.available) throw new HttpError(503, 'Cet opérateur n\u2019est pas disponible pour votre établissement.', { code: 'online_payment_unavailable' });
  if (values.student_id) {
    const s = await db.query('SELECT 1 FROM students WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL', [values.student_id, req.tenantId]);
    if (!s.rows.length) throw new HttpError(422, 'Élève introuvable dans cet établissement.');
  }
  const created = await db.withTransaction(async (client) => {
    const reference = await nextReference(client, req.tenantId);
    const r = await client.query(
      `INSERT INTO payment_intents (tenant_id, reference, provider, amount, payer_phone, student_id, purpose, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, reference, status, amount`,
      [req.tenantId, reference, values.provider, values.amount, values.payer_phone, values.student_id || null, values.purpose || 'scolarite', req.user.id]
    );
    return r.rows[0];
  });
  let call;
  try {
    call = await requestPayment(cfg, { reference: created.reference, amount: values.amount, phone: values.payer_phone, currency: 'XOF' });
  } catch (e) {
    await db.query('UPDATE payment_intents SET status = $2, failure_reason = $3 WHERE id = $1 AND tenant_id = $4',
      [created.id, 'echoue', String(e.message).slice(0, 300), req.tenantId]);
    throw e;
  }
  await db.query('UPDATE payment_intents SET provider_txn_id = $2 WHERE id = $1 AND tenant_id = $3',
    [created.id, call.providerTxnId, req.tenantId]);
  await audit(req, { action: 'online_payment.intent.create', entity: 'payment_intent', entityId: created.id, details: { provider: values.provider, amount: values.amount } });
  res.status(201).json({ data: { ...created, provider_txn_id: call.providerTxnId, pay_url: call.payUrl, simulated: call.simulated } });
}));

router.get('/intents', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'i.tenant_id = $1';
  if (['en_attente', 'paye', 'echoue', 'annule', 'rembourse'].includes(req.query.status)) {
    params.push(req.query.status); where += ` AND i.status = $${params.length}`;
  }
  const r = await db.query(
    `SELECT i.id, i.reference, i.provider, i.amount::float8 AS amount, i.currency, i.payer_phone, i.status,
            i.provider_txn_id, i.failure_reason, i.created_at, i.confirmed_at,
            s.first_name || ' ' || s.last_name AS student_name
       FROM payment_intents i LEFT JOIN students s ON s.id = i.student_id AND s.tenant_id = i.tenant_id
      WHERE ${where} ORDER BY i.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  res.json({ data: r.rows });
}));

router.get('/intents/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('SELECT * FROM payment_intents WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Intention introuvable.');
  res.json({ data: r.rows[0] });
}));

// Confirmation d'une intention : crée le paiement correspondant (une seule fois) et solde l'intention.
async function confirmIntent(tenantId, intentId, providerTxnId) {
  return db.withTransaction(async (client) => {
    const cur = await client.query('SELECT * FROM payment_intents WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [intentId, tenantId]);
    const intent = cur.rows[0];
    if (!intent) throw new HttpError(404, 'Intention introuvable.');
    if (intent.status === 'paye') return { already: true, intent };
    const receipt = `OM-${intent.reference}`;
    const pay = await client.query(
      `INSERT INTO payments (tenant_id, student_id, amount, fee_type, method, receipt_number, status, paid_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'paye', now()) RETURNING id`,
      [tenantId, intent.student_id, intent.amount, intent.purpose, intent.provider, receipt]
    );
    await client.query(
      `UPDATE payment_intents SET status = 'paye', payment_id = $2, provider_txn_id = COALESCE($3, provider_txn_id),
              confirmed_at = now(), updated_at = now() WHERE id = $1 AND tenant_id = $4`,
      [intentId, pay.rows[0].id, providerTxnId || null, tenantId]
    );
    return { already: false, paymentId: pay.rows[0].id, intent };
  });
}

router.post('/intents/:id/simulate', requireRole('admin'), wrap(async (req, res) => {
  if (!simulate()) throw new HttpError(400, 'La simulation est désactivée (PAYMENTS_SIMULATE).');
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await confirmIntent(req.tenantId, req.params.id, `SIM-${Date.now()}`);
  await audit(req, { action: 'online_payment.intent.simulate', entity: 'payment_intent', entityId: req.params.id });
  res.json({ data: { status: 'paye', already: r.already, payment_id: r.paymentId || null } });
}));

// Notification opérateur : corps brut conservé pour vérifier la signature HMAC.
router.post('/webhook/:provider', express.raw({ type: '*/*', limit: '64kb' }), wrap(async (req, res) => {
  const provider = req.params.provider;
  if (!PROVIDERS[provider]) throw new HttpError(404, 'Opérateur inconnu.');
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body || {});
  let payload;
  try { payload = JSON.parse(raw); } catch (e) { throw new HttpError(400, 'Corps JSON invalide.'); }

  const tenantId = payload.tenant_id || req.query.tenant_id;
  if (!tenantId || !isUuid(tenantId)) throw new HttpError(400, 'Établissement manquant.');
  const cfg = await providerConfig(tenantId, provider);
  if (!cfg.webhookSecret) throw new HttpError(503, 'Secret de notification non configuré.');
  const given = req.headers['x-signature'] || req.headers['x-orange-signature'] || '';
  if (!safeEqual(given, sign(cfg.webhookSecret, raw))) {
    await audit({ tenantId, user: null }, { action: 'online_payment.webhook.rejected', entity: 'payment_intent', details: { provider } });
    throw new HttpError(401, 'Signature invalide.');
  }

  const reference = payload.reference || payload.external_id;
  const status = String(payload.status || '').toLowerCase();
  const intent = (await db.query('SELECT id, status FROM payment_intents WHERE tenant_id = $1 AND reference = $2', [tenantId, reference])).rows[0];
  if (!intent) throw new HttpError(404, 'Intention introuvable.');

  if (['success', 'paid', 'paye', 'completed'].includes(status)) {
    await confirmIntent(tenantId, intent.id, payload.transaction_id || payload.id || null);
  } else if (['failed', 'echoue', 'cancelled', 'annule'].includes(status)) {
    await db.query('UPDATE payment_intents SET status = $2, failure_reason = $3, updated_at = now() WHERE id = $1 AND tenant_id = $4',
      [intent.id, status.startsWith('cancel') || status === 'annule' ? 'annule' : 'echoue', String(payload.message || '').slice(0, 300), tenantId]);
  }
  await audit({ tenantId, user: null }, { action: 'online_payment.webhook', entity: 'payment_intent', entityId: intent.id, details: { provider, status } });
  res.json({ data: { received: true } });
}));

// Rapprochement : interroge l'opérateur pour chaque intention en attente et confirme celles qui sont payées.
router.post('/reconcile', requireRole('admin'), wrap(async (req, res) => {
  const pending = await db.query(
    `SELECT id, provider, reference, provider_txn_id FROM payment_intents
      WHERE tenant_id = $1 AND status = 'en_attente' AND created_at > now() - interval '30 days' LIMIT 100`,
    [req.tenantId]
  );
  const out = { checked: pending.rows.length, confirmed: 0, failed: 0, skipped: 0 };
  for (const it of pending.rows) {
    const cfg = await providerConfig(req.tenantId, it.provider);
    if (!cfg.available || simulate() || !cfg.baseUrl) { out.skipped += 1; continue; }
    try {
      const r = await fetch(`${cfg.baseUrl}/payments/${encodeURIComponent(it.provider_txn_id || it.reference)}`, {
        headers: { Authorization: `Bearer ${cfg.apiKey}`, 'X-Merchant-Id': cfg.merchantId },
        signal: AbortSignal.timeout(15000)
      });
      const data = await r.json().catch(() => ({}));
      const st = String(data.status || '').toLowerCase();
      if (['success', 'paid', 'paye', 'completed'].includes(st)) { await confirmIntent(req.tenantId, it.id, data.transaction_id || null); out.confirmed += 1; }
      else if (['failed', 'echoue'].includes(st)) {
        await db.query("UPDATE payment_intents SET status = 'echoue', updated_at = now() WHERE id = $1 AND tenant_id = $2", [it.id, req.tenantId]);
        out.failed += 1;
      } else out.skipped += 1;
    } catch (e) { out.skipped += 1; }
  }
  await audit(req, { action: 'online_payment.reconcile', entity: 'payment_intent', details: out });
  res.json({ data: out });
}));

module.exports = router;
module.exports.PROVIDERS = PROVIDERS;
module.exports.sign = sign;
module.exports.confirmIntent = confirmIntent;
