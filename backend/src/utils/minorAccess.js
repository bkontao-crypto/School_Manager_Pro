// Journal de consultation des dossiers de mineurs (ordonnance Art. 71).
//
// Toute lecture d'un dossier d'élève mineur laisse une trace : qui, quel élève, quelle route, quand, d'où.
// L'écriture est « au mieux » : un échec de journalisation ne doit jamais empêcher un enseignant de consulter
// un dossier dont il a besoin. L'échec est signalé sur la sortie d'erreur.
//
// Ce module ne journalise QUE les mineurs : la date de naissance est lue en base, jamais fournie par le client.

const db = require('./db');

// Âge révolu à une date donnée. Une date de naissance absente ne permet pas de conclure : on ne journalise pas.
function ageAt(birthDate, at = new Date()) {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  let age = at.getFullYear() - b.getFullYear();
  const m = at.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < b.getDate())) age -= 1;
  return age;
}

const isMinor = (birthDate, at) => {
  const a = ageAt(birthDate, at);
  return a !== null && a < 18;
};

// Enregistre une consultation. `action` décrit la nature de la lecture (dossier, bulletin, présences…).
async function logMinorAccess(req, { studentId, action, route }) {
  try {
    if (!studentId) return;
    const r = await db.query('SELECT date_of_birth FROM students WHERE id = $1 AND tenant_id = $2', [studentId, req.tenantId]);
    if (!r.rows.length || !isMinor(r.rows[0].date_of_birth)) return;
    await db.query(
      `INSERT INTO minor_record_access (tenant_id, user_id, student_id, action, route, ip, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [req.tenantId, req.user ? req.user.id : null, studentId, action,
        (route || req.originalUrl || '').slice(0, 200),
        (req.ip || '').slice(0, 64),
        String(req.headers['user-agent'] || '').slice(0, 300)]
    );
  } catch (err) {
    console.error('[minor-access] journalisation impossible :', err.message);
  }
}

// Journalise en lot (listes d'élèves) : une seule lecture de dates de naissance pour tout l'écran.
async function logMinorAccessBulk(req, { studentIds, action, route }) {
  try {
    const ids = [...new Set((studentIds || []).filter(Boolean))];
    if (!ids.length) return;
    const r = await db.query('SELECT id, date_of_birth FROM students WHERE tenant_id = $1 AND id = ANY($2::uuid[])', [req.tenantId, ids]);
    const minors = r.rows.filter((s) => isMinor(s.date_of_birth)).map((s) => s.id);
    if (!minors.length) return;
    const values = [];
    const params = [req.tenantId, req.user ? req.user.id : null, action,
      (route || req.originalUrl || '').slice(0, 200), (req.ip || '').slice(0, 64),
      String(req.headers['user-agent'] || '').slice(0, 300)];
    minors.forEach((id, i) => {
      values.push(`($1, $2, $${7 + i}, $3, $4, $5, $6)`);
      params.push(id);
    });
    await db.query(
      `INSERT INTO minor_record_access (tenant_id, user_id, student_id, action, route, ip, user_agent) VALUES ${values.join(', ')}`,
      params
    );
  } catch (err) {
    console.error('[minor-access] journalisation en lot impossible :', err.message);
  }
}

module.exports = { logMinorAccess, logMinorAccessBulk, isMinor, ageAt };
