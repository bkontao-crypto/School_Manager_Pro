// Recette navigateur — Lot 3 « Sécurité et conformité » : consentements et journal des consultations
// de dossiers de mineurs (ordonnance Art. 60 et 71).
//
// Vérifie que l'écran s'ouvre, que les deux onglets affichent des données réelles, qu'un consentement
// s'enregistre puis se retire (preuve conservée), que la consultation d'un dossier de mineur est tracée,
// et que l'écran reste utilisable à 390 px.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const PWD = 'Motdepasse-123';
const results = [];
const check = (label, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'OK ' : 'KO '} ${label}${extra ? ' — ' + extra : ''}`); };

// Les entrées de sous-menu sont dans des rubriques repliables : on ouvre la rubrique avant de cliquer.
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

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const csp = []; page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });

  await login(page);

  // --- 0. Préparation : un élève mineur et un élève majeur, créés par l'API (jeton de la session).
  const prep = await page.evaluate(async () => {
    const token = localStorage.getItem('smp.token');
    const call = async (method, path, body) => {
      const r = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: body ? JSON.stringify(body) : undefined
      });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    };
    const stamp = Date.now().toString().slice(-6);
    const minor = await call('POST', '/api/students', { matricule: `SEC-MIN-${stamp}`, first_name: 'Awa', last_name: 'Mineure', date_of_birth: '2012-05-17' });
    const adult = await call('POST', '/api/students', { matricule: `SEC-ADU-${stamp}`, first_name: 'Ibrahim', last_name: 'Majeur', date_of_birth: '2000-01-10' });
    return { minorId: minor.json.data && minor.json.data.id, adultId: adult.json.data && adult.json.data.id, minorStatus: minor.status, adultStatus: adult.status };
  });
  check('élève mineur créé pour la recette', prep.minorStatus === 201 && !!prep.minorId, `statut ${prep.minorStatus}`);
  check('élève majeur créé pour la recette', prep.adultStatus === 201 && !!prep.adultId, `statut ${prep.adultStatus}`);

  // --- 1. L'entrée de menu existe et l'écran s'ouvre
  check('entrée de menu « Consentements » présente', await page.locator('nav [data-module="consents"]').count() === 1);
  await openNav(page, 'consents');
  await page.waitForSelector('#cs-panel', { timeout: 10000 });
  const h2 = await page.textContent('#module-view h2');
  check('écran « Consentements » ouvert', h2.includes('Consentements'), h2);
  check('bouton « Enregistrer un consentement » présent (administrateur)', await page.locator('#cs-add').count() === 1);
  check('onglet « Journal des consultations » présent', await page.locator('[data-tab="log"]').count() === 1);

  // --- 2. Enregistrement d'un consentement via le formulaire réel
  await page.click('#cs-add');
  await page.waitForSelector('#modal-form');
  await page.fill('[data-student-search]', 'SEC-MIN');
  await page.waitForSelector('[data-pick]', { timeout: 10000 });
  await page.locator('[data-pick]').first().click();
  await page.selectOption('select[name=kind]', 'image');
  await page.fill('input[name=granted_by]', 'M. Traoré');
  await page.fill('input[name=relationship]', 'père');
  await page.fill('input[name=evidence]', 'formulaire signé du 2026-09-01');
  await page.click('#modal-form button:not([type=button])');
  await page.waitForFunction(() => document.querySelector('#modal-overlay')?.classList.contains('hidden'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('#cs-panel')?.textContent.includes('Droit'), null, { timeout: 15000 });
  const listText = await page.textContent('#cs-panel');
  check('consentement enregistré et listé', listText.includes('Droit') && listText.includes('image') && listText.includes('M. Traoré'));
  check('état « Actif » affiché', listText.includes('Actif'));
  check('mention de conservation de la preuve', listText.includes('jamais supprimé'));

  // --- 3. Retrait : la ligne reste, datée
  await page.locator('[data-withdraw]').first().click();
  await page.waitForSelector('#modal-overlay:not(.hidden)', { timeout: 10000 });
  await page.locator('#modal-box [data-modal-ok]').click();
  await page.waitForFunction(() => document.querySelector('#cs-panel')?.textContent.includes('Retiré le'), null, { timeout: 15000 });
  check('consentement retiré, date de retrait affichée', (await page.textContent('#cs-panel')).includes('Retiré le'));

  // --- 4. Journal des consultations : la lecture du dossier d'un mineur est tracée
  await page.evaluate(async (id) => {
    const token = localStorage.getItem('smp.token');
    await fetch(`/api/students/${id}/profile`, { headers: { Authorization: `Bearer ${token}` } });
  }, prep.minorId);
  await page.evaluate(async (id) => {
    const token = localStorage.getItem('smp.token');
    await fetch(`/api/students/${id}/profile`, { headers: { Authorization: `Bearer ${token}` } });
  }, prep.adultId);

  // L'écran a été chargé avant ces lectures : on le rouvre pour relire le journal à jour.
  await openNav(page, 'consents');
  await page.waitForSelector('#cs-panel', { timeout: 10000 });
  await page.click('[data-tab="log"]');
  await page.waitForFunction(() => document.querySelector('#cs-panel')?.textContent.includes('Journal des consultations'), null, { timeout: 10000 });
  const logText = await page.textContent('#cs-panel');
  check('journal des consultations affiché', logText.includes('Journal des consultations de dossiers de mineurs'));
  check('consultation du dossier du mineur tracée', logText.includes('Awa Mineure') && logText.includes('profile.read'));
  check('dossier du majeur NON tracé', !logText.includes('Ibrahim Majeur'));
  check('auteur de la consultation indiqué', logText.includes('Administrateur Démo'));

  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  check('aucune violation CSP', csp.length === 0, csp.join(' | '));
  await page.screenshot({ path: '/workspace/lot3-desktop.png', fullPage: false });

  // --- 5. Téléphone 390 px : écran utilisable, pas de débordement
  const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const merr = []; m.on('pageerror', (e) => merr.push(e.message));
  await login(m);
  // Sur écran étroit, le menu latéral est un panneau fermé : on l'ouvre avant de naviguer.
  await m.click('#toggle-sidebar');
  await m.waitForTimeout(400);
  await openNav(m, 'consents');
  await m.waitForSelector('#cs-panel', { timeout: 10000 });
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('aucun débordement horizontal à 390 px', overflow <= 1, `débordement ${overflow}px`);
  check('écran « Consentements » lisible sur mobile', (await m.textContent('#module-view h2')).includes('Consentements'));
  check('aucune erreur JavaScript (mobile)', merr.length === 0, merr.join(' | '));
  await m.screenshot({ path: '/workspace/lot3-mobile.png', fullPage: false });

  await browser.close();
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} vérifications réussies.`);
  process.exit(ok === results.length ? 0 : 1);
})();
