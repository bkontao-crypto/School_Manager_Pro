// Stocks — compléments : achats, mouvements (entrées / sorties / inventaire), équipement durable.
//
// Routes :
//   GET/POST /api/stocks/orders            · GET /:id · POST /:id/receive (entrée en stock)
//   GET/POST /api/stocks/movements         : journal des mouvements · POST /inventory (ajustement d'inventaire)
//   GET/POST /api/stocks/equipment         · PATCH /:id · DELETE /:id

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const write = requireWrite('stocks');

async function nextReference(client, tenantId) {
  const r = await client.query(
    `INSERT INTO tenant_counters (tenant_id, name, value) VALUES ($1, 'purchase_order', 1)
     ON CONFLICT (tenant_id, name) DO UPDATE SET value = tenant_counters.value + 1 RETURNING value`,
    [tenantId]);
  return `CMD-${String(Number(r.rows[0].value)).padStart(6, '0')}`;
}

// ------------------------------------------------------------------ Achats
router.get('/orders', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'o.tenant_id = $1';
  if (['brouillon', 'commande', 'recu', 'annule'].includes(req.query.status)) {
    params.push(req.query.status); where += ` AND o.status = $${params.length}`;
  }
  const r = await db.query(
    `SELECT o.id, o.reference, o.supplier, o.status, o.ordered_on, o.received_on, o.total::float8 AS total,
            (SELECT count(*)::int FROM purchase_order_items i WHERE i.order_id = o.id AND i.tenant_id = o.tenant_id) AS items
       FROM purchase_orders o WHERE ${where} ORDER BY o.ordered_on DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  res.json({ data: r.rows });
}));

router.get('/orders/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const o = await db.query('SELECT * FROM purchase_orders WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!o.rows.length) throw new HttpError(404, 'Commande introuvable.');
  const items = await db.query(
    'SELECT id, stock_item_id, label, quantity, unit_price::float8 AS unit_price FROM purchase_order_items WHERE order_id = $1 AND tenant_id = $2',
    [req.params.id, req.tenantId]);
  res.json({ data: { ...o.rows[0], items: items.rows } });
}));

router.post('/orders', write, wrap(async (req, res) => {
  const body = req.body || {};
  const supplier = typeof body.supplier === 'string' ? body.supplier.slice(0, 200) : null;
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, 'Au moins une ligne est nécessaire.');
  for (const it of items) {
    if (!it || typeof it.label !== 'string' || !it.label.trim()) throw new HttpError(400, 'Chaque ligne doit avoir un libellé.');
    if (!Number.isFinite(Number(it.quantity)) || Number(it.quantity) <= 0) throw new HttpError(400, 'Quantité invalide.');
  }
  const result = await db.withTransaction(async (client) => {
    const reference = await nextReference(client, req.tenantId);
    const total = items.reduce((a, it) => a + Number(it.quantity) * Number(it.unit_price || 0), 0);
    const o = await client.query(
      `INSERT INTO purchase_orders (tenant_id, reference, supplier, status, total, created_by)
       VALUES ($1, $2, $3, 'commande', $4, $5) RETURNING id, reference, status, total::float8 AS total`,
      [req.tenantId, reference, supplier, total, req.user.id]);
    for (const it of items) {
      await client.query(
        `INSERT INTO purchase_order_items (tenant_id, order_id, stock_item_id, label, quantity, unit_price)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [req.tenantId, o.rows[0].id, it.stock_item_id && isUuid(it.stock_item_id) ? it.stock_item_id : null,
          String(it.label).slice(0, 200), Number(it.quantity), Number(it.unit_price || 0)]);
    }
    return o.rows[0];
  });
  await audit(req, { action: 'purchase_order.create', entity: 'purchase_order', entityId: result.id });
  res.status(201).json({ data: result });
}));

