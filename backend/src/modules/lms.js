// LMS — cours en ligne : cours, leçons, inscriptions, progression (ordonnance Art. 27).
//
// Routes :
//   GET/POST /api/lms/courses            · GET /:id (leçons) · PATCH /:id · POST /:id/publish
//   POST     /api/lms/courses/:id/lessons · PATCH /api/lms/lessons/:id · DELETE /api/lms/lessons/:id
//   POST     /api/lms/courses/:id/enroll  : inscrire des élèves (liste ou toute la classe)
//   GET      /api/lms/courses/:id/progress: progression par élève
//   POST     /api/lms/lessons/:id/complete: marquer une leçon terminée (élève / enseignant)

const express = require('express');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, pageParams, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');
const { loadClassScope, assertClassInScope, assertStudentInScope, classClause } = require('../utils/scopes');

const router = express.Router();
router.use(loadClassScope('grades'));
const write = requireWrite('grades');
async function assertCourseScope(req, courseId) {
  const course = await db.query('SELECT id, class_id FROM lms_courses WHERE id = $1 AND tenant_id = $2', [courseId, req.tenantId]);
  if (!course.rows.length) throw new HttpError(404, 'Cours introuvable.');
  await assertClassInScope(req, course.rows[0].class_id, 'grades');
  return course.rows[0];
}
function courseScopeClause(req, alias, ph) { return classClause(req.classScope, `${alias}.class_id`, ph); }

