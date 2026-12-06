// Saisie des présences hors connexion (ordonnance §8.5).
//
// Principe : l'appel d'une classe se fait entièrement sur l'appareil ; chaque saisie est rangée dans une
// file d'attente locale, puis envoyée à `POST /api/attendances/sync` dès que le réseau revient.
//
// Ce qui est stocké sur l'appareil, et ce qui ne l'est PAS :
//   - la file d'attente ne contient QUE des identifiants techniques (élève, classe, date, statut, heure
//     d'observation) — aucun nom, aucun jeton, aucune donnée de santé. Un appareil perdu ne révèle rien
//     d'exploitable sans le serveur ;
//   - la liste des élèves d'une classe n'est gardée qu'en mémoire, le temps de l'écran ;
//   - la file est effacée à la déconnexion (voir purgeOfflineQueue).
//
// Résolution des conflits : le serveur compare l'heure d'observation envoyée avec la dernière modification
// connue de la ligne. Si le serveur est plus récent, la saisie n'est PAS appliquée et revient marquée
// « conflit » : elle s'affiche à l'utilisateur, qui tranche. Rien n'est écrasé en silence.

const ATT_QUEUE_KEY = 'smp.attendance.queue.v1';
const ATT_DEVICE_KEY = 'smp.device.id.v1';

// Identifiant d'appareil : sert au serveur à regrouper les lots d'un même poste dans le journal de synchro.
function deviceId() {
  let id = localStorage.getItem(ATT_DEVICE_KEY);
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    localStorage.setItem(ATT_DEVICE_KEY, id);
  }
  return id;
}

function readQueue() {
  try { const v = JSON.parse(localStorage.getItem(ATT_QUEUE_KEY) || '[]'); return Array.isArray(v) ? v : []; }
  catch (e) { return []; }
}

function writeQueue(list) {
  try { localStorage.setItem(ATT_QUEUE_KEY, JSON.stringify(list)); } catch (e) { /* quota plein */ }
  paintQueueBadge();
}

function queueCount() { return readQueue().length; }

// Ajoute (ou remplace) la saisie d'un élève pour un jour donné : une seule ligne par (élève, classe, date).
function queueEntry(entry) {
  const list = readQueue().filter((e) => !(e.student_id === entry.student_id && e.class_id === entry.class_id && e.date === entry.date));
  list.push(entry);
  writeQueue(list);
}

function purgeOfflineQueue() {
  try { localStorage.removeItem(ATT_QUEUE_KEY); } catch (e) { /* rien à faire */ }
  paintQueueBadge();
}

// Pastille permanente dans la barre supérieure : nombre de saisies en attente.
function paintQueueBadge() {
  const n = queueCount();
  document.querySelectorAll('[data-att-queue]').forEach((el) => {
    el.textContent = n > 0 ? String(n) : '';
    el.classList.toggle('hidden', n === 0);
  });
  document.querySelectorAll('[data-att-sync]').forEach((btn) => { btn.disabled = n === 0; });
}

// Envoi d'un lot. Renvoie { applied, conflict, rejected, conflicts: [...] }.
async function pushQueue() {
  const entries = readQueue();
  if (!entries.length) return { applied: 0, conflict: 0, rejected: 0, conflicts: [] };
  if (!navigator.onLine) throw new Error('Hors connexion : les saisies restent sur l’appareil.');
  const payload = await api('POST', '/api/attendances/sync', { device_id: deviceId(), entries });
  const d = payload.data;
  // Les saisies appliquées quittent la file ; celles en conflit y restent, pour que l'utilisateur tranche.
  const resolved = new Set(d.results.filter((r) => r.outcome === 'applied' || r.outcome === 'rejected').map((r) => r.key));
  writeQueue(readQueue().filter((e) => !resolved.has(e.client_id)));
  return { ...d, conflicts: d.results.filter((r) => r.outcome === 'conflict') };
}