// Réception : chaque ligne rattachée à un article augmente son stock et crée un mouvement d'entrée.
router.post('/orders/:id/receive', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const out = await db.withTransaction(async (client) => {
    const o = await client.query("SELECT id, status FROM purchase_orders WHERE id = $1 AND tenant_id = $2 FOR UPDATE", [req.params.id, req.tenantId]);
    if (!o.rows.length) throw new HttpError(404, 'Commande introuvable.');
    if (o.rows[0].status === 'recu') throw new HttpError(409, 'Commande déjà réceptionnée.');
    const items = await client.query('SELECT stock_item_id, quantity FROM purchase_order_items WHERE order_id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
    let applied = 0;
    for (const it of items.rows) {
      if (!it.stock_item_id) continue;
      await client.query('UPDATE stock_items SET quantity = quantity + $3 WHERE id = $1 AND tenant_id = $2', [it.stock_item_id, req.tenantId, it.quantity]);
      await client.query(
        `INSERT INTO stock_movements (tenant_id, stock_item_id, kind, quantity, reason, reference, created_by)
         VALUES ($1, $2, 'entree', $3, 'Réception de commande', $4, $5)`,
        [req.tenantId, it.stock_item_id, it.quantity, req.params.id, req.user.id]);
      applied += 1;
    }
    await client.query("UPDATE purchase_orders SET status = 'recu', received_on = CURRENT_DATE WHERE id = $1 AND tenant_id = $2", [req.params.id, req.tenantId]);
    return { id: req.params.id, status: 'recu', applied };
  });
  await audit(req, { action: 'purchase_order.receive', entity: 'purchase_order', entityId: req.params.id, details: out });
  res.json({ data: out });
}));

