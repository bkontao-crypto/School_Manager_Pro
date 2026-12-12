// Journal de consultation des dossiers d'élèves (mineurs) : règles pures (sans base de données), testables seules.
// Chaque consultation réussie d'un dossier est tracée (Art. 55 et 60) ; une même consultation répétée par le même
// utilisateur dans la fenêtre ci-dessous n'est tracée qu'une fois, pour ne pas noyer le journal.

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 5000;

// cache : Map clé -> horodatage de la dernière trace. Retourne true si la consultation doit être tracée.
function shouldLog(cache, key, now, windowMs = WINDOW_MS) {
  const last = cache.get(key);
  if (last !== undefined && now - last < windowMs) return false;
  cache.set(key, now);
  if (cache.size > MAX_ENTRIES) {
    for (const [k, t] of cache) if (now - t >= windowMs) cache.delete(k);
  }
  return true;
}

// Chemin relatif au module /students : "/<uuid>" (fiche) ou "/<uuid>/<section>" (historique, photo, documents...).
function parseStudentPath(path) {
  const m = String(path).match(/^\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?:\/([^/?]+))?/);
  if (!m) return null;
  return { studentId: m[1].toLowerCase(), section: m[2] || 'fiche' };
}

module.exports = { WINDOW_MS, shouldLog, parseStudentPath };
