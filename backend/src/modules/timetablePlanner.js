// Emploi du temps intelligent : disponibilités, volumes horaires, génération sans conflit, publication.
//
// Routes :
//   GET/POST /api/timetable/availability            · DELETE /availability/:id
//   GET/PUT  /api/timetable/limits                  : volume horaire maximal par enseignant
//   POST     /api/timetable/generate                : générer un emploi du temps pour une classe
//   GET      /api/timetable/conflicts               : conflits détectés (enseignant / salle / classe)
//   POST     /api/timetable/publish                 : publier la version courante
//   GET      /api/timetable/publications            : historique des publications

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');
const { loadClassScope, assertClassInScope } = require('../utils/scopes');

const router = express.Router();
router.use(loadClassScope('timetable'));
const write = requireWrite('timetable');
async function ownTeacherId(req) {
  if (!req.user || req.user.role !== 'teacher') return null;
  const r = await db.query(`SELECT t.id FROM teachers t JOIN users u ON u.tenant_id = t.tenant_id AND lower(u.email) = lower(t.email) WHERE u.id = $1 AND t.tenant_id = $2 LIMIT 1`, [req.user.id, req.tenantId]);
  return r.rows[0] ? r.rows[0].id : false;
}
async function assertOwnTeacher(req, teacherId) {
  const own = await ownTeacherId(req);
  if (own !== null && (!own || own !== teacherId)) throw new HttpError(404, 'Enseignant introuvable.');
}

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

router.get('/availability', wrap(async (req, res) => {
  const params = [req.tenantId];
  let where = 'a.tenant_id = $1';
  if (req.query.teacher_id && isUuid(req.query.teacher_id)) { params.push(req.query.teacher_id); where += ` AND a.teacher_id = $${params.length}`; }
  const ownId = await ownTeacherId(req);
  if (ownId !== null) { params.push(ownId || '00000000-0000-0000-0000-000000000000'); where += ` AND a.teacher_id = $${params.length}`; }
  const r = await db.query(
    `SELECT a.id, a.teacher_id, t.first_name || ' ' || t.last_name AS teacher_name, a.day_of_week, a.start_time, a.end_time, a.kind
       FROM teacher_availability a JOIN teachers t ON t.id = a.teacher_id AND t.tenant_id = a.tenant_id
      WHERE ${where} ORDER BY a.teacher_id, a.day_of_week, a.start_time`, params);
  res.json({ data: r.rows });
}));

router.post('/availability', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    teacher_id: { type: 'uuid', required: true },
    day_of_week: { type: 'int', required: true, min: 1, max: 7 },
    start_time: { type: 'time', required: true },
    end_time: { type: 'time', required: true },
    kind: { type: 'enum', values: ['disponible', 'indisponible'], default: 'disponible' }
  });
  if (errors.length) return invalid(res, errors);
  await assertOwnTeacher(req, values.teacher_id);
  if (values.end_time <= values.start_time) throw new HttpError(400, 'L\u2019heure de fin doit suivre l\u2019heure de début.');
  const t = await db.query('SELECT 1 FROM teachers WHERE id = $1 AND tenant_id = $2', [values.teacher_id, req.tenantId]);
  if (!t.rows.length) throw new HttpError(422, 'Enseignant introuvable.');
  const r = await db.query(
    `INSERT INTO teacher_availability (tenant_id, teacher_id, day_of_week, start_time, end_time, kind)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, teacher_id, day_of_week, start_time, end_time, kind`,
    [req.tenantId, values.teacher_id, values.day_of_week, values.start_time, values.end_time, values.kind]);
  await audit(req, { action: 'availability.create', entity: 'teacher_availability', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.delete('/availability/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  if (req.user.role === 'teacher') {
    const ownId = await ownTeacherId(req);
    if (!ownId) throw new HttpError(404, 'Disponibilité introuvable.');
    const own = await db.query('SELECT 1 FROM teacher_availability WHERE id = $1 AND tenant_id = $2 AND teacher_id = $3', [req.params.id, req.tenantId, ownId]);
    if (!own.rows.length) throw new HttpError(404, 'Disponibilité introuvable.');
  }
  const r = await db.query('DELETE FROM teacher_availability WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Disponibilité introuvable.');
  await audit(req, { action: 'availability.delete', entity: 'teacher_availability', entityId: req.params.id });
  res.json({ data: { id: req.params.id } });
}));

