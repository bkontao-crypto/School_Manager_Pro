// ============================================================================
// SCHOOL MANAGER PRO — TABLEAUX DE BORD (consolidation 2026-12)
// ----------------------------------------------------------------------------
// Deux tableaux de bord COEXISTENT et se complètent :
//
//   ZONE 1  #ds-home          « Vue par profil » (interface mobile / Android)
//                             alimentée par GET /api/stats/home
//   ZONE 2  #legacy-dashboard « Tableau de bord détaillé » (interface historique)
//                             statistiques, graphiques, paiements — INCHANGÉ
//
// Règles de la consolidation :
//   - l'ancienne interface n'est JAMAIS masquée ni supprimée : elle est
//     simplement repliable (bouton « Réduire / Développer ») ;
//   - la vue par profil est réservée aux rôles qui y ont droit ; un
//     administrateur voit les deux zones, un enseignant voit sa vue métier ;
//   - aucune donnée n'est inventée : tout vient de l'API, et une erreur
//     affiche un message explicite au lieu de chiffres fictifs.
// ============================================================================
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v != null ? v : '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => new Intl.NumberFormat('fr-FR').format(Number(n || 0));
  const money = (n) => `${num(Math.round(Number(n || 0)))} F`;
  const dateLong = (v) => (v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

  const api = (m, p, b) => (window.api ? window.api(m, p, b) : Promise.reject(new Error('API indisponible')));
  const user = () => (window.session && window.session.user) || null;
  const role = () => (user() ? user().role : null);

  // Rôles autorisés à voir le tableau de bord détaillé (statistiques globales).
  const LEGACY_ROLES = ['admin', 'superadmin', 'gerant', 'accountant'];

  const has = (module) => {
    const u = user();
    if (!u) return false;
    if (u.role === 'admin' || u.role === 'superadmin' || u.role === 'gerant') return true;
    return ((u.permissions || {})[module] || 'none') !== 'none';
  };

  const state = { data: null, childId: null, loading: false, failed: false };

  // ---------------------------------------------------------------- Navigation
  function go(module) {
    if (module === 'dashboard') {
      if (window.showDashboard) window.showDashboard();
      return;
    }
    const link = document.querySelector(`nav [data-module="${CSS.escape(module)}"]`);
    if (link) link.click();
  }

  // ---------------------------------------------------------------- Blocs
  function lessonsCard(d) {
    const section = (d.sections || []).find((s) => s.key === 'lessons');
    const rows = (section && section.items) || [];
    return `<section class="mk-card mk-card-lessons">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-regular fa-calendar-days"></i> Prochains Cours</h2>
        <button type="button" class="mk-link" data-ds-go="timetable">Voir tout <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <ul class="mk-lesson-list">${rows.length ? rows.slice(0, 3).map((l) => `
        <li class="mk-lesson">
          <span class="mk-lesson-time">${esc(l.meta && l.meta.includes('·') ? l.meta.split('·')[1].trim() : l.start_time || '—')}</span>
          <span class="mk-lesson-body">
            <span class="mk-lesson-subject">${esc(l.title || l.subject || '—')}</span>
            <span class="mk-lesson-meta">${esc(l.class_name || '')}${l.room ? ` | Salle ${esc(l.room)}` : ''}</span>
          </span>
          <i class="fa-solid fa-chevron-right mk-lesson-chev" aria-hidden="true"></i>
        </li>`).join('') : '<li class="mk-empty-row"><i class="fa-regular fa-calendar"></i> Aucun cours programmé.</li>'}</ul>
    </section>`;
  }

  // Rangée unique de widgets : « Prochains Cours » + les 4 tuiles colorées
  // (Absences, Notes, Devoirs, Messagerie), exactement comme la maquette.
  function tilesRow(d) {
    const c = d.counters || {};
    const v = (n) => (n == null ? '—' : num(n));
    const tiles = [
      { key: 'attendance-roll', tone: 'green', icon: 'fa-solid fa-user-group', label: 'Absences', sub: `${v(c.absences)} aujourd’hui`, show: has('attendances') || role() === 'teacher' },
      { key: 'grades', tone: 'orange', icon: 'fa-regular fa-file-lines', label: 'Notes', sub: `${v(c.grades)} à vérifier`, show: has('grades') || role() === 'teacher' },
      { key: 'lms', tone: 'violet', icon: 'fa-regular fa-circle-check', label: 'Devoirs', sub: `${v(c.homework)} à consulter`, show: has('lms') || has('reports') || role() === 'teacher' },
      { key: 'messages', tone: 'emerald', icon: 'fa-regular fa-envelope', label: 'Messagerie', sub: `${v(c.messages)} non lus`, show: has('messages') }
    ].filter((t) => t.show);

    if (!tiles.length) return '';
    return `<div class="mk-tiles mk-tiles-row">
      ${tiles.map((t) => `<button type="button" class="mk-tile mk-tile-${t.tone}" data-ds-go="${t.key}">
        <i class="${t.icon}" aria-hidden="true"></i>
        <span class="mk-tile-label">${t.label}</span>
        <span class="mk-tile-sub">${esc(t.sub)}</span>
      </button>`).join('')}
    </div>`;
  }

  function actionsBlock(d) {
    const buttons = [
      { key: 'timetable', icon: 'fa-regular fa-calendar-days', label: 'Emploi du Temps', show: has('timetable') },
      { key: 'events', icon: 'fa-regular fa-calendar-check', label: 'Événements', show: has('events') }
    ].filter((b) => b.show);

    if (!buttons.length) return '';

    return `<section class="mk-actions">
      <div class="mk-quick">
        ${buttons.map((b) => `<button type="button" class="mk-quick-btn" data-ds-go="${b.key}">
          <i class="${b.icon}" aria-hidden="true"></i><span>${b.label}</span></button>`).join('')}
      </div>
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
          <span class="mk-class-count"><i class="fa-solid fa-user-group"></i> ${c.students == null ? '—' : num(c.students)} Élèves</span>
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

  // ---------------------------------------------------------------- Rendu
  function render(d) {
    const host = $('ds-home');
    if (!host) return;

    if (d.needs_child) {
      host.innerHTML = `<div class="mk-card"><div class="ds-empty"><i class="fa-solid fa-children"></i>
        <p style="font-weight:600;color:var(--ds-ink)">Aucun enfant rattaché à votre compte</p>
        <p>Contactez le secrétariat de l’établissement pour lier votre dossier.</p></div></div>`;
      return;
    }

    const g = greeting();
    const sub = d.profile === 'superadmin' ? 'Pilotage de la plateforme' : 'Bienvenue sur votre tableau de bord';

    host.innerHTML = `
      <div class="mk-page">
        <section class="mk-banner">
          <div class="mk-banner-text">
            <h1 class="mk-banner-title">${esc(g.part)}, ${esc(g.first)} <span aria-hidden="true">👋</span></h1>
            <p class="mk-banner-sub">${esc(sub)}</p>
          </div>
          <div class="mk-banner-art" aria-hidden="true"><i class="fa-solid fa-graduation-cap"></i></div>
        </section>

        ${childSwitcher(d)}

        <div class="mk-row">
          ${lessonsCard(d)}
          ${tilesRow(d)}
        </div>

        ${actionsBlock(d)}

        <div class="mk-grid">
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
      <div class="mk-row">
        <div class="ds-skeleton" style="height:11rem;border-radius:1rem"></div>
        <div class="ds-skeleton" style="height:11rem;border-radius:1rem"></div>
      </div></div>`;
  }

  async function load(silent) {
    if (!window.session || !window.session.user || state.loading) return;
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
      const host = $('ds-home');
      if (host) {
        host.innerHTML = `<div class="ds-alert ds-alert-warn"><i class="fa-solid fa-circle-info"></i>
          <span>Vue personnalisée indisponible (${esc(e.message || 'erreur')}).</span></div>`;
      }
      document.body.classList.remove('ds-home-ready');
    } finally {
      state.loading = false;
    }
  }

  // ---------------------------------------------------------------- En-tête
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
    box.innerHTML = `<p class="ds-greet-title">${esc(g.part)}, ${esc(g.first)} <span aria-hidden="true">👋</span></p>
      <p class="ds-greet-sub">Bienvenue sur votre tableau de bord</p>`;

    // La date du jour figure dans la barre utilitaire, sous le bandeau.
    const dateBox = $('header-date');
    if (dateBox) {
      const span = dateBox.querySelector('span');
      if (span) span.textContent = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }
  }

  // ---------------------------------------------------------------- Zone 2
  // L'ancien tableau de bord n'est plus jamais masqué : il est repliable.
  function setupLegacyPanel() {
    const legacy = $('legacy-dashboard');
    if (!legacy || $('legacy-toggle')) return;

    const bar = document.createElement('div');
    bar.className = 'legacy-bar';
    bar.innerHTML = `
      <div class="legacy-bar-text">
        <h2 class="legacy-bar-title"><i class="fa-solid fa-chart-line"></i> Tableau de bord détaillé</h2>
        <p class="legacy-bar-sub">Statistiques de l’établissement, effectifs, encaissements et paiements récents.</p>
      </div>
      <button type="button" id="legacy-toggle" class="legacy-toggle" aria-expanded="true" aria-controls="legacy-dashboard">
        <i class="fa-solid fa-chevron-up" aria-hidden="true"></i><span>Réduire</span>
      </button>`;

    legacy.parentNode.insertBefore(bar, legacy);

    const btn = bar.querySelector('#legacy-toggle');
    btn.addEventListener('click', () => {
      const collapsed = legacy.classList.toggle('is-collapsed');
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.querySelector('span').textContent = collapsed ? 'Développer' : 'Réduire';
      btn.querySelector('i').className = collapsed ? 'fa-solid fa-chevron-down' : 'fa-solid fa-chevron-up';
    });

    // Sur téléphone, l'espace Android reste épuré : le tableau de bord détaillé
    // (statistiques d'administration) démarre replié. Il reste accessible en un clic.
    if (window.matchMedia && window.matchMedia('(max-width: 767px)').matches) {
      legacy.classList.add('is-collapsed');
      btn.setAttribute('aria-expanded', 'false');
      btn.querySelector('span').textContent = 'Développer';
      btn.querySelector('i').className = 'fa-solid fa-chevron-down';
    }
  }

  // Le tableau de bord détaillé est réservé aux rôles qui ont les statistiques.
  function applyLegacyVisibility() {
    const legacy = $('legacy-dashboard');
    const bar = document.querySelector('.legacy-bar');
    const allowed = LEGACY_ROLES.includes(role());
    if (legacy) legacy.classList.toggle('hidden', !allowed);
    if (bar) bar.classList.toggle('hidden', !allowed);
  }

  // ---------------------------------------------------------------- Montage
  function mount() {
    const main = $('main-content');
    if (!main) return;
    if (!$('ds-home')) {
      const host = document.createElement('div');
      host.id = 'ds-home';
      host.setAttribute('aria-live', 'polite');
      main.insertBefore(host, main.firstChild);
    }
  }

  // Affiche la bonne zone selon que l'on est sur l'accueil ou dans un module.
  function observeView() {
    const main = $('main-content');
    if (!main) return;

    const sync = () => {
      try {
        const view = $('module-view');
        const moduleOpen = !!(view && !view.classList.contains('hidden'));
        const host = $('ds-home');
        const legacy = $('legacy-dashboard');
        const bar = document.querySelector('.legacy-bar');
        const hero = $('page-hero');

        // Le bandeau est l'en-tête de la page d'accueil : visible pour tous
        // les rôles, masqué uniquement lorsqu'un module est ouvert.
        if (hero) hero.classList.toggle('hidden', moduleOpen);
        if (host) host.classList.toggle('hidden', moduleOpen);
        if (legacy) legacy.classList.toggle('hidden', moduleOpen || !LEGACY_ROLES.includes(role()));
        if (bar) bar.classList.toggle('hidden', moduleOpen || !LEGACY_ROLES.includes(role()));

        if (!moduleOpen) {
          mount();
          decorateHeader();
          if (!state.data && !state.loading) load();
        }
      } catch (e) {
        console.warn('[dashboards] vue non synchronisée :', e.message);
      }
    };

    new MutationObserver(sync).observe(main, {
      attributes: true, subtree: true, attributeFilter: ['class'], childList: true
    });
    sync();
  }

  function init() {
    mount();
    setupLegacyPanel();
    applyLegacyVisibility();
    observeView();
    window.DASH = { load, state };

    if (window.session && window.session.user) {
      decorateHeader();
      load();
    }

    // La session est chargée de façon asynchrone par app.js : on attend le user.
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      if (window.session && window.session.user) {
        clearInterval(timer);
        mount();
        setupLegacyPanel();
        applyLegacyVisibility();
        decorateHeader();
        load();
      } else if (tries > 60) {
        clearInterval(timer);
      }
    }, 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
