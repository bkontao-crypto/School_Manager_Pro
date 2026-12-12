// Recette navigateur — Lot 1 « Vie scolaire » : discipline, calendrier, tickets.
// Vérifie que les trois écrans s'ouvrent, affichent des données réelles et restent utilisables à 390 px.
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

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const csp = []; page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });

  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.fill('input[name=tenant_code]', 'DEMO');
  await page.fill('input[name=email]', 'admin@demo.local');
  await page.fill('input[name=password]', PWD);
  await page.click('#login-submit');
  await page.waitForFunction(() => document.querySelector('#login-overlay')?.classList.contains('hidden'), null, { timeout: 20000 });
  await page.waitForFunction(() => { const m = document.querySelector('#ds-home .mk-kpi-value'); return m && m.textContent.trim() !== '' && m.textContent.trim() !== '—'; }, null, { timeout: 20000 });

  // --- 1. Les trois entrées de menu existent et sont visibles
  for (const [key, label] of [['discipline', 'Discipline'], ['events', 'Calendrier'], ['tickets', 'Tickets']]) {
    check(`entrée de menu « ${label} » présente`, await page.locator(`nav [data-module="${key}"]`).count() === 1);
  }

  // --- 2. Discipline : écran, formulaire, création réelle
  await openNav(page, 'discipline');
  await page.waitForSelector('#disc-rows', { state: 'attached', timeout: 10000 });
  check('écran Discipline ouvert', (await page.textContent('#module-view h2')).includes('Discipline'));
  check('bouton « Signaler un incident » présent', await page.locator('#disc-add').count() === 1);

  await page.click('#disc-add');
  await page.waitForSelector('#modal-form');
  // L'élève de démonstration est cherché par le sélecteur intégré.
  await page.fill('[data-student-search]', 'ELV001');
  await page.waitForSelector('[data-pick]', { timeout: 10000 });
  await page.locator('[data-pick]').first().click();
  await page.fill('textarea[name=description]', 'Bavardage répété pendant le cours de mathématiques.');
  await page.selectOption('select[name=severity]', 'moyen');
  await page.click('#modal-form button:not([type=button])');
  await page.waitForFunction(() => document.querySelector('#modal-overlay')?.classList.contains('hidden'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('#disc-rows tr').length > 0, null, { timeout: 15000 });
  const discText = await page.textContent('#disc-rows');
  check('incident créé et listé', discText.includes('Bavardage répété'), discText.slice(0, 80));
  check('gravité affichée en pastille', discText.includes('Moyen'));

  // Ouverture de la fiche : sanction enregistrée.
  await page.locator('#disc-rows [data-disc]').first().click();
  await page.waitForSelector('#disc-form');
  await page.fill('textarea[name=sanction]', 'Travail supplémentaire');
  await page.selectOption('select[name=status]', 'traite');
  await page.click('#disc-form button:not([type=button])');
  await page.waitForFunction(() => document.querySelector('#modal-overlay')?.classList.contains('hidden'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('#disc-rows')?.textContent.includes('Traité'), null, { timeout: 15000 });
  check('sanction enregistrée, statut « Traité »', (await page.textContent('#disc-rows')).includes('Traité'));
  check('panneau « élèves les plus concernés » alimenté', (await page.textContent('#module-view')).includes('Élèves les plus concernés'));

  // --- 3. Calendrier : création d'un événement daté
  await openNav(page, 'events');
  await page.waitForSelector('#ev-list', { state: 'attached', timeout: 10000 });
  check('écran Calendrier ouvert', (await page.textContent('#module-view h2')).includes('Calendrier'));
  await page.click('#ev-add');
  await page.waitForSelector('#modal-form');
  await page.fill('input[name=title]', 'Conseil de classe du 1er trimestre');
  await page.fill('input[name=starts_at]', '2026-12-10T09:00');
  await page.fill('input[name=location]', 'Salle des professeurs');
  await page.click('#modal-form button:not([type=button])');
  await page.waitForFunction(() => document.querySelector('#modal-overlay')?.classList.contains('hidden'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('#ev-list')?.textContent.includes('Conseil de classe'), null, { timeout: 15000 });
  check('événement créé et affiché', (await page.textContent('#ev-list')).includes('Conseil de classe du 1er trimestre'));
  check('compteur d’événements renseigné', /\d+ événement/.test(await page.textContent('#ev-count')));

  // --- 4. Tickets : ouverture, fil de messages, changement de statut
  await openNav(page, 'tickets');
  await page.waitForSelector('#tk-list', { state: 'attached', timeout: 10000 });
  check('écran Tickets ouvert', (await page.textContent('#module-view h2')).includes('Tickets'));
  await page.click('#tk-add');
  await page.waitForSelector('#modal-form');
  await page.fill('input[name=subject]', 'Imprimante du secrétariat hors service');
  await page.selectOption('select[name=priority]', 'haute');
  await page.fill('textarea[name=description]', 'L’imprimante ne répond plus depuis ce matin.');
  await page.click('#modal-form button:not([type=button])');
  await page.waitForFunction(() => document.querySelector('#modal-overlay')?.classList.contains('hidden'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('#tk-list')?.textContent.includes('Imprimante'), null, { timeout: 15000 });
  const tkText = await page.textContent('#tk-list');
  check('ticket créé avec référence TCK', /TCK-\d{6}/.test(tkText), tkText.slice(0, 60));
  check('priorité « Haute » affichée', tkText.includes('Haute'));

  await page.locator('#tk-list [data-tk]').first().click();
  await page.waitForSelector('#tk-msg');
  await page.fill('#tk-msg input[name=body]', 'Un technicien passe demain matin.');
  await page.click('#tk-msg button');
  await page.waitForFunction(() => document.querySelector('#tk-thread')?.textContent.includes('technicien'), null, { timeout: 15000 });
  check('message ajouté au fil', (await page.textContent('#tk-thread')).includes('technicien'));
  await page.selectOption('#tk-set-status', 'resolu');
  await page.click('#tk-save');
  await page.waitForFunction(() => document.querySelector('#tk-list')?.textContent.includes('Résolu'), null, { timeout: 15000 });
  check('statut du ticket passé à « Résolu »', (await page.textContent('#tk-list')).includes('Résolu'));

  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  check('aucune violation CSP', csp.length === 0, csp.join(' | '));
  await page.screenshot({ path: '/workspace/lot1-desktop.png', fullPage: false });

  // --- 5. Téléphone 390 px : les trois écrans restent lisibles, sans débordement
  const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const merr = []; m.on('pageerror', (e) => merr.push(e.message));
  await m.goto(BASE + '/', { waitUntil: 'networkidle' });
  await m.fill('input[name=tenant_code]', 'DEMO');
  await m.fill('input[name=email]', 'admin@demo.local');
  await m.fill('input[name=password]', PWD);
  await m.click('#login-submit');
  await m.waitForFunction(() => document.querySelector('#login-overlay')?.classList.contains('hidden'), null, { timeout: 20000 });
  await m.waitForFunction(() => { const x = document.querySelector('#ds-home .mk-kpi-value'); return x && x.textContent.trim() !== '' && x.textContent.trim() !== '—'; }, null, { timeout: 20000 });

  for (const [key, label] of [['discipline', 'Discipline'], ['events', 'Calendrier'], ['tickets', 'Tickets']]) {
    await m.click('#toggle-sidebar');
    await m.waitForTimeout(250);
    await openNav(m, key);
    await m.waitForTimeout(900);
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`390 px · ${label} sans débordement horizontal`, overflow <= 1, `débordement ${overflow} px`);
  }
  check('390 px · aucune erreur JavaScript', merr.length === 0, merr.join(' | '));
  await m.screenshot({ path: '/workspace/lot1-mobile.png', fullPage: false });

  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
  process.exit(failed ? 1 : 0);
})();