// Écran « Appel de la classe » : liste des élèves, un bouton par statut, envoi immédiat ou mise en file.
async function openAttendanceRoll() {
  moduleView.innerHTML = '<p class="p-6 text-slate-500">Chargement…</p>';
  const classes = rows(await get('/api/classes?limit=200'));
  if (!classes.length) { moduleView.innerHTML = '<p class="p-6 text-slate-500">Aucune classe enregistrée : créez d’abord une classe.</p>'; return; }

  let classId = classes[0].id;
  let date = isoDate(new Date());
  let students = [];
  const marks = {}; // student_id → statut choisi, avant envoi

  moduleView.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-3"><div><p class="text-sm text-slate-500">Présences</p><h2 class="text-2xl font-bold text-slate-900">Appel de la classe</h2></div>
    <div class="flex flex-wrap gap-2 items-end"><label class="text-xs font-semibold text-slate-600">Classe<select id="roll-class" class="${INPUT_CLS}">${classes.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}</select></label>
    <label class="text-xs font-semibold text-slate-600">Date<input id="roll-date" type="date" value="${date}" class="${INPUT_CLS}"></label></div></div>
    <div id="roll-banner" class="hidden rounded-xl border px-4 py-3 text-sm"></div>
    <section class="bg-white rounded-2xl border border-slate-200 p-5"><div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <h3 class="font-bold">Élèves <span id="roll-count" class="text-sm font-normal text-slate-500"></span></h3>
      <div class="flex flex-wrap gap-2"><button id="roll-all" type="button" class="px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50">Tous présents</button>
      <button id="roll-send" type="button" class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">Enregistrer l’appel</button></div></div>
      <div id="roll-list" class="divide-y divide-slate-100"></div></section>`;

  const paintBanner = () => {
    const n = queueCount();
    const el = $('roll-banner');
    const online = navigator.onLine;
    if (!n && online) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.className = `rounded-xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2 ${online ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-slate-100 border-slate-300 text-slate-700'}`;
    el.innerHTML = `<span>${online
      ? `${n} saisie(s) en attente d’envoi.`
      : `Hors connexion : ${n} saisie(s) enregistrée(s) sur cet appareil. Elles partiront au retour du réseau.`}</span>
      ${online && n ? '<button type="button" id="roll-sync" class="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-sm font-semibold">Synchroniser</button>' : ''}`;
    const b = $('roll-sync');
    if (b) b.addEventListener('click', () => syncNow());
  };

  const paintStudents = () => {
    $('roll-count').textContent = students.length ? `(${students.length})` : '';
    $('roll-list').innerHTML = students.length ? students.map((s) => {
      const cur = marks[s.id];
      return `<div class="flex flex-wrap items-center justify-between gap-2 py-2.5">
        <div class="min-w-0"><p class="font-medium text-slate-800 truncate">${escapeHtml(s.last_name)} ${escapeHtml(s.first_name)}</p><p class="text-xs text-slate-500">${escapeHtml(s.matricule || '')}</p></div>
        <div class="flex gap-1 shrink-0">${[['present', 'Présent', 'emerald'], ['absent', 'Absent', 'red'], ['late', 'Retard', 'amber'], ['justified', 'Justifié', 'blue']].map(([v, l, c]) =>
          `<button type="button" data-mark="${v}" data-student="${escapeHtml(s.id)}" class="px-2.5 py-1 rounded-lg text-xs font-semibold border ${cur === v ? `bg-${c}-600 border-${c}-600 text-white` : `border-slate-200 text-slate-600 hover:bg-slate-50`}">${l}</button>`).join('')}</div></div>`;
    }).join('') : '<p class="py-8 text-center text-slate-400">Aucun élève dans cette classe.</p>';

    $('roll-list').querySelectorAll('[data-mark]').forEach((b) => b.addEventListener('click', () => {
      marks[b.dataset.student] = b.dataset.mark;
      paintStudents();
    }));
  };

  const loadClass = async () => {
    try {
      students = rows(await get(`/api/students?class_id=${encodeURIComponent(classId)}&limit=200`));
      for (const k of Object.keys(marks)) delete marks[k];
      // On pré-remplit avec les présences déjà saisies pour ce jour, si le réseau le permet.
      if (navigator.onLine) {
        try {
          const done = rows(await get(`/api/attendances?class_id=${encodeURIComponent(classId)}&date=${date}&limit=200`));
          done.forEach((a) => { marks[a.student_id] = a.status; });
        } catch (e) { /* la saisie reste possible sans l'existant */ }
      }
      paintStudents();
    } catch (e) {
      $('roll-list').innerHTML = `<p class="py-6 text-red-600">${escapeHtml(e.message)}</p>`;
    }
  };

  const syncNow = async () => {
    try {
      const r = await pushQueue();
      paintBanner();
      if (r.conflicts.length) { await showConflicts(r.conflicts); }
      else if (r.applied) toast(`${r.applied} saisie(s) synchronisée(s).`);
    } catch (e) { toast(e.message, 'err'); }
  };

  // Résolution d'un conflit : l'utilisateur voit la valeur du serveur et choisit de garder la sienne ou non.
  async function showConflicts(conflicts) {
    const list = readQueue();
    const items = conflicts.map((c) => ({ c, entry: list.find((e) => e.client_id === c.key) })).filter((x) => x.entry);
    const p = openModal(`<h3 id="modal-title" class="font-bold text-lg text-slate-900">Conflits de synchronisation</h3>
      <p class="text-sm text-slate-600 mt-1">Ces saisies n’ont pas été appliquées : la fiche a été modifiée au bureau après votre saisie. À vous de trancher.</p>
      <div class="mt-3 space-y-3 max-h-80 overflow-y-auto">${items.map(({ c, entry }, i) => `<div class="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
        <p class="text-xs text-slate-500">${escapeHtml(displayDate(entry.date))}</p>
        <p class="text-sm mt-1">Sur l’appareil : <strong>${escapeHtml(label(entry.status))}</strong> — au serveur : <strong>${escapeHtml(label(c.server.status))}</strong></p>
        <div class="flex gap-2 mt-2"><button type="button" data-keep="${i}" class="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold">Garder ma saisie</button>
        <button type="button" data-drop="${i}" class="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold">Garder celle du serveur</button></div></div>`).join('')}</div>`);
    p.querySelectorAll('[data-keep]').forEach((b) => b.addEventListener('click', async () => {
      const { entry } = items[Number(b.dataset.keep)];
      // « Garder ma saisie » : on renvoie l'entrée avec une heure d'observation courante, ce qui la rend
      // légitimement plus récente que la modification serveur — c'est un choix explicite de l'utilisateur.
      const refreshed = { ...entry, observed_at: new Date().toISOString(), client_id: crypto.randomUUID() };
      const q = readQueue().filter((e) => e.client_id !== entry.client_id); q.push(refreshed); writeQueue(q);
      closeModal(null); await syncNow();
    }));
    p.querySelectorAll('[data-drop]').forEach((b) => b.addEventListener('click', async () => {
      const { entry } = items[Number(b.dataset.drop)];
      writeQueue(readQueue().filter((e) => e.client_id !== entry.client_id));
      closeModal(null); paintBanner(); toast('Saisie du serveur conservée.');
    }));
  }

  $('roll-class').addEventListener('change', (ev) => { classId = ev.target.value; loadClass(); });
  $('roll-date').addEventListener('change', (ev) => { date = ev.target.value; loadClass(); });
  $('roll-all').addEventListener('click', () => { students.forEach((s) => { if (!marks[s.id]) marks[s.id] = 'present'; }); paintStudents(); });
  $('roll-send').addEventListener('click', async () => {
    const chosen = students.filter((s) => marks[s.id]);
    if (!chosen.length) { toast('Choisissez au moins un statut.', 'err'); return; }
    const now = new Date().toISOString();
    chosen.forEach((s) => queueEntry({
      client_id: crypto.randomUUID(), student_id: s.id, class_id: classId, date,
      status: marks[s.id], notes: null, observed_at: now
    }));
    if (navigator.onLine) await syncNow();
    else { paintBanner(); toast(`${chosen.length} saisie(s) gardée(s) sur l’appareil.`); }
  });

  window.addEventListener('online', () => { paintBanner(); syncNow(); });
  window.addEventListener('offline', paintBanner);
  paintBanner();
  await loadClass();
}

