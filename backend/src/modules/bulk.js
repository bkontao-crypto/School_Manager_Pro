// Import en masse, passage / redoublement, et suivi des lots (ordonnance Art. 13).
//
// Routes :
//   POST /api/bulk/students/import      : importer des élèves (JSON ou CSV en texte)
//   GET  /api/bulk/imports              : historique des lots · GET /:id (erreurs détaillées)
//   POST /api/bulk/progression          : passage / redoublement / diplôme d'une classe
//   GET  /api/bulk/progressions         : historique

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');

const router = express.Router();
const write = requireWrite('students');

// Analyse un CSV simple (séparateur , ou ;), première ligne = en-têtes.
function parseCsv(text) {
  const lines = String(text).split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
  const headers = lines[0].split(sep).map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cells = line.split(sep);
    const row = {};
    headers.forEach((h, i) => { row[h] = (cells[i] || '').trim(); });
    return row;
  });
}

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

router.post('/students/import', write, wrap(async (req, res) => {
  const body = req.body || {};
  let rows = [];
  if (typeof body.csv === 'string' && body.csv.trim()) rows = parseCsv(body.csv);
  else if (Array.isArray(body.students)) rows = body.students;
  if (!rows.length) throw new HttpError(400, 'Aucune ligne à importer (fournir « students » ou « csv »).');
  if (rows.length > 2000) throw new HttpError(413, 'Maximum 2000 lignes par import.');

  const classes = await db.query('SELECT id, name FROM classes WHERE tenant_id = $1', [req.tenantId]);
  const classByName = Object.fromEntries(classes.rows.map((c) => [norm(c.name), c.id]));

  const batch = await db.query(
    `INSERT INTO import_batches (tenant_id, kind, total_rows, created_by) VALUES ($1, 'eleves', $2, $3)
     RETURNING id, status, total_rows, created_at`,
    [req.tenantId, rows.length, req.user.id]);

  const errors = [];
  let created = 0;
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const first = String(r.first_name || r.prenom || '').trim();
    const last = String(r.last_name || r.nom || '').trim();
    const matricule = String(r.matricule || '').trim();
    const className = r.class || r.classe || '';
    if (!first || !last || !matricule) { errors.push({ line: i + 2, message: 'Nom, prénom et matricule obligatoires.' }); continue; }
    const classId = className ? classByName[norm(className)] : null;
    if (className && !classId) { errors.push({ line: i + 2, message: `Classe inconnue : ${className}` }); continue; }
    try {
      await db.query(
        `INSERT INTO students (tenant_id, matricule, first_name, last_name, date_of_birth, gender, class_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')`,
        [req.tenantId, matricule, first, last,
          /^\d{4}-\d{2}-\d{2}$/.test(String(r.date_of_birth || r.naissance || '')) ? r.date_of_birth || r.naissance : null,
          ['M', 'F'].includes(String(r.gender || r.sexe || '').toUpperCase()) ? String(r.gender || r.sexe).toUpperCase() : null,
          classId]);
      created += 1;
    } catch (e) {
      errors.push({ line: i + 2, message: e.code === '23505' ? `Matricule déjà utilisé : ${matricule}` : 'Ligne refusée.' });
    }
  }
  await db.query(
    `UPDATE import_batches SET status = 'termine', created_rows = $2, failed_rows = $3, errors = $4, finished_at = now()
      WHERE id = $1 AND tenant_id = $5`,
    [batch.rows[0].id, created, errors.length, JSON.stringify(errors.slice(0, 200)), req.tenantId]);
  await audit(req, { action: 'students.import', entity: 'import_batch', entityId: batch.rows[0].id, details: { created, failed: errors.length } });
  res.status(201).json({ data: { id: batch.rows[0].id, total: rows.length, created, failed: errors.length, errors: errors.slice(0, 50) } });
}));

router.get('/imports', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const r = await db.query(
    `SELECT id, kind, status, total_rows, created_rows, failed_rows, created_at, finished_at
       FROM import_batches WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [req.tenantId, limit, offset]);
  res.json({ data: r.rows });
}));

router.get('/imports/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const r = await db.query('SELECT * FROM import_batches WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Lot introuvable.');
  res.json({ data: r.rows[0] });
}));

// Passage / redoublement : déplace les élèves d'une classe vers une autre (ou les marque diplômés).
router.post('/progression', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    from_class_id: { type: 'uuid', required: true },
    to_class_id: { type: 'uuid', nullable: true },
    kind: { type: 'enum', required: true, values: ['passage', 'redoublement', 'diplome'] },
    school_year: { type: 'string', required: true, max: 20 }
  });
  if (errors.length) return invalid(res, errors);
  if (values.kind !== 'diplome' && !values.to_class_id) throw new HttpError(400, 'Classe de destination obligatoire.');
  if (values.to_class_id === values.from_class_id) throw new HttpError(400, 'La destination doit être différente.');
  const out = await db.withTransaction(async (client) => {
    const from = await client.query('SELECT 1 FROM classes WHERE id = $1 AND tenant_id = $2', [values.from_class_id, req.tenantId]);
    if (!from.rows.length) throw new HttpError(422, 'Classe d\u2019origine introuvable.');
    if (values.to_class_id) {
      const to = await client.query('SELECT 1 FROM classes WHERE id = $1 AND tenant_id = $2', [values.to_class_id, req.tenantId]);
      if (!to.rows.length) throw new HttpError(422, 'Classe de destination introuvable.');
    }
    const students = await client.query(
      "SELECT id FROM students WHERE tenant_id = $1 AND class_id = $2 AND deleted_at IS NULL AND status = 'active'",
      [req.tenantId, values.from_class_id]);
    if (values.kind === 'diplome') {
      await client.query("UPDATE students SET status = 'diplome' WHERE tenant_id = $1 AND class_id = $2 AND deleted_at IS NULL AND status = 'active'",
        [req.tenantId, values.from_class_id]);
    } else {
      await client.query('UPDATE students SET class_id = $3 WHERE tenant_id = $1 AND class_id = $2 AND deleted_at IS NULL AND status = $4',
        [req.tenantId, values.from_class_id, values.to_class_id, 'active']);
    }
    const p = await client.query(
      `INSERT INTO academic_progressions (tenant_id, school_year, kind, from_class_id, to_class_id, students_count, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, kind, students_count, created_at`,
      [req.tenantId, values.school_year, values.kind, values.from_class_id, values.to_class_id || null, students.rows.length, req.user.id]);
    return p.rows[0];
  });
  await audit(req, { action: 'students.progression', entity: 'academic_progression', entityId: out.id, details: { kind: values.kind } });
  res.status(201).json({ data: out });
}));

router.get('/progressions', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT p.id, p.school_year, p.kind, p.from_class_id, fc.name AS from_class, p.to_class_id, tc.name AS to_class,
            p.students_count, p.created_at
       FROM academic_progressions p
       LEFT JOIN classes fc ON fc.id = p.from_class_id AND fc.tenant_id = p.tenant_id
       LEFT JOIN classes tc ON tc.id = p.to_class_id AND tc.tenant_id = p.tenant_id
      WHERE p.tenant_id = $1 ORDER BY p.created_at DESC LIMIT 100`, [req.tenantId]);
  res.json({ data: r.rows });
}));

module.exports = router;
