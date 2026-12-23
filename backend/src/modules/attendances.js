// Module Présences : une seule présence par élève, date et classe (index unique de la migration 013).
// Depuis la migration 037 :
//  - `POST /api/attendances/sync` reçoit un LOT de saisies faites hors connexion (idempotent grâce à client_id) ;
//  - une saisie est refusée en conflit si la ligne du serveur a changé après l'heure d'observation du poste ;
//  - chaque lot est journalisé dans attendance_sync_batches.

const express = require('express');
const { makeResource } = require('../utils/resource');
const db = require('../utils/db');
const { validate, isUuid } = require('../utils/validate');
const { wrap, invalid, HttpError } = require('../utils/http');
const { requireWrite } = require('../utils/permissions');
const { audit } = require('../utils/audit');
const { loadClassScope, classClause } = require('../utils/scopes');

const STATUSES = ['present', 'absent', 'late', 'justified'];
const MAX_BATCH = 500;

const resource = makeResource({
  entity: 'attendance',
  table: 'attendances',
  from: `attendances a JOIN students s ON s.id = a.student_id AND s.tenant_id = a.tenant_id`,
  tenantCol: 'a.tenant_id',
  select: `a.id, a.student_id, s.first_name || ' ' || s.last_name AS student_name, a.class_id, a.date, a.status, a.notes, a.source`,
  orderBy: 'a.date DESC, s.last_name',
  filters: {
    student_id: { type: 'uuid', column: 'a.student_id' },
    class_id: { type: 'uuid', column: 'a.class_id' },
    date: { type: 'date', column: 'a.date' },
    status: { type: 'enum', values: STATUSES, column: 'a.status' }
  },
  fields: {
    student_id: { type: 'uuid', required: true },
    class_id: { type: 'uuid', nullable: true },
    date: { type: 'date', required: true },
    status: { type: 'enum', values: STATUSES, required: true },
    notes: { type: 'text', max: 500, nullable: true }
  },
  module: 'attendances',
  scope: (req, ph) => classClause(req.classScope, 'COALESCE(a.class_id, s.class_id)', ph),
  guard: async (req, values) => {
    if (req.classScope !== null && req.classScope !== undefined) {
      const student = await db.query('SELECT class_id FROM students WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL', [values.student_id, req.tenantId]);
      if (!student.rows.length || !req.classScope.includes(student.rows[0].class_id)) {
        throw new HttpError(403, 'Cet élève est hors de votre périmètre.');
      }
      if (values.class_id && !req.classScope.includes(values.class_id)) {
        throw new HttpError(403, 'Cette classe est hors de votre périmètre.');
      }
    }
  },
  afterCreate: (req, row) => (row.status === 'absent' ? require('../utils/notify').notifyAbsence(req.tenantId, row.student_id, row.date) : null)
});

const router = express.Router();
router.use(loadClassScope('attendances'));
router.use(resource);

const SYNC_ENTRY = {
  client_id: { type: 'uuid', required: true },
  student_id: { type: 'uuid', required: true },
  class_id: { type: 'uuid', nullable: true },
  date: { type: 'date', required: true },
  status: { type: 'enum', values: STATUSES, required: true },
  notes: { type: 'text', max: 500, nullable: true },
  observed_at: { type: 'string', max: 40, required: true } // horodatage de la saisie sur l'appareil
};

