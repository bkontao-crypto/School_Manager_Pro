// Module Enseignants : liste, création et modification (N-022 : la modification manquait).
// Le dossier professionnel complet (diplômes, contrat, affectations) reste à compléter (Art. 16).

const { makeResource } = require('../utils/resource');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const FIELDS = {
  matricule: { type: 'string', max: 50 },
  first_name: { type: 'string', required: true, max: 100 },
  last_name: { type: 'string', required: true, max: 100 },
  email: { type: 'string', max: 255, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'Adresse e-mail invalide' },
  specialties: { type: 'stringArray', maxItems: 20 },
  status: { type: 'enum', values: ['active', 'inactive'] }
};

const router = makeResource({
  entity: 'teacher',
  table: 'teachers',
  select: 'id, matricule, first_name, last_name, email, specialties, status, created_at',
  orderBy: 'last_name, first_name',
  fields: FIELDS,
  module: 'teachers'
});

router.put('/:id', requireWrite('teachers'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, FIELDS, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  const r = await db.query(
    `UPDATE teachers SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')}
      WHERE id = $${cols.length + 1} AND tenant_id = $${cols.length + 2}
      RETURNING id, matricule, first_name, last_name, email, specialties, status, created_at`,
    [...cols.map((c) => values[c]), req.params.id, req.tenantId]
  );
  if (!r.rows.length) throw new HttpError(404, 'Enseignant introuvable.');
  await audit(req, { action: 'teacher.update', entity: 'teacher', entityId: req.params.id, details: { fields: cols } });
  res.json({ data: r.rows[0] });
}));

module.exports = router;
