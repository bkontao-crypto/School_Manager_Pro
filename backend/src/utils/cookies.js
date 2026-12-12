// Session par cookie HttpOnly : fonctions pures (sans base de données ni Express), testables seules.
//
// Le cookie n'est lisible ni par le JavaScript de la page (HttpOnly), ni envoyé depuis un autre site (SameSite=Strict).
// Une requête qui s'authentifie par cookie et qui modifie des données doit en plus porter l'en-tête X-Requested-With: smp
// et, si elle envoie un en-tête Origin, celui-ci doit être le site lui-même (protection CSRF).
// Une requête avec l'en-tête Authorization: Bearer garde son comportement historique.

const COOKIE_NAME = 'smp_session';
const CSRF_HEADER_VALUE = 'smp';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (!key) continue;
    try { out[key] = decodeURIComponent(value); } catch (e) { out[key] = value; }
  }
  return out;
}

function sessionCookie(token, maxAgeSeconds, secure) {
  const age = Math.max(0, Math.floor(Number(maxAgeSeconds) || 0));
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
}

function clearSessionCookie(secure) {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

// Une requête authentifiée par cookie est-elle autorisée à modifier des données ? (lecture : toujours)
function cookieRequestAllowed({ method, headers }) {
  if (SAFE_METHODS.has(String(method).toUpperCase())) return true;
  if (String((headers && headers['x-requested-with']) || '') !== CSRF_HEADER_VALUE) return false;
  const origin = headers && headers.origin;
  if (origin) {
    try { if (new URL(origin).host !== headers.host) return false; } catch (e) { return false; }
  }
  return true;
}

module.exports = { COOKIE_NAME, CSRF_HEADER_VALUE, parseCookies, sessionCookie, clearSessionCookie, cookieRequestAllowed };
