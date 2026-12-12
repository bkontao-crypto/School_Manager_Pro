// Vérification navigateur : écran Aide & Support + affiche d'accueil sur téléphone (390 px).
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const PWD = 'Motdepasse-123';
const results = [];
const check = (label, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'OK ' : 'KO '} ${label}${extra ? ' — ' + extra : ''}`); };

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

  // 1. Entrée de menu réelle (plus de « À venir »)
  const nav = page.locator('nav [data-module="help"]');
  check('entrée « Aide & Support » présente et cliquable', await nav.count() === 1 && await nav.isVisible());
  check('mention « À venir » supprimée', (await page.locator('nav').innerText()).includes('Aide & Support') && !(await page.locator('nav').innerText()).includes('À venir'));

  await nav.click();
  await page.waitForSelector('#help-copy', { timeout: 10000 });
  const h2 = await page.textContent('#module-view h2');
  check('écran Aide & Support ouvert', h2.includes('Aide & Support'), h2);
  const body = await page.textContent('#module-view');
  check('contact du support affiché (e-mail)', body.includes('support@demo.local'));
  check('contact du support affiché (téléphone)', body.includes('+223 70 00 00 00'));
  check('version affichée', body.includes('2.22.0'));
  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  check('aucune violation CSP', csp.length === 0, csp.join(' | '));
  await page.screenshot({ path: '/workspace/help-desktop.png', fullPage: false });

  // 2. Téléphone 390 px : affiche d'accueil, texte sous l'image, pas de débordement
  const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const merr = []; m.on('pageerror', (e) => merr.push(e.message));
  await m.goto(BASE + '/', { waitUntil: 'networkidle' });
  await m.fill('input[name=tenant_code]', 'DEMO');
  await m.fill('input[name=email]', 'admin@demo.local');
  await m.fill('input[name=password]', PWD);
  await m.click('#login-submit');
  await m.waitForFunction(() => document.querySelector('#login-overlay')?.classList.contains('hidden'), null, { timeout: 20000 });
  await m.waitForFunction(() => { const x = document.querySelector('#ds-home .mk-kpi-value'); return x && x.textContent.trim() !== '' && x.textContent.trim() !== '—'; }, null, { timeout: 20000 });
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('aucun débordement horizontal à 390 px', overflow <= 1, `débordement ${overflow}px`);
  const geo = await m.evaluate(() => {
    const img = document.getElementById('hero-banner-img').getBoundingClientRect();
    const txt = document.getElementById('hero-banner-text').getBoundingClientRect();
    return { imgBottom: img.bottom, txtTop: txt.top, imgH: img.height, txtH: txt.height };
  });
  check('texte de l\'affiche sous l\'image (plus de superposition)', geo.txtTop >= geo.imgBottom - 1, JSON.stringify(geo));
  check('image de l\'affiche visible sur mobile', geo.imgH > 100, `${Math.round(geo.imgH)}px`);
  check('aucune erreur JavaScript (mobile)', merr.length === 0, merr.join(' | '));
  await m.screenshot({ path: '/workspace/help-mobile.png', fullPage: false });

  // 3. Aide & Support sur mobile
  await m.evaluate(() => { const a = document.querySelector('nav [data-module="help"]'); a.click(); });
  await m.waitForSelector('#help-copy', { timeout: 10000 });
  const ov2 = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('écran Aide & Support sans débordement à 390 px', ov2 <= 1, `débordement ${ov2}px`);
  await m.screenshot({ path: '/workspace/help-mobile-screen.png', fullPage: false });

  await browser.close();
  const ko = results.filter((x) => !x).length;
  console.log(`\nRésultat : ${results.length - ko}/${results.length} OK`);
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error('ERREUR', e); process.exit(2); });
