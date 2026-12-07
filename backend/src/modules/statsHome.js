// Tableau de bord « maison » multi-profils (Refonte 2026-12).
//
//  GET /api/stats/home            : composition dépendant du rôle de l'utilisateur connecté
//  GET /api/stats/home?child_id=… : variante pour un parent (enfant vérifié en base)
//
// Règles de sécurité :
//   - toutes les requêtes sont filtrées par req.tenantId (jamais par un identifiant client) ;
//   - un parent n'accède qu'aux enfants rattachés à SA fiche responsable (jamais 403 révélateur :
//     un enfant d'un autre responsable répond 404, comme dans portal.js) ;
//   - un module dont la lecture est refusée par la matrice de permissions n'est jamais interrogé :
//     la clé correspondante est simplement absente de la réponse ;
//   - le superadmin ne voit aucune donnée privée d'établissement : uniquement les agrégats
//     de plateforme comptés dans platform.js.
//
// Ce fichier est ADDITIF : il n'altère ni /api/stats/dashboard ni aucune route existante.

const express = require('express');
const db = require('../utils/db');
const { wrap, HttpError } = require('../utils/http');
const { permissionsFor } = require('../utils/permissions');
const { requireRole } = require('../middleware/auth');
const { isUuid } = require('../utils/validate');

const router = express.Router();

// ---------- Aides de formatage des dates -----------------------------------
// L'API raisonne en jours (1 = lundi … 7 = dimanche), comme timetable_slots.
function isoDay(date) {
  const d = date.getDay(); // 0 = dimanche
  return d === 0 ? 7 : d;
}

function hhmm(t) {
  return String(t || '').slice(0, 5);
}

// ---------- Contexte d'accès ----------------------------------------------
async function childIdsForParent(userId, tenantId) {
  const r = await db.query(
    `SELECT sp.student_id FROM parent_accounts pa
       JOIN student_parents sp ON sp.tenant_id = pa.tenant_id AND sp.parent_id = pa.parent_id
       JOIN students s ON s.tenant_id = sp.tenant_id AND s.id = sp.student_id AND s.deleted_at IS NULL
      WHERE pa.user_id = $1 AND pa.tenant_id = $2`,
    [userId, tenantId]
  );
  return r.rows.map((x) => x.student_id);
}

// Fiche « teachers » rattachée au compte connecté : la seule jointure fiable est
// l'adresse e-mail (le jeton ne transporte pas l'e-mail, et users n'a pas de teacher_id).
async function teacherRowForUser(tenantId, userId) {
  const r = await db.query(
    `SELECT t.id, t.first_name, t.last_name, t.email
       FROM teachers t JOIN users u ON u.tenant_id = t.tenant_id AND lower(u.email) = lower(t.email)
      WHERE u.id = $1 AND t.tenant_id = $2 LIMIT 1`,
    [userId, tenantId]
  );
  return r.rows[0] || null;
}

// Classes d'un enseignant : class_teachers, complété par l'emploi du temps.
async function classesForTeacher(tenantId, teacherId) {
  if (!teacherId) return [];
  const r = await db.query(
    `SELECT DISTINCT c.id, c.name, c.level
       FROM classes c
      WHERE c.tenant_id = $1 AND (
        EXISTS (SELECT 1 FROM class_teachers ct WHERE ct.class_id = c.id AND ct.teacher_id = $2)
        OR EXISTS (SELECT 1 FROM timetable_slots ts
                    WHERE ts.tenant_id = c.tenant_id AND ts.class_id = c.id AND ts.teacher_id = $2)
      )
      ORDER BY c.name`,
    [tenantId, teacherId]
  );
  return r.rows;
}

// ---------- Blocs de tableau de bord ---------------------------------------

