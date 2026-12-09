// Vérification de la coexistence des deux tableaux de bord (jsdom, DOM minimal).
// On charge uniquement dashboards.js avec un DOM réduit aux deux zones réelles :
// cela teste la logique de consolidation sans le démarrage réseau de app.js.
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'frontend', 'dashboards.js'), 'utf8');

const HOME = {
  profile: 'admin', role: 'admin',
  counters: { absences: 2, grades: 3, homework: 2, messages: 4 },
  my_classes: [{ id: 'c1', name: '4ème B', students: 32 }, { id: 'c2', name: '6ème A', students: 28 }],
  info: [{ id: 'e1', title: 'Portes ouvertes', starts_at: '2026-12-15T09:00:00Z' }],
  sections: [{ key: 'lessons', items: [
    { title: 'Mathématiques', meta: '6ème B · 10:00', class_name: '6ème B', room: '202' },
    { title: 'Histoire-Géo', meta: '6ème A · 11:05', class_name: '6ème A', room: '105' }
  ] }]
};

const PAGE = `<!DOCTYPE html><html><body>
  <header id="app-header"></header>
  <main id="main-content">
    <section id="module-view" class="hidden"></section>
    <div id="page-hero"><div id="hero-banner">affiche</div></div>
    <div id="ds-home"></div>
    <div id="legacy-dashboard">
      <p id="metric-students">412</p>
      <div id="enrolment-chart"></div>
    </div>
  </main>
</body></html>`;

function makeDom(role) {
  const dom = new JSDOM(PAGE, { runScripts: 'outside-only', url: 'http://localhost/' });
  const { window } = dom;
  window.session = { token: 't', user: { id: 'u1', role, full_name: 'Sarah Dubois', permissions: {} } };
  window.CSS = window.CSS || { escape: (s) => s };
  window.api = async () => ({ data: HOME });
  window.eval(SRC);
  return dom;
}

const visible = (el) => !!el && !el.classList.contains('hidden') && !el.classList.contains('is-collapsed');

let failures = 0;
const check = (name, cond, detail) => {
  if (cond) console.log(`  ✓ ${name}`);
  else { console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); failures++; }
};

(async () => {
  for (const role of ['admin', 'teacher']) {
    console.log(`\nRôle : ${role}`);
    const dom = makeDom(role);
    const { window } = dom;
    await new Promise((r) => setTimeout(r, 400));

    const d = window.document;
    const home = d.getElementById('ds-home');
    const legacy = d.getElementById('legacy-dashboard');
    const bar = d.querySelector('.legacy-bar');

    check('#ds-home existe', !!home);
    check('#legacy-dashboard existe', !!legacy);
    check('barre « Tableau de bord détaillé » créée', !!bar);

    // Ordre d'affichage : le bandeau est l'en-tête, AVANT la salutation.
    const hero = d.getElementById('page-hero');
    check('#page-hero existe', !!hero);
    check('bandeau hors du tableau détaillé', !legacy.contains(d.getElementById('hero-banner')));
    check('bandeau AVANT la salutation',
      !!(hero && home && (hero.compareDocumentPosition(home) & window.Node.DOCUMENT_POSITION_FOLLOWING)));
    check('bandeau en première position de #main-content',
      d.getElementById('main-content').children[1] === hero);
    check('bandeau visible pour ce rôle', visible(hero));
    check('vue par profil rendue (cours)', (home.innerHTML || '').includes('Mathématiques'));
    check('vue par profil rendue (classes)', (home.innerHTML || '').includes('4ème B'));

    if (role === 'admin') {
      check('vue par profil visible', visible(home));
      check('tableau de bord détaillé VISIBLE (coexistence)', visible(legacy));
      check('barre de repli visible', visible(bar));
      check('statistiques historiques intactes', d.getElementById('metric-students').textContent === '412');
      check('affiche historique intacte', !!d.getElementById('hero-banner'));

      const btn = d.getElementById('legacy-toggle');
      check('bouton de repli présent', !!btn);
      btn.click();
      check('repli fonctionne', !visible(legacy));
      btn.click();
      check('déploiement fonctionne', visible(legacy));
    } else {
      check('vue par profil visible', visible(home));
      check('tableau de bord détaillé masqué (pas de stats globales)', !visible(legacy));
      check('barre de repli masquée', !visible(bar));
    }

    // Passage dans un module : les deux zones d'accueil disparaissent.
    d.getElementById('module-view').classList.remove('hidden');
    await new Promise((r) => setTimeout(r, 60));
    check('module ouvert : vue profil masquée', !visible(home));
    check('module ouvert : tableau détaillé masqué', !visible(legacy));
    check('module ouvert : bandeau masqué', !visible(hero));

    dom.window.close();
  }

  console.log(failures === 0 ? '\nTOUS LES CONTRÔLES PASSENT' : `\n${failures} CONTRÔLE(S) EN ÉCHEC`);
  process.exit(failures === 0 ? 0 : 1);
})();