router.get('/limits', wrap(async (req, res) => {
  const ownId = await ownTeacherId(req); const params = [req.tenantId]; let where = 'l.tenant_id = $1';
  if (ownId !== null) { params.push(ownId || '00000000-0000-0000-0000-000000000000'); where += ' AND l.teacher_id = $2'; }
  const r = await db.query(
    `SELECT l.teacher_id, t.first_name || ' ' || t.last_name AS teacher_name, l.max_weekly_hours::float8 AS max_weekly_hours
       FROM teacher_hour_limits l JOIN teachers t ON t.id = l.teacher_id AND t.tenant_id = l.tenant_id
      WHERE ${where} ORDER BY t.last_name`, params);
  res.json({ data: r.rows });
}));

router.put('/limits', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    teacher_id: { type: 'uuid', required: true },
    max_weekly_hours: { type: 'number', required: true, min: 1, max: 60 }
  });
  if (errors.length) return invalid(res, errors);
  await assertOwnTeacher(req, values.teacher_id);
  await db.query(
    `INSERT INTO teacher_hour_limits (tenant_id, teacher_id, max_weekly_hours) VALUES ($1, $2, $3)
     ON CONFLICT (tenant_id, teacher_id) DO UPDATE SET max_weekly_hours = EXCLUDED.max_weekly_hours`,
    [req.tenantId, values.teacher_id, values.max_weekly_hours]);
  await audit(req, { action: 'hour_limit.upsert', entity: 'teacher_hour_limit', details: { teacher_id: values.teacher_id } });
  res.json({ data: { teacher_id: values.teacher_id, max_weekly_hours: values.max_weekly_hours } });
}));

// Génération : place les créneaux demandés en évitant les conflits d'enseignant, de salle et de classe,
// en respectant les disponibilités et le volume horaire maximal. Retourne les créneaux placés et les refusés.
router.post('/generate', write, wrap(async (req, res) => {
  const body = req.body || {};
  const classId = body.class_id;
  if (!isUuid(classId)) throw new HttpError(400, '« class_id » obligatoire.');
  const slots = Array.isArray(body.slots) ? body.slots : [];
  if (!slots.length) throw new HttpError(400, 'Aucun créneau à placer.');
  const cl = await db.query('SELECT 1 FROM classes WHERE id = $1 AND tenant_id = $2', [classId, req.tenantId]);
  if (!cl.rows.length) throw new HttpError(422, 'Classe introuvable.');
  await assertClassInScope(req, classId, 'timetable');
  const ownTeacher = await ownTeacherId(req);

  const existing = await db.query(
    `SELECT teacher_id, room, day_of_week, start_time, end_time FROM timetable_slots WHERE tenant_id = $1`, [req.tenantId]);
  const busy = existing.rows.map((r) => ({
    teacher: r.teacher_id, room: r.room, day: Number(r.day_of_week),
    start: String(r.start_time).slice(0, 5), end: String(r.end_time).slice(0, 5)
  }));
  const avail = await db.query('SELECT teacher_id, day_of_week, start_time, end_time, kind FROM teacher_availability WHERE tenant_id = $1', [req.tenantId]);
  const limits = await db.query('SELECT teacher_id, max_weekly_hours::float8 AS max FROM teacher_hour_limits WHERE tenant_id = $1', [req.tenantId]);
  const limitBy = Object.fromEntries(limits.rows.map((r) => [r.teacher_id, Number(r.max)]));
  const load = {};
  for (const b of busy) if (b.teacher) load[b.teacher] = (load[b.teacher] || 0) + 1;

  const overlaps = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;
  const placed = []; const rejected = [];
  for (const s of slots) {
    const day = Number(s.day_of_week);
    const start = String(s.start_time || '').slice(0, 5);
    const end = String(s.end_time || '').slice(0, 5);
    const teacher = s.teacher_id && isUuid(s.teacher_id) ? s.teacher_id : null;
    const room = s.room ? String(s.room).slice(0, 60) : null;
    if (!(day >= 1 && day <= 7) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || end <= start) {
      rejected.push({ slot: s, reason: 'Créneau invalide.' }); continue;
    }
    if (ownTeacher !== null && (!ownTeacher || teacher !== ownTeacher)) { rejected.push({ slot: s, reason: 'Enseignant hors de votre périmètre.' }); continue; }
    if (teacher) {
      const blocked = avail.rows.some((a) => a.teacher_id === teacher && Number(a.day_of_week) === day && a.kind === 'indisponible'
        && overlaps(start, end, String(a.start_time).slice(0, 5), String(a.end_time).slice(0, 5)));
      if (blocked) { rejected.push({ slot: s, reason: 'Enseignant indisponible.' }); continue; }
      if (limitBy[teacher] !== undefined && (load[teacher] || 0) >= limitBy[teacher]) {
        rejected.push({ slot: s, reason: 'Volume horaire maximal atteint.' }); continue;
      }
    }
    const clash = busy.some((b) => b.day === day && overlaps(start, end, b.start, b.end)
      && ((teacher && b.teacher === teacher) || (room && b.room === room)));
    if (clash) { rejected.push({ slot: s, reason: 'Conflit d\u2019enseignant ou de salle.' }); continue; }
    busy.push({ teacher, room, day, start, end });
    if (teacher) load[teacher] = (load[teacher] || 0) + 1;
    placed.push({ ...s, day_of_week: day, start_time: start, end_time: end, teacher_id: teacher, room });
  }
  res.json({ data: { placed, rejected, class_id: classId } });
}));

