// Transport — flotte détaillée : véhicules, carburant, assurance, maintenance, contrôle technique.
//
// Routes :
//   GET/POST /api/transport/vehicles        · PATCH /:id
//   GET/POST /api/transport/vehicles/:id/events
//   GET      /api/transport/alerts          : échéances proches (assurance, contrôle, maintenance)

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const write = requireWrite('transport');

router.get('/vehicles', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const r = await db.query(
    `SELECT v.id, v.route_id, r.name AS route_name, v.plate, v.model, v.capacity, v.insurance_expiry,
            v.technical_control_expiry, v.odometer_km, v.status,
            (SELECT COALESCE(SUM(e.litres), 0)::float8 FROM fleet_events e WHERE e.vehicle_id = v.id AND e.tenant_id = v.tenant_id AND e.kind = 'carburant' AND e.occurred_on >= CURRENT_DATE - 30) AS fuel_30d
       FROM fleet_vehicles v LEFT JOIN transport_routes r ON r.id = v.route_id AND r.tenant_id = v.tenant_id
      WHERE v.tenant_id = $1 ORDER BY v.plate LIMIT $2 OFFSET $3`, [req.tenantId, limit, offset]);
  res.json({ data: r.rows });
}));

router.post('/vehicles', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    plate: { type: 'string', required: true, max: 30 },
    model: { type: 'string', max: 120, nullable: true },
    route_id: { type: 'uuid', nullable: true },
    capacity: { type: 'int', min: 1, max: 200, nullable: true },
    insurance_expiry: { type: 'date', nullable: true },
    technical_control_expiry: { type: 'date', nullable: true },
    odometer_km: { type: 'int', min: 0, max: 10000000 }
  });
  if (errors.length) return invalid(res, errors);
  const r = await db.query(
    `INSERT INTO fleet_vehicles (tenant_id, plate, model, route_id, capacity, insurance_expiry, technical_control_expiry, odometer_km)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, plate, model, status`,
    [req.tenantId, values.plate, values.model || null, values.route_id || null, values.capacity || null,
      values.insurance_expiry || null, values.technical_control_expiry || null, values.odometer_km || 0]);
  await audit(req, { action: 'fleet_vehicle.create', entity: 'fleet_vehicle', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/vehicles/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    model: { type: 'string', max: 120, nullable: true },
    route_id: { type: 'uuid', nullable: true },
    capacity: { type: 'int', min: 1, max: 200, nullable: true },
    insurance_expiry: { type: 'date', nullable: true },
    technical_control_expiry: { type: 'date', nullable: true },
    odometer_km: { type: 'int', min: 0, max: 10000000 },
    status: { type: 'enum', values: ['actif', 'maintenance', 'hors_service'] }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  const r = await db.query(
    `UPDATE fleet_vehicles SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}
      WHERE id = $1 AND tenant_id = $2 RETURNING id, plate, status`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]);
  if (!r.rows.length) throw new HttpError(404, 'Véhicule introuvable.');
  await audit(req, { action: 'fleet_vehicle.update', entity: 'fleet_vehicle', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

router.get('/vehicles/:id/events', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query(
    `SELECT id, kind, occurred_on, amount::float8 AS amount, litres::float8 AS litres, odometer_km, notes
       FROM fleet_events WHERE vehicle_id = $1 AND tenant_id = $2 ORDER BY occurred_on DESC LIMIT 200`,
    [req.params.id, req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/vehicles/:id/events', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    kind: { type: 'enum', required: true, values: ['carburant', 'assurance', 'maintenance', 'controle', 'autre'] },
    occurred_on: { type: 'date' },
    amount: { type: 'number', min: 0, max: 100000000 },
    litres: { type: 'number', min: 0, max: 10000, nullable: true },
    odometer_km: { type: 'int', min: 0, max: 10000000, nullable: true },
    notes: { type: 'text', max: 1000, nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const v = await db.query('SELECT 1 FROM fleet_vehicles WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!v.rows.length) throw new HttpError(404, 'Véhicule introuvable.');
  const r = await db.query(
    `INSERT INTO fleet_events (tenant_id, vehicle_id, kind, occurred_on, amount, litres, odometer_km, notes)
     VALUES ($1, $2, $3, COALESCE($4, CURRENT_DATE), $5, $6, $7, $8) RETURNING id, kind, occurred_on, amount::float8 AS amount`,
    [req.tenantId, req.params.id, values.kind, values.occurred_on || null, values.amount || 0,
      values.litres === undefined ? null : values.litres, values.odometer_km === undefined ? null : values.odometer_km, values.notes || null]);
  if (values.odometer_km) {
    await db.query('UPDATE fleet_vehicles SET odometer_km = GREATEST(odometer_km, $3) WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.tenantId, values.odometer_km]);
  }
  await audit(req, { action: 'fleet_event.create', entity: 'fleet_event', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

// Échéances dans les 30 jours (ou dépassées) : assurance, contrôle technique, maintenance.
router.get('/alerts', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT id, plate, model, insurance_expiry, technical_control_expiry,
            (insurance_expiry IS NOT NULL AND insurance_expiry <= CURRENT_DATE + 30) AS insurance_due,
            (technical_control_expiry IS NOT NULL AND technical_control_expiry <= CURRENT_DATE + 30) AS control_due
       FROM fleet_vehicles
      WHERE tenant_id = $1 AND status <> 'hors_service'
        AND ((insurance_expiry IS NOT NULL AND insurance_expiry <= CURRENT_DATE + 30)
          OR (technical_control_expiry IS NOT NULL AND technical_control_expiry <= CURRENT_DATE + 30))
      ORDER BY LEAST(COALESCE(insurance_expiry, '9999-12-31'), COALESCE(technical_control_expiry, '9999-12-31'))`,
    [req.tenantId]);
  res.json({ data: r.rows });
}));

module.exports = router;