// Bloc « établissement » : effectifs, classes, présence, impayés.
async function tenantBlock(tenantId, perms) {
  const canPayments = perms.payments === 'read' || perms.payments === 'write';
  const [counts, att, money] = await Promise.all([
    db.query(
      `SELECT (SELECT count(*) FROM students WHERE tenant_id = $1 AND deleted_at IS NULL) AS students,
              (SELECT count(*) FROM teachers WHERE tenant_id = $1) AS teachers,
              (SELECT count(*) FROM classes  WHERE tenant_id = $1) AS classes,
              (SELECT count(*) FROM grades   WHERE tenant_id = $1 AND status <> 'annulee') AS grades`,
      [tenantId]
    ),
    db.query(
      `SELECT count(*) AS total,
              count(*) FILTER (WHERE status IN ('present', 'late')) AS present
         FROM attendances WHERE tenant_id = $1 AND date >= current_date - 29`,
      [tenantId]
    ),
    canPayments
      ? db.query(
          `SELECT COALESCE(SUM(p.amount), 0) AS collected,
                  (SELECT COALESCE(SUM(i.total), 0)
                     FROM student_invoices i
                    WHERE i.tenant_id = $1 AND i.status = 'emise'
                      AND COALESCE((SELECT SUM(a.amount) FROM payment_allocations a WHERE a.invoice_id = i.id), 0) < i.total) AS outstanding
             FROM payments p
            WHERE p.tenant_id = $1 AND p.status = 'paye'
              AND p.paid_at >= date_trunc('month', now())
              AND p.paid_at < date_trunc('month', now()) + interval '1 month'`,
          [tenantId]
        )
      : Promise.resolve({ rows: [{ collected: null, outstanding: null }] })
  ]);
  const c = counts.rows[0];
  const a = att.rows[0];
  const total = Number(a.total);
  return {
    students: Number(c.students),
    teachers: Number(c.teachers),
    classes: Number(c.classes),
    grades: Number(c.grades),
    attendance_rate: total > 0 ? Math.round((Number(a.present) / total) * 1000) / 10 : null,
    payments: canPayments
      ? { collected_month: Number(money.rows[0].collected), outstanding: Number(money.rows[0].outstanding) }
      : null
  };
}

// Bloc « échéances » : événements à venir + factures à échéance proche.
async function scheduleBlock(tenantId, perms, audience) {
  const canEvents = perms.events === 'read' || perms.events === 'write';
  const canPayments = perms.payments === 'read' || perms.payments === 'write';
  const [events, dues] = await Promise.all([
    canEvents
      ? db.query(
          `SELECT e.id, e.title, e.category, e.starts_at, e.all_day, e.location
             FROM school_events e
            WHERE e.tenant_id = $1 AND e.starts_at >= now()
              AND (e.audience = 'tous' OR e.audience = $2)
            ORDER BY e.starts_at LIMIT 6`,
          [tenantId, audience]
        )
      : Promise.resolve({ rows: [] }),
    canPayments
      ? db.query(
          `SELECT i.id, i.invoice_number, i.total::float8 AS total, i.due_on,
                  s.first_name || ' ' || s.last_name AS student_name
             FROM student_invoices i
             JOIN students s ON s.id = i.student_id AND s.tenant_id = i.tenant_id
            WHERE i.tenant_id = $1 AND i.status = 'emise'
              AND i.due_on IS NOT NULL AND i.due_on <= current_date + 30
            ORDER BY i.due_on LIMIT 6`,
          [tenantId]
        )
      : Promise.resolve({ rows: [] })
  ]);
  return { events: events.rows, dues: dues.rows };
}

