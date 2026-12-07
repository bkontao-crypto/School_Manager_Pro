// ============================================================================
// SCHOOL MANAGER PRO — TABLEAUX DE BORD PAR PROFIL (Refonte 2026-12)
// ----------------------------------------------------------------------------
// Rend un tableau de bord distinct pour : Superadmin plateforme, Administrateur
// d'établissement, Enseignant, Comptable, Personnel/Staff, Utilisateur, Parent
// (avec bascule entre enfants) et rôles personnalisés.
//
// Source de données unique : GET /api/stats/home (ou /api/platform/stats/home
// pour le superadmin). Toute la donnée est déjà filtrée côté serveur par
// req.tenantId et par la matrice de permissions ; ce fichier ne fait que
// l'afficher. Il ne calcule aucun agrégat et ne décide d'aucun droit.
//
// Non-régression : si /api/stats/home échoue, on retombe sur le tableau de bord
// historique (loadDashboard de app.js), qui reste intact.
// ============================================================================
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => new Intl.NumberFormat('fr-FR').format(Number(n || 0));
  const money = (n) => `${num(Math.round(Number(n || 0)))} F`;
  const DAYS = { 1: 'lundi', 2: 'mardi', 3: 'mercredi', 4: 'jeudi', 5: 'vendredi', 6: 'samedi', 7: 'dimanche' };
  const dateFr = (v) => (v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—');

  let state = { data: null, childId: null, loading: false, failed: false };

  // ---- Accès aux aides de app.js (chargées avant ce fichier) -----------------
  const api = (m, p, b) => (window.api ? window.api(m, p, b) : Promise.reject(new Error('api indisponible')));
  const role = () => (window.session && window.session.user ? window.session.user.role : null);

  const TONES = ['blue', 'green', 'orange', 'violet'];

  // ---- Rendu des blocs ------------------------------------------------------
  function tileHtml(t, i) {
    const tone = TONES.includes(t.tone) ? t.tone : TONES[i % TONES.length];
    const value = t.money ? money(t.value) : (typeof t.value === 'number' ? num(t.value) : (t.value ?? '—'));
    return `<article class="ds-stat ds-stat-${tone}">
      <div class="ds-stat-icon"><i class="${esc(t.icon || 'fa-solid fa-chart-simple')}"></i></div>
      <div style="min-width:0;flex:1 1 auto">
        <p class="ds-stat-value" style="white-space:nowrap">${esc(value)}</p>
        <p class="ds-stat-label">${esc(t.label)}</p>
      </div>
    </article>`;
  }

  function sectionCard(s) {
    if (!s.items || !s.items.length) return '';
    const rows = s.items.map((it) => {
      const value = it.value !== undefined && it.value !== null
        ? `<span class="ds-badge ${s.key === 'grades' ? 'ds-badge-violet' : 'ds-badge-blue'}">${it.money ? money(it.value) : esc(it.value)}</span>`
        : (it.day ? `<span class="ds-badge ds-badge-grey">${esc(DAYS[it.day] || '')}</span>` : '');
      const date = it.date ? `<span class="ds-muted" style="white-space:nowrap">${esc(dateFr(it.date))}</span>` : '';
      return `<li style="display:flex;align-items:center;gap:.75rem;padding:.625rem 0;border-bottom:1px solid var(--ds-border)">
        <div style="min-width:0;flex:1 1 auto">
          <p style="font-size:var(--ds-fs-base);font-weight:600;color:var(--ds-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.title || it.subject || '—')}</p>
          <p class="ds-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.meta || it.extra || '')}</p>
        </div>
        ${date}${value}
      </li>`;
    }).join('');
    return `<section class="ds-card" data-ds-section="${esc(s.key)}"><div class="ds-card-head"><h3 class="ds-h3">${esc(s.title)}</h3></div>
      <ul style="margin:0;padding:0;list-style:none">${rows}</ul></section>`;
  }

  // Bascule multi-enfants enrichie : avatar à initiales, nom, classe et matricule.
  // Un seul enfant → carte d'identité simple, sans bouton inutile.
  function childSwitcher(d) {
    if (!d.children || d.children.length < 1) return '';
    const initials = (k) => `${(k.first_name || '?')[0] || ''}${(k.last_name || '')[0] || ''}`.toUpperCase();
    const card = (k) => {
      const active = k.id === d.child_id;
      return `<button type="button" class="ds-child ${active ? 'is-active' : ''}" data-ds-child="${esc(k.id)}"
          aria-pressed="${active ? 'true' : 'false'}" title="${esc(k.first_name)} ${esc(k.last_name)}">
        <span class="ds-child-avatar">${esc(initials(k))}</span>
        <span class="ds-child-body">
          <span class="ds-child-name">${esc(k.first_name)} ${esc(k.last_name)}</span>
          <span class="ds-child-meta">${esc(k.class_name || 'Sans classe')}${k.matricule ? ` · ${esc(k.matricule)}` : ''}</span>
        </span>
        ${active ? '<i class="fa-solid fa-circle-check ds-child-check" aria-hidden="true"></i>' : ''}
      </button>`;
    };
    return `<section class="ds-card ds-childbar">
      <div class="ds-childbar-head">
        <span class="ds-kicker" style="margin:0">${d.children.length > 1 ? 'Mes enfants' : 'Mon enfant'}</span>
        <button type="button" class="ds-btn ds-btn-ghost ds-btn-sm" data-ds-portal>
          <i class="fa-solid fa-folder-open"></i> Dossier complet
        </button>
      </div>
      <div class="ds-childlist" role="group" aria-label="Choisir un enfant">
        ${d.children.map(card).join('')}
      </div>
    </section>`;
  }

  function quickActions(d) {
    // Les actions ne s'affichent que si le rôle a réellement accès au module.
    const has = (m) => {
      const perms = (window.session && window.session.user && window.session.user.permissions) || {};
      const r = role();
      if (r === 'admin' || r === 'superadmin') return true;
      return (perms[m] || 'none') !== 'none';
    };
    const items = [
      { m: 'students', label: 'Inscrire un élève', icon: 'fa-solid fa-user-plus', tone: 'blue' },
      { m: 'timetable', label: 'Emploi du temps', icon: 'fa-regular fa-calendar-days', tone: 'green' },
      { m: 'reports', label: 'Bulletins', icon: 'fa-regular fa-file-lines', tone: 'orange' },
      { m: 'payments', label: 'Encaisser', icon: 'fa-regular fa-credit-card', tone: 'violet' },
      { m: 'stocks', label: 'Stock', icon: 'fa-solid fa-box-open', tone: 'blue' },
      { m: 'messages', label: 'Messagerie', icon: 'fa-regular fa-comment-dots', tone: 'green' }
    ].filter((a) => has(a.m));

    if (!items.length) return '';
    return `<section class="ds-card"><div class="ds-card-head"><h3 class="ds-h3">Actions rapides</h3></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(6.5rem,1fr));gap:.75rem">
        ${items.map((a) => `<button type="button" class="ds-tile ds-tile-${a.tone}" data-ds-go="${a.m}">
          <span class="ds-tile-icon"><i class="${a.icon}"></i></span><span class="ds-tile-label">${a.label}</span></button>`).join('')}
      </div></section>`;
  }

  // ---- Coquille du tableau de bord ------------------------------------------
  function render(d) {
    const host = $('ds-home');
    if (!host) return;

    if (d.needs_child) {
      host.innerHTML = `<div class="ds-card"><div class="ds-empty"><i class="fa-solid fa-children"></i>
        <p style="font-weight:600;color:var(--ds-ink)">Aucun enfant rattaché à votre compte</p>
        <p>Contactez le secrétariat de l'établissement pour lier votre dossier.</p></div></div>`;
      return;
    }

    const greeting = d.profile === 'superadmin' ? 'Pilotage de la plateforme' : (d.headline || 'Tableau de bord');
    const sub = d.profile === 'superadmin'
      ? 'Établissements, licences et quotas — aucune donnée scolaire privée.'
      : d.profile === 'parent' ? 'Suivi de la scolarité de votre enfant.'
      : d.profile === 'teacher' ? 'Vos classes, vos notes et vos prochaines séances.'
      : d.profile === 'accountant' ? 'Encaissements, impayés et échéances.'
      : 'Une école connectée, une éducation réussie !';

    host.innerHTML = `
      <section class="ds-banner">
        <h1 class="ds-banner-title">${esc(greeting)}</h1>
        <p class="ds-banner-sub">${esc(sub)}</p>
        <div class="ds-banner-actions">
          <button type="button" class="ds-btn ds-btn-light ds-btn-sm" data-ds-go="${d.profile === 'parent' ? 'portal' : 'dashboard'}">
            <i class="fa-solid fa-house"></i> Accueil
          </button>
          ${d.unread ? `<span class="ds-badge ds-badge-orange" style="align-self:center"><i class="fa-regular fa-comment-dots"></i> ${d.unread} non lu(s)</span>` : ''}
        </div>
      </section>

      ${childSwitcher(d)}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:1rem">
        ${(d.tiles || []).map(tileHtml).join('')}
      </div>

      ${quickActions(d)}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(19rem,1fr));gap:1rem;align-items:start">
        ${(d.sections || []).map(sectionCard).join('')}
      </div>`;

    host.querySelectorAll('[data-ds-go]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.dsGo;
      if (m === 'dashboard') { if (window.showDashboard) window.showDashboard(); return; }
      const link = document.querySelector(`nav [data-module="${CSS.escape(m)}"]`);
      if (link) link.click();
    }));
    host.querySelectorAll('[data-ds-child]').forEach((b) => b.addEventListener('click', () => {
      state.childId = b.dataset.dsChild;
      load(true);
    }));
    const portalBtn = host.querySelector('[data-ds-portal]');
    if (portalBtn) portalBtn.addEventListener('click', () => {
      const link = document.querySelector('nav [data-module="portal"]');
      if (link) link.click();
    });
  }

  function skeleton() {
    const host = $('ds-home');
    if (!host) return;
    host.innerHTML = `<section class="ds-banner"><h1 class="ds-banner-title">Bonjour…</h1>
        <p class="ds-banner-sub">Chargement de votre espace.</p></section>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:1rem">
        ${[0, 1, 2, 3].map(() => '<div class="ds-skeleton" style="height:6rem;border-radius:1rem"></div>').join('')}
      </div>`;
  }

  // ---- Chargement -----------------------------------------------------------
  async function load(silent) {
    if (!window.session || !window.session.user) return;
    if (state.loading) return;
    state.loading = true;
    if (!silent) skeleton();
    try {
      const r = role();
      let path;
      if (r === 'superadmin') path = '/api/platform/stats/home';
      else path = '/api/stats/home' + (state.childId ? `?child_id=${encodeURIComponent(state.childId)}` : '');
      const res = await api('GET', path);
      state.data = res.data;
      state.failed = false;
      render(res.data);
      document.body.classList.add('ds-home-ready');
    } catch (e) {
      state.failed = true;
      // Repli : le tableau de bord historique reste la référence fonctionnelle.
      const host = $('ds-home');
      if (host) host.innerHTML = `<div class="ds-alert ds-alert-warn"><i class="fa-solid fa-circle-info"></i>
        <span>Vue personnalisée indisponible (${esc(e.message || 'erreur')}). Le tableau de bord classique reste affiché ci-dessous.</span></div>`;
      document.body.classList.remove('ds-home-ready');
      if (typeof window.loadDashboard === 'function') window.loadDashboard();
    } finally {
      state.loading = false;
    }
  }

  // ---- En-tête : salutation et date ----------------------------------------
  function decorateHeader() {
    const u = window.session && window.session.user;
    if (!u) return;
    const first = String(u.full_name || '').trim().split(/\s+/)[0];
    const hero = $('hero-banner-title');
    if (hero && first) {
      const hour = new Date().getHours();
      const part = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
      const school = state.data && state.data.metrics === undefined && state.data.school_name;
      hero.innerHTML = `${esc(part)} <span style="color:#fcd34d">${esc(first)}</span> 👋`;
    }
  }

  // ---- Point d'entrée -------------------------------------------------------
  function mount() {
    const main = $('main-content');
    if (!main || $('ds-home')) return;
    const host = document.createElement('div');
    host.id = 'ds-home';
    host.setAttribute('aria-live', 'polite');
    // Le tableau de bord multi-profils est inséré en tête de la zone principale.
    main.insertBefore(host, main.firstChild);
  }

  // Les blocs historiques (bandeau, cartes, graphiques) restent dans le DOM mais
  // sont repliés sous un dépliant « Vue détaillée », pour ne rien perdre tout en
  // laissant la vue par profil en tête de page.
  function collapseLegacy() {
    const main = $('main-content');
    if (!main) return;
    // Le conteneur « Vue détaillée » est lui-même un enfant de #main-content :
    // il doit être exclu de la sélection, sinon on tente de l'insérer dans lui-même.
    const legacy = Array.from(main.children).filter((n) =>
      n.id !== 'ds-home' && n.id !== 'ds-legacy' && n.id !== 'module-view' && !n.classList.contains('hidden'));
    if (!legacy.length) return;
    let box = $('ds-legacy');
    if (!box) {
      box = document.createElement('details');
      box.id = 'ds-legacy';
      box.className = 'ds-card';
      box.innerHTML = '<summary style="cursor:pointer;font-weight:600;color:var(--ds-ink);list-style:none">' +
        '<i class="fa-solid fa-chart-line" style="color:var(--ds-blue-royal)"></i> Vue détaillée et graphiques</summary>' +
        '<div id="ds-legacy-body" style="margin-top:1rem;display:flex;flex-direction:column;gap:1.25rem"></div>';
      main.appendChild(box);
    }
    const body = $('ds-legacy-body');
    if (!body) return;
    for (const n of legacy) if (n.parentElement !== body && !box.contains(n)) body.appendChild(n);
  }

  function restoreLegacy() {
    const main = $('main-content');
    const box = $('ds-legacy');
    if (!main || !box) return;
    const body = $('ds-legacy-body');
    for (const n of Array.from(body ? body.children : [])) main.insertBefore(n, box);
  }

  // Les écrans de module masquent les nœuds du tableau de bord en leur ajoutant
  // la classe « hidden ». On observe cet état : à chaque retour à l'accueil,
  // la vue par profil est rafraîchie ; dès qu'un module s'ouvre, elle s'efface.
  let lastHidden = null;
  function observeView() {
    const main = $('main-content');
    if (!main) return;
    const sync = () => {
      try {
        const view = $('module-view');
        const moduleOpen = !!(view && !view.classList.contains('hidden'));
        const host = $('ds-home');
        if (host) host.classList.toggle('hidden', moduleOpen);
        const legacy = $('ds-legacy');
        if (legacy) legacy.classList.toggle('hidden', moduleOpen);
        if (!moduleOpen) {
          mount();
          collapseLegacy();
          if (lastHidden === true) { decorateHeader(); load(); }
          lastHidden = false;
        } else {
          lastHidden = true;
        }
      } catch (e) {
        // Une erreur de mise en page ne doit jamais empêcher l'affichage des données.
        console.warn('[dashboards] vue non synchronisée :', e.message);
      }
    };
    new MutationObserver(sync).observe(main, { attributes: true, subtree: true, attributeFilter: ['class'], childList: true });
  }

  function init() {
    mount();
    observeView();
    window.DASH = { load, state };
    // Premier chargement si la session est déjà établie (startApp l'a chargée).
    if (window.session && window.session.user) { decorateHeader(); load(); }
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
      } else if (tries > 60) clearInterval(t);
    }, 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
