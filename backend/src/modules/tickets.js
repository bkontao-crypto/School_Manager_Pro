// Module Tickets de demandes et d'incidents (ordonnance Art. 34).
// Routes : GET /api/tickets?status=&priority=&category=&assigned_to= · GET /api/tickets/:id (avec fil)
//          POST (tout rôle en écriture) · PATCH /:id · POST /:id/messages · DELETE /:id
// La référence TCK-000001 est attribuée par établissement via tenant_counters, dans la même transaction que
// l'insertion : deux créations simultanées ne peuvent pas obtenir le même numéro.

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();

const CATEGORIES = ['technique', 'pedagogique', 'financier', 'materiel', 'autre'];
const PRIORITIES = ['basse', 'normale', 'haute', 'urgente'];
const STATUSES = ['ouvert', 'en_cours', 'resolu', 'clos'];

const FIELDS = {
  subject: { type: 'string', required: true, max: 200 },
  description: { type: 'text', required: true, max: 4000 },
  category: { type: 'enum', values: CATEGORIES, default: 'autre' },
  priority: { type: 'enum', values: PRIORITIES, default: 'normale' },
  assigned_to: { type: 'uuid', nullable: true }
};

const SELECT = `t.id, t.reference, t.subject, t.description, t.category, t.priority, t.status,
  t.opened_by, o.full_name AS opened_by_name, t.assigned_to, a.full_name AS assigned_to_name,
  t.created_at, t.updated_at, t.resolved_at,
  (SELECT count(*)::int FROM support_ticket_messages m WHERE m.ticket_id = t.id AND m.tenant_id = t.tenant_id) AS message_count`;

const FROM = `support_tickets t
  LEFT JOIN users o ON o.id = t.opened_by AND o.tenant_id = t.tenant_id
  LEFT JOIN users a ON a.id = t.assigned_to AND a.tenant_id = t.tenant_id`;

async function nextReference(client, tenantId) {
  const counter = await client.query(
    `INSERT INTO tenant_counters (tenant_id, name, value) VALUES ($1, 'ticket', 1)
     ON CONFLICT (tenant_id, name) DO UPDATE SET value = tenant_counters.value + 1
     RETURNING value`,
    [tenantId]
  );
  return `TCK-${String(Number(counter.rows[0].value)).padStart(6, '0')}`;
}