// ------------------------------------------------------------------ Mouvements
router.get('/movements', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'm.tenant_id = $1';
  if (req.query.stock_item_id && isUuid(req.query.stock_item_id)) {
    params.push(req.query.stock_item_id); where += ` AND m.stock_item_id = $${params.length}`;
  }
  const r = await db.query(
    `SELECT m.id, m.stock_item_id, s.name AS item_name, m.kind, m.quantity, m.reason, m.reference, m.created_at,
            u.full_name AS created_by_name
       FROM stock_movements m
       LEFT JOIN stock_items s ON s.id = m.stock_item_id AND s.tenant_id = m.tenant_id
       LEFT JOIN users u ON u.id = m.created_by AND u.tenant_id = m.tenant_id
      WHERE ${where} ORDER BY m.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  res.json({ data: r.rows });
}));

// Mouvement manuel : entrée, sortie ou ajustement. Le stock est mis à jour dans la même transaction.
router.post('/movements', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    stock_item_id: { type: 'uuid', required: true },
    kind: { type: 'enum', required: true, values: ['entree', 'sortie', 'ajustement'] },
    quantity: { type: 'int', required: true, min: -10000000, max: 10000000 },
    reason: { type: 'string', max: 200, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  if (values.quantity === 0) throw new HttpError(400, 'La quantité ne peut pas être nulle.');
  const out = await db.withTransaction(async (client) => {
    const item = await client.query('SELECT id, quantity FROM stock_items WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [values.stock_item_id, req.tenantId]);
    if (!item.rows.length) throw new HttpError(404, 'Article introuvable.');
    const delta = values.kind === 'sortie' ? -Math.abs(values.quantity) : values.quantity;
    const next = Number(item.rows[0].quantity) + delta;
    if (next < 0) throw new HttpError(409, 'Stock insuffisant pour cette sortie.');
    await client.query('UPDATE stock_items SET quantity = $3 WHERE id = $1 AND tenant_id = $2', [values.stock_item_id, req.tenantId, next]);
    const m = await client.query(
      `INSERT INTO stock_movements (tenant_id, stock_item_id, kind, quantity, reason, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, kind, quantity, created_at`,
      [req.tenantId, values.stock_item_id, values.kind, delta, values.reason || null, req.user.id]);
    return { ...m.rows[0], stock_after: next };
  });
  await audit(req, { action: 'stock_movement.create', entity: 'stock_movement', entityId: out.id });
  res.status(201).json({ data: out });
}));

// Inventaire : on déclare la quantité comptée ; l'écart devient un mouvement d'inventaire.
router.post('/inventory', write, wrap(async (req, res) => {
  const body = req.body || {};
  const counts = Array.isArray(body.counts) ? body.counts : [];
  if (!counts.length) throw new HttpError(400, 'Aucun comptage fourni.');
  const out = { checked: 0, adjusted: 0, lines: [] };
  await db.withTransaction(async (client) => {
    for (const c of counts) {
      if (!c || !isUuid(c.stock_item_id) || !Number.isFinite(Number(c.counted))) continue;
      const item = await client.query('SELECT id, quantity FROM stock_items WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [c.stock_item_id, req.tenantId]);
      if (!item.rows.length) continue;
      out.checked += 1;
      const delta = Number(c.counted) - Number(item.rows[0].quantity);
      if (delta === 0) continue;
      await client.query('UPDATE stock_items SET quantity = $3 WHERE id = $1 AND tenant_id = $2', [c.stock_item_id, req.tenantId, Number(c.counted)]);
      await client.query(
        `INSERT INTO stock_movements (tenant_id, stock_item_id, kind, quantity, reason, created_by)
         VALUES ($1, $2, 'inventaire', $3, 'Ajustement d\u2019inventaire', $4)`,
        [req.tenantId, c.stock_item_id, delta, req.user.id]);
      out.adjusted += 1;
      out.lines.push({ stock_item_id: c.stock_item_id, delta });
    }
  });
  await audit(req, { action: 'stock.inventory', entity: 'stock_item', details: { checked: out.checked, adjusted: out.adjusted } });
  res.json({ data: out });
}));

// ------------------------------------------------------------------ Équipement durable
router.get('/equipment', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const r = await db.query(
    `SELECT id, code, label, category, location, acquired_on, value::float8 AS value, condition, next_maintenance_on, status
       FROM equipment_assets WHERE tenant_id = $1 ORDER BY label LIMIT $2 OFFSET $3`, [req.tenantId, limit, offset]);
  res.json({ data: r.rows });
}));

router.post('/equipment', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    code: { type: 'string', required: true, max: 60 },
    label: { type: 'string', required: true, max: 200 },
    category: { type: 'string', max: 60, nullable: true },
    location: { type: 'string', max: 120, nullable: true },
    acquired_on: { type: 'date', nullable: true },
    value: { type: 'number', min: 0, max: 1000000000, nullable: true },
    condition: { type: 'enum', values: ['neuf', 'bon', 'usage', 'hs'], default: 'bon' },
    next_maintenance_on: { type: 'date', nullable: true },
    status: { type: 'enum', values: ['en_service', 'maintenance', 'reforme'], default: 'en_service' }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO equipment_assets (tenant_id, code, label, category, location, acquired_on, value, condition, next_maintenance_on, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, code, label, status`,
    [req.tenantId, values.code, values.label, values.category || null, values.location || null, values.acquired_on || null,
      values.value === undefined ? null : values.value, values.condition, values.next_maintenance_on || null, values.status]);
  await audit(req, { action: 'equipment.create', entity: 'equipment_asset', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/equipment/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    label: { type: 'string', max: 200 },
    location: { type: 'string', max: 120, nullable: true },
    condition: { type: 'enum', values: ['neuf', 'bon', 'usage', 'hs'] },
    next_maintenance_on: { type: 'date', nullable: true },
    status: { type: 'enum', values: ['en_service', 'maintenance', 'reforme'] }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  const r = await db.query(
    `UPDATE equipment_assets SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}
      WHERE id = $1 AND tenant_id = $2 RETURNING id, code, label, condition, status`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]);
  if (!r.rows.length) throw new HttpError(404, 'Équipement introuvable.');
  await audit(req, { action: 'equipment.update', entity: 'equipment_asset', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

router.delete('/equipment/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('DELETE FROM equipment_assets WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Équipement introuvable.');
  await audit(req, { action: 'equipment.delete', entity: 'equipment_asset', entityId: req.params.id });
  res.json({ data: { id: req.params.id } });
}));

module.exports = router;
