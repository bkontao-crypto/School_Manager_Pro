// Périmètres de données par rôle (table permission_scopes, gérée par /api/access/scopes) : N-009 et N-015 de l'audit.
//
// Règle : si AUCUN périmètre n'est défini pour le rôle sur le module, aucune restriction (comportement historique).
// Dès qu'un périmètre « classe » ou « niveau » existe pour ce rôle et ce module, le rôle ne voit que les élèves de ces classes.
// Un périmètre « etablissement » lève la restriction. L'administrateur n'est jamais restreint.
// scope_value d'une classe = identifiant ou nom de la classe ; d'un niveau = valeur de classes.level.
// Les périmètres « periode » ne sont pas évalués ici.

const db = require('./db');
const { HttpError } = require('./http');

// null = aucune restriction ; sinon tableau d'identifiants de classes autorisées (éventuellement vide : rien de visible).
async function allowedClassIds(req, module) {
  if (!req.user || req.user.role === 'admin') return null;
  req._classScopes = req._classScopes || {};
  if (req._classScopes[module] !== undefined) return req._classScopes[module];
  const sc = await db.query(
    `SELECT scope_type, scope_value FROM permission_scopes
      WHERE tenant_id = $1 AND role = $2 AND module = $3 AND scope_type IN ('classe', 'niveau', 'etablissement')`,
    [req.tenantId, req.user.role, module]
  );
  let out = null;
  if (sc.rows.length && !sc.rows.some((r) => r.scope_type === 'etablissement')) {
    const names = sc.rows.filter((r) => r.scope_type === 'classe' && r.scope_value).map((r) => r.scope_value);
    const levels = sc.rows.filter((r) => r.scope_type === 'niveau' && r.scope_value).map((r) => r.scope_value);
    const cl = await db.query(
      `SELECT id FROM classes WHERE tenant_id = $1 AND (id::text = ANY($2::text[]) OR name = ANY($2::text[]) OR level = ANY($3::text[]))`,
      [req.tenantId, names, levels]
    );
    out = cl.rows.map((r) => r.id);
  }
  req._classScopes[module] = out;
  return out;
}

// Middleware : charge le périmètre dans req.classScope (utilisable ensuite par les fonctions `scope` synchrones).
const loadClassScope = (module) => async (req, res, next) => {
  try { req.classScope = await allowedClassIds(req, module); next(); } catch (e) { next(e); }
};

// Clause SQL sur une expression d'identifiant de classe d'élève ; null si aucune restriction. `ph` ajoute un paramètre.
function classClause(classScope, classExpr, ph) {
  if (classScope === null || classScope === undefined) return null;
  return `${classExpr} = ANY(${ph(classScope)}::uuid[])`;
}

// Refuse (404, comme un élève inexistant) l'accès à un élève hors périmètre.
async function assertStudentInScope(req, studentId, module) {
  const ids = await allowedClassIds(req, module);
  if (ids === null) return;
  const r = await db.query('SELECT class_id FROM students WHERE id = $1 AND tenant_id = $2', [studentId, req.tenantId]);
  if (!r.rows.length || !ids.includes(r.rows[0].class_id)) throw new HttpError(404, 'Élève introuvable.');
}

module.exports = { allowedClassIds, loadClassScope, classClause, assertStudentInScope };
