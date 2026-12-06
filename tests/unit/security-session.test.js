// Tests unitaires du lot C : session par cookie HttpOnly, protection CSRF, journal de consultation (sans base de données).
const test = require('node:test');
const assert = require('node:assert/strict');
const { COOKIE_NAME, parseCookies, sessionCookie, clearSessionCookie, cookieRequestAllowed } = require('../../backend/src/utils/cookies');
const { shouldLog, parseStudentPath, WINDOW_MS } = require('../../backend/src/utils/consultationRules');

test('parseCookies : lecture d’un en-tête Cookie', () => {
  assert.deepEqual(parseCookies('a=1; smp_session=abc%2Fdef; b=x'), { a: '1', smp_session: 'abc/def', b: 'x' });
  assert.deepEqual(parseCookies(undefined), {});
  assert.deepEqual(parseCookies(''), {});
  assert.equal(parseCookies('x=%E0%A4%A').x, '%E0%A4%A'); // encodage invalide : valeur brute, pas d'exception
});

test('sessionCookie : HttpOnly, SameSite=Strict, durée du jeton', () => {
  const c = sessionCookie('tok', 3600, false);
  assert.ok(c.startsWith(`${COOKIE_NAME}=tok;`));
  assert.match(c, /HttpOnly/);
  assert.match(c, /SameSite=Strict/);
  assert.match(c, /Max-Age=3600/);
  assert.match(c, /Path=\//);
  assert.doesNotMatch(c, /Secure/);
  assert.match(sessionCookie('tok', 3600, true), /; Secure$/);
});

test('clearSessionCookie : expiration immédiate', () => {
  const c = clearSessionCookie(true);
  assert.match(c, /Max-Age=0/);
  assert.match(c, /HttpOnly/);
  assert.match(c, /Secure/);
});

test('CSRF : la lecture par cookie est toujours permise', () => {
  assert.equal(cookieRequestAllowed({ method: 'GET', headers: {} }), true);
  assert.equal(cookieRequestAllowed({ method: 'HEAD', headers: {} }), true);
});

test('CSRF : une écriture par cookie exige l’en-tête X-Requested-With', () => {
  assert.equal(cookieRequestAllowed({ method: 'POST', headers: { host: 'ecole.test' } }), false);
  assert.equal(cookieRequestAllowed({ method: 'POST', headers: { 'x-requested-with': 'autre', host: 'ecole.test' } }), false);
  assert.equal(cookieRequestAllowed({ method: 'POST', headers: { 'x-requested-with': 'smp', host: 'ecole.test' } }), true);
  assert.equal(cookieRequestAllowed({ method: 'DELETE', headers: { 'x-requested-with': 'smp', host: 'ecole.test' } }), true);
});

test('CSRF : une origine différente du site est refusée', () => {
  const ok = { 'x-requested-with': 'smp', host: 'ecole.test', origin: 'https://ecole.test' };
  assert.equal(cookieRequestAllowed({ method: 'PUT', headers: ok }), true);
  assert.equal(cookieRequestAllowed({ method: 'PUT', headers: { ...ok, origin: 'https://pirate.example' } }), false);
  assert.equal(cookieRequestAllowed({ method: 'PUT', headers: { ...ok, origin: 'pas une url' } }), false);
});

test('parseStudentPath : fiche et sections, chemins non concernés ignorés', () => {
  const id = '3f2c9a1e-8b4d-4c6a-9e1f-0a1b2c3d4e5f';
  assert.deepEqual(parseStudentPath(`/${id}`), { studentId: id, section: 'fiche' });
  assert.deepEqual(parseStudentPath(`/${id}/photo`), { studentId: id, section: 'photo' });
  assert.deepEqual(parseStudentPath(`/${id.toUpperCase()}/history`), { studentId: id, section: 'history' });
  assert.equal(parseStudentPath('/'), null);
  assert.equal(parseStudentPath('/export.csv'), null);
  assert.equal(parseStudentPath('/pas-un-uuid'), null);
});

test('shouldLog : une consultation répétée dans la fenêtre n’est tracée qu’une fois', () => {
  const cache = new Map();
  assert.equal(shouldLog(cache, 'k', 1000), true);
  assert.equal(shouldLog(cache, 'k', 1000 + WINDOW_MS - 1), false);
  assert.equal(shouldLog(cache, 'k', 1000 + WINDOW_MS), true);
  assert.equal(shouldLog(cache, 'autre', 1000 + WINDOW_MS), true);
});
