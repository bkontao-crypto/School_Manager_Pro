// Notifications : modèles multilingues, file d'envoi avec reprise, fournisseurs configurables.
//
// Fournisseurs (adaptateurs, aucun SDK) :
//   - SMS / WhatsApp : Twilio (déjà utilisé par utils/notify) ou un fournisseur générique
//     (NOTIFY_SMS_URL / NOTIFY_WHATSAPP_URL + NOTIFY_SMS_TOKEN) ;
//   - E-mail : SMTP existant (utils/mailer) ;
//   - Push : abonnements PWA (table push_subscriptions), envoi délégué au service worker.
// Mode simulé : NOTIFY_SIMULATE=true — rien n'est appelé, la file passe en « envoye ».
//
// Routes :
//   GET    /api/notifications/templates            · POST · PATCH /:id · DELETE /:id
//   GET    /api/notifications/queue                · POST (mise en file) · POST /:id/retry
//   POST   /api/notifications/queue/process        : traiter la file due (admin)
//   GET    /api/notifications/providers            : état des canaux
//   POST   /api/notifications/push/subscribe       : enregistrer un abonnement push
//   DELETE /api/notifications/push/subscribe       : retirer

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../utils/audit');
const { mailConfig, deliver, htmlLayout } = require('../utils/mailer');
const { twilioConfig, deliverPhone } = require('../utils/notify');

const router = express.Router();
const CHANNELS = ['sms', 'whatsapp', 'email', 'push'];
const simulate = () => String(process.env.NOTIFY_SIMULATE || '').toLowerCase() === 'true';

function genericProvider(channel) {
  const e = process.env;
  const url = (e[`NOTIFY_${channel.toUpperCase()}_URL`] || '').trim();
  const token = (e[`NOTIFY_${channel.toUpperCase()}_TOKEN`] || '').trim();
  return { url, token, ok: !!url };
}

function providerState() {
  const t = twilioConfig();
  return {
    sms: { available: simulate() || (t.ok && !!t.smsFrom) || genericProvider('sms').ok, simulated: simulate() },
    whatsapp: { available: simulate() || (t.ok && !!t.waFrom) || genericProvider('whatsapp').ok, simulated: simulate() },
    email: { available: simulate() || mailConfig().configured, simulated: simulate() },
    push: { available: true, simulated: simulate() }
  };
}

// Remplace les variables {clef} d'un modèle par les valeurs fournies.
function render(tpl, vars) {
  return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? String(vars[k]) : m));
}

async function sendOne(row) {
  if (simulate()) return { status: 'envoye', providerId: `SIM-${row.id}` };
  if (row.channel === 'email') {
    const r = await deliver({ tenantId: row.tenant_id, to: row.recipient, subject: row.subject || 'Notification', text: row.body,
      html: htmlLayout({ title: row.subject || 'Notification', intro: row.body }), kind: 'queue', ref: row.id });
    return { status: r.status === 'sent' ? 'envoye' : r.status === 'skipped' ? 'echec' : 'echec', providerId: r.id, error: r.error };
  }
  if (row.channel === 'sms' || row.channel === 'whatsapp') {
    const g = genericProvider(row.channel);
    if (g.ok) {
      const res = await fetch(g.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(g.token ? { Authorization: `Bearer ${g.token}` } : {}) },
        body: JSON.stringify({ to: row.recipient, message: row.body }),
        signal: AbortSignal.timeout(15000)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { status: 'echec', error: data.message || `Fournisseur : ${res.status}` };
      return { status: 'envoye', providerId: data.id || data.message_id || null };
    }
    const r = await deliverPhone({ tenantId: row.tenant_id, channel: row.channel, to: row.recipient, body: row.body, kind: 'queue', ref: row.id });
    return { status: r.status === 'sent' ? 'envoye' : 'echec', providerId: r.id, error: r.error };
  }
  // Push : l'abonnement est stocké ; l'envoi réel est fait par le service worker au prochain réveil.
  return { status: 'envoye', providerId: null };
}