// Prochains cours à partir de l'emploi du temps, pour une liste de classes.
// Le tri « enroule » la semaine : un vendredi, les cours du lundi suivant
// arrivent en tête, et un dimanche la grille ne paraît jamais vide.
async function nextLessons(tenantId, classIds, dayOfWeek, limit = 5) {
  if (!classIds.length) return [];
  const r = await db.query(
    `SELECT ts.id, ts.subject, ts.day_of_week, to_char(ts.start_time, 'HH24:MI') AS start_time,
            to_char(ts.end_time, 'HH24:MI') AS end_time, ts.room,
            c.name AS class_name, te.first_name || ' ' || te.last_name AS teacher_name
       FROM timetable_slots ts
       JOIN classes c ON c.id = ts.class_id AND c.tenant_id = ts.tenant_id
       LEFT JOIN teachers te ON te.id = ts.teacher_id AND te.tenant_id = ts.tenant_id
      WHERE ts.tenant_id = $1 AND ts.class_id = ANY($2::uuid[])
      ORDER BY ((ts.day_of_week - $3 + 7) % 7), ts.start_time
      LIMIT $4`,
    [tenantId, classIds, dayOfWeek, limit]
  );
  return r.rows;
}

// Devoirs / travaux à faire : leçons des cours LMS PUBLIÉS rattachés à une classe.
// Aucune table « devoirs » n'existe dans le schéma : la source réelle et unique est
// lms_lessons + lms_courses (status = 'publie'). On n'invente donc rien.
async function homeworkBlock(tenantId, classIds, limit = 5) {
  if (!classIds.length) return [];
  const r = await db.query(
    `SELECT l.id, l.title, l.position, l.resource_url, l.created_at,
            c.title AS course_title, c.id AS course_id, cl.name AS class_name
       FROM lms_lessons l
       JOIN lms_courses c ON c.id = l.course_id AND c.tenant_id = l.tenant_id
       LEFT JOIN classes cl ON cl.id = c.class_id AND cl.tenant_id = c.tenant_id
      WHERE l.tenant_id = $1 AND c.status = 'publie' AND c.class_id = ANY($2::uuid[])
      ORDER BY l.created_at DESC, l.position
      LIMIT $3`,
    [tenantId, classIds, limit]
  );
  return r.rows;
}

// Notes récentes d'un ensemble d'élèves (enseignant / parent).
async function recentGrades(tenantId, studentIds, limit = 5) {
  if (!studentIds.length) return [];
  const r = await db.query(
    `SELECT g.id, g.subject, g.evaluation_type, g.score::float8 AS score, g.coefficient::float8 AS coefficient,
            g.date, g.status, s.first_name || ' ' || s.last_name AS student_name
       FROM grades g JOIN students s ON s.id = g.student_id AND s.tenant_id = g.tenant_id
      WHERE g.tenant_id = $1 AND g.student_id = ANY($2::uuid[])
      ORDER BY g.date DESC NULLS LAST, g.created_at DESC LIMIT $3`,
    [tenantId, studentIds, limit]
  );
  return r.rows;
}

