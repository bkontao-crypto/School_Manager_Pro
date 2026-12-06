// SCHOOL MANAGER PRO — écrans des compléments (migration 040).
// Chaque écran est une fonction autonome branchée dans openModule via window.EXTRA_SCREENS.
// Aucune dépendance externe ; réutilise les aides de app.js (api, get, toast, escapeHtml, money…).
'use strict';

(function () {
  const view = () => document.getElementById('module-view');
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => new Intl.NumberFormat('fr-FR').format(Number(n || 0));
  const dt = (v) => (v ? new Date(v).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const day = (v) => (v ? new Date(v).toLocaleDateString('fr-FR') : '—');

  function head(title, subtitle, actions = '') {
    return `<div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div><p class="text-sm text-slate-500">${esc(subtitle)}</p><h2 class="text-2xl font-bold text-ink">${esc(title)}</h2></div>
      <div class="flex flex-wrap gap-2">${actions}</div></div>`;
  }
  function table(cols, rows, empty = 'Aucune donnée.') {
    if (!rows.length) return `<p class="p-6 text-slate-500 bg-white rounded-xl border border-slate-200">${esc(empty)}</p>`;
    return `<div class="overflow-x-auto bg-white rounded-xl border border-slate-200"><table class="min-w-full text-sm">
      <thead class="bg-slate-50 text-slate-600"><tr>${cols.map((c) => `<th class="text-left px-4 py-3 font-semibold whitespace-nowrap">${esc(c[1])}</th>`).join('')}</tr></thead>
      <tbody class="divide-y divide-slate-100">${rows.map((r) => `<tr class="hover:bg-slate-50">${cols.map((c) => `<td class="px-4 py-3 align-top">${c[2] ? c[2](r) : esc(r[c[0]] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function card(title, body) {
    return `<section class="bg-white rounded-xl border border-slate-200 p-5 mb-4"><h3 class="font-semibold text-ink mb-3">${esc(title)}</h3>${body}</section>`;
  }
  function btn(id, label, cls = 'bg-brand text-white') {
    return `<button id="${id}" class="px-4 py-2 rounded-lg text-sm font-semibold ${cls}">${esc(label)}</button>`;
  }
  function input(id, label, type = 'text', extra = '') {
    return `<label class="block text-sm"><span class="text-slate-600">${esc(label)}</span>
      <input id="${id}" type="${type}" ${extra} class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"></label>`;
  }
  function select(id, label, options) {
    return `<label class="block text-sm"><span class="text-slate-600">${esc(label)}</span>
      <select id="${id}" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2">${options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
  }
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
  const val = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const fail = (e) => window.toast ? window.toast(e.message || 'Erreur', 'err') : alert(e.message);
  const ok = (m) => window.toast ? window.toast(m) : null;

  // ------------------------------------------------------------------ Accès et profils
  async function access() {
    const [profiles, actions, scopes, approvals] = await Promise.all([
      get('/api/access/profiles'), get('/api/access/actions'), get('/api/access/scopes'), get('/api/access/approvals')
    ]);
    const p = profiles.data;
    view().innerHTML = head('Accès et profils', 'Profils, droits par action, périmètres et validation hiérarchique')
      + card('Profils de l\u2019établissement', `<p class="text-sm text-slate-600 mb-3">${p.standard.length} profils standards, ${p.custom.length} profil(s) personnalisé(s). Profil actuel : <strong>${esc(p.current)}</strong></p>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">${p.standard.map((x) => `<div class="rounded-lg border border-slate-200 px-3 py-2 text-sm"><strong>${esc(x.name)}</strong><br><span class="text-slate-500">${esc(x.code)} · base ${esc(x.base)}</span></div>`).join('')}</div>`)
      + card('Droits par action', table([['action', 'Action', (r) => esc(actions.data.catalogue[r.action])], ['action', 'Code'], ['eff', 'Effectif', (r) => (actions.data.effective[r.action] ? '<span class="text-emerald-600 font-semibold">Oui</span>' : '<span class="text-slate-400">Non</span>')]],
        Object.keys(actions.data.catalogue).map((a) => ({ action: a }))))
      + card('Périmètres', table([['role', 'Profil'], ['module', 'Module'], ['scope_type', 'Type'], ['scope_value', 'Valeur']], scopes.data, 'Aucun périmètre : accès complet selon le rôle.'))
      + card('Demandes de validation', table([['action', 'Action'], ['requested_by_name', 'Demandeur'], ['status', 'Statut'], ['created_at', 'Date', (r) => dt(r.created_at)]], approvals.data, 'Aucune demande.'));
  }

  // ------------------------------------------------------------------ Paiement en ligne
  async function onlinePayments() {
    const [prov, intents] = await Promise.all([get('/api/online-payments/providers'), get('/api/online-payments/intents')]);
    view().innerHTML = head('Paiement en ligne', 'Orange Money et Moov Money', btn('op-new', 'Nouvelle intention'))
      + card('Opérateurs', `<div class="grid sm:grid-cols-2 gap-3">${prov.data.map((x) => `<div class="rounded-lg border ${x.available ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200'} p-3 text-sm">
          <strong>${esc(x.name)}</strong><br><span class="${x.available ? 'text-emerald-700' : 'text-slate-500'}">${x.available ? (x.simulated ? 'Disponible (simulation)' : 'Disponible') : 'Non configuré'}</span>
          ${x.reason ? `<br><span class="text-xs text-slate-500">${esc(x.reason)}</span>` : ''}</div>`).join('')}</div>`)
      + card('Intentions de paiement', table([['reference', 'Référence'], ['provider', 'Opérateur'], ['student_name', 'Élève'], ['amount', 'Montant', (r) => num(r.amount) + ' F'], ['status', 'Statut'], ['created_at', 'Créée', (r) => dt(r.created_at)]], intents.data, 'Aucune intention.'));
    on('op-new', async () => {
      const students = (await get('/api/students?limit=200')).data;
      view().innerHTML = head('Nouvelle intention de paiement', 'Paiement en ligne')
        + card('Informations', `<div class="grid sm:grid-cols-2 gap-3">
          ${select('op-provider', 'Opérateur', [['orange_money', 'Orange Money'], ['moov_money', 'Moov Money']])}
          ${input('op-amount', 'Montant (F CFA)', 'number')}
          ${input('op-phone', 'Téléphone du payeur', 'tel', 'placeholder="+223…"')}
          ${select('op-student', 'Élève (facultatif)', [['', '—']].concat(students.map((s) => [s.id, `${s.first_name} ${s.last_name}`])))}
          </div><div class="mt-4 flex gap-2">${btn('op-save', 'Créer')}${btn('op-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('op-back', () => onlinePayments().catch(fail));
      on('op-save', async () => {
        try {
          const body = { provider: val('op-provider'), amount: Number(val('op-amount')), payer_phone: val('op-phone') };
          if (val('op-student')) body.student_id = val('op-student');
          const r = await api('POST', '/api/online-payments/intents', body);
          ok(`Intention ${r.data.reference} créée.`);
          onlinePayments().catch(fail);
        } catch (e) { fail(e); }
      });
    });
  }

  // ------------------------------------------------------------------ Notifications
  async function notificationCenter() {
    const [tpl, queue, prov] = await Promise.all([
      get('/api/notification-center/templates'), get('/api/notification-center/queue'), get('/api/notification-center/providers')
    ]);
    view().innerHTML = head('Centre de notifications', 'Modèles, file d\u2019envoi et fournisseurs', btn('nc-process', 'Traiter la file'))
      + card('Canaux', `<div class="flex flex-wrap gap-2 text-sm">${Object.entries(prov.data).map(([k, v]) => `<span class="px-3 py-1 rounded-full ${v.available ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${esc(k)} : ${v.available ? 'prêt' : 'non configuré'}</span>`).join('')}</div>`)
      + card('Modèles', table([['code', 'Code'], ['channel', 'Canal'], ['language', 'Langue'], ['subject', 'Objet'], ['approved', 'Approuvé', (r) => (r.approved ? 'Oui' : 'Non')]], tpl.data, 'Aucun modèle.'))
      + card('File d\u2019envoi', table([['channel', 'Canal'], ['recipient', 'Destinataire'], ['status', 'Statut'], ['attempts', 'Essais'], ['created_at', 'Créé', (r) => dt(r.created_at)]], queue.data, 'File vide.'));
    on('nc-process', async () => { try { const r = await api('POST', '/api/notification-center/queue/process'); ok(`${r.data.sent} envoyé(s), ${r.data.failed} en échec.`); notificationCenter().catch(fail); } catch (e) { fail(e); } });
  }

  // ------------------------------------------------------------------ RH compléments
  async function hrExtras() {
    const [payroll, leaves, openings] = await Promise.all([
      get('/api/hr-extras/payroll'), get('/api/hr-extras/leaves'), get('/api/hr-extras/openings')
    ]);
    view().innerHTML = head('Paie, congés et recrutement', 'Ressources humaines')
      + card('Cycles de paie', table([['period', 'Période'], ['status', 'Statut'], ['lines', 'Lignes'], ['total_net', 'Net total', (r) => num(r.total_net) + ' F']], payroll.data, 'Aucun cycle.'))
      + card('Demandes de congé', table([['staff_name', 'Personnel', (r) => esc(r.staff_name || r.user_name || '—')], ['kind', 'Type'], ['start_date', 'Début', (r) => day(r.start_date)], ['end_date', 'Fin', (r) => day(r.end_date)], ['days', 'Jours'], ['status', 'Statut']], leaves.data, 'Aucune demande.'))
      + card('Postes ouverts', table([['title', 'Intitulé'], ['contract_type', 'Contrat'], ['applications', 'Candidatures'], ['status', 'Statut']], openings.data, 'Aucun poste.'));
  }

  // ------------------------------------------------------------------ Stocks compléments
  async function stocksExtras() {
    const [orders, movements, equipment] = await Promise.all([
      get('/api/stocks-extras/orders'), get('/api/stocks-extras/movements'), get('/api/stocks-extras/equipment')
    ]);
    view().innerHTML = head('Achats, mouvements et équipement', 'Stocks')
      + card('Commandes', table([['reference', 'Référence'], ['supplier', 'Fournisseur'], ['status', 'Statut'], ['total', 'Total', (r) => num(r.total) + ' F'], ['ordered_on', 'Date', (r) => day(r.ordered_on)]], orders.data, 'Aucune commande.'))
      + card('Mouvements', table([['item_name', 'Article'], ['kind', 'Type'], ['quantity', 'Quantité'], ['reason', 'Motif'], ['created_at', 'Date', (r) => dt(r.created_at)]], movements.data, 'Aucun mouvement.'))
      + card('Équipement durable', table([['code', 'Code'], ['label', 'Désignation'], ['location', 'Emplacement'], ['condition', 'État'], ['status', 'Statut']], equipment.data, 'Aucun équipement.'));
  }

  // ------------------------------------------------------------------ Flotte
  async function fleet() {
    const [vehicles, alerts] = await Promise.all([get('/api/fleet/vehicles'), get('/api/fleet/alerts')]);
    view().innerHTML = head('Flotte de transport', 'Véhicules, carburant et échéances')
      + card('Échéances proches', table([['plate', 'Immatriculation'], ['insurance_expiry', 'Assurance', (r) => day(r.insurance_expiry)], ['technical_control_expiry', 'Contrôle technique', (r) => day(r.technical_control_expiry)]], alerts.data, 'Aucune échéance dans les 30 jours.'))
      + card('Véhicules', table([['plate', 'Immatriculation'], ['model', 'Modèle'], ['capacity', 'Capacité'], ['odometer_km', 'Compteur (km)', (r) => num(r.odometer_km)], ['fuel_30d', 'Carburant 30 j (L)', (r) => num(r.fuel_30d)], ['status', 'Statut']], vehicles.data, 'Aucun véhicule.'));
  }

  // ------------------------------------------------------------------ Délibérations
  async function deliberations() {
    const [councils, actions, retakes] = await Promise.all([
      get('/api/deliberations/councils'), get('/api/deliberations/actions'), get('/api/deliberations/retakes')
    ]);
    view().innerHTML = head('Délibérations et conseils de classe', 'Décisions, comptes rendus, actions et rattrapages')
      + card('Conseils de classe', table([['class_name', 'Classe'], ['held_on', 'Date', (r) => day(r.held_on)], ['status', 'Statut'], ['decisions', 'Décisions']], councils.data, 'Aucun conseil.'))
      + card('Suivi des actions', table([['label', 'Action'], ['owner_name', 'Responsable'], ['due_on', 'Échéance', (r) => day(r.due_on)], ['status', 'Statut']], actions.data, 'Aucune action.'))
      + card('Rattrapages', table([['student_name', 'Élève'], ['subject', 'Matière'], ['scheduled_on', 'Date', (r) => day(r.scheduled_on)], ['score', 'Note'], ['status', 'Statut']], retakes.data, 'Aucun rattrapage.'));
  }

  // ------------------------------------------------------------------ Emploi du temps intelligent
  async function timetablePlanner() {
    const [avail, limits, pubs] = await Promise.all([
      get('/api/timetable-planner/availability'), get('/api/timetable-planner/limits'), get('/api/timetable-planner/publications')
    ]);
    const days = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    view().innerHTML = head('Emploi du temps intelligent', 'Disponibilités, volumes horaires et publication')
      + card('Disponibilités', table([['teacher_name', 'Enseignant'], ['day_of_week', 'Jour', (r) => days[r.day_of_week] || r.day_of_week], ['start_time', 'Début'], ['end_time', 'Fin'], ['kind', 'Type']], avail.data, 'Aucune disponibilité déclarée.'))
      + card('Volumes horaires', table([['teacher_name', 'Enseignant'], ['max_weekly_hours', 'Heures / semaine']], limits.data, 'Aucune limite définie.'))
      + card('Publications', table([['class_name', 'Classe', (r) => esc(r.class_name || 'Toutes')], ['version', 'Version'], ['published_at', 'Publié le', (r) => dt(r.published_at)], ['published_by_name', 'Par']], pubs.data, 'Aucune publication.'));
  }

  // ------------------------------------------------------------------ Multi-établissements
  async function groups() {
    const [list, transfers] = await Promise.all([get('/api/groups'), get('/api/groups/transfers/list')]);
    view().innerHTML = head('Groupes scolaires', 'Multi-établissements, consolidation et transferts')
      + card('Groupes', table([['name', 'Nom'], ['code', 'Code'], ['schools', 'Établissements'], ['role', 'Rôle']], list.data, 'Aucun groupe.'))
      + card('Transferts d\u2019élèves', table([['student_name', 'Élève'], ['target_school', 'Destination'], ['status', 'Statut'], ['requested_at', 'Demandé', (r) => dt(r.requested_at)]], transfers.data, 'Aucun transfert.'));
  }

  // ------------------------------------------------------------------ LMS
  async function lms() {
    const courses = await get('/api/lms/courses');
    view().innerHTML = head('Cours en ligne (LMS)', 'Cours, leçons et progression')
      + card('Cours', table([['title', 'Titre'], ['class_name', 'Classe'], ['lessons', 'Leçons'], ['students', 'Inscrits'], ['status', 'Statut']], courses.data, 'Aucun cours.'));
  }

  // ------------------------------------------------------------------ Portefeuille
  async function wallets() {
    const list = await get('/api/wallets');
    view().innerHTML = head('Portefeuille scolaire', 'Soldes et mouvements')
      + card('Soldes', table([['student_name', 'Élève'], ['matricule', 'Matricule'], ['balance', 'Solde', (r) => num(r.balance) + ' F'], ['updated_at', 'Mis à jour', (r) => dt(r.updated_at)]], list.data, 'Aucun portefeuille.'));
  }

  // ------------------------------------------------------------------ Cartes et QR
  async function cards() {
    const [list, docs] = await Promise.all([get('/api/cards'), get('/api/cards/documents')]);
    view().innerHTML = head('Cartes et QR d\u2019authenticité', 'Cartes d\u2019élève et vérification de documents')
      + card('Cartes d\u2019élève', table([['card_number', 'Numéro'], ['student_name', 'Élève'], ['class_name', 'Classe'], ['issued_on', 'Émise', (r) => day(r.issued_on)], ['status', 'Statut']], list.data, 'Aucune carte.'))
      + card('Jetons de documents', table([['document_type', 'Type'], ['document_ref', 'Référence'], ['issued_at', 'Émis', (r) => dt(r.issued_at)], ['revoked_at', 'Révoqué', (r) => (r.revoked_at ? day(r.revoked_at) : 'Non')]], docs.data, 'Aucun jeton.'));
  }

  // ------------------------------------------------------------------ Import en masse
  async function bulk() {
    const [imports, progressions] = await Promise.all([get('/api/bulk/imports'), get('/api/bulk/progressions')]);
    view().innerHTML = head('Import et passage de classe', 'Import en masse, redoublement et diplomation')
      + card('Lots d\u2019import', table([['created_at', 'Date', (r) => dt(r.created_at)], ['total_rows', 'Lignes'], ['created_rows', 'Créés'], ['failed_rows', 'Échecs'], ['status', 'Statut']], imports.data, 'Aucun import.'))
      + card('Passages et redoublements', table([['school_year', 'Année'], ['kind', 'Type'], ['from_class', 'De'], ['to_class', 'Vers', (r) => esc(r.to_class || '—')], ['students_count', 'Élèves'], ['created_at', 'Date', (r) => dt(r.created_at)]], progressions.data, 'Aucun passage.'));
  }

  // ------------------------------------------------------------------ Vitrine publique
  async function publicSite() {
    const [site, pre] = await Promise.all([get('/api/public-site'), get('/api/public-site/pre-registrations')]);
    const s = site.data || {};
    view().innerHTML = head('Vitrine et préinscription', 'Site public de l\u2019établissement')
      + card('Paramètres de la vitrine', `<div class="grid sm:grid-cols-2 gap-3">
          ${input('ps-slug', 'Adresse (slug)', 'text', `value="${esc(s.slug || '')}"`)}
          ${input('ps-headline', 'Accroche', 'text', `value="${esc(s.headline || '')}"`)}
          ${input('ps-phone', 'Téléphone', 'text', `value="${esc(s.phone || '')}"`)}
          ${input('ps-email', 'E-mail', 'email', `value="${esc(s.email || '')}"`)}
          </div><div class="mt-3">${input('ps-about', 'Présentation', 'text', `value="${esc(s.about || '')}"`)}</div>
          <label class="flex items-center gap-2 mt-3 text-sm"><input id="ps-published" type="checkbox" ${s.published ? 'checked' : ''}> Publier la vitrine</label>
          <div class="mt-4">${btn('ps-save', 'Enregistrer')}</div>`)
      + card('Préinscriptions', table([['reference', 'Référence'], ['child_first_name', 'Enfant', (r) => esc(`${r.child_first_name} ${r.child_last_name}`)], ['guardian_name', 'Responsable'], ['guardian_phone', 'Téléphone'], ['status', 'Statut'], ['created_at', 'Reçue', (r) => dt(r.created_at)]], pre.data, 'Aucune préinscription.'));
    on('ps-save', async () => {
      try {
        await api('PUT', '/api/public-site', {
          slug: val('ps-slug'), headline: val('ps-headline'), phone: val('ps-phone'), email: val('ps-email'),
          about: val('ps-about'), published: document.getElementById('ps-published').checked
        });
        ok('Vitrine enregistrée.'); publicSite().catch(fail);
      } catch (e) { fail(e); }
    });
  }

  // ------------------------------------------------------------------ Assistant de configuration
  async function setup() {
    const r = await get('/api/setup');
    const d = r.data;
    view().innerHTML = head('Assistant de configuration', `${d.completed} / ${d.total} étapes — ${d.percent} %`)
      + card('Progression', `<div class="w-full bg-slate-100 rounded-full h-3 mb-4"><div class="bg-brand h-3 rounded-full" style="width:${d.percent}%"></div></div>
        <ol class="space-y-2">${d.steps.map((s) => `<li class="flex items-center gap-3 text-sm">
          <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${s.satisfied || s.marked ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${s.satisfied || s.marked ? '✓' : s.n}</span>
          <span class="${s.satisfied || s.marked ? 'text-slate-700' : 'text-slate-500'}">${esc(s.title)}</span></li>`).join('')}</ol>`);
  }

  // ------------------------------------------------------------------ Intelligence
  async function intelligence() {
    const [alerts, comp, teachers, finance, hr] = await Promise.all([
      get('/api/intelligence/alerts'), get('/api/intelligence/comparative'), get('/api/intelligence/teachers'),
      get('/api/intelligence/finance'), get('/api/intelligence/hr')
    ]);
    const f = finance.data; const h = hr.data;
    view().innerHTML = head('Intelligence et pilotage', 'Alertes, comparaison, performance et indicateurs', btn('int-scan', 'Recalculer les alertes'))
      + `<div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        ${[['Encaissé', num(f.collected) + ' F'], ['Restant dû', num(f.outstanding) + ' F'], ['Prévision mois prochain', num(f.forecast_next_month) + ' F'], ['Alertes ouvertes', alerts.data.length]]
          .map(([t, v]) => `<div class="bg-white rounded-xl border border-slate-200 p-4"><p class="text-xs uppercase text-slate-500">${esc(t)}</p><p class="text-xl font-bold text-ink mt-1">${esc(v)}</p></div>`).join('')}</div>`
      + card('Alertes', table([['severity', 'Gravité'], ['title', 'Alerte'], ['detail', 'Détail'], ['status', 'Statut'], ['created_at', 'Date', (r) => dt(r.created_at)]], alerts.data, 'Aucune alerte.'))
      + card('Comparaison des classes', table([['class_name', 'Classe'], ['students', 'Élèves'], ['average', 'Moyenne', (r) => (Math.round(r.average * 100) / 100)], ['absence_rate', 'Absentéisme', (r) => `${Math.round(r.absence_rate)} %`]], comp.data.classes, 'Aucune classe.'))
      + card('Performance des enseignants', table([['teacher_name', 'Enseignant'], ['weekly_slots', 'Créneaux'], ['grades_entered', 'Notes saisies'], ['class_average', 'Moyenne', (r) => Math.round(r.class_average * 100) / 100], ['courses', 'Cours LMS']], teachers.data, 'Aucun enseignant.'))
      + card('Ressources humaines', `<div class="grid sm:grid-cols-4 gap-3 text-sm">
        <div><p class="text-slate-500">Personnel actif</p><p class="text-lg font-bold">${num(h.active_staff)}</p></div>
        <div><p class="text-slate-500">Congés en attente</p><p class="text-lg font-bold">${num(h.pending_leaves)}</p></div>
        <div><p class="text-slate-500">Postes ouverts</p><p class="text-lg font-bold">${num(h.open_positions)}</p></div>
        <div><p class="text-slate-500">Paie du mois</p><p class="text-lg font-bold">${num(h.payroll_month)} F</p></div></div>`)
      + card('Assistant', `<div class="flex gap-2"><input id="ai-q" class="flex-1 rounded-lg border border-slate-200 px-3 py-2" placeholder="Posez une question sur l\u2019établissement…">${btn('ai-ask', 'Demander')}</div><div id="ai-a" class="mt-3 text-sm text-slate-700"></div>`);
    on('int-scan', async () => { try { const r = await api('POST', '/api/intelligence/alerts/scan'); ok(`${r.data.created} nouvelle(s) alerte(s).`); intelligence().catch(fail); } catch (e) { fail(e); } });
    on('ai-ask', async () => {
      try {
        const r = await api('POST', '/api/intelligence/assistant', { question: val('ai-q') });
        document.getElementById('ai-a').innerHTML = `<p class="p-3 rounded-lg bg-slate-50">${esc(r.data.answer)}</p><p class="text-xs text-slate-400 mt-1">Mode : ${esc(r.data.mode)}</p>`;
      } catch (e) { fail(e); }
    });
  }

  // ------------------------------------------------------------------ Sécurité
  async function security() {
    const [sessions, backups] = await Promise.all([get('/api/security/sessions'), get('/api/security/backups').catch(() => ({ data: [] }))]);
    view().innerHTML = head('Sécurité', 'MFA, sessions et sauvegardes', btn('sec-backup', 'Lancer une sauvegarde'))
      + card('Double authentification (MFA)', `<p class="text-sm text-slate-600 mb-3">Protégez votre compte par un code à 6 chiffres généré par une application d\u2019authentification.</p>
        <div class="flex flex-wrap gap-2">${btn('mfa-setup', 'Configurer le MFA')}</div><div id="mfa-box" class="mt-3 text-sm"></div>`)
      + card('Sessions actives', table([['ip', 'Adresse IP'], ['user_agent', 'Navigateur'], ['created_at', 'Ouverte', (r) => dt(r.created_at)], ['expires_at', 'Expire', (r) => dt(r.expires_at)]], sessions.data, 'Aucune session enregistrée.'))
      + card('Sauvegardes', table([['started_at', 'Date', (r) => dt(r.started_at)], ['status', 'Statut'], ['size_bytes', 'Taille', (r) => (r.size_bytes ? `${Math.round(r.size_bytes / 1024)} Ko` : '—')], ['sha256', 'Empreinte', (r) => esc((r.sha256 || '').slice(0, 12) + '…')]], backups.data, 'Aucune sauvegarde.'));
    on('sec-backup', async () => { try { await api('POST', '/api/security/backups'); ok('Sauvegarde effectuée.'); security().catch(fail); } catch (e) { fail(e); } });
    on('mfa-setup', async () => {
      try {
        const r = await api('POST', '/api/security/mfa/setup');
        document.getElementById('mfa-box').innerHTML = `<p class="mb-2">Secret : <code class="bg-slate-100 px-2 py-1 rounded">${esc(r.data.secret)}</code></p>
          <div class="flex gap-2 items-end"><label class="text-sm">Code à 6 chiffres<input id="mfa-code" class="ml-2 rounded-lg border border-slate-200 px-3 py-2 w-32"></label>${btn('mfa-enable', 'Activer')}</div>`;
        on('mfa-enable', async () => {
          try {
            const e = await api('POST', '/api/security/mfa/enable', { code: val('mfa-code') });
            document.getElementById('mfa-box').innerHTML = `<p class="text-emerald-700 font-semibold">MFA activé.</p><p class="mt-2">Codes de secours :</p><p class="font-mono text-xs bg-slate-100 p-2 rounded mt-1">${e.data.recovery_codes.join(' · ')}</p>`;
          } catch (err) { fail(err); }
        });
      } catch (e) { fail(e); }
    });
  }

  // ------------------------------------------------------------------ Préférences
  async function preferences() {
    const r = await get('/api/preferences');
    const p = r.data;
    view().innerHTML = head('Préférences', 'Thème et langue')
      + card('Affichage', `<div class="grid sm:grid-cols-2 gap-3">
          ${select('pref-theme', 'Thème', [['clair', 'Clair'], ['sombre', 'Sombre'], ['auto', 'Automatique']])}
          ${select('pref-lang', 'Langue', [['fr', 'Français'], ['en', 'English']])}
          </div><div class="mt-4">${btn('pref-save', 'Enregistrer')}</div>`);
    document.getElementById('pref-theme').value = p.theme || 'clair';
    document.getElementById('pref-lang').value = p.language || 'fr';
    on('pref-save', async () => {
      try {
        await api('PUT', '/api/preferences', { theme: val('pref-theme'), language: val('pref-lang') });
        document.documentElement.classList.toggle('dark', val('pref-theme') === 'sombre');
        ok('Préférences enregistrées.'); preferences().catch(fail);
      } catch (e) { fail(e); }
    });
  }

  window.EXTRA_SCREENS = {
    access, 'online-payments': onlinePayments, 'notification-center': notificationCenter,
    'hr-extras': hrExtras, 'stocks-extras': stocksExtras, fleet, deliberations,
    'timetable-planner': timetablePlanner, groups, lms, wallets, cards, bulk,
    'public-site': publicSite, setup, intelligence, security, preferences
  };
})();
