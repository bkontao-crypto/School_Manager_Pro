// Fabrique de ressources CRUD complètes (liste, détail, création, modification, suppression).
//
// Complète makeResource (liste + création) pour les modules qui ont besoin de modifier et supprimer.
// Garanties identiques :
//  - toutes les requêtes sont filtrées par l'établissement du jeton (req.tenantId) ;
//  - les entrées sont validées avant d'atteindre SQL ; tables et colonnes viennent du code ;
//  - l'écriture exige le droit « écriture » du module ; chaque action est journalisée ;
//  - une ligne d'un autre établissement est traitée comme inexistante (404), jamais 403.

const express = require('express');
const db = require('./db');
const { validate, isUuid } = require('./validate');
const { wrap, invalid, pageParams, HttpError } = require('./http');
const { requireWrite } = require('./permissions');
const { audit } = require('./audit');

function makeCrud({
  entity,
  table,
  from = table,
  tenantCol = 'tenant_id',
  idColumn = 'id',
  select = '*',
  orderBy = 'created_at DESC',
  fields = {},
  filters = {},
  module,
  writeModule,
  scope, // (req, ph) => clause SQL | null
  beforeWrite, // async (req, values, existing) => values modifiés
  afterWrite, // async (req, row, action) => effet de bord
  softDelete = false // true : la suppression renseigne deleted_at au lieu de supprimer
}) {
  const router = express.Router();
  const guard = requireWrite(writeModule || module);

  const applyScope = (req, params, where) => {
    if (!scope) return;
    const clause = scope(req, (v) => { params.push(v); return `$${params.length}`; });
    if (clause) where.push(clause);
  };

  router.get('/', wrap(async (req, res) => {
    const { values: f, errors } = validate(req.query, filters, { partial: true });
    if (errors.length) return invalid(res, errors);
    const { limit, offset } = pageParams(req.query);
    const where = [`${tenantCol} = $1`];
    const params = [req.tenantId];
    for (const [name, value] of Object.entries(f)) {
      params.push(value);
      where.push(`${filters[name].column || name} = $${params.length}`);
    }
    applyScope(req, params, where);
    const clause = where.join(' AND ');
    const [rows, count] = await Promise.all([
      db.query(`SELECT ${select} FROM ${from} WHERE ${clause} ORDER BY ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]),
      db.query(`SELECT count(*) AS total FROM ${from} WHERE ${clause}`, params)
    ]);
    res.json({ data: rows.rows, meta: { total: Number(count.rows[0].total), limit, offset } });
  }));

  router.get('/:id', wrap(async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
    const params = [req.params.id, req.tenantId];
    const where = [`${idColumn} = $1`, `${tenantCol} = $2`];
    applyScope(req, params, where);
    const r = await db.query(`SELECT ${select} FROM ${from} WHERE ${where.join(' AND ')}`, params);
    if (!r.rows.length) throw new HttpError(404, 'Élément introuvable.');
    res.json({ data: r.rows[0] });
  }));

  router.post('/', guard, wrap(async (req, res) => {
    const { values, errors } = validate(req.body, fields);
    if (errors.length) return invalid(res, errors);
    const all = beforeWrite ? await beforeWrite(req, values, null) : values;
    const cols = Object.keys(all);
    const marks = cols.map((_, i) => `$${i + 2}`);
    const r = await db.query(
      `INSERT INTO ${table} (tenant_id${cols.map((c) => `, ${c}`).join('')}) VALUES ($1${marks.map((m) => `, ${m}`).join('')}) RETURNING *`,
      [req.tenantId, ...cols.map((c) => all[c])]
    );
    await audit(req, { action: `${entity}.create`, entity, entityId: r.rows[0].id });
    if (afterWrite) await afterWrite(req, r.rows[0], 'create');
    res.status(201).json({ data: r.rows[0] });
  }));

  router.patch('/:id', guard, wrap(async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
    const { values, errors } = validate(req.body, fields, { partial: true });
    if (errors.length) return invalid(res, errors);
    const cur = await db.query(`SELECT * FROM ${table} WHERE ${idColumn} = $1 AND ${tenantCol} = $2`, [req.params.id, req.tenantId]);
    if (!cur.rows.length) throw new HttpError(404, 'Élément introuvable.');
    const all = beforeWrite ? await beforeWrite(req, values, cur.rows[0]) : values;
    const cols = Object.keys(all);
    if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
    const r = await db.query(
      `UPDATE ${table} SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}
        WHERE ${idColumn} = $1 AND ${tenantCol} = $2 RETURNING *`,
      [req.params.id, req.tenantId, ...cols.map((c) => all[c])]
    );
    await audit(req, { action: `${entity}.update`, entity, entityId: req.params.id, details: { fields: cols } });
    if (afterWrite) await afterWrite(req, r.rows[0], 'update');
    res.json({ data: r.rows[0] });
  }));

  router.delete('/:id', guard, wrap(async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
    const sql = softDelete
      ? `UPDATE ${table} SET deleted_at = now() WHERE ${idColumn} = $1 AND ${tenantCol} = $2 RETURNING ${idColumn}`
      : `DELETE FROM ${table} WHERE ${idColumn} = $1 AND ${tenantCol} = $2 RETURNING ${idColumn}`;
    const r = await db.query(sql, [req.params.id, req.tenantId]);
    if (!r.rows.length) throw new HttpError(404, 'Élément introuvable.');
    await audit(req, { action: `${entity}.delete`, entity, entityId: req.params.id });
    res.json({ data: { id: r.rows[0][idColumn] } });
  }));

  return router;
}

module.exports = { makeCrud };
