// Test de fumée : démarre l'API sur une base vierge, connecte un administrateur,
// puis appelle CHAQUE route des modules de la migration 040 et rapporte le statut.
// Les chemins et champs sont alignés sur les validateurs réels des modules.
// Usage : TEST_DATABASE_URL=... node scripts/smoke-040.js
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'secret-de-test-0123456789-0123456789';
process.env.PAYMENTS_SIMULATE = 'true';
process.env.NOTIFY_SIMULATE = 'true';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { Pool } = require('pg');

const URL = process.env.TEST_DATABASE_URL;
if (!URL) { console.error('TEST_DATABASE_URL requis'); process.exit(1); }
process.env.DATABASE_URL = URL;
process.env.DOCUMENTS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'smp-smoke-'));

(async () => {
  const pool = new Pool({ connectionString: URL });
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  const dir = path.join(__dirname, '../database/migrations');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    await pool.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  }
  const password = require('../backend/src/utils/password');
  const TA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const TB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await pool.query("INSERT INTO tenants (id, code, name, status) VALUES ($1, 'ECOLEA', 'École A', 'active')", [TA]);
  await pool.query("INSERT INTO tenants (id, code, name, status) VALUES ($1, 'ECOLEB', 'École B', 'active')", [TB]);
  const hash = await password.hash('Motdepasse-123');
  await pool.query("INSERT INTO users (tenant_id, email, password_hash, full_name, role, is_active) VALUES ($1, 'admin@a.test', $2, 'Admin', 'admin', true)", [TA, hash]);

  const { createApp } = require('../backend/src/index');
  const db = require('../backend/src/utils/db');
  const app = createApp();
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (method, url, token, body, headers = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    return { status: res.status, text };
  };

  const login = await call('POST', '/api/auth/login', null, { email: 'admin@a.test', password: 'Motdepasse-123', tenant_code: 'ECOLEA' });
  if (login.status !== 200) { console.error('LOGIN FAIL', login.text); process.exit(1); }
  const token = JSON.parse(login.text).data.token;

  let readOk = 0, readTotal = 0;
  const routes = [
    ['GET', '/api/access/profiles'], ['GET', '/api/access/actions'], ['GET', '/api/access/scopes'], ['GET', '/api/access/approvals'], ['GET', '/api/access/custom-roles'],
    ['GET', '/api/online-payments/providers'], ['GET', '/api/online-payments/intents'],
    ['GET', '/api/notification-center/templates'], ['GET', '/api/notification-center/queue'], ['GET', '/api/notification-center/providers'],
    ['GET', '/api/messaging/presence'], ['GET', '/api/messaging/reports'],
    ['GET', '/api/messaging/updates?conversation_id=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
    ['GET', '/api/hr-extras/payroll'], ['GET', '/api/hr-extras/leaves'], ['GET', '/api/hr-extras/openings'],
    ['GET', '/api/stocks-extras/orders'], ['GET', '/api/stocks-extras/movements'], ['GET', '/api/stocks-extras/equipment'],
    ['GET', '/api/fleet/vehicles'], ['GET', '/api/fleet/alerts'],
    ['GET', '/api/deliberations/councils'], ['GET', '/api/deliberations/actions'], ['GET', '/api/deliberations/retakes'], ['GET', '/api/deliberations/admissibility'],
    ['GET', '/api/timetable-planner/availability'], ['GET', '/api/timetable-planner/limits'], ['GET', '/api/timetable-planner/publications'], ['GET', '/api/timetable-planner/conflicts'],
    ['GET', '/api/groups'], ['GET', '/api/groups/transfers/list'],
    ['GET', '/api/lms/courses'],
    ['GET', '/api/wallets'],
    ['GET', '/api/cards'], ['GET', '/api/cards/documents'],
    ['GET', '/api/bulk/imports'], ['GET', '/api/bulk/progressions'],
    ['GET', '/api/public-site'], ['GET', '/api/public-site/pre-registrations'],
    ['GET', '/api/setup'],
    ['GET', '/api/intelligence/alerts'], ['GET', '/api/intelligence/comparative'], ['GET', '/api/intelligence/teachers'],
    ['GET', '/api/intelligence/finance'], ['GET', '/api/intelligence/hr'],
    ['GET', '/api/security/sessions'], ['GET', '/api/security/backups'],
    ['GET', '/api/preferences'], ['GET', '/api/preferences/i18n'],
    ['GET', '/api/help']
  ];

  const fails = [];
  for (const [m, u] of routes) {
    readTotal += 1;
    const r = await call(m, u, token);
    const okStatus = r.status >= 200 && r.status < 300;
    if (!okStatus) { fails.push(`LECTURE ${r.status} ${m} ${u} — ${r.text.slice(0, 300)}`); console.log(`✗ ${r.status} ${m} ${u} — ${r.text.slice(0, 300)}`); }
    else { readOk += 1; console.log(`✓ ${r.status} ${m} ${u}`); }
  }

  // ---- Écritures réelles : chaque module crée puis relit sa donnée.
  let wOk = 0, wTotal = 0;
  const w = async (label, method, url, body, expect = 201) => {
    wTotal += 1;
    const r = await call(method, url, token, body);
    const okW = r.status === expect || (expect === 201 && r.status === 200);
    if (!okW) { fails.push(`ÉCRITURE ${label} : ${r.status} — ${r.text.slice(0, 300)}`); console.log(`✗ ÉCRITURE ${label} : ${r.status} — ${r.text.slice(0, 300)}`); }
    else { wOk += 1; console.log(`✓ ÉCRITURE ${label}`); }
    try { return JSON.parse(r.text).data; } catch (e) { return null; }
  };

  // Socle : classe, élèves (matricule obligatoire), enseignant (uuid requis ailleurs).
  const cls = await w('classe', 'POST', '/api/classes', { name: '6e A', level: '6e', school_year: '2026-2027' });
  const cls2 = await w('classe 2', 'POST', '/api/classes', { name: '5e A', level: '5e', school_year: '2026-2027' });
  const stu = await w('élève', 'POST', '/api/students', { matricule: 'MAT-001', first_name: 'Awa', last_name: 'Traoré', class_id: cls && cls.id, gender: 'F' });
  const stu2 = await w('élève 2', 'POST', '/api/students', { matricule: 'MAT-002', first_name: 'Moussa', last_name: 'Keïta', class_id: cls && cls.id, gender: 'M' });
  const teacher = await w('enseignant', 'POST', '/api/teachers', { first_name: 'Salif', last_name: 'Diarra', email: 'salif@a.test' });
  await w('note', 'POST', '/api/grades', { student_id: stu && stu.id, subject: 'Maths', score: 14, coefficient: 2 });
  await w('paiement', 'POST', '/api/payments', { student_id: stu && stu.id, amount: 25000, fee_type: 'scolarité', method: 'espèces', status: 'paye' });

  // Accès et profils.
  const prof = await w('profil personnalisé', 'POST', '/api/access/custom-roles', { code: 'surveillant', name: 'Surveillant', base_role: 'staff', description: 'Surveillance des couloirs' });
  await w('périmètre', 'POST', '/api/access/scopes', { role: 'teacher', module: 'grades', scope_type: 'classe', scope_value: String(cls && cls.id) });
  const appr = await w('demande de validation', 'POST', '/api/access/approvals', { action: 'grades.validate', entity: 'grade', payload: 'Validation des notes du trimestre' });
  if (appr && appr.id) await w('décision de validation', 'POST', `/api/access/approvals/${appr.id}/decide`, { decision: 'approuve', comment: 'OK' }, 200);
  await w('dérogation par action', 'PUT', '/api/access/actions', { role: 'teacher', action: 'grades.export', allowed: true }, 200);

  // Paiement en ligne (simulation).
  const intent = await w('intention paiement', 'POST', '/api/online-payments/intents', { provider: 'orange_money', amount: 5000, payer_phone: '+22370000000', student_id: stu && stu.id });
  if (intent && intent.id) await w('confirmation simulée', 'POST', `/api/online-payments/intents/${intent.id}/simulate`, {}, 200);
  await w('config opérateur', 'PUT', '/api/online-payments/config', { provider: 'orange_money', merchant_id: 'M-1', api_key: 'K-1', enabled: true }, 200);

  // Notifications.
  await w('modèle notification', 'POST', '/api/notification-center/templates', { code: 'rappel_impaye', channel: 'sms', language: 'fr', body: 'Bonjour {nom}, solde {montant}.' });
  const q = await w('mise en file', 'POST', '/api/notification-center/queue', { channel: 'sms', recipient: '+22370000000', template_code: 'rappel_impaye', vars: JSON.stringify({ nom: 'Awa', montant: 5000 }) });
  await w('traitement file', 'POST', '/api/notification-center/queue/process', {}, 200);
  await w('abonnement push', 'POST', '/api/notification-center/push/subscribe', { endpoint: 'https://push.test/abc', p256dh: 'pkey', auth: 'auth' });
  if (q && q.id) await w('relance message', 'POST', `/api/notification-center/queue/${q.id}/retry`, {}, 404);

  // Messagerie : présence.
  await w('présence', 'POST', '/api/messaging/presence', { state: 'en_ligne' });

  // RH.
  await w('cycle de paie', 'POST', '/api/hr-extras/payroll', { period: '2026-12' });
  await w('congé', 'POST', '/api/hr-extras/leaves', { kind: 'conge', start_date: '2026-12-15', end_date: '2026-12-20', reason: 'Congé annuel' });
  await w('poste à pourvoir', 'POST', '/api/hr-extras/openings', { title: 'Professeur de physique', contract_type: 'cdi', description: 'Temps plein' });

  // Stocks.
  const order = await w('commande stock', 'POST', '/api/stocks-extras/orders', { supplier: 'Papeterie du Fleuve', items: [{ label: 'Ramettes', quantity: 20, unit_price: 6000 }] });
  await w('équipement', 'POST', '/api/stocks-extras/equipment', { code: 'EQ-001', label: 'Vidéoprojecteur', category: 'audiovisuel', condition: 'neuf' });
  if (order && order.id) await w('réception commande', 'POST', `/api/stocks-extras/orders/${order.id}/receive`, {}, 200);

  // Flotte.
  const veh = await w('véhicule', 'POST', '/api/fleet/vehicles', { plate: 'AA-123-BC', model: 'Toyota Coaster', capacity: 30, odometer_km: 45000 });
  if (veh && veh.id) await w('événement véhicule', 'POST', `/api/fleet/vehicles/${veh.id}/events`, { kind: 'carburant', amount: 25000, litres: 40 }, 201);

  // Délibérations.
  const council = await w('conseil de classe', 'POST', '/api/deliberations/councils', { class_id: cls && cls.id, held_on: '2026-12-10' });
  if (council && council.id) {
    await w('décision conseil', 'POST', `/api/deliberations/councils/${council.id}/decisions`, { student_id: stu && stu.id, decision: 'admis' });
    await w('compte rendu', 'POST', `/api/deliberations/councils/${council.id}/minutes`, { title: 'CR du conseil', body: 'Séance ordinaire.' });
    await w('clôture conseil', 'POST', `/api/deliberations/councils/${council.id}/close`, {}, 200);
  }
  await w('action délibération', 'POST', '/api/deliberations/actions', { label: 'Convoquer les parents', due_on: '2026-12-20' });
  await w('rattrapage', 'POST', '/api/deliberations/retakes', { student_id: stu && stu.id, subject: 'Maths', scheduled_on: '2026-12-18' });

  // Emploi du temps.
  await w('disponibilité', 'POST', '/api/timetable-planner/availability', { teacher_id: teacher && teacher.id, day_of_week: 1, start_time: '08:00', end_time: '12:00', kind: 'disponible' });
  await w('volume horaire', 'PUT', '/api/timetable-planner/limits', { teacher_id: teacher && teacher.id, max_weekly_hours: 20 }, 200);
  await w('génération EDT', 'POST', '/api/timetable-planner/generate', { class_id: cls && cls.id, slots: [{ day_of_week: 1, start_time: '08:00', end_time: '09:00', teacher_id: teacher && teacher.id, room: 'S1' }] }, 200);
  await w('publication EDT', 'POST', '/api/timetable-planner/publish', { class_id: cls && cls.id, note: 'Version 1' });

  // Groupes scolaires.
  const grp = await w('groupe', 'POST', '/api/groups', { name: 'Groupe Ouest', code: 'OUEST' });
  if (grp && grp.id) {
    await w('rattachement groupe', 'POST', `/api/groups/${grp.id}/members`, { tenant_id: TA, role: 'siege' });
    await w('consolidation groupe', 'GET', `/api/groups/${grp.id}/overview`, null, 200);
  }
  await w('transfert inter-établissement', 'POST', '/api/groups/transfers', { student_id: stu2 && stu2.id, target_tenant_id: TB }, 201);

  // LMS.
  const course = await w('cours LMS', 'POST', '/api/lms/courses', { title: 'Mathématiques 6e', class_id: cls && cls.id, description: 'Fractions et décimaux' });
  if (course && course.id) {
    const lesson = await w('leçon LMS', 'POST', `/api/lms/courses/${course.id}/lessons`, { title: 'Les fractions', content: 'Cours et exercices', position: 1 });
    await w('publication cours', 'POST', `/api/lms/courses/${course.id}/publish`, {}, 200);
    await w('inscription LMS', 'POST', `/api/lms/courses/${course.id}/enroll`, { student_ids: [stu && stu.id] }, 200);
    if (lesson && lesson.id) await w('fin de leçon', 'POST', `/api/lms/lessons/${lesson.id}/complete`, { student_id: stu && stu.id }, 200);
    await w('progression LMS', 'GET', `/api/lms/courses/${course.id}/progress`, null, 200);
  }

  // Portefeuille.
  await w('crédit portefeuille', 'POST', `/api/wallets/${stu && stu.id}/credit`, { amount: 10000, label: 'Dépôt parent' });
  await w('débit portefeuille', 'POST', `/api/wallets/${stu && stu.id}/debit`, { amount: 1500, label: 'Cantine' });
  await w('remboursement portefeuille', 'POST', `/api/wallets/${stu && stu.id}/refund`, { amount: 500, label: 'Trop-perçu' });

  // Cartes et QR.
  const card = await w('carte élève', 'POST', '/api/cards', { student_id: stu && stu.id });
  const doc = await w('jeton document', 'POST', '/api/cards/documents', { document_type: 'bulletin', document_ref: 'BUL-2026-001' });

  // Import en masse et progression.
  await w('import en masse', 'POST', '/api/bulk/students/import', { students: [{ matricule: 'MAT-010', first_name: 'Fatou', last_name: 'Diallo', class: '6e A' }, { matricule: 'MAT-011', first_name: 'Ibrahim', last_name: 'Coulibaly', class: '6e A' }] });
  await w('passage de classe', 'POST', '/api/bulk/progression', { school_year: '2026-2027', kind: 'passage', from_class_id: cls && cls.id, to_class_id: cls2 && cls2.id });

  // Vitrine et préinscription publique.
  await w('vitrine', 'PUT', '/api/public-site', { slug: 'ecole-a', headline: 'Bienvenue', published: true }, 200);
  await w('préinscription publique', 'POST', '/api/public/site/ecole-a/pre-register', { child_first_name: 'Aminata', child_last_name: 'Sidibé', guardian_name: 'M. Sidibé', guardian_phone: '+22376000000' });
  const site = await call('GET', '/api/public/site/ecole-a', null);
  if (site.status === 200) { console.log('✓ LECTURE PUBLIQUE vitrine'); } else { fails.push(`LECTURE PUBLIQUE vitrine ${site.status}`); }

  // Assistant de configuration.
  await w('étape assistant', 'POST', '/api/setup/step', { step: 1, data: JSON.stringify({ nom: 'École A' }) }, 200);

  // Intelligence.
  await w('alerte scan', 'POST', '/api/intelligence/alerts/scan', {}, 200);
  const ans = await w('assistant IA', 'POST', '/api/intelligence/assistant', { question: 'Combien d’élèves avons-nous ?' }, 200);

  // Sécurité.
  const mfa = await w('MFA setup', 'POST', '/api/security/mfa/setup', {}, 200);
  await w('sauvegarde', 'POST', '/api/security/backups', {}, 201);

  // Préférences : thème sombre + langue.
  await w('préférences', 'PUT', '/api/preferences', { theme: 'sombre', language: 'fr' }, 200);

  // Vérification publique d'une carte et d'un document (sans jeton) : le QR doit résoudre.
  if (card && card.qr_token) {
    const pub = await call('GET', `/api/verify/card/${card.qr_token}`, null);
    if (pub.status !== 200) { fails.push(`VÉRIF PUBLIQUE carte ${pub.status} — ${pub.text.slice(0, 200)}`); console.log(`✗ VÉRIF PUBLIQUE carte : ${pub.status}`); }
    else console.log('✓ VÉRIF PUBLIQUE carte');
  }
  if (doc && doc.qr_token) {
    const pub = await call('GET', `/api/verify/document/${doc.qr_token}`, null);
    if (pub.status !== 200) { fails.push(`VÉRIF PUBLIQUE document ${pub.status} — ${pub.text.slice(0, 200)}`); console.log(`✗ VÉRIF PUBLIQUE document : ${pub.status}`); }
    else console.log('✓ VÉRIF PUBLIQUE document');
  }
  if (ans && ans.answer) console.log(`  assistant: mode=${ans.mode} · ${String(ans.answer).slice(0, 120)}`);
  if (mfa && mfa.otpauth_url) console.log('  MFA: otpauth généré');

  console.log(`\nLECTURES : ${readOk}/${readTotal} OK`);
  console.log(`ÉCRITURES : ${wOk}/${wTotal} OK`);
  if (fails.length) { console.log('\nÉCHECS :'); fails.forEach((f) => console.log(' - ' + f)); }
  await new Promise((r) => server.close(r));
  await db.close();
  await pool.end();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
