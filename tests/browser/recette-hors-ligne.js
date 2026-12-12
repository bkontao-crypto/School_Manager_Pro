// Recette navigateur — Lot 2 « Présences hors connexion ».
// Vérifie le parcours réel : appel de classe, coupure réseau, mise en file, retour du réseau, synchronisation,
// et arbitrage d'un conflit. Le réseau est réellement coupé (context.setOffline), pas simulé.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const PWD = 'Motdepasse-123';
const results = [];
const check = (label, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'OK ' : 'KO '} ${label}${extra ? ' — ' + extra : ''}`); };

async function openNav(page, key) {
  const link = page.locator(`nav [data-module="${key}"]`);
  if (!(await link.isVisible())) {
    const group = page.locator(`nav [data-module="${key}"]`).locator('xpath=ancestor::div[contains(@class,"nav-group-wrap")]');
    await group.locator('button[data-group]').first().click();
    await page.waitForTimeout(300);
  }
  await link.click();
}

async function login(page) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.fill('input[name=tenant_code]', 'DEMO');
  await page.fill('input[name=email]', 'admin@demo.local');
  await page.fill('input[name=password]', PWD);
  await page.click('#login-submit');
  await page.waitForFunction(() => document.querySelector('#login-overlay')?.classList.contains('hidden'), null, { timeout: 20000 });
  await page.waitForFunction(() => { const m = document.querySelector('#ds-home .mk-kpi-value'); return m && m.textContent.trim() !== '' && m.textContent.trim() !== '—'; }, null, { timeout: 20000 });
}

// Le jeu de démonstration ne contient pas de classe : on en crée une avec 4 élèves pour l'appel.
async function ensureClass(page) {
  return page.evaluate(async () => {
    const raw = localStorage.getItem('smp.token') || ''; const t = raw.startsWith('"') ? JSON.parse(raw) : raw;
    const h = { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' };
    const existing = (await (await fetch('/api/classes?limit=5', { headers: h })).json()).data;
    if (existing.length) return existing[0].id;
    const cls = (await (await fetch('/api/classes', { method: 'POST', headers: h, body: JSON.stringify({ name: '6e A', level: '6e', school_year: '2026-2027' }) })).json()).data;
    const noms = [['Traoré', 'Awa'], ['Diarra', 'Moussa'], ['Coulibaly', 'Fanta'], ['Keïta', 'Ibrahim']];
    for (let i = 0; i < noms.length; i += 1) {
      await fetch('/api/students', { method: 'POST', headers: h, body: JSON.stringify({ matricule: `DEMO-${i + 1}`, first_name: noms[i][1], last_name: noms[i][0], class_id: cls.id }) });
    }
    return cls.id;
  });
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  await ensureClass(page);

  // --- 1. Écran d'appel
  await openNav(page, 'attendance-roll');
  await page.waitForSelector('#roll-list', { state: 'attached', timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('#roll-list [data-mark]').length > 0, null, { timeout: 15000 });
  const nbEleves = await page.locator('#roll-list [data-mark][data-mark="present"]').count();
  check('liste des élèves chargée', nbEleves > 0, `${nbEleves} élève(s)`);

  // --- 2. Coupure réseau réelle, puis appel
  await ctx.setOffline(true);
  await page.waitForTimeout(400);
  await page.click('#roll-all');
  await page.click('#roll-send');
  await page.waitForTimeout(600);
  const banner = await page.textContent('#roll-banner');
  check('bandeau « hors connexion » affiché', /Hors connexion/i.test(banner), banner.trim().slice(0, 70));
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('smp.attendance.queue.v1') || '[]').length);
  check('saisies conservées sur l’appareil', queued === nbEleves, `${queued} en file`);
  const stored = await page.evaluate(() => localStorage.getItem('smp.attendance.queue.v1'));
  check('aucun nom d’élève stocké sur l’appareil', !/Traoré|Diarra|Coulibaly|first_name|last_name/i.test(stored));
  check('pastille de file visible dans le menu', (await page.textContent('[data-att-queue]')).trim() === String(nbEleves));

  // --- 3. Retour du réseau : synchronisation automatique
  await ctx.setOffline(false);
  await page.waitForTimeout(2500);
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem('smp.attendance.queue.v1') || '[]').length);
  check('file vidée après retour du réseau', left === 0, `${left} restante(s)`);

  // --- 4. Les présences sont bien en base, marquées « hors_ligne »
  const api = await page.evaluate(async () => {
    const raw = localStorage.getItem('smp.token') || ''; const t = raw.startsWith('"') ? JSON.parse(raw) : raw;
    const r = await fetch('/api/attendances?limit=200', { headers: { Authorization: `Bearer ${t}` } });
    return (await r.json()).data;
  });
  const offlineRows = api.filter((a) => a.source === 'hors_ligne');
  check('présences enregistrées côté serveur', offlineRows.length >= nbEleves, `${offlineRows.length} ligne(s) hors_ligne`);

  // --- 6. Conflit : le bureau corrige APRÈS l'observation du téléphone
  const conflict = await page.evaluate(async () => {
    const raw = localStorage.getItem('smp.token') || ''; const t = raw.startsWith('"') ? JSON.parse(raw) : raw;
    const h = { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' };
    // On reprend la classe affichée par l'écran d'appel : c'est celle qui contient les élèves.
    const cls = { id: document.getElementById('roll-class').value };
    const stRes = await (await fetch(`/api/students?class_id=${cls.id}&limit=1`, { headers: h })).json();
    const st = (stRes.data || [])[0];
    if (!st) return { error: 'no student', cls: cls.id, res: JSON.stringify(stRes).slice(0, 300) };
    // Date unique par exécution : la base de démonstration persiste d'un passage à l'autre.
    const day = new Date(Date.now() - 86400000 * (1 + Math.floor(Math.random() * 300))).toISOString().slice(0, 10);
    // 1) saisie en ligne, puis correction au bureau
    const lineRes = await (await fetch('/api/attendances', { method: 'POST', headers: h, body: JSON.stringify({ student_id: st.id, class_id: cls.id, date: day, status: 'present' }) })).json();
    const line = lineRes.data;
    if (!line) return { error: 'create failed', res: JSON.stringify(lineRes).slice(0, 300) };
    await fetch(`/api/attendances/${line.id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ status: 'justified' }) });
    // 2) le téléphone envoie une saisie observée AVANT la correction
    const r = await (await fetch('/api/attendances/sync', {
      method: 'POST', headers: h,
      body: JSON.stringify({ entries: [{ client_id: crypto.randomUUID(), student_id: st.id, class_id: cls.id, date: day, status: 'absent', observed_at: `${day}T07:00:00Z` }] })
    })).json();
    return { conflict: r.data.conflict, server: r.data.results[0].server && r.data.results[0].server.status };
  });
  check('conflit détecté, valeur serveur préservée', conflict.conflict === 1 && conflict.server === 'justified', JSON.stringify(conflict));

  // --- 5. Écran de synchronisation : historique des lots
  await openNav(page, 'sync-status');
  await page.waitForSelector('#sync-go', { timeout: 10000 });
  await page.waitForTimeout(800);
  const syncText = await page.textContent('#module-view');
  check('écran Synchronisation : file vide', /Aucune saisie en attente/i.test(syncText));
  check('écran Synchronisation : lot journalisé', /appliquée\(s\)/.test(syncText));

  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: '/workspace/lot2-desktop.png' });

  // --- 7. Téléphone 390 px
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const m = await mctx.newPage();
  const merr = []; m.on('pageerror', (e) => merr.push(e.message));
  await login(m);
  await m.click('#toggle-sidebar'); await m.waitForTimeout(250);
  await openNav(m, 'attendance-roll');
  await m.waitForSelector('#roll-list', { state: 'attached', timeout: 10000 });
  await m.waitForTimeout(1200);
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('390 px · appel de classe sans débordement', overflow <= 1, `${overflow} px`);
  check('390 px · aucune erreur JavaScript', merr.length === 0, merr.join(' | '));
  await m.screenshot({ path: '/workspace/lot2-mobile.png' });

  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
  process.exit(failed ? 1 : 0);
})();
