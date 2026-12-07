// SCHOOL MANAGER PRO — écrans des compléments (migration 040).
// Chaque écran est une fonction autonome branchée dans openModule via window.EXTRA_SCREENS.
// Aucune dépendance externe ; réutilise les aides de app.js (api, get, toast, escapeHtml, money…).
//
// Chaque écran est entièrement branché : boutons, formulaires, navigation interne et appels API
// (verbe + chemin + corps conformes aux routes backend). Les gestionnaires sont posés APRÈS le
// rendu, sur les éléments réellement présents dans le DOM.
'use strict';

(function () {
  const view = () => document.getElementById('module-view');
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => new Intl.NumberFormat('fr-FR').format(Number(n || 0));
  const dt = (v) => (v ? new Date(v).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const day = (v) => (v ? new Date(v).toLocaleDateString('fr-FR') : '—');
  const today = () => new Date().toISOString().slice(0, 10);
  const month = () => new Date().toISOString().slice(0, 7);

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
  const checked = (id) => { const el = document.getElementById(id); return !!(el && el.checked); };
  const fail = (e) => window.toast ? window.toast(e.message || 'Erreur', 'err') : alert(e.message);
  const ok = (m) => window.toast ? window.toast(m) : null;
  // Recharge l'écran courant après une action réussie.
  const reload = (fn) => { try { Promise.resolve(fn()).catch(fail); } catch (e) { fail(e); } };
  // Exécute une action API puis recharge l'écran ; les erreurs sont remontées à l'utilisateur.
  const act = (fn, message, after) => async () => {
    try { const r = await fn(); ok(typeof message === 'function' ? message(r) : message); if (after) reload(after); }
    catch (e) { fail(e); }
  };
  // Remplit une liste déroulante à partir d'une ressource paginée.
  async function fillSelect(id, path, labelOf, placeholder = '— Aucun —') {
    const el = document.getElementById(id); if (!el) return;
    try {
      const list = rows(await get(path));
      el.innerHTML = `<option value="">${esc(placeholder)}</option>` + list.map((x) => `<option value="${esc(x.id)}">${esc(labelOf(x))}</option>`).join('');
    } catch (e) { el.innerHTML = `<option value="">Indisponible</option>`; }
  }
  const rows = (payload) => (Array.isArray(payload && payload.data) ? payload.data : []);
  const studentLabel = (s) => `${s.last_name || ''} ${s.first_name || ''} — ${s.matricule || ''}`.trim();
  const teacherLabel = (t) => `${t.last_name || ''} ${t.first_name || ''}`.trim();
  const classLabel = (c) => `${c.name || ''}${c.level ? ` (${c.level})` : ''}`;

  // ------------------------------------------------------------------ Accès et profils
  async function access() {
    const [profiles, actions, scopes, approvals, custom] = await Promise.all([
      get('/api/access/profiles'), get('/api/access/actions'), get('/api/access/scopes'),
      get('/api/access/approvals'), get('/api/access/custom-roles')
    ]);
    const p = profiles.data;
    const catalogue = actions.data.catalogue || {};
    const effective = actions.data.effective || {};
    const roleOptions = p.standard.map((x) => [x.code, `${x.name} (${x.code})`]);
    view().innerHTML = head('Accès et profils', 'Profils, droits par action, périmètres et validation hiérarchique',
      btn('ac-scope', 'Nouveau périmètre', 'bg-slate-200 text-slate-700') + btn('ac-role', 'Nouveau profil', 'bg-slate-200 text-slate-700'))
      + card('Profils de l’établissement', `<p class="text-sm text-slate-600 mb-3">${p.standard.length} profils standards, ${p.custom.length} profil(s) personnalisé(s). Profil actuel : <strong>${esc(p.current)}</strong></p>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">${p.standard.map((x) => `<div class="rounded-lg border border-slate-200 px-3 py-2 text-sm"><strong>${esc(x.name)}</strong><br><span class="text-slate-500">${esc(x.code)} · base ${esc(x.base)}</span></div>`).join('')}</div>
        ${p.custom.length ? `<div class="mt-3 space-y-2">${p.custom.map((x) => `<div class="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"><span><strong>${esc(x.name)}</strong> <span class="text-slate-500">${esc(x.code)} · base ${esc(x.base_role)}</span></span><button type="button" data-del-role="${esc(x.id)}" class="text-red-600 hover:underline">Supprimer</button></div>`).join('')}</div>` : ''}`)
      + card('Droits par action', `<p class="text-xs text-slate-500 mb-3">Cochez pour accorder une dérogation à un profil. L’administrateur conserve toujours tous les droits.</p>
        <div class="overflow-x-auto"><table class="min-w-full text-sm"><thead class="bg-slate-50 text-slate-600"><tr><th class="text-left px-4 py-3 font-semibold">Action</th><th class="text-left px-4 py-3 font-semibold">Code</th><th class="text-left px-4 py-3 font-semibold">Effectif (vous)</th><th class="text-left px-4 py-3 font-semibold">Dérogation</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${Object.keys(catalogue).map((a) => `<tr><td class="px-4 py-3">${esc(catalogue[a])}</td><td class="px-4 py-3 text-slate-500">${esc(a)}</td>
          <td class="px-4 py-3">${effective[a] ? '<span class="text-emerald-600 font-semibold">Oui</span>' : '<span class="text-slate-400">Non</span>'}</td>
          <td class="px-4 py-3"><div class="flex flex-wrap items-center gap-2"><select data-act-role="${esc(a)}" class="rounded-lg border border-slate-200 px-2 py-1 text-xs">${roleOptions.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>
          <button type="button" data-act-grant="${esc(a)}" class="text-emerald-700 hover:underline text-xs">Accorder</button>
          <button type="button" data-act-deny="${esc(a)}" class="text-red-600 hover:underline text-xs">Retirer</button></div></td></tr>`).join('')}</tbody></table></div>`)
      + card('Périmètres', table([['role', 'Profil'], ['module', 'Module'], ['scope_type', 'Type'], ['scope_value', 'Valeur'],
        ['id', '', (r) => `<button type="button" data-del-scope="${esc(r.id)}" class="text-red-600 hover:underline">Retirer</button>`]],
        scopes.data, 'Aucun périmètre : accès complet selon le rôle.'))
      + card('Demandes de validation', table([['action', 'Action'], ['requested_by_name', 'Demandeur'], ['status', 'Statut'], ['created_at', 'Date', (r) => dt(r.created_at)],
        ['id', 'Décision', (r) => (r.status === 'en_attente' ? `<button type="button" data-appr="${esc(r.id)}" class="text-emerald-700 hover:underline mr-3">Approuver</button><button type="button" data-refuse="${esc(r.id)}" class="text-red-600 hover:underline">Refuser</button>` : '—')]],
        approvals.data, 'Aucune demande.'));

    on('ac-scope', () => {
      view().innerHTML = head('Nouveau périmètre', 'Accès et profils')
        + card('Périmètre', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('sc-role', 'Profil', roleOptions)}
            ${input('sc-module', 'Module', 'text', 'placeholder="grades, payments…"')}
            ${select('sc-type', 'Type', [['classe', 'Classe'], ['niveau', 'Niveau'], ['periode', 'Période'], ['etablissement', 'Établissement']])}
            ${input('sc-value', 'Valeur', 'text', 'placeholder="6A, 6e…"')}
          </div><div class="mt-4 flex gap-2">${btn('sc-save', 'Créer')}${btn('sc-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('sc-back', () => reload(access));
      on('sc-save', act(() => api('POST', '/api/access/scopes', {
        role: val('sc-role'), module: val('sc-module'), scope_type: val('sc-type'), scope_value: val('sc-value') || null
      }), 'Périmètre créé.', access));
    });
    on('ac-role', () => {
      view().innerHTML = head('Nouveau profil personnalisé', 'Accès et profils')
        + card('Profil', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('cr-code', 'Code', 'text', 'placeholder="surveillant_nuit"')}
            ${input('cr-name', 'Nom', 'text', 'placeholder="Surveillant de nuit"')}
            ${select('cr-base', 'Rôle de base', [['gerant', 'Gérant'], ['teacher', 'Enseignant'], ['accountant', 'Comptable'], ['staff', 'Personnel'], ['user', 'Utilisateur']])}
            ${input('cr-desc', 'Description', 'text')}
          </div><div class="mt-4 flex gap-2">${btn('cr-save', 'Créer')}${btn('cr-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('cr-back', () => reload(access));
      on('cr-save', act(() => api('POST', '/api/access/custom-roles', {
        code: val('cr-code'), name: val('cr-name'), base_role: val('cr-base'), description: val('cr-desc') || null
      }), 'Profil créé.', access));
    });
    view().querySelectorAll('[data-del-scope]').forEach((b) => b.addEventListener('click', act(
      () => api('DELETE', `/api/access/scopes/${encodeURIComponent(b.dataset.delScope)}`), 'Périmètre retiré.', access)));
    view().querySelectorAll('[data-del-role]').forEach((b) => b.addEventListener('click', act(
      () => api('DELETE', `/api/access/custom-roles/${encodeURIComponent(b.dataset.delRole)}`), 'Profil supprimé.', access)));
    view().querySelectorAll('[data-act-grant]').forEach((b) => b.addEventListener('click', act(() => {
      const action = b.dataset.actGrant;
      const role = (view().querySelector(`[data-act-role="${action}"]`) || {}).value;
      return api('PUT', '/api/access/actions', { role, action, allowed: true });
    }, 'Dérogation accordée.', access)));
    view().querySelectorAll('[data-act-deny]').forEach((b) => b.addEventListener('click', act(() => {
      const action = b.dataset.actDeny;
      const role = (view().querySelector(`[data-act-role="${action}"]`) || {}).value;
      return api('PUT', '/api/access/actions', { role, action, allowed: false });
    }, 'Dérogation retirée.', access)));
    view().querySelectorAll('[data-appr]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/access/approvals/${encodeURIComponent(b.dataset.appr)}/decide`, { decision: 'approuve' }), 'Demande approuvée.', access)));
    view().querySelectorAll('[data-refuse]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/access/approvals/${encodeURIComponent(b.dataset.refuse)}/decide`, { decision: 'refuse' }), 'Demande refusée.', access)));
  }

  // ------------------------------------------------------------------ Paiement en ligne
  async function onlinePayments() {
    const [prov, intents] = await Promise.all([get('/api/online-payments/providers'), get('/api/online-payments/intents')]);
    view().innerHTML = head('Paiement en ligne', 'Orange Money et Moov Money',
      btn('op-config', 'Configurer un opérateur', 'bg-slate-200 text-slate-700') + btn('op-new', 'Nouvelle intention'))
      + card('Opérateurs', `<div class="grid sm:grid-cols-2 gap-3">${prov.data.map((x) => `<div class="rounded-lg border ${x.available ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200'} p-3 text-sm">
          <strong>${esc(x.name)}</strong><br><span class="${x.available ? 'text-emerald-700' : 'text-slate-500'}">${x.available ? (x.simulated ? 'Disponible (simulation)' : 'Disponible') : 'Non configuré'}</span>
          ${x.reason ? `<br><span class="text-xs text-slate-500">${esc(x.reason)}</span>` : ''}</div>`).join('')}</div>`)
      + card('Intentions de paiement', table([['reference', 'Référence'], ['provider', 'Opérateur'], ['student_name', 'Élève'], ['amount', 'Montant', (r) => num(r.amount) + ' F'], ['status', 'Statut'], ['created_at', 'Créée', (r) => dt(r.created_at)],
        ['id', 'Action', (r) => `<button type="button" data-op-sim="${esc(r.id)}" class="text-blue-600 hover:underline">Simuler le paiement</button>`]], intents.data, 'Aucune intention.'));

    on('op-config', () => {
      view().innerHTML = head('Configuration d’un opérateur', 'Paiement en ligne')
        + card('Identifiants marchands', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('oc-provider', 'Opérateur', [['orange_money', 'Orange Money'], ['moov_money', 'Moov Money']])}
            ${input('oc-merchant', 'Identifiant marchand', 'text')}
            ${input('oc-key', 'Clé API', 'text')}
            ${input('oc-secret', 'Secret API', 'password')}
            ${input('oc-webhook', 'Secret webhook', 'password')}
            ${input('oc-base', 'URL de base', 'url', 'placeholder="https://…"')}
          </div><label class="flex items-center gap-2 mt-3 text-sm"><input id="oc-enabled" type="checkbox"> Activer cet opérateur</label>
          <div class="mt-4 flex gap-2">${btn('oc-save', 'Enregistrer')}${btn('oc-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('oc-back', () => reload(onlinePayments));
      on('oc-save', act(() => api('PUT', '/api/online-payments/config', {
        provider: val('oc-provider'), merchant_id: val('oc-merchant') || null, api_key: val('oc-key') || null,
        api_secret: val('oc-secret') || null, webhook_secret: val('oc-webhook') || null,
        base_url: val('oc-base') || null, enabled: checked('oc-enabled')
      }), 'Configuration enregistrée.', onlinePayments));
    });
    on('op-new', async () => {
      const students = rows(await get('/api/students?limit=200'));
      view().innerHTML = head('Nouvelle intention de paiement', 'Paiement en ligne')
        + card('Informations', `<div class="grid sm:grid-cols-2 gap-3">
          ${select('op-provider', 'Opérateur', [['orange_money', 'Orange Money'], ['moov_money', 'Moov Money']])}
          ${input('op-amount', 'Montant (F CFA)', 'number')}
          ${input('op-phone', 'Téléphone du payeur', 'tel', 'placeholder="+223…"')}
          ${select('op-student', 'Élève (facultatif)', [['', '—']].concat(students.map((s) => [s.id, studentLabel(s)])))}
          </div><div class="mt-4 flex gap-2">${btn('op-save', 'Créer')}${btn('op-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('op-back', () => reload(onlinePayments));
      on('op-save', async () => {
        try {
          const body = { provider: val('op-provider'), amount: Number(val('op-amount')), payer_phone: val('op-phone') };
          if (val('op-student')) body.student_id = val('op-student');
          const r = await api('POST', '/api/online-payments/intents', body);
          ok(`Intention ${r.data.reference} créée.`);
          reload(onlinePayments);
        } catch (e) { fail(e); }
      });
    });
    view().querySelectorAll('[data-op-sim]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/online-payments/intents/${encodeURIComponent(b.dataset.opSim)}/simulate`), 'Paiement simulé.', onlinePayments)));
  }

  // ------------------------------------------------------------------ Notifications
  async function notificationCenter() {
    const [tpl, queue, prov] = await Promise.all([
      get('/api/notification-center/templates'), get('/api/notification-center/queue'), get('/api/notification-center/providers')
    ]);
    view().innerHTML = head('Centre de notifications', 'Modèles, file d’envoi et fournisseurs',
      btn('nc-tpl', 'Nouveau modèle', 'bg-slate-200 text-slate-700') + btn('nc-send', 'Mettre en file', 'bg-slate-200 text-slate-700') + btn('nc-process', 'Traiter la file'))
      + card('Canaux', `<div class="flex flex-wrap gap-2 text-sm">${Object.entries(prov.data).map(([k, v]) => `<span class="px-3 py-1 rounded-full ${v.available ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${esc(k)} : ${v.available ? 'prêt' : 'non configuré'}</span>`).join('')}</div>`)
      + card('Modèles', table([['code', 'Code'], ['channel', 'Canal'], ['language', 'Langue'], ['subject', 'Objet'], ['approved', 'Approuvé', (r) => (r.approved ? 'Oui' : 'Non')],
        ['id', 'Action', (r) => `<button type="button" data-nc-appr="${esc(r.id)}" class="text-emerald-700 hover:underline mr-3">${r.approved ? 'Désapprouver' : 'Approuver'}</button><button type="button" data-nc-del="${esc(r.id)}" class="text-red-600 hover:underline">Supprimer</button>`]], tpl.data, 'Aucun modèle.'))
      + card('File d’envoi', table([['channel', 'Canal'], ['recipient', 'Destinataire'], ['status', 'Statut'], ['attempts', 'Essais'], ['created_at', 'Créé', (r) => dt(r.created_at)],
        ['id', 'Action', (r) => `<button type="button" data-nc-retry="${esc(r.id)}" class="text-blue-600 hover:underline">Relancer</button>`]], queue.data, 'File vide.'));

    on('nc-process', act(() => api('POST', '/api/notification-center/queue/process'),
      (r) => `${r.data.sent} envoyé(s), ${r.data.failed} en échec.`, notificationCenter));
    on('nc-tpl', () => {
      view().innerHTML = head('Nouveau modèle de notification', 'Centre de notifications')
        + card('Modèle', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('nt-code', 'Code', 'text', 'placeholder="rappel_impaye"')}
            ${select('nt-channel', 'Canal', [['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['push', 'Push']])}
            ${select('nt-lang', 'Langue', [['fr', 'Français'], ['en', 'English']])}
            ${input('nt-subject', 'Objet (e-mail)', 'text')}
          </div><div class="mt-3">${input('nt-body', 'Corps du message', 'text', 'placeholder="Bonjour {{nom}}, …"')}</div>
          <label class="flex items-center gap-2 mt-3 text-sm"><input id="nt-approved" type="checkbox"> Approuvé</label>
          <div class="mt-4 flex gap-2">${btn('nt-save', 'Créer')}${btn('nt-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('nt-back', () => reload(notificationCenter));
      on('nt-save', act(() => api('POST', '/api/notification-center/templates', {
        code: val('nt-code'), channel: val('nt-channel'), language: val('nt-lang'),
        subject: val('nt-subject') || null, body: val('nt-body'), approved: checked('nt-approved')
      }), 'Modèle créé.', notificationCenter));
    });
    on('nc-send', () => {
      view().innerHTML = head('Mettre un message en file', 'Centre de notifications')
        + card('Message', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('nq-channel', 'Canal', [['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['push', 'Push']])}
            ${input('nq-recipient', 'Destinataire', 'text', 'placeholder="+223… ou e-mail"')}
            ${input('nq-subject', 'Objet (e-mail)', 'text')}
            ${input('nq-template', 'Code du modèle (facultatif)', 'text')}
          </div><div class="mt-3">${input('nq-body', 'Corps du message', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('nq-save', 'Mettre en file')}${btn('nq-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('nq-back', () => reload(notificationCenter));
      on('nq-save', act(() => api('POST', '/api/notification-center/queue', {
        channel: val('nq-channel'), recipient: val('nq-recipient'), subject: val('nq-subject') || null,
        body: val('nq-body') || null, template_code: val('nq-template') || null
      }), 'Message mis en file.', notificationCenter));
    });
    view().querySelectorAll('[data-nc-appr]').forEach((b) => b.addEventListener('click', act(() => {
      const row = tpl.data.find((x) => x.id === b.dataset.ncAppr) || {};
      return api('PATCH', `/api/notification-center/templates/${encodeURIComponent(b.dataset.ncAppr)}`, { approved: !row.approved });
    }, 'Modèle mis à jour.', notificationCenter)));
    view().querySelectorAll('[data-nc-del]').forEach((b) => b.addEventListener('click', act(
      () => api('DELETE', `/api/notification-center/templates/${encodeURIComponent(b.dataset.ncDel)}`), 'Modèle supprimé.', notificationCenter)));
    view().querySelectorAll('[data-nc-retry]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/notification-center/queue/${encodeURIComponent(b.dataset.ncRetry)}/retry`), 'Message relancé.', notificationCenter)));
  }

  // ------------------------------------------------------------------ RH compléments
  async function hrExtras() {
    const [payroll, leaves, openings] = await Promise.all([
      get('/api/hr-extras/payroll'), get('/api/hr-extras/leaves'), get('/api/hr-extras/openings')
    ]);
    view().innerHTML = head('Paie, congés et recrutement', 'Ressources humaines',
      btn('hr-payroll', 'Nouveau cycle de paie', 'bg-slate-200 text-slate-700') + btn('hr-leave', 'Nouvelle demande de congé', 'bg-slate-200 text-slate-700') + btn('hr-opening', 'Nouveau poste'))
      + card('Cycles de paie', table([['period', 'Période'], ['status', 'Statut'], ['lines', 'Lignes'], ['total_net', 'Net total', (r) => num(r.total_net) + ' F'],
        ['id', 'Action', (r) => (r.status === 'brouillon' ? `<button type="button" data-hr-valid="${esc(r.id)}" class="text-emerald-700 hover:underline">Valider</button>` : '—')]], payroll.data, 'Aucun cycle.'))
      + card('Demandes de congé', table([['staff_name', 'Personnel', (r) => esc(r.staff_name || r.user_name || '—')], ['kind', 'Type'], ['start_date', 'Début', (r) => day(r.start_date)], ['end_date', 'Fin', (r) => day(r.end_date)], ['days', 'Jours'], ['status', 'Statut'],
        ['id', 'Décision', (r) => (r.status === 'demande' ? `<button type="button" data-hr-appr="${esc(r.id)}" class="text-emerald-700 hover:underline mr-3">Approuver</button><button type="button" data-hr-refuse="${esc(r.id)}" class="text-red-600 hover:underline">Refuser</button>` : '—')]], leaves.data, 'Aucune demande.'))
      + card('Postes ouverts', table([['title', 'Intitulé'], ['contract_type', 'Contrat'], ['applications', 'Candidatures'], ['status', 'Statut'],
        ['id', 'Action', (r) => `<button type="button" data-hr-app="${esc(r.id)}" class="text-blue-600 hover:underline">Ajouter une candidature</button>`]], openings.data, 'Aucun poste.'));

    on('hr-payroll', () => {
      view().innerHTML = head('Nouveau cycle de paie', 'Ressources humaines')
        + card('Cycle', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('hp-period', 'Période (AAAA-MM)', 'text', `value="${month()}"`)}
            ${input('hp-gross', 'Salaire brut de base (F CFA)', 'number', 'value="0"')}
          </div><div class="mt-4 flex gap-2">${btn('hp-save', 'Créer le cycle')}${btn('hp-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('hp-back', () => reload(hrExtras));
      on('hp-save', act(() => api('POST', '/api/hr-extras/payroll', { period: val('hp-period'), default_gross: Number(val('hp-gross')) || 0 }),
        'Cycle de paie créé.', hrExtras));
    });
    on('hr-leave', async () => {
      const staff = rows(await get('/api/hr?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouvelle demande de congé', 'Ressources humaines')
        + card('Demande', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('hl-staff', 'Personnel (facultatif)', [['', '—']].concat(staff.map((s) => [s.id, `${s.last_name || ''} ${s.first_name || ''}`.trim()])))}
            ${select('hl-kind', 'Type', [['conge', 'Congé'], ['maladie', 'Maladie'], ['maternite', 'Maternité'], ['formation', 'Formation'], ['autre', 'Autre']])}
            ${input('hl-start', 'Début', 'date', `value="${today()}"`)}
            ${input('hl-end', 'Fin', 'date', `value="${today()}"`)}
          </div><div class="mt-3">${input('hl-reason', 'Motif', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('hl-save', 'Envoyer la demande')}${btn('hl-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('hl-back', () => reload(hrExtras));
      on('hl-save', act(() => api('POST', '/api/hr-extras/leaves', {
        staff_id: val('hl-staff') || null, kind: val('hl-kind'), start_date: val('hl-start'),
        end_date: val('hl-end'), reason: val('hl-reason') || null
      }), 'Demande enregistrée.', hrExtras));
    });
    on('hr-opening', () => {
      view().innerHTML = head('Nouveau poste ouvert', 'Ressources humaines')
        + card('Poste', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('ho-title', 'Intitulé', 'text')}
            ${select('ho-contract', 'Contrat', [['cdi', 'CDI'], ['cdd', 'CDD'], ['stage', 'Stage'], ['vacation', 'Vacation']])}
          </div><div class="mt-3">${input('ho-desc', 'Description', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('ho-save', 'Créer le poste')}${btn('ho-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('ho-back', () => reload(hrExtras));
      on('ho-save', act(() => api('POST', '/api/hr-extras/openings', {
        title: val('ho-title'), description: val('ho-desc') || null, contract_type: val('ho-contract')
      }), 'Poste créé.', hrExtras));
    });
    view().querySelectorAll('[data-hr-valid]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/hr-extras/payroll/${encodeURIComponent(b.dataset.hrValid)}/validate`), 'Cycle validé.', hrExtras)));
    view().querySelectorAll('[data-hr-appr]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/hr-extras/leaves/${encodeURIComponent(b.dataset.hrAppr)}/decide`, { decision: 'approuve' }), 'Congé approuvé.', hrExtras)));
    view().querySelectorAll('[data-hr-refuse]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/hr-extras/leaves/${encodeURIComponent(b.dataset.hrRefuse)}/decide`, { decision: 'refuse' }), 'Congé refusé.', hrExtras)));
    view().querySelectorAll('[data-hr-app]').forEach((b) => b.addEventListener('click', () => {
      const openingId = b.dataset.hrApp;
      view().innerHTML = head('Nouvelle candidature', 'Ressources humaines')
        + card('Candidat', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('ha-name', 'Nom du candidat', 'text')}
            ${input('ha-email', 'E-mail', 'email')}
            ${input('ha-phone', 'Téléphone', 'tel')}
          </div><div class="mt-3">${input('ha-notes', 'Notes', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('ha-save', 'Enregistrer')}${btn('ha-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('ha-back', () => reload(hrExtras));
      on('ha-save', act(() => api('POST', `/api/hr-extras/openings/${encodeURIComponent(openingId)}/applications`, {
        candidate_name: val('ha-name'), email: val('ha-email') || null, phone: val('ha-phone') || null, notes: val('ha-notes') || null
      }), 'Candidature enregistrée.', hrExtras));
    }));
  }

  // ------------------------------------------------------------------ Stocks compléments
  async function stocksExtras() {
    const [orders, movements, equipment] = await Promise.all([
      get('/api/stocks-extras/orders'), get('/api/stocks-extras/movements'), get('/api/stocks-extras/equipment')
    ]);
    view().innerHTML = head('Achats, mouvements et équipement', 'Stocks',
      btn('st-order', 'Nouvelle commande', 'bg-slate-200 text-slate-700') + btn('st-move', 'Nouveau mouvement', 'bg-slate-200 text-slate-700') + btn('st-equip', 'Nouvel équipement'))
      + card('Commandes', table([['reference', 'Référence'], ['supplier', 'Fournisseur'], ['status', 'Statut'], ['total', 'Total', (r) => num(r.total) + ' F'], ['ordered_on', 'Date', (r) => day(r.ordered_on)],
        ['id', 'Action', (r) => (r.status === 'recu' ? '—' : `<button type="button" data-st-recv="${esc(r.id)}" class="text-emerald-700 hover:underline">Réceptionner</button>`)]], orders.data, 'Aucune commande.'))
      + card('Mouvements', table([['item_name', 'Article'], ['kind', 'Type'], ['quantity', 'Quantité'], ['reason', 'Motif'], ['created_at', 'Date', (r) => dt(r.created_at)]], movements.data, 'Aucun mouvement.'))
      + card('Équipement durable', table([['code', 'Code'], ['label', 'Désignation'], ['location', 'Emplacement'], ['condition', 'État'], ['status', 'Statut'],
        ['id', 'Action', (r) => `<button type="button" data-st-edit="${esc(r.id)}" class="text-blue-600 hover:underline">Modifier</button>`]], equipment.data, 'Aucun équipement.'));

    on('st-order', async () => {
      const items = rows(await get('/api/stocks?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouvelle commande', 'Stocks')
        + card('Commande', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('so-supplier', 'Fournisseur', 'text')}
            ${select('so-item', 'Article (facultatif)', [['', '—']].concat(items.map((i) => [i.id, i.name || i.label || ''])))}
            ${input('so-label', 'Libellé de la ligne', 'text')}
            ${input('so-qty', 'Quantité', 'number', 'value="1"')}
            ${input('so-price', 'Prix unitaire (F CFA)', 'number', 'value="0"')}
          </div><div class="mt-4 flex gap-2">${btn('so-save', 'Créer la commande')}${btn('so-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('so-back', () => reload(stocksExtras));
      on('so-save', act(() => api('POST', '/api/stocks-extras/orders', {
        supplier: val('so-supplier') || null,
        items: [{ stock_item_id: val('so-item') || null, label: val('so-label'), quantity: Number(val('so-qty')) || 1, unit_price: Number(val('so-price')) || 0 }]
      }), 'Commande créée.', stocksExtras));
    });
    on('st-move', async () => {
      const items = rows(await get('/api/stocks?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouveau mouvement de stock', 'Stocks')
        + card('Mouvement', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('sm-item', 'Article', items.map((i) => [i.id, i.name || i.label || '']))}
            ${select('sm-kind', 'Type', [['entree', 'Entrée'], ['sortie', 'Sortie'], ['ajustement', 'Ajustement']])}
            ${input('sm-qty', 'Quantité', 'number', 'value="1"')}
            ${input('sm-reason', 'Motif', 'text')}
          </div><div class="mt-4 flex gap-2">${btn('sm-save', 'Enregistrer')}${btn('sm-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('sm-back', () => reload(stocksExtras));
      on('sm-save', act(() => api('POST', '/api/stocks-extras/movements', {
        stock_item_id: val('sm-item'), kind: val('sm-kind'), quantity: Number(val('sm-qty')) || 0, reason: val('sm-reason') || null
      }), 'Mouvement enregistré.', stocksExtras));
    });
    on('st-equip', () => {
      view().innerHTML = head('Nouvel équipement durable', 'Stocks')
        + card('Équipement', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('se-code', 'Code', 'text')}
            ${input('se-label', 'Désignation', 'text')}
            ${input('se-location', 'Emplacement', 'text')}
            ${select('se-condition', 'État', [['neuf', 'Neuf'], ['bon', 'Bon'], ['usage', 'Usagé'], ['hs', 'Hors service']])}
            ${input('se-value', 'Valeur (F CFA)', 'number', 'value="0"')}
            ${input('se-acquired', 'Acquis le', 'date')}
          </div><div class="mt-4 flex gap-2">${btn('se-save', 'Créer')}${btn('se-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('se-back', () => reload(stocksExtras));
      on('se-save', act(() => api('POST', '/api/stocks-extras/equipment', {
        code: val('se-code'), label: val('se-label'), location: val('se-location') || null,
        condition: val('se-condition'), value: Number(val('se-value')) || 0, acquired_on: val('se-acquired') || null
      }), 'Équipement créé.', stocksExtras));
    });
    view().querySelectorAll('[data-st-recv]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/stocks-extras/orders/${encodeURIComponent(b.dataset.stRecv)}/receive`), 'Commande réceptionnée.', stocksExtras)));
    view().querySelectorAll('[data-st-edit]').forEach((b) => b.addEventListener('click', () => {
      const row = equipment.data.find((x) => x.id === b.dataset.stEdit) || {};
      view().innerHTML = head('Modifier l’équipement', 'Stocks')
        + card('Équipement', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('ee-label', 'Désignation', 'text', `value="${esc(row.label || '')}"`)}
            ${input('ee-location', 'Emplacement', 'text', `value="${esc(row.location || '')}"`)}
            ${select('ee-condition', 'État', [['neuf', 'Neuf'], ['bon', 'Bon'], ['usage', 'Usagé'], ['hs', 'Hors service']])}
            ${select('ee-status', 'Statut', [['en_service', 'En service'], ['maintenance', 'Maintenance'], ['reforme', 'Réformé']])}
          </div><div class="mt-4 flex gap-2">${btn('ee-save', 'Enregistrer')}${btn('ee-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      document.getElementById('ee-condition').value = row.condition || 'bon';
      document.getElementById('ee-status').value = row.status || 'en_service';
      on('ee-back', () => reload(stocksExtras));
      on('ee-save', act(() => api('PATCH', `/api/stocks-extras/equipment/${encodeURIComponent(row.id)}`, {
        label: val('ee-label'), location: val('ee-location') || null, condition: val('ee-condition'), status: val('ee-status')
      }), 'Équipement mis à jour.', stocksExtras));
    }));
  }

  // ------------------------------------------------------------------ Flotte
  async function fleet() {
    const [vehicles, alerts] = await Promise.all([get('/api/fleet/vehicles'), get('/api/fleet/alerts')]);
    view().innerHTML = head('Flotte de transport', 'Véhicules, carburant et échéances',
      btn('fl-vehicle', 'Nouveau véhicule'))
      + card('Échéances proches', table([['plate', 'Immatriculation'], ['insurance_expiry', 'Assurance', (r) => day(r.insurance_expiry)], ['technical_control_expiry', 'Contrôle technique', (r) => day(r.technical_control_expiry)]], alerts.data, 'Aucune échéance dans les 30 jours.'))
      + card('Véhicules', table([['plate', 'Immatriculation'], ['model', 'Modèle'], ['capacity', 'Capacité'], ['odometer_km', 'Compteur (km)', (r) => num(r.odometer_km)], ['fuel_30d', 'Carburant 30 j (L)', (r) => num(r.fuel_30d)], ['status', 'Statut'],
        ['id', 'Action', (r) => `<button type="button" data-fl-event="${esc(r.id)}" class="text-blue-600 hover:underline">Ajouter un événement</button>`]], vehicles.data, 'Aucun véhicule.'));

    on('fl-vehicle', () => {
      view().innerHTML = head('Nouveau véhicule', 'Flotte de transport')
        + card('Véhicule', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('fv-plate', 'Immatriculation', 'text')}
            ${input('fv-model', 'Modèle', 'text')}
            ${input('fv-capacity', 'Capacité', 'number', 'value="1"')}
            ${input('fv-odo', 'Compteur (km)', 'number', 'value="0"')}
            ${input('fv-insurance', 'Échéance assurance', 'date')}
            ${input('fv-control', 'Échéance contrôle technique', 'date')}
          </div><div class="mt-4 flex gap-2">${btn('fv-save', 'Créer')}${btn('fv-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('fv-back', () => reload(fleet));
      on('fv-save', act(() => api('POST', '/api/fleet/vehicles', {
        plate: val('fv-plate'), model: val('fv-model') || null, capacity: Number(val('fv-capacity')) || null,
        odometer_km: Number(val('fv-odo')) || 0, insurance_expiry: val('fv-insurance') || null, technical_control_expiry: val('fv-control') || null
      }), 'Véhicule créé.', fleet));
    });
    view().querySelectorAll('[data-fl-event]').forEach((b) => b.addEventListener('click', () => {
      const vehicleId = b.dataset.flEvent;
      view().innerHTML = head('Nouvel événement de flotte', 'Flotte de transport')
        + card('Événement', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('fe-kind', 'Type', [['carburant', 'Carburant'], ['assurance', 'Assurance'], ['maintenance', 'Maintenance'], ['controle', 'Contrôle technique'], ['autre', 'Autre']])}
            ${input('fe-date', 'Date', 'date', `value="${today()}"`)}
            ${input('fe-amount', 'Montant (F CFA)', 'number', 'value="0"')}
            ${input('fe-litres', 'Litres (carburant)', 'number')}
            ${input('fe-odo', 'Compteur (km)', 'number')}
          </div><div class="mt-3">${input('fe-notes', 'Notes', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('fe-save', 'Enregistrer')}${btn('fe-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('fe-back', () => reload(fleet));
      on('fe-save', act(() => api('POST', `/api/fleet/vehicles/${encodeURIComponent(vehicleId)}/events`, {
        kind: val('fe-kind'), occurred_on: val('fe-date') || null, amount: Number(val('fe-amount')) || 0,
        litres: val('fe-litres') ? Number(val('fe-litres')) : null, odometer_km: val('fe-odo') ? Number(val('fe-odo')) : null,
        notes: val('fe-notes') || null
      }), 'Événement enregistré.', fleet));
    }));
  }

  // ------------------------------------------------------------------ Délibérations
  async function deliberations() {
    const [councils, actions, retakes] = await Promise.all([
      get('/api/deliberations/councils'), get('/api/deliberations/actions'), get('/api/deliberations/retakes')
    ]);
    view().innerHTML = head('Délibérations et conseils de classe', 'Décisions, comptes rendus, actions et rattrapages',
      btn('dl-council', 'Nouveau conseil', 'bg-slate-200 text-slate-700') + btn('dl-action', 'Nouvelle action', 'bg-slate-200 text-slate-700') + btn('dl-retake', 'Nouveau rattrapage'))
      + card('Conseils de classe', table([['class_name', 'Classe'], ['held_on', 'Date', (r) => day(r.held_on)], ['status', 'Statut'], ['decisions', 'Décisions'],
        ['id', 'Action', (r) => `<button type="button" data-dl-prep="${esc(r.id)}" class="text-blue-600 hover:underline mr-3">Préparer</button>${r.status === 'clos' ? '' : `<button type="button" data-dl-close="${esc(r.id)}" class="text-emerald-700 hover:underline">Clore</button>`}`]], councils.data, 'Aucun conseil.'))
      + card('Suivi des actions', table([['label', 'Action'], ['owner_name', 'Responsable'], ['due_on', 'Échéance', (r) => day(r.due_on)], ['status', 'Statut'],
        ['id', 'Action', (r) => `<button type="button" data-dl-done="${esc(r.id)}" class="text-emerald-700 hover:underline">Marquer fait</button>`]], actions.data, 'Aucune action.'))
      + card('Rattrapages', table([['student_name', 'Élève'], ['subject', 'Matière'], ['scheduled_on', 'Date', (r) => day(r.scheduled_on)], ['score', 'Note'], ['status', 'Statut'],
        ['id', 'Action', (r) => `<button type="button" data-dl-score="${esc(r.id)}" class="text-blue-600 hover:underline">Saisir la note</button>`]], retakes.data, 'Aucun rattrapage.'));

    on('dl-council', async () => {
      const classes = rows(await get('/api/classes?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouveau conseil de classe', 'Délibérations')
        + card('Conseil', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('dc-class', 'Classe', classes.map((c) => [c.id, classLabel(c)]))}
            ${input('dc-date', 'Date', 'date', `value="${today()}"`)}
            ${input('dc-chair', 'Président du conseil', 'text')}
          </div><div class="mt-4 flex gap-2">${btn('dc-save', 'Créer')}${btn('dc-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('dc-back', () => reload(deliberations));
      on('dc-save', act(() => api('POST', '/api/deliberations/councils', {
        class_id: val('dc-class'), held_on: val('dc-date') || null, chair_name: val('dc-chair') || null
      }), 'Conseil créé.', deliberations));
    });
    on('dl-action', () => {
      view().innerHTML = head('Nouvelle action de suivi', 'Délibérations')
        + card('Action', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('da-label', 'Action', 'text')}
            ${input('da-due', 'Échéance', 'date')}
          </div><div class="mt-4 flex gap-2">${btn('da-save', 'Créer')}${btn('da-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('da-back', () => reload(deliberations));
      on('da-save', act(() => api('POST', '/api/deliberations/actions', {
        label: val('da-label'), due_on: val('da-due') || null
      }), 'Action créée.', deliberations));
    });
    on('dl-retake', async () => {
      const students = rows(await get('/api/students?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouveau rattrapage', 'Délibérations')
        + card('Rattrapage', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('dr-student', 'Élève', students.map((s) => [s.id, studentLabel(s)]))}
            ${input('dr-subject', 'Matière', 'text')}
            ${input('dr-date', 'Date', 'date', `value="${today()}"`)}
          </div><div class="mt-4 flex gap-2">${btn('dr-save', 'Créer')}${btn('dr-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('dr-back', () => reload(deliberations));
      on('dr-save', act(() => api('POST', '/api/deliberations/retakes', {
        student_id: val('dr-student'), subject: val('dr-subject'), scheduled_on: val('dr-date') || null
      }), 'Rattrapage créé.', deliberations));
    });
    view().querySelectorAll('[data-dl-prep]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/deliberations/councils/${encodeURIComponent(b.dataset.dlPrep)}/prepare`),
      (r) => `${r.data.prepared} élève(s) préparé(s).`, deliberations)));
    view().querySelectorAll('[data-dl-close]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/deliberations/councils/${encodeURIComponent(b.dataset.dlClose)}/close`), 'Conseil clos.', deliberations)));
    view().querySelectorAll('[data-dl-done]').forEach((b) => b.addEventListener('click', act(
      () => api('PATCH', `/api/deliberations/actions/${encodeURIComponent(b.dataset.dlDone)}`, { status: 'fait' }), 'Action mise à jour.', deliberations)));
    view().querySelectorAll('[data-dl-score]').forEach((b) => b.addEventListener('click', () => {
      const retakeId = b.dataset.dlScore;
      view().innerHTML = head('Saisir la note de rattrapage', 'Délibérations')
        + card('Résultat', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('ds-score', 'Note (sur 100)', 'number')}
            ${select('ds-status', 'Résultat', [['planifie', 'Planifié'], ['reussi', 'Réussi'], ['echoue', 'Échoué']])}
          </div><div class="mt-4 flex gap-2">${btn('ds-save', 'Enregistrer')}${btn('ds-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('ds-back', () => reload(deliberations));
      on('ds-save', act(() => api('PATCH', `/api/deliberations/retakes/${encodeURIComponent(retakeId)}`, {
        score: val('ds-score') ? Number(val('ds-score')) : null, status: val('ds-status')
      }), 'Note enregistrée.', deliberations));
    }));
  }

  // ------------------------------------------------------------------ Emploi du temps intelligent
  async function timetablePlanner() {
    const [avail, limits, pubs] = await Promise.all([
      get('/api/timetable-planner/availability'), get('/api/timetable-planner/limits'), get('/api/timetable-planner/publications')
    ]);
    const days = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    view().innerHTML = head('Emploi du temps intelligent', 'Disponibilités, volumes horaires et publication',
      btn('tp-avail', 'Nouvelle disponibilité', 'bg-slate-200 text-slate-700') + btn('tp-limit', 'Définir un volume horaire', 'bg-slate-200 text-slate-700') + btn('tp-publish', 'Publier'))
      + card('Disponibilités', table([['teacher_name', 'Enseignant'], ['day_of_week', 'Jour', (r) => days[r.day_of_week] || r.day_of_week], ['start_time', 'Début'], ['end_time', 'Fin'], ['kind', 'Type'],
        ['id', 'Action', (r) => `<button type="button" data-tp-del="${esc(r.id)}" class="text-red-600 hover:underline">Retirer</button>`]], avail.data, 'Aucune disponibilité déclarée.'))
      + card('Volumes horaires', table([['teacher_name', 'Enseignant'], ['max_weekly_hours', 'Heures / semaine']], limits.data, 'Aucune limite définie.'))
      + card('Publications', table([['class_name', 'Classe', (r) => esc(r.class_name || 'Toutes')], ['version', 'Version'], ['published_at', 'Publié le', (r) => dt(r.published_at)], ['published_by_name', 'Par']], pubs.data, 'Aucune publication.'));

    on('tp-avail', async () => {
      const teachers = rows(await get('/api/teachers?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouvelle disponibilité', 'Emploi du temps intelligent')
        + card('Disponibilité', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('ta-teacher', 'Enseignant', teachers.map((t) => [t.id, teacherLabel(t)]))}
            ${select('ta-day', 'Jour', [['1', 'Lundi'], ['2', 'Mardi'], ['3', 'Mercredi'], ['4', 'Jeudi'], ['5', 'Vendredi'], ['6', 'Samedi'], ['7', 'Dimanche']])}
            ${input('ta-start', 'Début (HH:MM)', 'time', 'value="08:00"')}
            ${input('ta-end', 'Fin (HH:MM)', 'time', 'value="10:00"')}
            ${select('ta-kind', 'Type', [['disponible', 'Disponible'], ['indisponible', 'Indisponible']])}
          </div><div class="mt-4 flex gap-2">${btn('ta-save', 'Enregistrer')}${btn('ta-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('ta-back', () => reload(timetablePlanner));
      on('ta-save', act(() => api('POST', '/api/timetable-planner/availability', {
        teacher_id: val('ta-teacher'), day_of_week: Number(val('ta-day')), start_time: val('ta-start'),
        end_time: val('ta-end'), kind: val('ta-kind')
      }), 'Disponibilité enregistrée.', timetablePlanner));
    });
    on('tp-limit', async () => {
      const teachers = rows(await get('/api/teachers?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Volume horaire maximal', 'Emploi du temps intelligent')
        + card('Limite', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('tl-teacher', 'Enseignant', teachers.map((t) => [t.id, teacherLabel(t)]))}
            ${input('tl-hours', 'Heures par semaine', 'number', 'value="20"')}
          </div><div class="mt-4 flex gap-2">${btn('tl-save', 'Enregistrer')}${btn('tl-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('tl-back', () => reload(timetablePlanner));
      on('tl-save', act(() => api('PUT', '/api/timetable-planner/limits', {
        teacher_id: val('tl-teacher'), max_weekly_hours: Number(val('tl-hours')) || 20
      }), 'Volume horaire enregistré.', timetablePlanner));
    });
    on('tp-publish', async () => {
      const classes = rows(await get('/api/classes?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Publier l’emploi du temps', 'Emploi du temps intelligent')
        + card('Publication', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('tpp-class', 'Classe', [['', 'Toutes les classes']].concat(classes.map((c) => [c.id, classLabel(c)])))}
            ${input('tpp-note', 'Note de version', 'text')}
          </div><div class="mt-4 flex gap-2">${btn('tpp-save', 'Publier')}${btn('tpp-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('tpp-back', () => reload(timetablePlanner));
      on('tpp-save', act(() => api('POST', '/api/timetable-planner/publish', {
        class_id: val('tpp-class') || null, note: val('tpp-note') || null
      }), 'Emploi du temps publié.', timetablePlanner));
    });
    view().querySelectorAll('[data-tp-del]').forEach((b) => b.addEventListener('click', act(
      () => api('DELETE', `/api/timetable-planner/availability/${encodeURIComponent(b.dataset.tpDel)}`), 'Disponibilité retirée.', timetablePlanner)));
  }

  // ------------------------------------------------------------------ Multi-établissements
  async function groups() {
    const [list, transfers] = await Promise.all([get('/api/groups'), get('/api/groups/transfers/list')]);
    view().innerHTML = head('Groupes scolaires', 'Multi-établissements, consolidation et transferts',
      btn('gr-new', 'Nouveau groupe', 'bg-slate-200 text-slate-700') + btn('gr-transfer', 'Nouveau transfert'))
      + card('Groupes', table([['name', 'Nom'], ['code', 'Code'], ['schools', 'Établissements'], ['role', 'Rôle'],
        ['id', 'Action', (r) => `<button type="button" data-gr-over="${esc(r.id)}" class="text-blue-600 hover:underline">Consolidation</button>`]], list.data, 'Aucun groupe.'))
      + card('Transferts d’élèves', table([['student_name', 'Élève'], ['target_school', 'Destination'], ['status', 'Statut'], ['requested_at', 'Demandé', (r) => dt(r.requested_at)],
        ['id', 'Décision', (r) => (['demande', 'accepte'].includes(r.status) ? `<button type="button" data-gr-acc="${esc(r.id)}" class="text-emerald-700 hover:underline mr-3">Accepter</button><button type="button" data-gr-ref="${esc(r.id)}" class="text-red-600 hover:underline">Refuser</button>` : '—')]], transfers.data, 'Aucun transfert.'));

    on('gr-new', () => {
      view().innerHTML = head('Nouveau groupe scolaire', 'Multi-établissements')
        + card('Groupe', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('gn-name', 'Nom du groupe', 'text')}
            ${input('gn-code', 'Code', 'text', 'placeholder="GSP-1"')}
          </div><div class="mt-4 flex gap-2">${btn('gn-save', 'Créer')}${btn('gn-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('gn-back', () => reload(groups));
      on('gn-save', act(() => api('POST', '/api/groups', { name: val('gn-name'), code: val('gn-code') }), 'Groupe créé.', groups));
    });
    on('gr-transfer', async () => {
      const students = rows(await get('/api/students?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouveau transfert d’élève', 'Multi-établissements')
        + card('Transfert', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('gt-student', 'Élève', students.map((s) => [s.id, studentLabel(s)]))}
            ${input('gt-target', 'Identifiant de l’établissement cible', 'text', 'placeholder="UUID"')}
          </div><div class="mt-3">${input('gt-note', 'Note', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('gt-save', 'Demander le transfert')}${btn('gt-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('gt-back', () => reload(groups));
      on('gt-save', act(() => api('POST', '/api/groups/transfers', {
        student_id: val('gt-student'), target_tenant_id: val('gt-target'), note: val('gt-note') || null
      }), 'Transfert demandé.', groups));
    });
    view().querySelectorAll('[data-gr-over]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const r = await get(`/api/groups/${encodeURIComponent(b.dataset.grOver)}/overview`);
        const d = r.data;
        view().innerHTML = head('Consolidation du groupe', 'Multi-établissements', btn('go-back', 'Retour', 'bg-slate-200 text-slate-700'))
          + `<div class="grid sm:grid-cols-4 gap-3 mb-4">${[['Élèves', num(d.totals.students)], ['Enseignants', num(d.totals.teachers)], ['Classes', num(d.totals.classes)], ['Encaissé ce mois', num(d.totals.collected_month) + ' F']]
            .map(([t, v]) => `<div class="bg-white rounded-xl border border-slate-200 p-4"><p class="text-xs uppercase text-slate-500">${esc(t)}</p><p class="text-xl font-bold text-ink mt-1">${esc(v)}</p></div>`).join('')}</div>`
          + card('Établissements', table([['name', 'Établissement'], ['code', 'Code'], ['students', 'Élèves'], ['teachers', 'Enseignants'], ['classes', 'Classes'], ['collected_month', 'Encaissé', (r) => num(r.collected_month) + ' F']], d.schools, 'Aucun établissement.'));
        on('go-back', () => reload(groups));
      } catch (e) { fail(e); }
    }));
    view().querySelectorAll('[data-gr-acc]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/groups/transfers/${encodeURIComponent(b.dataset.grAcc)}/decide`, { decision: 'accepte' }), 'Transfert accepté.', groups)));
    view().querySelectorAll('[data-gr-ref]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/groups/transfers/${encodeURIComponent(b.dataset.grRef)}/decide`, { decision: 'refuse' }), 'Transfert refusé.', groups)));
  }

  // ------------------------------------------------------------------ LMS
  async function lms() {
    const courses = await get('/api/lms/courses');
    view().innerHTML = head('Cours en ligne (LMS)', 'Cours, leçons et progression', btn('lm-new', 'Nouveau cours'))
      + card('Cours', table([['title', 'Titre'], ['class_name', 'Classe'], ['lessons', 'Leçons'], ['students', 'Inscrits'], ['status', 'Statut'],
        ['id', 'Actions', (r) => `<button type="button" data-lm-lesson="${esc(r.id)}" class="text-blue-600 hover:underline mr-3">Ajouter une leçon</button><button type="button" data-lm-enroll="${esc(r.id)}" class="text-emerald-700 hover:underline mr-3">Inscrire la classe</button><button type="button" data-lm-pub="${esc(r.id)}" class="text-slate-700 hover:underline">Publier</button>`]], courses.data, 'Aucun cours.'));

    on('lm-new', async () => {
      const classes = rows(await get('/api/classes?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouveau cours', 'Cours en ligne (LMS)')
        + card('Cours', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('lc-title', 'Titre', 'text')}
            ${select('lc-class', 'Classe (facultatif)', [['', '—']].concat(classes.map((c) => [c.id, classLabel(c)])))}
          </div><div class="mt-3">${input('lc-desc', 'Description', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('lc-save', 'Créer')}${btn('lc-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('lc-back', () => reload(lms));
      on('lc-save', act(() => api('POST', '/api/lms/courses', {
        title: val('lc-title'), description: val('lc-desc') || null, class_id: val('lc-class') || null
      }), 'Cours créé.', lms));
    });
    view().querySelectorAll('[data-lm-lesson]').forEach((b) => b.addEventListener('click', () => {
      const courseId = b.dataset.lmLesson;
      view().innerHTML = head('Nouvelle leçon', 'Cours en ligne (LMS)')
        + card('Leçon', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('ll-title', 'Titre', 'text')}
            ${input('ll-position', 'Position', 'number', 'value="1"')}
          </div><div class="mt-3">${input('ll-content', 'Contenu', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('ll-save', 'Ajouter')}${btn('ll-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('ll-back', () => reload(lms));
      on('ll-save', act(() => api('POST', `/api/lms/courses/${encodeURIComponent(courseId)}/lessons`, {
        title: val('ll-title'), content: val('ll-content') || null, position: Number(val('ll-position')) || 1
      }), 'Leçon ajoutée.', lms));
    }));
    view().querySelectorAll('[data-lm-enroll]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/lms/courses/${encodeURIComponent(b.dataset.lmEnroll)}/enroll`, { all_class: true }),
      (r) => `${r.data.enrolled} élève(s) inscrit(s).`, lms)));
    view().querySelectorAll('[data-lm-pub]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/lms/courses/${encodeURIComponent(b.dataset.lmPub)}/publish`), 'Cours publié.', lms)));
  }

  // ------------------------------------------------------------------ Portefeuille
  async function wallets() {
    const list = await get('/api/wallets');
    view().innerHTML = head('Portefeuille scolaire', 'Soldes et mouvements', btn('wa-new', 'Nouveau portefeuille'))
      + card('Soldes', table([['student_name', 'Élève'], ['matricule', 'Matricule'], ['balance', 'Solde', (r) => num(r.balance) + ' F'], ['updated_at', 'Mis à jour', (r) => dt(r.updated_at)],
        ['student_id', 'Opérations', (r) => `<button type="button" data-wa-credit="${esc(r.student_id)}" class="text-emerald-700 hover:underline mr-3">Créditer</button><button type="button" data-wa-debit="${esc(r.student_id)}" class="text-red-600 hover:underline">Débiter</button>`]], list.data, 'Aucun portefeuille.'));

    on('wa-new', async () => {
      const students = rows(await get('/api/students?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Nouveau portefeuille', 'Portefeuille scolaire')
        + card('Crédit initial', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('wn-student', 'Élève', students.map((s) => [s.id, studentLabel(s)]))}
            ${input('wn-amount', 'Montant (F CFA)', 'number', 'value="0"')}
          </div><div class="mt-3">${input('wn-label', 'Libellé', 'text')}</div>
          <div class="mt-4 flex gap-2">${btn('wn-save', 'Créer et créditer')}${btn('wn-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('wn-back', () => reload(wallets));
      on('wn-save', act(() => api('POST', `/api/wallets/${encodeURIComponent(val('wn-student'))}/credit`, {
        amount: Number(val('wn-amount')) || 0, label: val('wn-label') || null
      }), 'Portefeuille crédité.', wallets));
    });
    const move = (studentId, kind) => {
      view().innerHTML = head(kind === 'credit' ? 'Créditer un portefeuille' : 'Débiter un portefeuille', 'Portefeuille scolaire')
        + card('Opération', `<div class="grid sm:grid-cols-2 gap-3">
            ${input('wm-amount', 'Montant (F CFA)', 'number', 'value="0"')}
            ${input('wm-label', 'Libellé', 'text')}
          </div><div class="mt-4 flex gap-2">${btn('wm-save', 'Valider')}${btn('wm-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('wm-back', () => reload(wallets));
      on('wm-save', act(() => api('POST', `/api/wallets/${encodeURIComponent(studentId)}/${kind}`, {
        amount: Number(val('wm-amount')) || 0, label: val('wm-label') || null
      }), 'Opération enregistrée.', wallets));
    };
    view().querySelectorAll('[data-wa-credit]').forEach((b) => b.addEventListener('click', () => move(b.dataset.waCredit, 'credit')));
    view().querySelectorAll('[data-wa-debit]').forEach((b) => b.addEventListener('click', () => move(b.dataset.waDebit, 'debit')));
  }

  // ------------------------------------------------------------------ Cartes et QR
  async function cards() {
    const [list, docs] = await Promise.all([get('/api/cards'), get('/api/cards/documents')]);
    view().innerHTML = head('Cartes et QR d’authenticité', 'Cartes d’élève et vérification de documents',
      btn('cd-doc', 'Émettre un jeton de document', 'bg-slate-200 text-slate-700') + btn('cd-new', 'Émettre une carte'))
      + card('Cartes d’élève', table([['card_number', 'Numéro'], ['student_name', 'Élève'], ['class_name', 'Classe'], ['issued_on', 'Émise', (r) => day(r.issued_on)], ['status', 'Statut'],
        ['id', 'Actions', (r) => `<button type="button" data-cd-qr="${esc(r.id)}" class="text-blue-600 hover:underline mr-3">Voir le QR</button>${r.status === 'active' ? `<button type="button" data-cd-rev="${esc(r.id)}" class="text-red-600 hover:underline">Révoquer</button>` : ''}`]], list.data, 'Aucune carte.'))
      + card('Jetons de documents', table([['document_type', 'Type'], ['document_ref', 'Référence'], ['issued_at', 'Émis', (r) => dt(r.issued_at)], ['revoked_at', 'Révoqué', (r) => (r.revoked_at ? day(r.revoked_at) : 'Non')],
        ['token', 'Vérification', (r) => `<button type="button" data-cd-verify="${esc(r.token)}" class="text-blue-600 hover:underline">Vérifier</button>`]], docs.data, 'Aucun jeton.'));

    on('cd-new', async () => {
      const students = rows(await get('/api/students?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Émettre une carte d’élève', 'Cartes et QR d’authenticité')
        + card('Carte', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('cn-student', 'Élève', students.map((s) => [s.id, studentLabel(s)]))}
            ${input('cn-year', 'Année scolaire', 'text', 'placeholder="2026-2027"')}
            ${input('cn-expires', 'Expire le', 'date')}
          </div><div class="mt-4 flex gap-2">${btn('cn-save', 'Émettre')}${btn('cn-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('cn-back', () => reload(cards));
      on('cn-save', act(() => api('POST', '/api/cards', {
        student_id: val('cn-student'), school_year: val('cn-year') || null, expires_on: val('cn-expires') || null
      }), 'Carte émise.', cards));
    });
    on('cd-doc', () => {
      view().innerHTML = head('Émettre un jeton de document', 'Cartes et QR d’authenticité')
        + card('Jeton', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('cdd-type', 'Type de document', [['recu', 'Reçu'], ['bulletin', 'Bulletin'], ['attestation', 'Attestation'], ['certificat', 'Certificat'], ['autre', 'Autre']])}
            ${input('cdd-ref', 'Référence', 'text')}
          </div><div class="mt-4 flex gap-2">${btn('cdd-save', 'Émettre')}${btn('cdd-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('cdd-back', () => reload(cards));
      on('cdd-save', act(() => api('POST', '/api/cards/documents', {
        document_type: val('cdd-type'), document_ref: val('cdd-ref')
      }), 'Jeton émis.', cards));
    });
    view().querySelectorAll('[data-cd-rev]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/cards/${encodeURIComponent(b.dataset.cdRev)}/revoke`, { status: 'perdue' }), 'Carte révoquée.', cards)));
    view().querySelectorAll('[data-cd-qr]').forEach((b) => b.addEventListener('click', () => {
      const row = list.data.find((x) => x.id === b.dataset.cdQr) || {};
      view().innerHTML = head('Carte d’élève', 'Cartes et QR d’authenticité', btn('cq-back', 'Retour', 'bg-slate-200 text-slate-700'))
        + card('Détail', `<dl class="text-sm space-y-2">
            <div class="flex justify-between"><dt class="text-slate-500">Numéro</dt><dd class="font-semibold">${esc(row.card_number || '—')}</dd></div>
            <div class="flex justify-between"><dt class="text-slate-500">Élève</dt><dd class="font-semibold">${esc(row.student_name || '—')}</dd></div>
            <div class="flex justify-between"><dt class="text-slate-500">Classe</dt><dd class="font-semibold">${esc(row.class_name || '—')}</dd></div>
            <div class="flex justify-between"><dt class="text-slate-500">Émise le</dt><dd class="font-semibold">${esc(day(row.issued_on))}</dd></div>
            <div class="flex justify-between"><dt class="text-slate-500">Statut</dt><dd class="font-semibold">${esc(row.status || '—')}</dd></div>
          </dl><p class="mt-4 text-xs text-slate-500">Vérification publique : <code class="bg-slate-100 px-2 py-1 rounded">/api/verify/card/&lt;jeton&gt;</code></p>`);
      on('cq-back', () => reload(cards));
    }));
    view().querySelectorAll('[data-cd-verify]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const r = await get(`/api/cards/documents/verify/${encodeURIComponent(b.dataset.cdVerify)}`);
        const d = r.data;
        view().innerHTML = head('Vérification d’un document', 'Cartes et QR d’authenticité', btn('cv-back', 'Retour', 'bg-slate-200 text-slate-700'))
          + card('Résultat', `<p class="text-lg font-bold ${d.valid ? 'text-emerald-700' : 'text-red-600'}">${d.valid ? 'Document authentique' : 'Document non valide'}</p>
            <dl class="text-sm space-y-2 mt-3">
              <div class="flex justify-between"><dt class="text-slate-500">Type</dt><dd class="font-semibold">${esc(d.document_type || '—')}</dd></div>
              <div class="flex justify-between"><dt class="text-slate-500">Référence</dt><dd class="font-semibold">${esc(d.document_ref || '—')}</dd></div>
              <div class="flex justify-between"><dt class="text-slate-500">Établissement</dt><dd class="font-semibold">${esc(d.school || '—')}</dd></div>
              <div class="flex justify-between"><dt class="text-slate-500">Émis le</dt><dd class="font-semibold">${esc(dt(d.issued_at))}</dd></div>
            </dl>${d.reason ? `<p class="mt-3 text-sm text-red-600">${esc(d.reason)}</p>` : ''}`);
        on('cv-back', () => reload(cards));
      } catch (e) { fail(e); }
    }));
  }

  // ------------------------------------------------------------------ Import en masse
  async function bulk() {
    const [imports, progressions] = await Promise.all([get('/api/bulk/imports'), get('/api/bulk/progressions')]);
    view().innerHTML = head('Import et passage de classe', 'Import en masse, redoublement et diplomation',
      btn('bk-import', 'Importer des élèves', 'bg-slate-200 text-slate-700') + btn('bk-prog', 'Passage de classe'))
      + card('Lots d’import', table([['created_at', 'Date', (r) => dt(r.created_at)], ['total_rows', 'Lignes'], ['created_rows', 'Créés'], ['failed_rows', 'Échecs'], ['status', 'Statut']], imports.data, 'Aucun import.'))
      + card('Passages et redoublements', table([['school_year', 'Année'], ['kind', 'Type'], ['from_class', 'De'], ['to_class', 'Vers', (r) => esc(r.to_class || '—')], ['students_count', 'Élèves'], ['created_at', 'Date', (r) => dt(r.created_at)]], progressions.data, 'Aucun passage.'));

    on('bk-import', () => {
      view().innerHTML = head('Importer des élèves', 'Import en masse')
        + card('Données CSV', `<p class="text-sm text-slate-600 mb-3">Une ligne par élève, séparateur virgule ou point-virgule. Colonnes : <code>matricule, nom, prenom, classe, naissance, sexe</code>.</p>
          <textarea id="bi-csv" rows="8" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono" placeholder="matricule,nom,prenom,classe&#10;ELV100,DIALLO,Aminata,6A"></textarea>
          <div class="mt-4 flex gap-2">${btn('bi-save', 'Lancer l’import')}${btn('bi-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('bi-back', () => reload(bulk));
      on('bi-save', act(() => api('POST', '/api/bulk/students/import', { csv: val('bi-csv') }),
        (r) => `${r.data.created} élève(s) créé(s), ${r.data.failed} échec(s).`, bulk));
    });
    on('bk-prog', async () => {
      const classes = rows(await get('/api/classes?limit=200').catch(() => ({ data: [] })));
      view().innerHTML = head('Passage de classe', 'Import en masse')
        + card('Passage', `<div class="grid sm:grid-cols-2 gap-3">
            ${select('bp-from', 'Classe d’origine', classes.map((c) => [c.id, classLabel(c)]))}
            ${select('bp-to', 'Classe de destination (facultatif)', [['', '—']].concat(classes.map((c) => [c.id, classLabel(c)])))}
            ${select('bp-kind', 'Type', [['passage', 'Passage'], ['redoublement', 'Redoublement'], ['diplome', 'Diplomation']])}
            ${input('bp-year', 'Année scolaire', 'text', 'placeholder="2026-2027"')}
          </div><div class="mt-4 flex gap-2">${btn('bp-save', 'Appliquer')}${btn('bp-back', 'Retour', 'bg-slate-200 text-slate-700')}</div>`);
      on('bp-back', () => reload(bulk));
      on('bp-save', act(() => api('POST', '/api/bulk/progression', {
        from_class_id: val('bp-from'), to_class_id: val('bp-to') || null, kind: val('bp-kind'), school_year: val('bp-year')
      }), 'Passage appliqué.', bulk));
    });
  }

  // ------------------------------------------------------------------ Vitrine publique
  async function publicSite() {
    const [site, pre] = await Promise.all([get('/api/public-site'), get('/api/public-site/pre-registrations')]);
    const s = site.data || {};
    view().innerHTML = head('Vitrine et préinscription', 'Site public de l’établissement')
      + card('Paramètres de la vitrine', `<div class="grid sm:grid-cols-2 gap-3">
          ${input('ps-slug', 'Adresse (slug)', 'text', `value="${esc(s.slug || '')}"`)}
          ${input('ps-headline', 'Accroche', 'text', `value="${esc(s.headline || '')}"`)}
          ${input('ps-phone', 'Téléphone', 'text', `value="${esc(s.phone || '')}"`)}
          ${input('ps-email', 'E-mail', 'email', `value="${esc(s.email || '')}"`)}
          ${input('ps-address', 'Adresse', 'text', `value="${esc(s.address || '')}"`)}
          ${input('ps-theme', 'Couleur du thème', 'text', `value="${esc(s.theme_color || '')}"`)}
          </div><div class="mt-3">${input('ps-about', 'Présentation', 'text', `value="${esc(s.about || '')}"`)}</div>
          <label class="flex items-center gap-2 mt-3 text-sm"><input id="ps-published" type="checkbox" ${s.published ? 'checked' : ''}> Publier la vitrine</label>
          <div class="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
            <i class="fa-solid fa-lock mr-1"></i>La photo du site${s.logo_url ? ` (actuelle : <span class="break-all">${esc(s.logo_url)}</span>)` : ' (aucune)'} est gérée par le super administrateur : un administrateur d’établissement ne peut pas la modifier.
          </div>
          <div class="mt-4">${btn('ps-save', 'Enregistrer')}</div>`)
      + card('Préinscriptions', table([['reference', 'Référence'], ['child_first_name', 'Enfant', (r) => esc(`${r.child_first_name} ${r.child_last_name}`)], ['guardian_name', 'Responsable'], ['guardian_phone', 'Téléphone'], ['status', 'Statut'], ['created_at', 'Reçue', (r) => dt(r.created_at)],
        ['id', 'Décision', (r) => `<button type="button" data-ps-acc="${esc(r.id)}" class="text-emerald-700 hover:underline mr-3">Accepter</button><button type="button" data-ps-ref="${esc(r.id)}" class="text-red-600 hover:underline">Refuser</button>`]], pre.data, 'Aucune préinscription.'));
    on('ps-save', act(() => api('PUT', '/api/public-site', {
      slug: val('ps-slug'), headline: val('ps-headline') || null, phone: val('ps-phone') || null,
      email: val('ps-email') || null, address: val('ps-address') || null, theme_color: val('ps-theme') || null,
      about: val('ps-about') || null, published: checked('ps-published')
    }), 'Vitrine enregistrée.', publicSite));
    view().querySelectorAll('[data-ps-acc]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/public-site/pre-registrations/${encodeURIComponent(b.dataset.psAcc)}/decide`, { status: 'acceptee' }), 'Préinscription acceptée.', publicSite)));
    view().querySelectorAll('[data-ps-ref]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/public-site/pre-registrations/${encodeURIComponent(b.dataset.psRef)}/decide`, { status: 'refusee' }), 'Préinscription refusée.', publicSite)));
  }

  // ------------------------------------------------------------------ Assistant de configuration
  async function setup() {
    const r = await get('/api/setup');
    const d = r.data;
    view().innerHTML = head('Assistant de configuration', `${d.completed} / ${d.total} étapes — ${d.percent} %`,
      btn('su-reset', 'Réinitialiser', 'bg-slate-200 text-slate-700'))
      + card('Progression', `<div class="w-full bg-slate-100 rounded-full h-3 mb-4"><div class="bg-brand h-3 rounded-full" style="width:${d.percent}%"></div></div>
        <ol class="space-y-2">${d.steps.map((s) => `<li class="flex items-center gap-3 text-sm">
          <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${s.satisfied || s.marked ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${s.satisfied || s.marked ? '✓' : s.n}</span>
          <span class="flex-1 ${s.satisfied || s.marked ? 'text-slate-700' : 'text-slate-500'}">${esc(s.title)}</span>
          ${s.satisfied || s.marked ? '' : `<button type="button" data-su-step="${s.n}" class="text-blue-600 hover:underline">Marquer fait</button>`}</li>`).join('')}</ol>`);
    on('su-reset', act(() => api('POST', '/api/setup/reset'), 'Progression réinitialisée.', setup));
    view().querySelectorAll('[data-su-step]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', '/api/setup/step', { step: Number(b.dataset.suStep) }), 'Étape enregistrée.', setup)));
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
      + card('Alertes', table([['severity', 'Gravité'], ['title', 'Alerte'], ['detail', 'Détail'], ['status', 'Statut'], ['created_at', 'Date', (r) => dt(r.created_at)],
        ['id', 'Action', (r) => (r.status === 'nouveau' ? `<button type="button" data-in-ack="${esc(r.id)}" class="text-emerald-700 hover:underline">Marquer vu</button>` : '—')]], alerts.data, 'Aucune alerte.'))
      + card('Comparaison des classes', table([['class_name', 'Classe'], ['students', 'Élèves'], ['average', 'Moyenne', (r) => (Math.round(r.average * 100) / 100)], ['absence_rate', 'Absentéisme', (r) => `${Math.round(r.absence_rate)} %`]], comp.data.classes, 'Aucune classe.'))
      + card('Performance des enseignants', table([['teacher_name', 'Enseignant'], ['weekly_slots', 'Créneaux'], ['grades_entered', 'Notes saisies'], ['class_average', 'Moyenne', (r) => Math.round(r.class_average * 100) / 100], ['courses', 'Cours LMS']], teachers.data, 'Aucun enseignant.'))
      + card('Ressources humaines', `<div class="grid sm:grid-cols-4 gap-3 text-sm">
        <div><p class="text-slate-500">Personnel actif</p><p class="text-lg font-bold">${num(h.active_staff)}</p></div>
        <div><p class="text-slate-500">Congés en attente</p><p class="text-lg font-bold">${num(h.pending_leaves)}</p></div>
        <div><p class="text-slate-500">Postes ouverts</p><p class="text-lg font-bold">${num(h.open_positions)}</p></div>
        <div><p class="text-slate-500">Paie du mois</p><p class="text-lg font-bold">${num(h.payroll_month)} F</p></div></div>`)
      + card('Assistant', `<div class="flex gap-2"><input id="ai-q" class="flex-1 rounded-lg border border-slate-200 px-3 py-2" placeholder="Posez une question sur l’établissement…">${btn('ai-ask', 'Demander')}</div><div id="ai-a" class="mt-3 text-sm text-slate-700"></div>`);
    on('int-scan', act(() => api('POST', '/api/intelligence/alerts/scan'), (r) => `${r.data.created} nouvelle(s) alerte(s).`, intelligence));
    view().querySelectorAll('[data-in-ack]').forEach((b) => b.addEventListener('click', act(
      () => api('POST', `/api/intelligence/alerts/${encodeURIComponent(b.dataset.inAck)}/ack`, { status: 'vu' }), 'Alerte marquée vue.', intelligence)));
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
      + card('Double authentification (MFA)', `<p class="text-sm text-slate-600 mb-3">Protégez votre compte par un code à 6 chiffres généré par une application d’authentification.</p>
        <div class="flex flex-wrap gap-2">${btn('mfa-setup', 'Configurer le MFA')}</div><div id="mfa-box" class="mt-3 text-sm"></div>`)
      + card('Sessions actives', table([['ip', 'Adresse IP'], ['user_agent', 'Navigateur'], ['created_at', 'Ouverte', (r) => dt(r.created_at)], ['expires_at', 'Expire', (r) => dt(r.expires_at)],
        ['id', 'Action', (r) => `<button type="button" data-se-rev="${esc(r.id)}" class="text-red-600 hover:underline">Révoquer</button>`]], sessions.data, 'Aucune session enregistrée.'))
      + card('Sauvegardes', table([['started_at', 'Date', (r) => dt(r.started_at)], ['status', 'Statut'], ['size_bytes', 'Taille', (r) => (r.size_bytes ? `${Math.round(r.size_bytes / 1024)} Ko` : '—')], ['sha256', 'Empreinte', (r) => esc((r.sha256 || '').slice(0, 12) + '…')],
        ['id', 'Action', (r) => `<button type="button" data-se-ver="${esc(r.id)}" class="text-blue-600 hover:underline">Vérifier</button>`]], backups.data, 'Aucune sauvegarde.'));
    on('sec-backup', act(() => api('POST', '/api/security/backups'), 'Sauvegarde effectuée.', security));
    view().querySelectorAll('[data-se-rev]').forEach((b) => b.addEventListener('click', act(
      () => api('DELETE', `/api/security/sessions/${encodeURIComponent(b.dataset.seRev)}`), 'Session révoquée.', security)));
    view().querySelectorAll('[data-se-ver]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const r = await get(`/api/security/backups/${encodeURIComponent(b.dataset.seVer)}/verify`);
        ok(r.data && r.data.valid === false ? 'Empreinte invalide.' : 'Sauvegarde intègre.');
      } catch (e) { fail(e); }
    }));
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
        ok('Préférences enregistrées.');
        reload(preferences);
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