router.get('/', wrap(async (req, res) => {
  const { values: f, errors } = validate(req.query, {
    status: { type: 'enum', values: STATUSES },
    priority: { type: 'enum', values: PRIORITIES },
    category: { type: 'enum', values: CATEGORIES },
    assigned_to: { type: 'uuid' },
    mine: { type: 'enum', values: ['1', 'true'] }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);

  const where = ['t.tenant_id = $1'];
  const params = [req.tenantId];
  for (const [name, column] of Object.entries({ status: 't.status', priority: 't.priority', category: 't.category', assigned_to: 't.assigned_to' })) {
    if (f[name] !== undefined) { params.push(f[name]); where.push(`${column} = $${params.length}`); }
  }
  // « mine » : les tickets que j'ai ouverts ou qui me sont affectés.
  if (f.mine) { params.push(req.user.id); where.push(`(t.opened_by = $${params.length} OR t.assigned_to = $${params.length})`); }

  const { limit, offset } = pageParams(req.query);
  const clause = where.join(' AND ');
  const [rows, count] = await Promise.all([
    db.query(`SELECT ${SELECT} FROM ${FROM} WHERE ${clause}
              ORDER BY CASE t.priority WHEN 'urgente' THEN 0 WHEN 'haute' THEN 1 WHEN 'normale' THEN 2 ELSE 3 END,
                       t.created_at DESC
              LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
    db.query(`SELECT count(*) AS total FROM support_tickets t WHERE ${clause}`, params)
  ]);
  res.json({ data: rows.rows, meta: { total: Number(count.rows[0].total), limit, offset } });
}));

// Détail avec le fil des messages. Déclaré après la liste, avant les routes d'écriture.
router.get('/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const t = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE t.id = $1 AND t.tenant_id = $2`, [req.params.id, req.tenantId]);
  if (!t.rows.length) throw new HttpError(404, 'Ticket introuvable.');
  const m = await db.query(
    `SELECT m.id, m.body, m.author_id, u.full_name AS author_name, m.created_at
       FROM support_ticket_messages m LEFT JOIN users u ON u.id = m.author_id AND u.tenant_id = m.tenant_id
      WHERE m.ticket_id = $1 AND m.tenant_id = $2 ORDER BY m.created_at`,
    [req.params.id, req.tenantId]
  );
  res.json({ data: { ...t.rows[0], messages: m.rows } });
}));

router.post('/', requireWrite('tickets'), wrap(async (req, res) => {
  const { values, errors } = validate(req.body, FIELDS);
  if (errors.length) return invalid(res, errors);
  if (values.assigned_to) {
    const u = await db.query('SELECT 1 FROM users WHERE id = $1 AND tenant_id = $2 AND is_active = TRUE', [values.assigned_to, req.tenantId]);
    if (!u.rows.length) throw new HttpError(422, 'Utilisateur introuvable dans cet établissement.');
  }
  // Référence et insertion dans la même transaction : le compteur et la ligne avancent ensemble.
  const id = await db.withTransaction(async (client) => {
    const reference = await nextReference(client, req.tenantId);
    const r = await client.query(
      `INSERT INTO support_tickets (tenant_id, reference, subject, description, category, priority, opened_by, assigned_to)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [req.tenantId, reference, values.subject, values.description, values.category, values.priority, req.user.id, values.assigned_to || null]
    );
    return r.rows[0].id;
  });
  await audit(req, { action: 'ticket.create', entity: 'support_ticket', entityId: id, details: { subject: values.subject } });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE t.id = $1 AND t.tenant_id = $2`, [id, req.tenantId]);
  res.status(201).json({ data: row.rows[0] });
}));

// Changement de statut, de priorité ou d'affectation. « resolu » et « clos » horodatent la résolution.
router.patch('/:id', requireWrite('tickets'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    status: { type: 'enum', values: STATUSES },
    priority: { type: 'enum', values: PRIORITIES },
    category: { type: 'enum', values: CATEGORIES },
    assigned_to: { type: 'uuid', nullable: true },
    subject: { type: 'string', max: 200 },
    description: { type: 'text', max: 4000 }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  if (values.assigned_to) {
    const u = await db.query('SELECT 1 FROM users WHERE id = $1 AND tenant_id = $2 AND is_active = TRUE', [values.assigned_to, req.tenantId]);
    if (!u.rows.length) throw new HttpError(422, 'Utilisateur introuvable dans cet établissement.');
  }
  const sets = cols.map((c, i) => `${c} = $${i + 3}`);
  sets.push('updated_at = now()');
  if (values.status === 'resolu' || values.status === 'clos') sets.push('resolved_at = COALESCE(resolved_at, now())');
  if (values.status === 'ouvert' || values.status === 'en_cours') sets.push('resolved_at = NULL');
  const r = await db.query(
    `UPDATE support_tickets SET ${sets.join(', ')} WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]
  );
  if (!r.rows.length) throw new HttpError(404, 'Ticket introuvable.');
  await audit(req, { action: 'ticket.update', entity: 'support_ticket', entityId: req.params.id, details: { fields: cols } });
  const row = await db.query(`SELECT ${SELECT} FROM ${FROM} WHERE t.id = $1 AND t.tenant_id = $2`, [req.params.id, req.tenantId]);
  res.json({ data: row.rows[0] });
}));

// Ajout d'un message au fil. Un ticket clos n'accepte plus de message (409) : il faut le rouvrir.
router.post('/:id/messages', requireWrite('tickets'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, { body: { type: 'text', required: true, max: 4000 } });
  if (errors.length) return invalid(res, errors);
  const t = await db.query('SELECT status FROM support_tickets WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!t.rows.length) throw new HttpError(404, 'Ticket introuvable.');
  if (t.rows[0].status === 'clos') throw new HttpError(409, 'Ce ticket est clos : rouvrez-le avant d’ajouter un message.');
  const r = await db.query(
    `INSERT INTO support_ticket_messages (tenant_id, ticket_id, author_id, body) VALUES ($1, $2, $3, $4) RETURNING id, created_at`,
    [req.tenantId, req.params.id, req.user.id, values.body]
  );
  await db.query('UPDATE support_tickets SET updated_at = now() WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  await audit(req, { action: 'ticket.message', entity: 'support_ticket', entityId: req.params.id });
  res.status(201).json({ data: { id: r.rows[0].id, body: values.body, author_id: req.user.id, created_at: r.rows[0].created_at } });
}));

router.delete('/:id', requireWrite('tickets'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('DELETE FROM support_tickets WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Ticket introuvable.');
  await audit(req, { action: 'ticket.delete', entity: 'support_ticket', entityId: req.params.id });
  res.json({ data: { id: r.rows[0].id } });
}));

module.exports = router;
module.exports.CATEGORIES = CATEGORIES;
module.exports.PRIORITIES = PRIORITIES;
module.exports.STATUSES = STATUSES;
