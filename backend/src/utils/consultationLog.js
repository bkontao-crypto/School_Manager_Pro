// Journal de consultation des dossiers d'élèves : middleware Express.
// Monté devant le module /students (après le contrôle de droit de lecture). Ne bloque jamais la réponse :
// la trace est écrite après l'envoi d'une réponse 200, et une panne d'écriture du journal n'affecte pas l'utilisateur.

const { audit } = require('./audit');
const { shouldLog, parseStudentPath } = require('./consultationRules');

const recent = new Map();

function logStudentConsultation(req, res, next) {
  if (req.method !== 'GET') return next();
  const target = parseStudentPath(req.path);
  if (!target) return next();
  res.on('finish', () => {
    if (res.statusCode !== 200) return;
    const key = `${req.tenantId}|${req.user && req.user.id}|${target.studentId}|${target.section}`;
    if (!shouldLog(recent, key, Date.now())) return;
    Promise.resolve()
      .then(() => audit(req, { action: 'student.view', entity: 'student', entityId: target.studentId, details: { section: target.section } }))
      .catch(() => {});
  });
  return next();
}

module.exports = { logStudentConsultation };