// ---------- Route unique ------------------------------------------------------
router.get('/home', wrap(async (req, res) => {
  const t = req.tenantId;
  const role = req.user.role;

  // Le superadmin n'a aucune donnée d'établissement : agrégats de plateforme seulement.
  if (role === 'superadmin') {
    const r = await db.query(
      `SELECT (SELECT count(*) FROM tenants) AS tenants,
              (SELECT count(*) FROM tenants WHERE status = 'active') AS active_tenants,
              (SELECT count(*) FROM users WHERE role = 'superadmin') AS platform_admins`
    );
    return res.json({
      data: {
        profile: 'superadmin',
        scope: 'platform',
        headline: 'Pilotage de la plateforme',
        tiles: [
          { key: 'tenants', label: 'Établissements', value: Number(r.rows[0].tenants), tone: 'blue', icon: 'fa-solid fa-school' },
          { key: 'active', label: 'Actifs', value: Number(r.rows[0].active_tenants), tone: 'green', icon: 'fa-solid fa-circle-check' },
          { key: 'admins', label: 'Super administrateurs', value: Number(r.rows[0].platform_admins), tone: 'violet', icon: 'fa-solid fa-user-shield' }
        ],
        sections: []
      }
    });
  }

  // Parent : vue par enfant, avec vérification en base de la propriété.
  if (role === 'parent') {
    const ids = await childIdsForParent(req.user.id, t);
    if (!ids.length) {
      return res.json({
        data: { profile: 'parent', headline: 'Bienvenue', children: [], tiles: [], sections: [], needs_child: true }
      });
    }
    let childId = req.query.child_id;
    if (childId) {
      if (!isUuid(childId) || !ids.includes(childId)) throw new HttpError(404, 'Enfant introuvable.');
    } else {
      childId = ids[0];
    }
    const kids = await db.query(
      `SELECT s.id, s.matricule, s.first_name, s.last_name, c.name AS class_name, c.id AS class_id,
              EXISTS (SELECT 1 FROM student_photos ph WHERE ph.tenant_id = s.tenant_id AND ph.student_id = s.id) AS has_photo
         FROM students s LEFT JOIN classes c ON c.id = s.class_id AND c.tenant_id = s.tenant_id
        WHERE s.tenant_id = $1 AND s.id = ANY($2::uuid[]) AND s.deleted_at IS NULL
        ORDER BY s.last_name, s.first_name`,
      [t, ids]
    );
    const klass = kids.rows.find((k) => k.id === childId) || kids.rows[0];
    const [att, grades, pay, lessons, homework] = await Promise.all([
      db.query(
        `SELECT count(*) AS total, count(*) FILTER (WHERE status IN ('present', 'late')) AS present,
                count(*) FILTER (WHERE status = 'absent') AS absent
           FROM attendances WHERE tenant_id = $1 AND student_id = $2 AND date >= current_date - 29`,
        [t, childId]
      ),
      recentGrades(t, [childId], 5),
      db.query(
        `SELECT COALESCE(SUM(i.total), 0)::float8 AS invoiced,
                COALESCE((SELECT SUM(a.amount) FROM payment_allocations a
                            JOIN payments p ON p.id = a.payment_id AND p.tenant_id = a.tenant_id
                           WHERE p.student_id = $2 AND a.tenant_id = $1), 0)::float8 AS paid
           FROM student_invoices i
          WHERE i.tenant_id = $1 AND i.student_id = $2 AND i.status = 'emise'`,
        [t, childId]
      ),
      klass.class_id ? nextLessons(t, [klass.class_id], isoDay(new Date()), 4) : Promise.resolve([]),
      klass.class_id ? homeworkBlock(t, [klass.class_id], 5) : Promise.resolve([])
    ]);
    const total = Number(att.rows[0].total);
    const inv = Number(pay.rows[0].invoiced);
    const paid = Number(pay.rows[0].paid);
    return res.json({
      data: {
        profile: 'parent',
        headline: `Espace de ${klass.first_name} ${klass.last_name}`,
        children: kids.rows,
        child_id: childId,
        tiles: [
          { key: 'attendance', label: 'Présence (30 j)', value: total ? `${Math.round((Number(att.rows[0].present) / total) * 1000) / 10} %` : '—', tone: 'green', icon: 'fa-solid fa-calendar-check' },
          { key: 'absences', label: 'Absences', value: Number(att.rows[0].absent), tone: 'orange', icon: 'fa-solid fa-user-clock' },
          { key: 'grades', label: 'Notes récentes', value: grades.length, tone: 'violet', icon: 'fa-solid fa-pen-ruler' },
          { key: 'balance', label: 'Solde dû', value: Math.max(0, Math.round((inv - paid) * 100) / 100), tone: 'blue', icon: 'fa-solid fa-wallet', money: true }
        ],
        sections: [
          { key: 'lessons', title: 'Prochains cours', items: lessons.map((l) => ({
            title: l.subject, meta: `${l.class_name} · ${hhmm(l.start_time)}–${hhmm(l.end_time)}`, extra: l.room || '', day: l.day_of_week
          })) },
          { key: 'homework', title: 'Devoirs et travaux', items: homework.map((h) => ({
            title: h.title, meta: `${h.course_title}${h.class_name ? ` · ${h.class_name}` : ''}`, date: h.created_at
          })) },
          { key: 'grades', title: 'Dernières notes', items: grades.map((g) => ({
            title: g.subject, meta: g.evaluation_type || 'Évaluation', value: g.score, date: g.date
          })) }
        ]
      }
    });
  }

  // Rôles d'établissement : matrice effective des permissions.
  const perms = await permissionsFor(t, req.user.role);
  const base = await tenantBlock(t, perms);
  const day = isoDay(new Date());

  let profile = 'admin';
  const extraSections = [];
  let myClasses = [];

  if (role === 'teacher') {
    profile = 'teacher';
    const me = await teacherRowForUser(t, req.user.id);
    myClasses = await classesForTeacher(t, me && me.id);
  } else if (role === 'accountant') {
    profile = 'accountant';
  } else if (role === 'gerant') {
    profile = 'gerant';
  } else if (role === 'staff') {
    profile = 'staff';
  } else if (role === 'user') {
    profile = 'user';
  }

  // Prochains cours : enseignant (ses classes) ou administrateur (toutes ses classes).
  let lessons = [];
  if (role === 'teacher') {
    lessons = await nextLessons(t, myClasses.map((c) => c.id), day, 5);
  }

  // Devoirs : leçons des cours LMS publiés des classes concernées.
  // Enseignant → ses classes ; administrateur/gérant → toutes les classes de l'établissement.
  let homework = [];
  if (perms.reports === 'read' || perms.reports === 'write' || role === 'teacher' || role === 'admin') {
    const hwClasses = role === 'teacher'
      ? myClasses.map((c) => c.id)
      : (await db.query('SELECT id FROM classes WHERE tenant_id = $1 ORDER BY name LIMIT 200', [t])).rows.map((c) => c.id);
    homework = await homeworkBlock(t, hwClasses, 5);
  }

  // Notes récentes : enseignant → ses élèves, sinon les dernières de l'établissement si autorisé.
  let grades = [];
  if (perms.grades === 'read' || perms.grades === 'write') {
    const ids = role === 'teacher'
      ? await db.query(
          `SELECT s.id FROM students s WHERE s.tenant_id = $1 AND s.deleted_at IS NULL
             AND (s.class_id = ANY($2::uuid[])) LIMIT 500`,
          [t, myClasses.map((c) => c.id)]
        )
      : await db.query(
          `SELECT s.id FROM students s WHERE s.tenant_id = $1 AND s.deleted_at IS NULL LIMIT 50`,
          [t]
        );
    grades = await recentGrades(t, ids.rows.map((r) => r.id), 5);
  }

  // Messages : compteur de conversations non lues (module « messages »).
  let unread = null;
  if (perms.messages === 'read' || perms.messages === 'write') {
    try {
      const r = await db.query(
        `SELECT count(*) AS n FROM conversation_participants p
           JOIN conversations c ON c.id = p.conversation_id AND c.tenant_id = $1
          WHERE p.tenant_id = $1 AND p.user_id = $2
            AND p.last_read_at < COALESCE((SELECT max(m.sent_at) FROM messages m WHERE m.conversation_id = c.id), now())`,
        [t, req.user.id]
      );
      unread = Number(r.rows[0].n);
    } catch (e) { unread = null; }
  }

  const sched = await scheduleBlock(t, perms, role === 'teacher' ? 'enseignants' : 'tous');

  // Tuiles calculées selon le profil.
  const tiles = [];
  if (profile === 'accountant') {
    tiles.push(
      { key: 'collected', label: 'Encaissé ce mois', value: base.payments ? base.payments.collected_month : 0, tone: 'green', icon: 'fa-solid fa-sack-dollar', money: true },
      { key: 'outstanding', label: 'Impayés', value: base.payments ? base.payments.outstanding : 0, tone: 'orange', icon: 'fa-solid fa-file-invoice-dollar', money: true },
      { key: 'students', label: 'Élèves', value: base.students, tone: 'blue', icon: 'fa-solid fa-user-group' },
      { key: 'dues', label: 'Échéances 30 j', value: sched.dues.length, tone: 'violet', icon: 'fa-solid fa-calendar-day' }
    );
  } else if (profile === 'teacher') {
    // Compteur restreint à SES classes (jamais l'établissement entier).
    let myGrades = 0;
    if (myClasses.length) {
      const g = await db.query(
        `SELECT count(*) AS n FROM grades g JOIN students s ON s.id = g.student_id AND s.tenant_id = g.tenant_id
          WHERE g.tenant_id = $1 AND s.class_id = ANY($2::uuid[]) AND g.status <> 'annulee'`,
        [t, myClasses.map((c) => c.id)]
      );
      myGrades = Number(g.rows[0].n);
    }
    tiles.push(
      { key: 'classes', label: 'Mes classes', value: myClasses.length, tone: 'blue', icon: 'fa-solid fa-chalkboard-user' },
      { key: 'grades', label: 'Notes saisies', value: myGrades, tone: 'orange', icon: 'fa-solid fa-pen-ruler' },
      { key: 'attendance', label: 'Présence (30 j)', value: base.attendance_rate === null ? '—' : `${String(base.attendance_rate).replace('.', ',')} %`, tone: 'green', icon: 'fa-solid fa-clipboard-check' },
      { key: 'unread', label: 'Messages non lus', value: unread === null ? '—' : unread, tone: 'violet', icon: 'fa-regular fa-comment-dots' }
    );
  } else {
    tiles.push(
      { key: 'students', label: 'Élèves inscrits', value: base.students, tone: 'blue', icon: 'fa-solid fa-user-group' },
      { key: 'teachers', label: 'Enseignants', value: base.teachers, tone: 'green', icon: 'fa-solid fa-chalkboard-user' },
      { key: 'classes', label: 'Classes', value: base.classes, tone: 'orange', icon: 'fa-solid fa-table-cells-large' },
      base.payments
        ? { key: 'collected', label: 'Recettes ce mois', value: base.payments.collected_month, tone: 'violet', icon: 'fa-solid fa-sack-dollar', money: true }
        : { key: 'grades', label: 'Notes saisies', value: base.grades, tone: 'violet', icon: 'fa-solid fa-pen-ruler' }
    );
  }

  if (profile !== 'accountant' && profile !== 'teacher' && perms.payments === 'read') {
    extraSections.push({ key: 'dues', title: 'Échéances à 30 jours', items: sched.dues.map((d) => ({
      title: `Facture ${d.invoice_number}`, meta: d.student_name, value: d.total, money: true, date: d.due_on
    })) });
  }
  if (sched.dues.length && (profile === 'accountant')) {
    extraSections.unshift({ key: 'dues', title: 'Échéances à 30 jours', items: sched.dues.map((d) => ({
      title: `Facture ${d.invoice_number}`, meta: d.student_name, value: d.total, money: true, date: d.due_on
    })) });
  }

  return res.json({
    data: {
      profile,
      role,
      headline: profile === 'teacher' ? 'Mon espace enseignant'
        : profile === 'accountant' ? 'Mon espace comptable'
        : profile === 'staff' ? 'Mon espace personnel'
        : role === 'gerant' ? 'Pilotage de l’établissement'
        : 'Pilotage de l’établissement',
      tiles,
      metrics: base,
      my_classes: myClasses,
      sections: [
        { key: 'lessons', title: 'Prochains cours', items: lessons },
        { key: 'homework', title: 'Devoirs et travaux', items: homework.map((h) => ({
          title: h.title, meta: `${h.course_title}${h.class_name ? ` · ${h.class_name}` : ''}`, date: h.created_at
        })) },
        { key: 'events', title: 'Prochains événements', items: sched.events },
        { key: 'grades', title: 'Dernières notes', items: grades.map((g) => ({
          title: g.subject, meta: `${g.student_name} · ${g.evaluation_type || 'Évaluation'}`, value: g.score, date: g.date, status: g.status
        })) },
        ...extraSections
      ].filter((s) => Array.isArray(s.items) && s.items.length),
      unread
    }
  });
}));

module.exports = router;