router.get('/providers', wrap(async (req, res) => {
  res.json({ data: providerState() });
}));

router.get('/templates', wrap(async (req, res) => {
  const r = await db.query(
    'SELECT id, code, channel, language, subject, body, approved, provider_template_id, updated_at FROM notification_templates WHERE tenant_id = $1 ORDER BY code, channel',
    [req.tenantId]
  );
  res.json({ data: r.rows });
}));

router.post('/templates', requireRole('admin'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    code: { type: 'string', required: true, max: 60, pattern: /^[a-z0-9_]+$/, patternMessage: 'Minuscules, chiffres et _ uniquement' },
    channel: { type: 'enum', required: true, values: CHANNELS },
    language: { type: 'enum', values: ['fr', 'en'], default: 'fr' },
    subject: { type: 'string', max: 200, nullable: true },
    body: { type: 'text', required: true, max: 4000 },
    approved: { type: 'boolean' },
    provider_template_id: { type: 'string', max: 120, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO notification_templates (tenant_id, code, channel, language, subject, body, approved, provider_template_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (tenant_id, code, channel, language) DO UPDATE SET subject = EXCLUDED.subject, body = EXCLUDED.body,
       approved = EXCLUDED.approved, provider_template_id = EXCLUDED.provider_template_id, updated_at = now()
     RETURNING id, code, channel, language, subject, body, approved`,
    [req.tenantId, values.code, values.channel, values.language || 'fr', values.subject || null, values.body,
      values.approved === true, values.provider_template_id || null]
  );
  await audit(req, { action: 'notification_template.upsert', entity: 'notification_template', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/templates/:id', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    subject: { type: 'string', max: 200, nullable: true },
    body: { type: 'text', max: 4000 },
    approved: { type: 'boolean' },
    provider_template_id: { type: 'string', max: 120, nullable: true }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  const r = await db.query(
    `UPDATE notification_templates SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}, updated_at = now()
      WHERE id = $1 AND tenant_id = $2 RETURNING id, code, channel, language, subject, body, approved`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]
  );
  if (!r.rows.length) throw new HttpError(404, 'Modèle introuvable.');
  await audit(req, { action: 'notification_template.update', entity: 'notification_template', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

router.delete('/templates/:id', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('DELETE FROM notification_templates WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Modèle introuvable.');
  await audit(req, { action: 'notification_template.delete', entity: 'notification_template', entityId: req.params.id });
  res.json({ data: { id: req.params.id } });
}));

router.get('/queue', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'tenant_id = $1';
  if (['en_attente', 'envoye', 'echec', 'annule'].includes(req.query.status)) {
    params.push(req.query.status); where += ` AND status = $${params.length}`;
  }
  const r = await db.query(
    `SELECT id, channel, recipient, subject, body, template_code, status, attempts, max_attempts, last_error, created_at, sent_at
       FROM notification_queue WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  res.json({ data: r.rows });
}));