// POST /api/attendances/sync — corps : { device_id?, entries: [ { client_id, student_id, date, status, observed_at, ... } ] }
//
// Pour chaque entrée, la réponse indique :
//   applied  : la saisie a été créée ou rejouée à l'identique (idempotent) ;
//   conflict : le serveur avait une version plus récente (elle n'est PAS écrasée, `server` la contient) ;
//   rejected : entrée invalide ou élève hors de l'établissement (`reason`).
// Le statut HTTP reste 200 même en présence de conflits : le lot a bien été traité.
router.post('/sync', requireWrite('attendances'), wrap(async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const entries = Array.isArray(body.entries) ? body.entries : null;
  if (!entries) throw new HttpError(400, 'Données invalides', { errors: [{ field: 'entries', message: 'Liste « entries » obligatoire' }] });
  if (entries.length > MAX_BATCH) {
    throw new HttpError(400, 'Données invalides', { errors: [{ field: 'entries', message: `${MAX_BATCH} saisies maximum par lot` }] });
  }
  const deviceId = isUuid(body.device_id) ? body.device_id : null;

  // Les élèves admis sont résolus une seule fois pour tout le lot.
  const studentIds = [...new Set(entries.map((e) => e && e.student_id).filter((v) => isUuid(v)))];
  const allowed = new Set();
  if (studentIds.length) {
    const q = req.classScope !== null && req.classScope !== undefined
      ? await db.query('SELECT id FROM students WHERE tenant_id = $1 AND deleted_at IS NULL AND id = ANY($2::uuid[]) AND class_id = ANY($3::uuid[])', [req.tenantId, studentIds, req.classScope])
      : await db.query('SELECT id FROM students WHERE tenant_id = $1 AND deleted_at IS NULL AND id = ANY($2::uuid[])', [req.tenantId, studentIds]);
    q.rows.forEach((r) => allowed.add(r.id));
  }

  const results = [];
  let applied = 0; let conflict = 0; let rejected = 0;
  const absentees = [];

  for (const raw of entries) {
    const { values, errors } = validate(raw, SYNC_ENTRY);
    if (errors.length) {
      rejected += 1;
      results.push({ key: raw && raw.client_id, outcome: 'rejected', errors });
      continue;
    }
    const observed = new Date(values.observed_at);
    if (Number.isNaN(observed.getTime())) {
      rejected += 1;
      results.push({ key: values.client_id, outcome: 'rejected', errors: [{ field: 'observed_at', message: 'Horodatage invalide' }] });
      continue;
    }
    if (req.classScope !== null && req.classScope !== undefined && values.class_id && !req.classScope.includes(values.class_id)) {
      rejected += 1;
      results.push({ key: values.client_id, outcome: 'rejected', errors: [{ field: 'class_id', message: 'Classe hors de votre périmètre' }] });
      continue;
    }
    if (!allowed.has(values.student_id)) {
      rejected += 1;
      results.push({ key: values.client_id, outcome: 'rejected', errors: [{ field: 'student_id', message: 'Élève introuvable dans cet établissement' }] });
      continue;
    }

    // 1. Rejeu de la même saisie (le client n'a pas reçu la réponse) : succès, rien n'est réécrit.
    const replay = await db.query(
      'SELECT id, status, notes, date, class_id, updated_at FROM attendances WHERE tenant_id = $1 AND client_id = $2',
      [req.tenantId, values.client_id]
    );
    if (replay.rows.length) {
      applied += 1;
      results.push({ key: values.client_id, outcome: 'applied', id: replay.rows[0].id, replayed: true });
      continue;
    }

    // 2. Une ligne existe déjà pour (élève, date, classe) : arbitrage par l'heure d'observation.
    const existing = await db.query(
      `SELECT id, status, notes, source, updated_at FROM attendances
        WHERE tenant_id = $1 AND student_id = $2 AND date = $3
          AND COALESCE(class_id, '00000000-0000-0000-0000-000000000000'::uuid) = COALESCE($4::uuid, '00000000-0000-0000-0000-000000000000'::uuid)`,
      [req.tenantId, values.student_id, values.date, values.class_id || null]
    );

    if (existing.rows.length) {
      const cur = existing.rows[0];
      // La saisie hors ligne n'écrase jamais une modification serveur postérieure à l'observation.
      if (new Date(cur.updated_at).getTime() > observed.getTime()) {
        conflict += 1;
        results.push({
          key: values.client_id, outcome: 'conflict',
          server: { id: cur.id, status: cur.status, notes: cur.notes, updated_at: cur.updated_at, source: cur.source }
        });
        continue;
      }
      // Sinon la saisie de l'appareil est plus récente : elle remplace la valeur, sans barrer la ligne.
      await db.query(
        `UPDATE attendances SET status = $2, notes = $3, client_id = $4, source = 'hors_ligne', updated_at = now()
          WHERE id = $1 AND tenant_id = $5`,
        [cur.id, values.status, values.notes || null, values.client_id, req.tenantId]
      );
      applied += 1;
      if (values.status === 'absent') absentees.push(values);
      results.push({ key: values.client_id, outcome: 'applied', id: cur.id, replaced: true });
      continue;
    }

    // 3. Insertion simple.
    const ins = await db.query(
      `INSERT INTO attendances (tenant_id, student_id, class_id, date, status, notes, client_id, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'hors_ligne') RETURNING id`,
      [req.tenantId, values.student_id, values.class_id || null, values.date, values.status, values.notes || null, values.client_id]
    );
    applied += 1;
    if (values.status === 'absent') absentees.push(values);
    results.push({ key: values.client_id, outcome: 'applied', id: ins.rows[0].id });
  }

  await db.query(
    `INSERT INTO attendance_sync_batches (tenant_id, user_id, device_id, entries_total, entries_applied, entries_conflict, entries_rejected)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [req.tenantId, req.user.id, deviceId, entries.length, applied, conflict, rejected]
  );
  await audit(req, {
    action: 'attendance.sync', entity: 'attendance',
    details: { total: entries.length, applied, conflict, rejected, device_id: deviceId }
  });

  // Les absences saisies hors ligne déclenchent le même avis aux parents qu'une saisie en ligne.
  for (const a of absentees) {
    Promise.resolve().then(() => require('../utils/notify').notifyAbsence(req.tenantId, a.student_id, a.date)).catch(() => {});
  }

  res.json({ data: { device_id: deviceId, total: entries.length, applied, conflict, rejected, results } });
}));

// PATCH /api/attendances/:id — correction d'une présence déjà saisie (statut, motif).
// `updated_at` avance : c'est cette heure qui arbitre un conflit de synchronisation.
router.patch('/:id', requireWrite('attendances'), wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(400, 'Identifiant invalide.');
  const { values, errors } = validate(req.body, {
    status: { type: 'enum', values: STATUSES },
    notes: { type: 'text', max: 500, nullable: true },
    class_id: { type: 'uuid', nullable: true }
  }, { partial: true });
  if (errors.length) return invalid(res, errors);
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, 'Aucun champ à modifier.');
  if (req.classScope !== null && req.classScope !== undefined && values.class_id && !req.classScope.includes(values.class_id)) {
    throw new HttpError(403, 'Cette classe est hors de votre périmètre.');
  }
  const params = [req.params.id, req.tenantId, ...cols.map((c) => values[c])];
  let scopeSql = '';
  if (req.classScope !== null && req.classScope !== undefined) {
    params.push(req.classScope);
    scopeSql = ` AND EXISTS (SELECT 1 FROM students s WHERE s.id = attendances.student_id AND s.tenant_id = attendances.tenant_id AND COALESCE(attendances.class_id, s.class_id) = ANY($${params.length}::uuid[]))`;
  }
  const r = await db.query(
    `UPDATE attendances SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}, updated_at = now()
      WHERE id = $1 AND tenant_id = $2${scopeSql}
      RETURNING id, student_id, class_id, date, status, notes, source, updated_at`,
    params
  );
  if (!r.rows.length) throw new HttpError(404, 'Présence introuvable.');
  await audit(req, { action: 'attendance.update', entity: 'attendance', entityId: req.params.id, details: { fields: cols } });
  res.json({ data: r.rows[0] });
}));

// État de synchronisation de l'appareil : dernier lot reçu, pour l'écran « Synchronisation ».
router.get('/sync/status', wrap(async (req, res) => {
  const r = await db.query(
    `SELECT b.id, b.received_at, b.entries_total, b.entries_applied, b.entries_conflict, b.entries_rejected, u.full_name AS user_name
       FROM attendance_sync_batches b LEFT JOIN users u ON u.id = b.user_id AND u.tenant_id = b.tenant_id
      WHERE b.tenant_id = $1 AND ($2::uuid IS NULL OR b.user_id = $2) ORDER BY b.received_at DESC LIMIT 10`,
    [req.tenantId, req.user.role === 'teacher' ? req.user.id : null]
  );
  res.json({ data: r.rows });
}));

module.exports = router;
