// ============================================================================
// SCHOOL MANAGER PRO — TABLEAU DE BORD UNIFIÉ (Refonte 2026-12)
// ----------------------------------------------------------------------------
// Un seul tableau de bord, pour tous les profils :
//   - les statistiques et les diagrammes de l'administration (effectifs,
//     répartition par niveau, encaissements, paiements récents, activités)
//     sont réintégrés ici, dans le rendu unique ;
//   - les blocs personnalisés (prochains cours, actions, mes classes,
//     informations, bascule entre enfants) sont conservés ;
//   - l'ancien tableau de bord HTML a été supprimé de index.html : il n'y a
//     plus deux interfaces qui coexistent.
//
// Sources de données (inchangées, aucune route nouvelle) :
//   GET /api/stats/home       → blocs personnalisés par profil (statsHome.js)
//   GET /api/stats/dashboard  → statistiques et séries (stats.js)
// ============================================================================
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v != null ? v : '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => new Intl.NumberFormat('fr-FR').format(Number(n || 0));
  const money = (n) => `${num(Math.round(Number(n || 0)))} F`;
  const dateLong = (v) => (v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const dateShort = (v) => (v ? new Date(v).toLocaleDateString('fr-FR') : '—');

  const state = { home: null, stats: null, childId: null, loading: false, failed: false };

  const api = (m, p, b) => (window.api ? window.api(m, p, b) : Promise.reject(new Error('api indisponible')));
  const role = () => (window.session && window.session.user ? window.session.user.role : null);
  const user = () => (window.session && window.session.user) || null;

  const has = (m) => {
    const u = user();
    if (!u) return false;
    if (u.role === 'admin' || u.role === 'superadmin' || u.role === 'gerant') return true;
    return ((u.permissions || {})[m] || 'none') !== 'none';
  };

  // Les statistiques d'établissement ne concernent ni le parent (cloisonné au
  // portail) ni l'enseignant (vue limitée à ses classes).
  const canSeeSchoolStats = () => ['admin', 'gerant', 'accountant', 'staff', 'user'].includes(role());

  function go(module) {
    if (module === 'dashboard') {
      if (window.showDashboard) window.showDashboard();
      return;
    }
    const link = document.querySelector(`nav [data-module="${CSS.escape(module)}"]`);
    if (link) link.click();
  }

  // ---------------------------------------------------------------- Blocs profil
  function lessonsCard(d) {
    const items = (d.sections || []).find((s) => s.key === 'lessons');
    const rows = (items && items.items) || [];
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

  function actionsBlock(d) {
    // Deux formes selon le profil : `tiles` (parent, comptable, enseignant…)
    // ou `counters` (personnel/administration). On affiche ce qui existe.
    if (Array.isArray(d.tiles) && d.tiles.length) {
      return `<section class="mk-actions">
        <div class="mk-tiles">
          ${d.tiles.slice(0, 4).map((t) => `<button type="button" class="mk-tile mk-tile-${esc(t.tone || 'blue')}" data-ds-go="${esc(t.key)}">
            <i class="${esc(t.icon || 'fa-solid fa-circle-info')}" aria-hidden="true"></i>
            <span class="mk-tile-label">${esc(t.label)}</span>
            <span class="mk-tile-sub">${esc(t.money ? money(t.value) : (t.value == null ? '—' : num(t.value)))}</span>
          </button>`).join('')}
        </div>
      </section>`;
    }
    const c = d.counters || {};
    const v = (n) => (n == null ? '—' : num(n));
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

  // ------------------------------------------------- Statistiques et diagrammes
  const trendPill = (v, unit, onDark) => {
    if (typeof window.trendPill === 'function') return window.trendPill(v, unit, onDark);
    return '';
  };

  function kpiCards(s) {
    const t = s.trends || {};
    const cards = [
      { id: 'students', label: 'Élèves inscrits', value: num(s.students), icon: 'fa-solid fa-user-group', tone: 'blue', trend: trendPill(t.students, '%', true) },
      { id: 'teachers', label: 'Enseignants', value: num(s.teachers), icon: 'fa-solid fa-chalkboard-user', tone: 'green', trend: trendPill(t.teachers, '%', true) },
      { id: 'classes', label: 'Classes', value: num(s.classes), icon: 'fa-solid fa-table-cells-large', tone: 'orange', trend: trendPill(t.classes, '%', true) },
      {
        id: 'payments',
        label: 'Recettes ce mois',
        value: s.payments_month ? money(s.payments_month.total) : '—',
        icon: 'fa-solid fa-sack-dollar',
        tone: 'violet',
        trend: trendPill(t.payments, '%', true)
      }
    ];
    return `<section class="mk-kpis" aria-label="Indicateurs clés">
      ${cards.map((c) => `<article class="mk-kpi mk-kpi-${c.tone}">
        <span class="mk-kpi-icon"><i class="${c.icon}" aria-hidden="true"></i></span>
        <span class="mk-kpi-body">
          <span class="mk-kpi-value">${esc(c.value)}</span>
          <span class="mk-kpi-label">${c.label}</span>
        </span>
        <span class="mk-kpi-trend">${c.trend}</span>
      </article>`).join('')}
    </section>
    <p class="mk-kpi-foot">Notes saisies : <strong>${num(s.grades)}</strong>
      <span class="mk-sep">|</span>Présence moyenne : <strong>${s.attendance_rate === null || s.attendance_rate === undefined ? '—' : `${String(s.attendance_rate).replace('.', ',')} %`}</strong>
      ${trendPill(t.attendance, 'pts', false)}</p>`;
  }

  function chartsBlock(s) {
    const series = s.enrolment_series || [];
    const levels = (s.level_distribution || []).filter((r) => r.count > 0);
    const totalLevels = levels.reduce((a, r) => a + r.count, 0);
    const payments = s.payments_series || [];
    const colors = (typeof window.LEVEL_COLORS !== 'undefined' && window.LEVEL_COLORS) || ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444', '#64748b', '#ec4899'];

    const line = series.some((x) => x.total > 0) && typeof window.lineChart === 'function'
      ? window.lineChart(series)
      : '<p class="mk-chart-empty">Pas de donnée</p>';
    const donut = totalLevels && typeof window.donutChart === 'function'
      ? window.donutChart(levels)
      : '<p class="mk-chart-empty">Pas de donnée</p>';
    const legend = levels.length
      ? levels.map((r, i) => `<li class="mk-legend-row">
          <span class="mk-legend-dot" style="background:${colors[i % colors.length]}"></span>
          <span class="mk-legend-name">${esc(r.level || 'Non renseigné')}</span>
          <span class="mk-legend-value">${num(r.count)} <span class="mk-legend-pct">· ${Math.round((r.count / totalLevels) * 100)} %</span></span>
        </li>`).join('')
      : '<li class="mk-legend-row mk-legend-empty">Pas de donnée</li>';
    const bar = payments.some((x) => x.total > 0) && typeof window.barChart === 'function'
      ? window.barChart(payments)
      : '<p class="mk-chart-empty">Aucun encaissement sur les 6 derniers mois.</p>';

    return `<section class="mk-charts">
      <article class="mk-card mk-chart mk-chart-wide">
        <div class="mk-card-head">
          <h2 class="mk-card-title"><i class="fa-solid fa-chart-line"></i> Évolution des effectifs <span class="mk-card-hint">(6 derniers mois)</span></h2>
        </div>
        <div class="mk-chart-canvas" role="img" aria-label="Évolution des effectifs sur six mois">${line}</div>
      </article>
      <article class="mk-card mk-chart">
        <div class="mk-card-head">
          <h2 class="mk-card-title"><i class="fa-solid fa-chart-pie"></i> Répartition par niveau</h2>
        </div>
        <div class="mk-donut-wrap">
          <div class="mk-donut" role="img" aria-label="Répartition des élèves par niveau">${donut}</div>
          <ul class="mk-legend">${legend}</ul>
        </div>
      </article>
      <article class="mk-card mk-chart mk-chart-wide">
        <div class="mk-card-head">
          <h2 class="mk-card-title"><i class="fa-solid fa-chart-simple"></i> Encaissements des 6 derniers mois</h2>
        </div>
        <div class="mk-chart-canvas" role="img" aria-label="Encaissements par mois">${bar}</div>
      </article>
    </section>`;
  }

  function paymentsTable(s) {
    const rows = s.recent_payments || [];
    return `<article class="mk-card mk-table-card">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-solid fa-wallet"></i> Paiements récents</h2>
        <button type="button" class="mk-link" data-ds-go="payments">Voir tout <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <div class="mk-table-scroll">
        <table class="mk-table">
          <thead><tr><th>#</th><th>Élève</th><th>Montant</th><th>Date</th><th class="mk-right">Statut</th></tr></thead>
          <tbody>${rows.length ? rows.map((p, i) => `<tr>
            <td class="mk-muted">${i + 1}</td>
            <td>${esc(p.student_name)}</td>
            <td>${money(p.amount)}</td>
            <td class="mk-muted">${dateShort(p.paid_at)}</td>
            <td class="mk-right"><span class="mk-badge ${p.status === 'paye' ? 'mk-badge-ok' : 'mk-badge-warn'}">${esc(p.status === 'paye' ? 'Payé' : p.status)}</span></td>
          </tr>`).join('') : '<tr><td colspan="5" class="mk-table-empty">Aucun paiement enregistré.</td></tr>'}</tbody>
        </table>
      </div>
    </article>`;
  }

  function activityCard(s) {
    const rows = s.recent_activity || [];
    return `<article class="mk-card mk-activity-card">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-regular fa-bell"></i> Activités récentes</h2>
      </div>
      <ul class="mk-activity-list">${rows.length ? rows.map((a) => `<li class="mk-activity-row">
        <span class="mk-activity-icon"><i class="fa-solid fa-circle-check"></i></span>
        <span class="mk-activity-body">
          <span class="mk-activity-text">${esc(activityText(a))}</span>
          <span class="mk-activity-meta">${esc(a.user_name || 'Système')} · ${esc(relTime(a.created_at))}</span>
        </span>
      </li>`).join('') : '<li class="mk-activity-row mk-activity-empty">Aucune activité enregistrée pour le moment.</li>'}</ul>
    </article>`;
  }

  function activityText(a) {
    if (typeof window.activityText === 'function') return window.activityText(a);
    return `${a.action || ''} ${a.entity || ''}`.trim();
  }

  function relTime(iso) {
    if (typeof window.relTime === 'function') return window.relTime(iso);
    return dateShort(iso);
  }

  // ------------------------------------------------------------------- Rendu
  function greeting() {
    const u = user();
    const first = String((u && u.full_name) || '').trim().split(/\s+/)[0] || '';
    const hour = new Date().getHours();
    return { part: hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir', first };
  }

  function render() {
    const host = $('ds-home');
    if (!host) return;
    const d = state.home;
    if (!d) return;

    if (d.needs_child) {
      host.innerHTML = `<div class="mk-card"><div class="ds-empty"><i class="fa-solid fa-children"></i>
        <p style="font-weight:600;color:var(--ds-ink)">Aucun enfant rattaché à votre compte</p>
        <p>Contactez le secrétariat de l'établissement pour lier votre dossier.</p></div></div>`;
      return;
    }

    const g = greeting();
    const sub = d.profile === 'superadmin' ? 'Pilotage de la plateforme' : 'Bienvenue sur votre tableau de bord';
    const s = state.stats;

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

        ${s ? kpiCards(s) : ''}
        ${s ? chartsBlock(s) : ''}

        <div class="mk-grid">
          ${lessonsCard(d)}
          ${actionsBlock(d)}
          ${classesCard(d)}
          ${infoCard(d)}
        </div>

        ${s ? `<div class="mk-split">${paymentsTable(s)}${activityCard(s)}</div>` : ''}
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

  async function load(silent) {
    if (!window.session || !window.session.user) return;
    if (state.loading) return;
    state.loading = true;
    if (!silent) skeleton();
    try {
      // Une seule route : /api/stats/home renvoie déjà le profil superadmin.
      const path = `/api/stats/home${state.childId ? `?child_id=${encodeURIComponent(state.childId)}` : ''}`;
      const res = await api('GET', path);
      state.home = res.data;
      state.failed = false;

      // Statistiques et diagrammes : chargés en parallèle, sans bloquer le reste.
      if (canSeeSchoolStats()) {
        try {
          const st = await api('GET', '/api/stats/dashboard');
          state.stats = st.data;
        } catch (e) {
          state.stats = null; // le tableau de bord reste utilisable sans les graphiques
        }
      } else {
        state.stats = null;
      }

      render();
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
  }

  function mount() {
    const main = $('main-content');
    if (!main || $('ds-home')) return;
    const host = document.createElement('div');
    host.id = 'ds-home';
    host.setAttribute('aria-live', 'polite');
    // Placé après l'affiche de l'établissement : l'affiche reste en tête,
    // le tableau de bord (statistiques, diagrammes, blocs) suit.
    const hero = $('hero-banner');
    if (hero && hero.parentNode === main) main.insertBefore(host, hero.nextSibling);
    else main.insertBefore(host, main.firstChild);
  }

  // La visibilité est pilotée par showDashboard()/showView() de app.js :
  // plus de masquage parallèle, donc plus de conflit de classes.
  function init() {
    mount();
    window.DASH = { load, state };
    if (window.session && window.session.user) {
      decorateHeader();
      load();
    }
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      if (window.session && window.session.user) {
        clearInterval(t);
        mount();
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
