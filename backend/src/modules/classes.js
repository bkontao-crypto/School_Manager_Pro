// Module Classes : liste, création et modification (N-021 : la modification manquait). L'effectif maximal est contrôlé
// à l'inscription et au changement de classe (modules/students.js).

const { makeResource } = require('../utils/resource');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const FIELDS = {
  name: { type: 'string', required: true, max: 100 },
  level: { type: 'string', max: 50 },
  school_year: { type: 'string', max: 20 },
  max_students: { type: 'int', exclusiveMin: 0, max: 500 }
};

const router = makeResource({
  entity: 'class',
  table: 'classes',
  select: 'id, name, level, school_year, max_students, created_at',
  orderBy: 'name',
  fields: FIELDS,
  module: 'classes'
});

router.put('/:id', requireWrite('classes'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, FIELDS, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  if (values.max_students !== undefined) {
    const n = await db.query(
      `SELECT count(*)::int AS n FROM students WHERE class_id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          AND status NOT IN ('inactive', 'graduated', 'transferred')`, [req.params.id, req.tenantId]);
    if (values.max_students < n.rows[0].n) {
      throw new HttpError(409, `${n.rows[0].n} élèves sont déjà dans cette classe : l’effectif maximal ne peut pas être inférieur.`);
    }
  }
  const r = await db.query(
    `UPDATE classes SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')}
      WHERE id = $${cols.length + 1} AND tenant_id = $${cols.length + 2}
      RETURNING id, name, level, school_year, max_students, created_at`,
    [...cols.map((c) => values[c]), req.params.id, req.tenantId]
  );
  if (!r.rows.length) throw new HttpError(404, 'Classe introuvable.');
  await audit(req, { action: 'class.update', entity: 'class', entityId: req.params.id, details: { fields: cols } });
  res.json({ data: r.rows[0] });
}));

module.exports = router;