// Écran « Synchronisation » : état de la file et derniers lots reçus par le serveur.
async function openSyncStatus() {
  moduleView.innerHTML = '<p class="p-6 text-slate-500">Chargement…</p>';
  let history = [];
  try { history = rows(await get('/api/attendances/sync/status')); } catch (e) { history = []; }
  const q = readQueue();
  moduleView.innerHTML = `<div><p class="text-sm text-slate-500">Présences</p><h2 class="text-2xl font-bold text-slate-900">Synchronisation</h2></div>
    <div class="grid lg:grid-cols-2 gap-4">
      <section class="bg-white rounded-2xl border border-slate-200 p-5"><h3 class="font-bold mb-1">Sur cet appareil</h3>
        <p class="text-sm text-slate-600">${q.length ? `${q.length} saisie(s) en attente.` : 'Aucune saisie en attente : tout est envoyé.'}</p>
        <p class="text-xs text-slate-500 mt-2">Réseau : <strong>${navigator.onLine ? 'connecté' : 'hors connexion'}</strong></p>
        <div class="mt-3 flex gap-2"><button type="button" id="sync-go" class="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold" ${q.length ? '' : 'disabled'}>Synchroniser maintenant</button>
        <button type="button" id="sync-clear" class="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700" ${q.length ? '' : 'disabled'}>Vider la file</button></div>
        <p id="sync-msg" class="text-sm mt-2 min-h-5" role="status"></p>
        ${q.length ? `<ul class="mt-2 text-xs text-slate-600 space-y-1 max-h-40 overflow-y-auto">${q.map((e) => `<li>${escapeHtml(displayDate(e.date))} — ${escapeHtml(label(e.status))}</li>`).join('')}</ul>` : ''}
      </section>
      <section class="bg-white rounded-2xl border border-slate-200 p-5"><h3 class="font-bold mb-3">Derniers lots reçus par le serveur</h3>
        ${history.length ? `<div class="space-y-2 text-sm">${history.map((h) => `<div class="border-b border-slate-100 pb-2 last:border-0">
          <p class="text-slate-700">${dateTime(h.received_at)} · ${escapeHtml(h.user_name || '—')}</p>
          <p class="text-xs text-slate-500">${h.entries_total} saisie(s) : ${h.entries_applied} appliquée(s), ${h.entries_conflict} conflit(s), ${h.entries_rejected} rejetée(s)</p></div>`).join('')}</div>`
          : '<p class="text-sm text-slate-400">Aucun lot reçu pour le moment.</p>'}
      </section></div>`;
  $('sync-go').addEventListener('click', async () => {
    try {
      const r = await pushQueue();
      $('sync-msg').className = 'text-sm mt-2 min-h-5 text-emerald-700';
      $('sync-msg').textContent = `${r.applied} appliquée(s), ${r.conflict} conflit(s), ${r.rejected} rejetée(s).`;
      toast('Synchronisation terminée.');
    } catch (e) { $('sync-msg').className = 'text-sm mt-2 min-h-5 text-red-600'; $('sync-msg').textContent = e.message; }
  });
  $('sync-clear').addEventListener('click', async () => {
    if (!(await confirmDialog('Vider la file d’attente ?', 'Les saisies non envoyées seront perdues.'))) return;
    writeQueue([]); toast('File vidée.'); openSyncStatus();
  });
  paintQueueBadge();
}
