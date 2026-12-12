// ============================================================================
// SCHOOL MANAGER PRO — COQUILLE DE NAVIGATION (Refonte 2026-12)
// ----------------------------------------------------------------------------
// Ce fichier ajoute la navigation mobile à cinq onglets fixes et le cadre Web,
// SANS modifier les routes, les API ni les attributs « data-module » existants.
//
// Principe de non-régression :
//   chaque onglet et chaque entrée de la feuille « Plus » déclenche un clic sur
//   le lien <a data-module="…"> déjà présent dans index.html. C'est donc le
//   gestionnaire de app.js qui ouvre l'écran, et les permissions reposent
//   toujours sur la classe « hidden » posée par applyRoleNav().
//
// Contraintes respectées :
//   - aucun script en ligne (CSP « 'self' ») ;
//   - aucun menu hamburger sur téléphone (< 768 px) ;
//   - la feuille « Plus » est construite à partir des liens VISIBLES,
//     regroupés par catégorie fonctionnelle, avec une recherche interne.
// ============================================================================
'use strict';

(function () {
  const TABS = [
    { key: 'dashboard', label: 'Accueil', icon: 'fa-solid fa-house', modules: ['dashboard', 'platform-overview'] },
    { key: 'events', label: 'Calendrier', icon: 'fa-regular fa-calendar-days', modules: ['events'] },
    { key: 'students', label: 'Élèves', icon: 'fa-solid fa-user-graduate', modules: ['students', 'portal'] },
    { key: 'messages', label: 'Messagerie', icon: 'fa-regular fa-comment-dots', modules: ['messages'] },
    { key: 'more', label: 'Plus', icon: 'fa-solid fa-ellipsis', modules: [] }
  ];

  // Catégories fonctionnelles du centre de navigation secondaire.
  // L'ordre suit les maquettes : vie scolaire, pédagogie, finances, administration.
  const CATEGORIES = [
    { title: 'Vie scolaire', modules: ['attendance-roll', 'attendances', 'sync-status', 'discipline', 'timetable', 'timetable-planner', 'events'] },
    { title: 'Pédagogie', modules: ['grades', 'deliberations', 'lms', 'documents', 'reports', 'intelligence'] },
    { title: 'Finances', modules: ['payments', 'invoices', 'online-payments', 'wallets'] },
    { title: 'Établissement', modules: ['classes', 'teachers', 'hr', 'hr-extras', 'consents', 'cards', 'bulk', 'public-site'] },
    { title: 'Ressources', modules: ['stocks', 'stocks-extras', 'library', 'canteen', 'transport', 'fleet'] },
    { title: 'Communication', modules: ['broadcasts', 'tickets', 'notification-center', 'notifications'] },
    { title: 'Portail parent', modules: ['portal'] },
    { title: 'Administration', modules: ['users', 'settings', 'setup', 'access', 'security', 'preferences', 'groups', 'help'] },
    { title: 'Plateforme', modules: ['platform-overview', 'platform-tenants', 'platform-plans', 'platform-billing', 'platform-mail', 'platform-audit', 'platform-identity', 'platform-account'] }
  ];

  const MOBILE_MAX = 767;
  let sheetBuilt = false;

  const isMobile = () => window.innerWidth <= MOBILE_MAX;

  // --- Lecture de l'arborescence de navigation existante --------------------
  const navLinks = () => Array.from(document.querySelectorAll('nav [data-module]'));

  /** Libellé lisible d'un lien existant : le <span> interne, sinon le texte. */
  function linkLabel(a) {
    const span = a.querySelector('span:not([data-att-queue])');
    const text = (span ? span.textContent : a.textContent) || '';
    return text.replace(/\s+/g, ' ').trim();
  }

  function linkIcon(a) {
    const i = a.querySelector('i');
    if (!i) return 'fa-solid fa-circle';
    // Conserve les classes d'icône (fa-solid/fa-regular + fa-*), ignore la largeur w-5.
    const cls = Array.from(i.classList).filter((c) => /^fa/.test(c) && c !== 'fa-fw');
    return cls.length ? cls.join(' ') : 'fa-solid fa-circle';
  }

  const isVisible = (a) => !a.classList.contains('hidden') && a.offsetParent !== null;

  /** Groupe fonctionnel d'un module, ou « Autres » s'il n'est pas classé. */
  function categoryOf(module) {
    for (const cat of CATEGORIES) if (cat.modules.includes(module)) return cat.title;
    return 'Autres';
  }

  /** Déclenche le lien d'origine : app.js fait le reste (permissions incluses). */
  function activate(module) {
    const link = document.querySelector(`nav [data-module="${CSS.escape(module)}"]`);
    if (!link) return false;
    link.click();
    return true;
  }

  // --- Bouton « + » : ouvre le tiroir de navigation -------------------------
  // Exigence produit : le « + » doit appeler la barre de menu (le tiroir),
  // et NON ouvrir une zone de recherche. Il réutilise donc openSheet().
  function buildFab() {
    if (document.getElementById('ds-fab')) return;
    const fab = document.createElement('button');
    fab.id = 'ds-fab';
    fab.type = 'button';
    fab.className = 'ds-fab';
    fab.setAttribute('aria-label', 'Ouvrir le menu de navigation');
    fab.setAttribute('aria-haspopup', 'dialog');
    fab.innerHTML = '<i class="fa-solid fa-plus" aria-hidden="true"></i>';
    document.body.appendChild(fab);
    fab.addEventListener('click', () => openSheet());
  }

  // --- Barre d'onglets ------------------------------------------------------
  function buildTabbar() {
    if (document.getElementById('ds-tabbar')) return;
    const bar = document.createElement('nav');
    bar.id = 'ds-tabbar';
    bar.className = 'ds-tabbar';
    bar.setAttribute('role', 'navigation');
    bar.setAttribute('aria-label', 'Navigation principale');
    bar.innerHTML = TABS.map((t) => `
      <button type="button" class="ds-tab" data-ds-tab="${t.key}" aria-label="${t.label}">
        <i class="${t.icon}"></i><span>${t.label}</span>
      </button>`).join('');
    document.body.appendChild(bar);

    bar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-ds-tab]');
      if (!btn) return;
      const tab = TABS.find((t) => t.key === btn.dataset.dsTab);
      if (!tab) return;
      if (tab.key === 'more') return openSheet();
      closeSheet();
      // Chaque onglet résout le premier module RÉELLEMENT accessible au rôle :
      // un parent tombe sur « Mes enfants » (portail), un superadmin sur la
      // vue d'ensemble de la plateforme. Aucun droit n'est contourné.
      const target = tab.modules.find((m) => {
        const a = document.querySelector(`nav [data-module="${CSS.escape(m)}"]`);
        return a && !a.classList.contains('hidden');
      });
      if (target) activate(target);
      // Retour à l'accueil générique (le tableau de bord par profil s'y affiche).
      if (tab.key === 'dashboard' && typeof window.showDashboard === 'function' && target === 'dashboard') window.showDashboard();
    });
  }

  function syncActiveTab() {
    const active = document.querySelector('nav [data-module].is-active');
    const key = active ? active.dataset.module : 'dashboard';
    document.querySelectorAll('[data-ds-tab]').forEach((btn) => {
      const tab = TABS.find((t) => t.key === btn.dataset.dsTab);
      // Un parent qui consulte « Mes enfants » reste sur l'onglet Élèves, etc.
      const on = tab && (tab.key === key || (tab.modules || []).includes(key));
      if (on && tab.key === 'students' && key === 'portal') {
        document.querySelectorAll('[data-ds-tab="students"] span').forEach((s) => { s.textContent = 'Enfants'; });
      }
      btn.classList.toggle('is-active', !!on);
      if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
  }

  // --- Feuille « Plus » ---------------------------------------------------
  function buildSheet() {
    if (document.getElementById('ds-sheet')) return;
    const backdrop = document.createElement('div');
    backdrop.id = 'ds-sheet-backdrop';
    backdrop.className = 'ds-sheet-backdrop';
    backdrop.addEventListener('click', closeSheet);

    const sheet = document.createElement('div');
    sheet.id = 'ds-sheet';
    sheet.className = 'ds-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'ds-sheet-title');
    sheet.innerHTML = `
      <div class="ds-sheet-head">
        <div class="ds-sheet-grip" aria-hidden="true"></div>
        <div class="ds-sheet-title">
          <h2 id="ds-sheet-title" class="ds-h3">Toutes les sections</h2>
          <button type="button" class="ds-sheet-close" data-ds-sheet-close aria-label="Fermer">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="ds-search" style="max-width:none">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input id="ds-sheet-search" class="ds-input" type="search" placeholder="Rechercher une section…"
                 autocomplete="off" aria-label="Rechercher une section">
        </div>
      </div>
      <div class="ds-sheet-body" id="ds-sheet-body"></div>`;
    document.body.append(backdrop, sheet);

    sheet.addEventListener('click', (ev) => {
      const close = ev.target.closest('[data-ds-sheet-close]');
      if (close) return closeSheet();
      const item = ev.target.closest('[data-ds-item]');
      if (!item) return;
      closeSheet();
      activate(item.dataset.dsItem);
    });

    const search = document.getElementById('ds-sheet-search');
    search.addEventListener('input', () => filterSheet(search.value.trim().toLowerCase()));
    search.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        const first = document.querySelector('#ds-sheet-body [data-ds-item]:not(.is-hidden)');
        if (first) { closeSheet(); activate(first.dataset.dsItem); }
      }
      if (ev.key === 'Escape') closeSheet();
    });
    sheetBuilt = true;
  }

  function renderSheet() {
    const body = document.getElementById('ds-sheet-body');
    if (!body) return;

    // Ne garde que les liens réellement visibles (permissions déjà appliquées).
    const seen = new Set();
    const entries = navLinks()
      .filter((a) => isVisible(a) && !seen.has(a.dataset.module) && seen.add(a.dataset.module))
      .map((a) => ({ module: a.dataset.module, label: linkLabel(a), icon: linkIcon(a) }));

    const groups = new Map(CATEGORIES.map((c) => [c.title, []]));
    groups.set('Autres', []);
    for (const e of entries) groups.get(categoryOf(e.module)).push(e);

    const html = Array.from(groups.entries())
      .filter(([, items]) => items.length)
      .map(([title, items]) => `
        <section class="ds-sheet-group" data-ds-group>
          <h3 class="ds-sheet-group-title">${title}</h3>
          <div class="ds-sheet-grid">
            ${items.map((e) => `<button type="button" class="ds-sheet-item" data-ds-item="${e.module}" data-ds-search="${(e.label + ' ' + title).toLowerCase()}">
              <i class="${e.icon}"></i><span>${e.label}</span></button>`).join('')}
          </div>
        </section>`).join('');

    body.innerHTML = html + '<p class="ds-sheet-empty" id="ds-sheet-empty" hidden>Aucune section ne correspond à votre recherche.</p>';
  }

  function filterSheet(q) {
    const items = Array.from(document.querySelectorAll('#ds-sheet-body [data-ds-item]'));
    let shown = 0;
    for (const it of items) {
      const ok = !q || it.dataset.dsSearch.includes(q);
      it.classList.toggle('is-hidden', !ok);
      if (ok) shown++;
    }
    // Masque un groupe entièrement filtré.
    document.querySelectorAll('#ds-sheet-body [data-ds-group]').forEach((g) => {
      const any = Array.from(g.querySelectorAll('[data-ds-item]')).some((i) => !i.classList.contains('is-hidden'));
      g.hidden = !any;
    });
    const empty = document.getElementById('ds-sheet-empty');
    if (empty) empty.hidden = shown > 0;
  }

  function openSheet() {
    buildSheet();
    renderSheet();            // reconstruit à chaque ouverture : les droits ont pu changer
    const search = document.getElementById('ds-sheet-search');
    if (search) search.value = '';
    filterSheet('');
    document.getElementById('ds-sheet-backdrop').classList.add('is-open');
    const sheet = document.getElementById('ds-sheet');
    sheet.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    if (search) setTimeout(() => search.focus({ preventScroll: true }), 260);
  }

  function closeSheet() {
    const sheet = document.getElementById('ds-sheet');
    const backdrop = document.getElementById('ds-sheet-backdrop');
    if (sheet) sheet.classList.remove('is-open');
    if (backdrop) backdrop.classList.remove('is-open');
    document.body.style.overflow = '';
    // Rend le focus à l'onglet « Plus » pour les lecteurs d'écran.
    const more = document.querySelector('[data-ds-tab="more"]');
    if (more && isMobile()) more.focus({ preventScroll: true });
  }

  // --- Adaptation téléphone / bureau ---------------------------------------
  function applyMode() {
    const mobile = isMobile();
    document.body.classList.toggle('ds-mobile-nav', mobile);
    document.body.classList.toggle('has-ds-tabbar', mobile);
    if (!mobile) closeSheet();
    // Sur téléphone, le menu latéral n'existe plus : on le referme pour éviter
    // que le fond cliquable ne reste affiché après un redimensionnement.
    if (mobile && typeof window.closeSidebar === 'function') window.closeSidebar();
  }

  // --- Démarrage ------------------------------------------------------------
  function init() {
    if (!document.querySelector('nav [data-module]')) return; // hors application
    buildTabbar();
    buildFab();
    applyMode();
    syncActiveTab();

    // Toute navigation (menu latéral, recherche, tableau de bord) met l'onglet à jour.
    document.addEventListener('click', () => setTimeout(syncActiveTab, 0), true);
    const obs = new MutationObserver(() => syncActiveTab());
    document.querySelectorAll('nav [data-module]').forEach((a) => {
      obs.observe(a, { attributes: true, attributeFilter: ['class', 'aria-current'] });
    });

    window.addEventListener('resize', () => { applyMode(); syncActiveTab(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('ds-sheet')?.classList.contains('is-open')) closeSheet();
    });

    // Exposition minimale pour la recette automatisée (aucune logique métier).
    window.SHELL = { openSheet, closeSheet, syncActiveTab, isMobile };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
