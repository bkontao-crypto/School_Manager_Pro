// ============================================================================
// SCHOOL MANAGER PRO — TABLEAUX DE BORD PAR PROFIL (Refonte 2026-12)
// ----------------------------------------------------------------------------
// CONSOLIDATION 2026-12-08 : les DEUX interfaces coexistent et se complètent.
//
//   1. « Vue par profil » (ce fichier, classes .mk-*) : bandeau de bienvenue,
//      prochains cours, tuiles d'actions filtrées par permission, « Mes Classes »,
//      « Informations », bascule multi-enfants. Source : GET /api/stats/home.
//
//   2. « Tableau de bord détaillé » (l'interface historique de app.js) : affiche
//      de l'établissement, 4 cartes statistiques, actions rapides, évolution des
//      effectifs, répartition par niveau, encaissements, paiements récents.
//      Source : GET /api/stats/dashboard (loadDashboard de app.js).
//
// RÉGRESSION CORRIGÉE : la refonte livrée le 2026-12-08 (commit e3b457c) avait
// remplacé collapseLegacy() par hideLegacy(), qui posait la classe
// « ds-legacy-node » sur TOUS les nœuds historiques — et maquette.css contenait
// « .ds-legacy-node{display:none!important} ». L'ancienne interface était donc
// définitivement masquée, sans aucun moyen de la réafficher. On restaure ici la
// coexistence : les blocs historiques sont conservés dans le DOM, regroupés
// dans un panneau « Tableau de bord détaillé » déplié par défaut.
//
// Règles de sécurité inchangées : toute la donnée est filtrée côté serveur par
// req.tenantId et par la matrice de permissions ; ce fichier ne fait que
// l'afficher. Il ne calcule aucun agrégat et ne décide d'aucun droit.
// ============================================================================
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => new Intl.NumberFormat('fr-FR').format(Number(n || 0));
  const money = (n) => `${num(Math.round(Number(n || 0)))} F`;
  const DAYS = { 1: 'lundi', 2: 'mardi', 3: 'mercredi', 4: 'jeudi', 5: 'vendredi', 6: 'samedi', 7: 'dimanche' };
  const dateFr = (v) => (v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—');
  const dateLong = (v) => (v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

  const state = { data: null, childId: null, loading: false, failed: false };

  // ---- Accès aux aides de app.js (chargées avant ce fichier) -----------------
  const api = (m, p, b) => (window.api ? window.api(m, p, b) : Promise.reject(new Error('api indisponible')));
  const role = () => (window.session && window.session.user ? window.session.user.role : null);
  const user = () => (window.session && window.session.user) || null;
  const has = (m) => {
    const u = user();
    if (!u) return false;
    if (u.role === 'admin' || u.role === 'superadmin' || u.role === 'gerant') return true;
    return ((u.permissions || {})[m] || 'none') !== 'none';
  };

  function go(module) {
    if (module === 'dashboard') {
      if (window.showDashboard) window.showDashboard();
      return;
    }
    const link = document.querySelector(`nav [data-module="${CSS.escape(module)}"]`);
    if (link) link.click();
  }

  // ---- Blocs de la vue par profil -------------------------------------------
  function lessonsCard(d) {
    const section = (d.sections || []).find((s) => s.key === 'lessons');
    const rows = (section && section.items) || [];
    const body = rows.length
      ? rows.slice(0, 3).map((l) => {
        const time = l.meta && l.meta.includes('·') ? l.meta.split('·')[1].trim() : (l.start_time || '—');
        return `<li class="mk-lesson">
          <span class="mk-lesson-time">${esc(time)}</span>
          <span class="mk-lesson-body">
            <span class="mk-lesson-subject">${esc(l.title || l.subject || '—')}</span>
            <span class="mk-lesson-meta">${esc(l.class_name || '')}${l.room ? ` | Salle ${esc(l.room)}` : ''}</span>
          </span>
          <i class="fa-solid fa-chevron-right mk-lesson-chev" aria-hidden="true"></i>
        </li>`;
      }).join('')
      : '<li class="mk-empty-row"><i class="fa-regular fa-calendar"></i> Aucun cours programmé.</li>';
    return `<section class="mk-card mk-card-lessons">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-regular fa-calendar-days"></i> Prochains Cours</h2>
        <button type="button" class="mk-link" data-ds-go="timetable">Voir tout <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <ul class="mk-lesson-list">${body}</ul>
    </section>`;
  }

  function actionsBlock(d) {
    const c = d.counters || {};
    const v = (n) => (n === null || n === undefined ? '—' : num(n));
    const tiles = [
      { key: 'attendance-roll', tone: 'green', icon: 'fa-solid fa-user-group', label: 'Absences', sub: `${v(c.absences)} aujourd’hui`, show: has('attendances') || role() === 'teacher' },
      { key: 'grades', tone: 'orange', icon: 'fa-regular fa-file-lines', label: 'Notes', sub: `${v(c.grades)} à vérifier`, show: has('grades') || role() === 'teacher' },
      { key: 'lms', tone: 'violet', icon: 'fa-regular fa-circle-check', label: 'Devoirs', sub: `${v(c.homework)} à consulter`, show: has('lms') || has('reports') || role() === 'teacher' },
      { key: 'messages', tone: 'emerald', icon: 'fa-regular fa-envelope', label: 'Messagerie', sub: `${v(c.messages)} non lus`, show: has('messages') }
    ].filter((t) => t.show);
    const buttons = [
      { key: 'timetable', icon: 'fa-regular fa-calendar-days', label: 'Emploi du Temps', show: has('timetable') },
      { key: 'events', icon: 'fa-regular fa-calendar-check', label: 'Événements', show: has('events') }
    ].filter((b) => b.show);

    if (!tiles.length && !buttons.length) return '';
    return `<section class="mk-actions">
      <div class="mk-tiles">
        ${tiles.map((t) => `<button type="button" class="mk-tile mk-tile-${t.tone}" data-ds-go="${t.key}">
          <i class="${t.icon}" aria-hidden="true"></i>
          <span class="mk-tile-label">${t.label}</span>
          <span class="mk-tile-sub">${esc(t.sub)}</span>
        </button>`).join('')}
      </div>
      ${buttons.length ? `<div class="mk-quick">
        ${buttons.map((b) => `<button type="button" class="mk-quick-btn" data-ds-go="${b.key}">
          <i class="${b.icon}" aria-hidden="true"></i><span>${b.label}</span></button>`).join('')}
      </div>` : ''}
    </section>`;
  }

  function classesCard(d) {
    const list = d.my_classes || [];
    if (!list.length) return '';
    const tones = ['blue', 'green', 'violet', 'orange'];
    return `<section class="mk-card mk-card-classes">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-solid fa-chart-column"></i> Mes Classes</h2>
        <button type="button" class="mk-link" data-ds-go="classes">Voir tout <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <div class="mk-class-grid">
        ${list.slice(0, 4).map((c, i) => `<button type="button" class="mk-class mk-class-${tones[i % tones.length]}" data-ds-go="classes">
          <span class="mk-class-name">${esc(c.name)}</span>
          <span class="mk-class-count"><i class="fa-solid fa-user-group"></i> ${c.students === null || c.students === undefined ? '—' : num(c.students)} Élèves</span>
        </button>`).join('')}
      </div>
    </section>`;
  }

  function infoCard(d) {
    const list = d.info || [];
    if (!list.length) return '';
    const dots = ['blue', 'green', 'orange'];
    return `<section class="mk-card mk-card-info">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-solid fa-bullhorn"></i> Informations</h2>
      </div>
      <ul class="mk-info-list">
        ${list.slice(0, 3).map((e, i) => `<li class="mk-info-row">
          <span class="mk-dot mk-dot-${dots[i % dots.length]}"></span>
          <span class="mk-info-title">${esc(e.title)}</span>
          <span class="mk-info-date">${esc(dateLong(e.starts_at))}</span>
        </li>`).join('')}
      </ul>
      <p class="mk-info-foot"><i class="fa-solid fa-circle-check"></i> Une école connectée pour un meilleur avenir !</p>
    </section>`;
  }

  function childSwitcher(d) {
    if (!d.children || !d.children.length) return '';
    const initials = (k) => `${(k.first_name || '?')[0] || ''}${(k.last_name || '')[0] || ''}`.toUpperCase();
    return `<section class="mk-card mk-childbar">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-solid fa-children"></i> ${d.children.length > 1 ? 'Mes enfants' : 'Mon enfant'}</h2>
        <button type="button" class="mk-link" data-ds-go="portal">Dossier complet <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <div class="mk-childlist" role="group" aria-label="Choisir un enfant">
        ${d.children.map((k) => {
          const active = k.id === d.child_id;
          return `<button type="button" class="mk-child ${active ? 'is-active' : ''}" data-ds-child="${esc(k.id)}"
              aria-pressed="${active ? 'true' : 'false'}">
            <span class="mk-child-avatar">${esc(initials(k))}</span>
            <span class="mk-child-body">
              <span class="mk-child-name">${esc(k.first_name)} ${esc(k.last_name)}</span>
              <span class="mk-child-meta">${esc(k.class_name || 'Sans classe')}${k.matricule ? ` · ${esc(k.matricule)}` : ''}</span>
            </span>
            ${active ? '<i class="fa-solid fa-circle-check mk-child-check" aria-hidden="true"></i>' : ''}
          </button>`;
        }).join('')}
      </div>
    </section>`;
  }

  function greeting() {
    const u = user();
    const first = String((u && u.full_name) || '').trim().split(/\s+/)[0] || '';
    const hour = new Date().getHours();
    return { part: hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir', first };
  }

  function subtitleFor(d) {
    if (d.profile === 'superadmin') return 'Établissements, licences et quotas — aucune donnée scolaire privée.';
    if (d.profile === 'parent') return 'Suivi de la scolarité de votre enfant.';
    if (d.profile === 'teacher') return 'Vos classes, vos notes et vos prochaines séances.';
    if (d.profile === 'accountant') return 'Encaissements, impayés et échéances.';
    if (d.profile === 'staff') return 'Votre espace personnel.';
    return 'Une école connectée, une éducation réussie !';
  }

  // ---- Rendu de la vue par profil -------------------------------------------
  function render(d) {
    const host = $('ds-home');
    if (!host) return;

    if (d.needs_child) {
      host.innerHTML = `<div class="mk-card"><div class="ds-empty"><i class="fa-solid fa-children"></i>
        <p style="font-weight:600;color:var(--ds-ink)">Aucun enfant rattaché à votre compte</p>
        <p>Contactez le secrétariat de l'établissement pour lier votre dossier.</p></div></div>`;
      return;
    }

    const g = greeting();
    host.innerHTML = `
      <div class="mk-page">
        <section class="mk-banner">
          <div class="mk-banner-text">
            <h1 class="mk-banner-title">${esc(g.part)}${g.first ? `, ${esc(g.first)}` : ''} <span aria-hidden="true">👋</span></h1>
            <p class="mk-banner-sub">${esc(subtitleFor(d))}</p>
          </div>
          <div class="mk-banner-art" aria-hidden="true"><i class="fa-solid fa-graduation-cap"></i></div>
        </section>

        ${childSwitcher(d)}

        <div class="mk-grid">
          ${lessonsCard(d)}
          ${actionsBlock(d)}
          ${classesCard(d)}
          ${infoCard(d)}
        </div>
      </div>`;

    host.querySelectorAll('[data-ds-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.dsGo)));
    host.querySelectorAll('[data-ds-child]').forEach((b) => b.addEventListener('click', () => {
      state.childId = b.dataset.dsChild;
      load(true);
    }));
  }

  function skeleton() {
    const host = $('ds-home');
    if (!host) return;
    host.innerHTML = `<div class="mk-page">
      <section class="mk-banner"><div class="mk-banner-text">
        <h1 class="mk-banner-title">Bonjour…</h1><p class="mk-banner-sub">Chargement de votre espace.</p></div></section>
      <div class="mk-grid">
        <div class="ds-skeleton" style="height:11rem;border-radius:1rem"></div>
        <div class="ds-skeleton" style="height:11rem;border-radius:1rem"></div>
      </div></div>`;
  }

  // ---- Chargement -----------------------------------------------------------
  async function load(silent) {
    if (!window.session || !window.session.user) return;
    if (state.loading) return;
    state.loading = true;
    if (!silent) skeleton();
    try {
      const path = role() === 'superadmin'
        ? '/api/platform/stats/home'
        : '/api/stats/home' + (state.childId ? `?child_id=${encodeURIComponent(state.childId)}` : '');
      const res = await api('GET', path);
      state.data = res.data;
      state.failed = false;
      render(res.data);
      document.body.classList.add('ds-home-ready');
    } catch (e) {
      state.failed = true;
      // Repli : la vue détaillée (interface historique) reste la référence.
      const host = $('ds-home');
      if (host) {
        host.innerHTML = `<div class="ds-alert ds-alert-warn"><i class="fa-solid fa-circle-info"></i>
        <span>Vue personnalisée indisponible (${esc(e.message || 'erreur')}). Le tableau de bord détaillé reste affiché ci-dessous.</span></div>`;
      }
      document.body.classList.remove('ds-home-ready');
      if (typeof window.loadDashboard === 'function') window.loadDashboard();
    } finally {
      state.loading = false;
    }
  }

  // ---- En-tête : salutation (mobile) ----------------------------------------
  function decorateHeader() {
    const header = $('app-header');
    if (!header) return;
    const g = greeting();
    let box = $('ds-greet');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ds-greet';
      box.className = 'ds-greet';
      header.insertBefore(box, header.firstChild);
    }
    box.innerHTML = `<p class="ds-greet-title">${esc(g.part)}${g.first ? `, ${esc(g.first)}` : ''} <span aria-hidden="true">👋</span></p>
      <p class="ds-greet-sub">Bienvenue sur votre tableau de bord</p>`;
  }

  // ---- Point d'entrée -------------------------------------------------------
  function mount() {
    const main = $('main-content');
    if (!main || $('ds-home')) return;
    const host = document.createElement('div');
    host.id = 'ds-home';
    host.setAttribute('aria-live', 'polite');
    main.insertBefore(host, main.firstChild);
  }

  // ---- COEXISTENCE DES DEUX INTERFACES --------------------------------------
  // Les blocs historiques (affiche, cartes statistiques, actions rapides,
  // graphiques, paiements récents) restent dans le DOM et restent VISIBLES :
  // ils sont regroupés dans un panneau « Tableau de bord détaillé », déplié par
  // défaut, placé sous la vue par profil. Aucun nœud n'est masqué.
  const LEGACY_ID = 'ds-legacy';
  const LEGACY_BODY_ID = 'ds-legacy-body';

  function legacyNodes() {
    const main = $('main-content');
    if (!main) return [];
    return Array.from(main.children).filter((n) =>
      n.id !== 'ds-home' && n.id !== LEGACY_ID && n.id !== 'module-view');
  }

  function collapseLegacy() {
    const main = $('main-content');
    if (!main) return;
    const nodes = legacyNodes();
    if (!nodes.length) return;

    let box = $(LEGACY_ID);
    if (!box) {
      box = document.createElement('details');
      box.id = LEGACY_ID;
      box.className = 'ds-card ds-legacy-panel';
      box.open = true; // les deux interfaces sont visibles ensemble
      box.innerHTML =
        '<summary class="ds-legacy-summary">' +
        '<span class="ds-legacy-summary-title"><i class="fa-solid fa-chart-line"></i> Tableau de bord détaillé</span>' +
        '<span class="ds-legacy-summary-hint">Affiche, statistiques, graphiques et paiements récents</span>' +
        '</summary>' +
        `<div id="${LEGACY_BODY_ID}" class="ds-legacy-body"></div>`;
      main.appendChild(box);
    }

    const body = $(LEGACY_BODY_ID);
    if (!body) return;
    for (const n of nodes) {
      if (n.parentElement !== body && !box.contains(n)) body.appendChild(n);
    }
  }

  // Remet les blocs historiques à leur place d'origine (avant le panneau).
  function restoreLegacy() {
    const main = $('main-content');
    const box = $(LEGACY_ID);
    if (!main || !box) return;
    const body = $(LEGACY_BODY_ID);
    for (const n of Array.from(body ? body.children : [])) main.insertBefore(n, box);
  }

  // Les écrans de module masquent les nœuds du tableau de bord en leur ajoutant
  // la classe « hidden ». On observe cet état : à chaque retour à l'accueil, la
  // vue par profil est rafraîchie ; dès qu'un module s'ouvre, les deux vues
  // s'effacent ensemble.
  let lastHidden = null;
  let syncing = false;

  function observeView() {
    const main = $('main-content');
    if (!main) return;
    const sync = () => {
      if (syncing) return;
      syncing = true;
      try {
        const view = $('module-view');
        const moduleOpen = !!(view && !view.classList.contains('hidden'));
        const host = $('ds-home');
        if (host) host.classList.toggle('hidden', moduleOpen);
        const legacy = $(LEGACY_ID);
        if (legacy) legacy.classList.toggle('hidden', moduleOpen);

        if (!moduleOpen) {
          mount();
          collapseLegacy();
          if (lastHidden === true) {
            decorateHeader();
            load();
            if (typeof window.loadDashboard === 'function') window.loadDashboard();
          }
          lastHidden = false;
        } else {
          lastHidden = true;
        }
      } catch (e) {
        // Une erreur de mise en page ne doit jamais empêcher l'affichage des données.
        console.warn('[dashboards] vue non synchronisée :', e.message);
      } finally {
        syncing = false;
      }
    };
    new MutationObserver(sync).observe(main, {
      attributes: true,
      subtree: true,
      attributeFilter: ['class'],
      childList: true
    });
  }

  function init() {
    mount();
    collapseLegacy();
    observeView();
    window.DASH = { load, state, collapseLegacy, restoreLegacy };
    // Premier chargement si la session est déjà établie (startApp l'a chargée).
    if (window.session && window.session.user) {
      decorateHeader();
      load();
    }
    // startApp() est asynchrone : on reprend la main dès que l'utilisateur est connu.
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      if (window.session && window.session.user) {
        clearInterval(t);
        mount();
        collapseLegacy();
        decorateHeader();
        load();
      } else if (tries > 60) {
        clearInterval(t);
      }
    }, 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
