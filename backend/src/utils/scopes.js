// Périmètres de données par rôle (table permission_scopes, gérée par /api/access/scopes).
//
// Pour les enseignants, le périmètre est toujours limité aux classes réellement affectées dans
// class_teachers ou timetable_slots. Les restrictions de rôle (classe/niveau) réduisent encore
// ce périmètre ; elles ne peuvent jamais l'élargir. Sans fiche enseignant ou affectation, l'enseignant
// ne voit aucun élève. Pour les autres rôles, l'absence de périmètre conserve le comportement historique.

const db = require('./db');
const { HttpError } = require('./http');

async function assignedTeacherClasses(req) {
  const teacher = await db.query(
    `SELECT t.id
       FROM teachers t
       JOIN users u ON u.tenant_id = t.tenant_id AND lower(u.email) = lower(t.email)
      WHERE u.id = $1 AND t.tenant_id = $2
      LIMIT 1`,
    [req.user.id, req.tenantId]
  );
  if (!teacher.rows.length) return [];

  const assigned = await db.query(
    `SELECT DISTINCT c.id
       FROM classes c
      WHERE c.tenant_id = $1
        AND (
          EXISTS (
            SELECT 1
              FROM class_teachers ct
              JOIN teachers t ON t.id = ct.teacher_id AND t.tenant_id = c.tenant_id
             WHERE ct.tenant_id = c.tenant_id
               AND ct.class_id = c.id
               AND ct.teacher_id = $2
          )
          OR EXISTS (
            SELECT 1
              FROM timetable_slots ts
             WHERE ts.tenant_id = c.tenant_id
               AND ts.class_id = c.id
               AND ts.teacher_id = $2
          )
        )
      ORDER BY c.id`,
    [req.tenantId, teacher.rows[0].id]
  );
  return assigned.rows.map((r) => r.id);
}

// null = aucune restriction ; sinon tableau des identifiants de classes autorisées (éventuellement vide).
async function allowedClassIds(req, module) {
  if (!req.user || req.user.role === 'admin') return null;
  req._classScopes = req._classScopes || {};
  if (req._classScopes[module] !== undefined) return req._classScopes[module];

  const sc = await db.query(
    `SELECT scope_type, scope_value FROM permission_scopes
      WHERE tenant_id = $1 AND role = $2 AND module = $3
        AND scope_type IN ('classe', 'niveau', 'etablissement')`,
    [req.tenantId, req.user.role, module]
  );

  let explicit = null;
  if (sc.rows.length && !sc.rows.some((r) => r.scope_type === 'etablissement')) {
    const names = sc.rows.filter((r) => r.scope_type === 'classe' && r.scope_value).map((r) => r.scope_value);
    const levels = sc.rows.filter((r) => r.scope_type === 'niveau' && r.scope_value).map((r) => r.scope_value);
    const cl = await db.query(
      `SELECT id FROM classes
        WHERE tenant_id = $1
          AND (id::text = ANY($2::text[]) OR name = ANY($2::text[]) OR level = ANY($3::text[]))`,
      [req.tenantId, names, levels]
    );
    explicit = cl.rows.map((r) => r.id);
  }

  let out = explicit;
  if (req.user.role === 'teacher') {
    const assigned = await assignedTeacherClasses(req);
    // Une portée explicite peut réduire les classes affectées, jamais accorder toutes les classes.
    out = explicit === null ? assigned : assigned.filter((id) => explicit.includes(id));
  }

  req._classScopes[module] = out;
  return out;
}

// Middleware : charge le périmètre dans req.classScope (utilisable ensuite par les fonctions scope synchrones).
const loadClassScope = (module) => async (req, res, next) => {
  try { req.classScope = await allowedClassIds(req, module); next(); } catch (e) { next(e); }
};

// Clause SQL sur une expression d'identifiant de classe d'élève ; null si aucune restriction.
function classClause(classScope, classExpr, ph) {
  if (classScope === null || classScope === undefined) return null;
  return `${classExpr} = ANY(${ph(classScope)}::uuid[])`;
}

// Refuse (404) l'accès à une classe hors périmètre.
async function assertClassInScope(req, classId, module, { allowNull = false } = {}) {
  const ids = await allowedClassIds(req, module);
  if (ids === null) return;
  if (!classId) { if (allowNull) return; throw new HttpError(404, 'Ressource introuvable.'); }
  if (!ids.includes(classId)) throw new HttpError(404, 'Ressource introuvable.');
}

// Refuse (404, comme un élève inexistant) l'accès à un élève hors périmètre.
async function assertStudentInScope(req, studentId, module) {
  const ids = await allowedClassIds(req, module);
  if (ids === null) return;
  const r = await db.query('SELECT class_id FROM students WHERE id = $1 AND tenant_id = $2', [studentId, req.tenantId]);
  if (!r.rows.length || !ids.includes(r.rows[0].class_id)) throw new HttpError(404, 'Élève introuvable.');
}

module.exports = { allowedClassIds, loadClassScope, classClause, assertClassInScope, assertStudentInScope };