router.get('/courses', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const params = [req.tenantId];
  let where = 'c.tenant_id = $1';
  const scoped = courseScopeClause(req, 'c', (value) => { params.push(value); return `$${params.length}`; });
  if (scoped) where += ` AND ${scoped}`;
  if (['brouillon', 'publie', 'archive'].includes(req.query.status)) { params.push(req.query.status); where += ` AND c.status = $${params.length}`; }
  if (req.query.class_id && isUuid(req.query.class_id)) { params.push(req.query.class_id); where += ` AND c.class_id = $${params.length}`; }
  const r = await db.query(
    `SELECT c.id, c.title, c.description, c.class_id, cl.name AS class_name, c.status, c.created_at,
            (SELECT count(*)::int FROM lms_lessons l WHERE l.course_id = c.id AND l.tenant_id = c.tenant_id) AS lessons,
            (SELECT count(*)::int FROM lms_enrollments e WHERE e.course_id = c.id AND e.tenant_id = c.tenant_id) AS students
       FROM lms_courses c LEFT JOIN classes cl ON cl.id = c.class_id AND cl.tenant_id = c.tenant_id
      WHERE ${where} ORDER BY c.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  res.json({ data: r.rows });
}));

router.get('/courses/:id', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertCourseScope(req, req.params.id);
  const c = await db.query('SELECT * FROM lms_courses WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  const lessons = await db.query(
    'SELECT id, title, content, position, resource_url, created_at FROM lms_lessons WHERE course_id = $1 AND tenant_id = $2 ORDER BY position',
    [req.params.id, req.tenantId]);
  res.json({ data: { ...c.rows[0], lessons: lessons.rows } });
}));

router.post('/courses', write, wrap(async (req, res) => {
  const { values, errors } = validate(req.body, {
    title: { type: 'string', required: true, max: 200 },
    description: { type: 'text', max: 4000, nullable: true },
    class_id: { type: 'uuid', nullable: true },
    teacher_id: { type: 'uuid', nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  if (req.classScope !== null && req.classScope !== undefined) {
    await assertClassInScope(req, values.class_id, 'grades');
    const own = await db.query('SELECT t.id FROM teachers t JOIN users u ON u.tenant_id = t.tenant_id AND lower(u.email) = lower(t.email) WHERE u.id = $1 AND t.tenant_id = $2 LIMIT 1', [req.user.id, req.tenantId]);
    if (!own.rows.length || own.rows[0].id !== values.teacher_id) throw new HttpError(403, 'Vous ne pouvez créer un cours qu’en votre nom.');
  }
  const r = await db.query(
    `INSERT INTO lms_courses (tenant_id, title, description, class_id, teacher_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, status, created_at`,
    [req.tenantId, values.title, values.description || null, values.class_id || null, values.teacher_id || null, req.user.id]);
  await audit(req, { action: 'lms_course.create', entity: 'lms_course', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/courses/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertCourseScope(req, req.params.id);
  const { values, errors } = validate(req.body, {
    title: { type: 'string', max: 200 },
    description: { type: 'text', max: 4000, nullable: true },
    status: { type: 'enum', values: ['brouillon', 'publie', 'archive'] }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  const r = await db.query(
    `UPDATE lms_courses SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}
      WHERE id = $1 AND tenant_id = $2 RETURNING id, title, status`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]);
  if (!r.rows.length) throw new HttpError(404, 'Cours introuvable.');
  await audit(req, { action: 'lms_course.update', entity: 'lms_course', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

router.post('/courses/:id/publish', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertCourseScope(req, req.params.id);
  const n = await db.query('SELECT count(*)::int AS n FROM lms_lessons WHERE course_id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!n.rows[0].n) throw new HttpError(409, 'Un cours sans leçon ne peut pas être publié.');
  const r = await db.query("UPDATE lms_courses SET status = 'publie' WHERE id = $1 AND tenant_id = $2 RETURNING id, status",
    [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Cours introuvable.');
  await audit(req, { action: 'lms_course.publish', entity: 'lms_course', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

router.post('/courses/:id/lessons', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertCourseScope(req, req.params.id);
  const { values, errors } = validate(req.body, {
    title: { type: 'string', required: true, max: 200 },
    content: { type: 'text', max: 20000, nullable: true },
    position: { type: 'int', min: 1, max: 1000 },
    resource_url: { type: 'url', nullable: true }
  });
  if (errors.length) return invalid(res, errors);
  const c = await db.query('SELECT 1 FROM lms_courses WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!c.rows.length) throw new HttpError(404, 'Cours introuvable.');
  const pos = values.position || (Number((await db.query('SELECT COALESCE(MAX(position), 0) AS p FROM lms_lessons WHERE course_id = $1 AND tenant_id = $2', [req.params.id, req.tenantId])).rows[0].p) + 1);
  const r = await db.query(
    `INSERT INTO lms_lessons (tenant_id, course_id, title, content, position, resource_url)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, position`,
    [req.tenantId, req.params.id, values.title, values.content || null, pos, values.resource_url || null]);
  await audit(req, { action: 'lms_lesson.create', entity: 'lms_lesson', entityId: r.rows[0].id });
  res.status(201).json({ data: r.rows[0] });
}));

router.patch('/lessons/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const lessonCourse = await db.query('SELECT course_id FROM lms_lessons WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!lessonCourse.rows.length) throw new HttpError(404, 'Leçon introuvable.');
  await assertCourseScope(req, lessonCourse.rows[0].course_id);
  const { values, errors } = validate(req.body, {
    title: { type: 'string', max: 200 },
    content: { type: 'text', max: 20000, nullable: true },
    position: { type: 'int', min: 1, max: 1000 },
    resource_url: { type: 'url', nullable: true }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  const r = await db.query(
    `UPDATE lms_lessons SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}
      WHERE id = $1 AND tenant_id = $2 RETURNING id, title, position`,
    [req.params.id, req.tenantId, ...cols.map((c) => values[c])]);
  if (!r.rows.length) throw new HttpError(404, 'Leçon introuvable.');
  await audit(req, { action: 'lms_lesson.update', entity: 'lms_lesson', entityId: req.params.id });
  res.json({ data: r.rows[0] });
}));

router.delete('/lessons/:id', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const lessonCourse = await db.query('SELECT course_id FROM lms_lessons WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!lessonCourse.rows.length) throw new HttpError(404, 'Leçon introuvable.');
  await assertCourseScope(req, lessonCourse.rows[0].course_id);
  const r = await db.query('DELETE FROM lms_lessons WHERE id = $1 AND tenant_id = $2 RETURNING id', [req.params.id, req.tenantId]);
  if (!r.rows.length) throw new HttpError(404, 'Leçon introuvable.');
  await audit(req, { action: 'lms_lesson.delete', entity: 'lms_lesson', entityId: req.params.id });
  res.json({ data: { id: req.params.id } });
}));

// Inscription : liste d'élèves explicite, ou toute la classe du cours si « all_class » est vrai.
router.post('/courses/:id/enroll', write, wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const c = { rows: [await assertCourseScope(req, req.params.id)] };
  let ids = Array.isArray(req.body && req.body.student_ids) ? req.body.student_ids.filter(isUuid) : [];
  if (req.body && req.body.all_class === true) {
    if (!c.rows[0].class_id) throw new HttpError(409, 'Ce cours n\u2019est rattaché à aucune classe.');
    const s = await db.query("SELECT id FROM students WHERE tenant_id = $1 AND class_id = $2 AND deleted_at IS NULL AND status = 'active'",
      [req.tenantId, c.rows[0].class_id]);
    ids = s.rows.map((x) => x.id);
  }
  if (!ids.length) throw new HttpError(400, 'Aucun élève à inscrire.');
  if (req.classScope !== null && req.classScope !== undefined) {
    const allowed = await db.query('SELECT id FROM students WHERE tenant_id = $1 AND id = ANY($2::uuid[]) AND class_id = ANY($3::uuid[])', [req.tenantId, ids, req.classScope]);
    if (allowed.rows.length !== new Set(ids).size) throw new HttpError(404, 'Un ou plusieurs élèves sont introuvables.');
  }
  let enrolled = 0;
  for (const id of ids) {
    const r = await db.query(
      `INSERT INTO lms_enrollments (tenant_id, course_id, student_id) VALUES ($1, $2, $3)
       ON CONFLICT (tenant_id, course_id, student_id) DO NOTHING RETURNING id`,
      [req.tenantId, req.params.id, id]);
    if (r.rows.length) enrolled += 1;
  }
  await audit(req, { action: 'lms.enroll', entity: 'lms_course', entityId: req.params.id, details: { enrolled } });
  res.json({ data: { enrolled } });
}));

router.get('/courses/:id/progress', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  await assertCourseScope(req, req.params.id);
  const r = await db.query(
    `SELECT e.id AS enrollment_id, e.student_id, s.matricule, s.first_name || ' ' || s.last_name AS student_name,
            (SELECT count(*)::int FROM lms_lessons l WHERE l.course_id = e.course_id AND l.tenant_id = e.tenant_id) AS total_lessons,
            (SELECT count(*)::int FROM lms_progress p WHERE p.enrollment_id = e.id AND p.tenant_id = e.tenant_id) AS completed_lessons
       FROM lms_enrollments e JOIN students s ON s.id = e.student_id AND s.tenant_id = e.tenant_id
      WHERE e.course_id = $1 AND e.tenant_id = $2 ORDER BY s.last_name`, [req.params.id, req.tenantId]);
  res.json({ data: r.rows });
}));

router.post('/lessons/:id/complete', wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const studentId = req.body && req.body.student_id;
  if (!isUuid(studentId)) throw new HttpError(400, '« student_id » obligatoire.');
  await assertStudentInScope(req, studentId, 'grades');
  const l = await db.query('SELECT course_id FROM lms_lessons WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
  if (!l.rows.length) throw new HttpError(404, 'Leçon introuvable.');
  await assertCourseScope(req, l.rows[0].course_id);
  const e = await db.query('SELECT id FROM lms_enrollments WHERE course_id = $1 AND student_id = $2 AND tenant_id = $3',
    [l.rows[0].course_id, studentId, req.tenantId]);
  if (!e.rows.length) throw new HttpError(409, 'Cet élève n\u2019est pas inscrit au cours.');
  const r = await db.query(
    `INSERT INTO lms_progress (tenant_id, enrollment_id, lesson_id, score) VALUES ($1, $2, $3, $4)
     ON CONFLICT (tenant_id, enrollment_id, lesson_id) DO UPDATE SET completed_at = now(), score = EXCLUDED.score
     RETURNING id, completed_at`,
    [req.tenantId, e.rows[0].id, req.params.id, req.body.score === undefined ? null : Number(req.body.score)]);
  await audit(req, { action: 'lms.lesson.complete', entity: 'lms_progress', entityId: r.rows[0].id });
  res.json({ data: r.rows[0] });
}));

module.exports = router;
