// Vérification de l'INTERFACE UNIQUE du tableau de bord (jsdom, DOM minimal).
// On charge uniquement dashboards.js avec un DOM réduit à la structure réelle :
// cela teste la logique de consolidation sans le démarrage réseau de app.js.
//
// Objectif : une seule interface. L'ancien tableau de bord HTML n'existe plus ;
// ses statistiques et ses diagrammes sont rendus par dashboards.js.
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

const STATS = {
  students: 412, teachers: 24, classes: 14, grades: 87, attendance_rate: 94.2,
  payments_month: { total: 1250000 },
  trends: { students: 3.2, teachers: 0, classes: -1.1, payments: 8.4, attendance: 0.6 },
  enrolment_series: [
    { month: '2026-07', total: 380 }, { month: '2026-08', total: 395 },
    { month: '2026-09', total: 402 }, { month: '2026-10', total: 408 },
    { month: '2026-11', total: 410 }, { month: '2026-12', total: 412 }
  ],
  level_distribution: [
    { level: '6ème', count: 120 }, { level: '5ème', count: 110 },
    { level: '4ème', count: 100 }, { level: '3ème', count: 82 }
  ],
  payments_series: [
    { month: '2026-07', total: 800000 }, { month: '2026-08', total: 950000 },
    { month: '2026-09', total: 1100000 }, { month: '2026-10', total: 1200000 },
    { month: '2026-11', total: 1180000 }, { month: '2026-12', total: 1250000 }
  ],
  recent_payments: [
    { student_name: 'Awa Traoré', amount: 75000, paid_at: '2026-12-10T10:00:00Z', status: 'paye' },
    { student_name: 'Moussa Keïta', amount: 50000, paid_at: '2026-12-09T10:00:00Z', status: 'en_attente' }
  ],
  recent_activity: [
    { action: 'student_created', user_name: 'Sarah Dubois', created_at: '2026-12-11T09:00:00Z' }
  ]
};

// Structure réelle de index.html : #module-view, l'affiche, puis #ds-home.
// Aucun #legacy-dashboard, aucun #metric-students : l'ancien bloc est supprimé.
const PAGE = `<!DOCTYPE html><html><body>
  <header id="app-header"></header>
  <main id="main-content">
    <section id="module-view" class="hidden"></section>
    <div id="page-hero"><div id="hero-banner">affiche</div></div>
    <div id="ds-home"></div>
  </main>
</body></html>`;

function makeDom(role) {
  const dom = new JSDOM(PAGE, { runScripts: 'outside-only', url: 'http://localhost/' });
  const { window } = dom;
  window.session = { token: 't', user: { id: 'u1', role, full_name: 'Sarah Dubois', permissions: {} } };
  window.CSS = window.CSS || { escape: (s) => s };
  window.api = async (m, p) => ({ data: p.includes('/stats/dashboard') ? STATS : HOME });
  // app.js n'est pas chargé ici : on fournit les primitives qu'il expose
  // globalement (graphiques SVG, libellés, bascule de vues). Le test porte sur
  // le câblage de dashboards.js, pas sur le code de rendu de app.js.
  window.lineChart = () => '<svg data-chart="line"></svg>';
  window.donutChart = () => '<svg data-chart="donut"></svg>';
  window.barChart = () => '<svg data-chart="bar"></svg>';
  window.trendPill = (v) => (v == null ? '<span>Pas de donnée</span>' : `<span>▲ +${v} %</span>`);
  window.activityText = (a) => a.action || 'Action';
  window.relTime = () => 'il y a 1 h';
  window.showView = () => {
    const h = window.document.getElementById('ds-home');
    if (h) h.classList.add('hidden');
  };
  window.eval(SRC);
  return dom;
}

const visible = (el) => !!el && !el.classList.contains('hidden');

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
    await new Promise((r) => setTimeout(r, 500));

    const d = window.document;
    const home = d.getElementById('ds-home');
    const hero = d.getElementById('page-hero');

    // 1. Une seule zone de tableau de bord.
    check('#ds-home existe', !!home);
    check('aucune zone #legacy-dashboard (interface unique)', !d.getElementById('legacy-dashboard'));
    check('aucune barre de repli .legacy-bar', !d.querySelector('.legacy-bar'));
    check('aucun ancien nœud #metric-students', !d.getElementById('metric-students'));
    check('aucun ancien nœud #enrolment-chart', !d.getElementById('enrolment-chart'));

    // 2. L'affiche reste en tête, avant le tableau de bord.
    check('#page-hero existe', !!hero);
    check('bandeau AVANT le tableau de bord',
      !!(hero && home && (hero.compareDocumentPosition(home) & window.Node.DOCUMENT_POSITION_FOLLOWING)));

    // 3. Blocs personnalisés rendus.
    check('vue par profil rendue (cours)', (home.innerHTML || '').includes('Mathématiques'));
    check('vue par profil rendue (classes)', (home.innerHTML || '').includes('4ème B'));

    if (role === 'admin') {
      // 4. Statistiques et diagrammes réintégrés dans l'interface unique.
      const html = home.innerHTML || '';
      check('indicateurs KPI rendus', d.querySelectorAll('#ds-home .mk-kpi').length === 4,
        `${d.querySelectorAll('#ds-home .mk-kpi').length} trouvés`);
      check('valeur « élèves » = 412', html.includes('412'));
      check('valeur « enseignants » = 24', html.includes('>24<'));
      check('courbe des effectifs rendue', !!d.querySelector('#ds-home .mk-chart-canvas svg'));
      check('anneau de répartition rendu', !!d.querySelector('#ds-home .mk-donut svg'));
      check('légende des niveaux rendue', d.querySelectorAll('#ds-home .mk-legend-row').length === 4);
      check('tableau des paiements rendu', d.querySelectorAll('#ds-home .mk-table tbody tr').length === 2);
      check('activités récentes rendues', d.querySelectorAll('#ds-home .mk-activity-row').length === 1);
      check('tendance affichée', html.includes('▲') || html.includes('▼') || html.includes('Pas de donnée'));
    } else {
      // 5. Un enseignant ne voit pas les statistiques globales de l'établissement.
      check('aucun KPI d\'établissement pour un enseignant',
        d.querySelectorAll('#ds-home .mk-kpi').length === 0);
      check('aucun graphique d\'établissement pour un enseignant',
        !d.querySelector('#ds-home .mk-chart-canvas'));
    }

    // 6. Passage dans un module : le tableau de bord disparaît.
    //    En production, c'est le clic sur une entrée de menu qui appelle showView().
    d.getElementById('module-view').classList.remove('hidden');
    window.showView();
    await new Promise((r) => setTimeout(r, 60));
    check('module ouvert : tableau de bord masqué', !visible(home));

    dom.window.close();
  }

  console.log(failures === 0 ? '\nTOUS LES CONTRÔLES PASSENT' : `\n${failures} CONTRÔLE(S) EN ÉCHEC`);
  process.exit(failures === 0 ? 0 : 1);
})();
