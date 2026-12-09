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
  <div id="shell">
    <div id="page-hero"><div id="hero-banner">affiche</div></div>
    <header id="app-header"><div id="header-date"><span>—</span></div></header>
    <main id="main-content">
      <section id="module-view" class="hidden"></section>
      <div id="ds-home"></div>
      <div id="legacy-dashboard">
        <p id="metric-students">412</p>
        <div id="enrolment-chart"></div>
      </div>
    </main>
  </div>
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

    // Ordre d'affichage : bandeau en en-tête, puis barre utilitaire, puis salutation.
    const hero = d.getElementById('page-hero');
    const header = d.getElementById('app-header');
    check('#page-hero existe', !!hero);
    check('bandeau hors du tableau détaillé', !legacy.contains(d.getElementById('hero-banner')));
    check('bandeau AVANT la barre utilitaire',
      !!(hero && header && (hero.compareDocumentPosition(header) & window.Node.DOCUMENT_POSITION_FOLLOWING)));
    check('bandeau AVANT la salutation',
      !!(hero && home && (hero.compareDocumentPosition(home) & window.Node.DOCUMENT_POSITION_FOLLOWING)));
    check('bandeau en première position de la page',
      d.getElementById('shell').children[0] === hero);
    check('bandeau visible pour ce rôle', visible(hero));
    check('vue par profil rendue (cours)', (home.innerHTML || '').includes('Mathématiques'));
    check('vue par profil rendue (classes)', (home.innerHTML || '').includes('4ème B'));

    // Rangée unique : « Prochains Cours » + les 4 tuiles colorées.
    const row = home.querySelector('.mk-row');
    check('rangée .mk-row présente', !!row);
    check('carte « Prochains Cours » dans la rangée', !!row && !!row.querySelector('.mk-card-lessons'));
    const tiles = row ? row.querySelectorAll('.mk-tile') : [];
    // Le nombre de tuiles dépend des permissions : « Messagerie » n'apparaît
    // que si le compte a le module `messages`. Le fixture enseignant n'a aucune
    // permission déclarée, il voit donc 3 tuiles ; l'admin en voit 4.
    const expected = role === 'admin'
      ? ['Absences', 'Notes', 'Devoirs', 'Messagerie']
      : ['Absences', 'Notes', 'Devoirs'];
    check(`${expected.length} tuiles dans la rangée`, tiles.length === expected.length, `trouvé ${tiles.length}`);
    const labels = [...tiles].map((t) => t.querySelector('.mk-tile-label').textContent.trim());
    check('libellés des tuiles conformes',
      JSON.stringify(labels) === JSON.stringify(expected), labels.join(', '));
    check('salutation « Bonjour, … 👋 » présente', (home.innerHTML || '').includes('👋'));
    check('salutation APRÈS le bandeau',
      !!(hero && home && (hero.compareDocumentPosition(home) & window.Node.DOCUMENT_POSITION_FOLLOWING)));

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