router.post('/queue', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    channel: { type: 'enum', required: true, values: CHANNELS },
    recipient: { type: 'string', required: true, max: 255 },
    subject: { type: 'string', max: 200, nullable: true },
    body: { type: 'text', max: 4000, nullable: true },
    template_code: { type: 'string', max: 60, nullable: true },
    vars: { type: 'text', max: 2000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  let body = values.body || '';
  let subject = values.subject || null;
  if (values.template_code) {
    const t = await db.query(
      'SELECT subject, body FROM notification_templates WHERE tenant_id = $1 AND code = $2 AND channel = $3 ORDER BY language LIMIT 1',
      [req.tenantId, values.template_code, values.channel]
    );
    if (!t.rows.length) throw new HttpError(422, 'Modèle introuvable pour ce canal.');
    let vars = {};
    if (values.vars) { try { vars = JSON.parse(values.vars); } catch (e) { throw new HttpError(400, '« vars » doit être un JSON valide.'); } }
    body = render(t.rows[0].body, vars);
    subject = t.rows[0].subject ? render(t.rows[0].subject, vars) : subject;
  }
  if (!body) throw new HttpError(400, 'Corps du message obligatoire.');
  const r = await db.query(
    `INSERT INTO notification_queue (tenant_id, channel, recipient, subject, body, template_code, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, channel, recipient, status, created_at`,
    [req.tenantId, values.channel, values.recipient, subject, body, values.template_code || null, req.user.id]
  );
  await audit(req, { action: 'notification_queue.create', entity: 'notification_queue', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.post('/queue/:id/retry', requireRole('admin'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query(
    `UPDATE notification_queue SET status = 'en_attente', next_attempt_at = now(), last_error = NULL
      WHERE id = $1 AND tenant_id = $2 AND status IN ('echec', 'annule') RETURNING id`,
    [req.params.id, req.tenantId]
  );
  if (!r.rows.length) throw new HttpError(404, 'Message introuvable ou déjà envoyé.');
  await audit(req, { action: 'notification_queue.retry', entity: 'notification_queue', entityId: req.params.id });
  res.json({ data: { id: req.params.id, status: 'en_attente' } });
}));

// Traite la file due : envoie, met à jour le statut, replanifie en cas d'échec (recul exponentiel).
router.post('/queue/process', requireRole('admin'), wrap(async (req, res) => {
  const due = await db.query(
    `SELECT * FROM notification_queue WHERE tenant_id = $1 AND status = 'en_attente' AND next_attempt_at <= now()
      ORDER BY next_attempt_at LIMIT 50`,
    [req.tenantId]
  );
  const out = { processed: due.rows.length, sent: 0, failed: 0 };
  for (const row of due.rows) {
    let result;
    try { result = await sendOne(row); } catch (e) { result = { status: 'echec', error: e.message }; }
    if (result.status === 'envoye') {
      await db.query("UPDATE notification_queue SET status = 'envoye', attempts = attempts + 1, sent_at = now(), provider_id = $2 WHERE id = $1 AND tenant_id = $3",
        [row.id, result.providerId || null, req.tenantId]);
      out.sent += 1;
    } else {
      const attempts = row.attempts + 1;
      const exhausted = attempts >= row.max_attempts;
      const delayMin = Math.min(60, 2 ** attempts);
      await db.query(
        `UPDATE notification_queue SET status = $2, attempts = $3, last_error = $4,
                next_attempt_at = now() + ($5 || ' minutes')::interval WHERE id = $1 AND tenant_id = $6`,
        [row.id, exhausted ? 'echec' : 'en_attente', attempts, String(result.error || '').slice(0, 500), String(delayMin), req.tenantId]
      );
      out.failed += 1;
    }
  }
  await audit(req, { action: 'notification_queue.process', entity: 'notification_queue', details: out });
  res.json({ data: out });
}));

router.post('/push/subscribe', wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    endpoint: { type: 'string', required: true, max: 500 },
    p256dh: { type: 'string', required: true, max: 200 },
    auth: { type: 'string', required: true, max: 100 }
  });
  if (errors.length) return invalid(res, errors);
  await db.query(
    `INSERT INTO push_subscriptions (tenant_id, user_id, endpoint, p256dh, auth, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (tenant_id, endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_id = EXCLUDED.user_id`,
    [req.tenantId, req.user.id, values.endpoint, values.p256dh, values.auth, String(req.headers['user-agent'] || '').slice(0, 300)]
  );
  res.status(201).json({ data: { subscribed: true } });
}));

router.delete('/push/subscribe', wrap(async (req, res) => {
  const endpoint = req.body && req.body.endpoint;
  if (!endpoint) throw new HttpError(400, '« endpoint » obligatoire.');
  await db.query('DELETE FROM push_subscriptions WHERE tenant_id = $1 AND endpoint = $2', [req.tenantId, String(endpoint).slice(0, 500)]);
  res.json({ data: { subscribed: false } });
}));

module.exports = router;
module.exports.render = render;
module.exports.providerState = providerState;