router.get('/conflicts', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT a.id AS a_id, b.id AS b_id, a.day_of_week, a.start_time, a.end_time,
            a.teacher_id, a.room, a.class_id
       FROM timetable_slots a JOIN timetable_slots b
         ON a.tenant_id = b.tenant_id AND a.id < b.id AND a.day_of_week = b.day_of_week
        AND a.start_time < b.end_time AND b.start_time < a.end_time
        AND ((a.teacher_id IS NOT NULL AND a.teacher_id = b.teacher_id) OR (a.room IS NOT NULL AND a.room = b.room))
      WHERE a.tenant_id = $1
        AND ($2::uuid[] IS NULL OR (a.class_id = ANY($2::uuid[]) AND b.class_id = ANY($2::uuid[])))
      LIMIT 200`, [req.tenantId, req.classScope === null || req.classScope === undefined ? null : req.classScope]);
  res.json({ data: r.rows });
}));

router.post('/publish', write, wrap(async (req, res) => {
  const classId = req.body && req.body.class_id;
  if (classId && !isUuid(classId)) throw new HttpError(400, 'Identifiant de classe invalide.');
  if (req.classScope !== null && req.classScope !== undefined && !classId) throw new HttpError(404, 'Publication introuvable.');
  if (classId) await assertClassInScope(req, classId, 'timetable');
  const prev = await db.query(
    'SELECT COALESCE(MAX(version), 0) AS v FROM timetable_publications WHERE tenant_id = $1 AND class_id IS NOT DISTINCT FROM $2',
    [req.tenantId, classId || null]);
  const version = Number(prev.rows[0].v) + 1;
  const r = await db.query(
    `INSERT INTO timetable_publications (tenant_id, class_id, version, published_by, note)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, class_id, version, published_at`,
    [req.tenantId, classId || null, version, req.user.id, (req.body && req.body.note) || null]);
  await audit(req, { action: 'timetable.publish', entity: 'timetable_publication', entityId: r.rows[0].id, details: { version } });
  res.status(201).json({ data: r.rows[0] });
}));

router.get('/publications', wrap(async (req, res) => {
  const params = [req.tenantId]; let where = 'p.tenant_id = $1';
  if (req.classScope !== null && req.classScope !== undefined) { params.push(req.classScope); where += ' AND p.class_id = ANY($2::uuid[])'; }
  const r = await db.query(
    `SELECT p.id, p.class_id, c.name AS class_name, p.version, p.published_at, p.note, u.full_name AS published_by_name
       FROM timetable_publications p LEFT JOIN classes c ON c.id = p.class_id AND c.tenant_id = p.tenant_id
       LEFT JOIN users u ON u.id = p.published_by AND u.tenant_id = p.tenant_id
      WHERE ${where} ORDER BY p.published_at DESC LIMIT 100`, params);
  res.json({ data: r.rows });
}));

module.exports = router;
module.exports.DAYS = DAYS;
