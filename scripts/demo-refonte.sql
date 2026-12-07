-- Jeu de démonstration pour la recette de la refonte (Refonte 2026-12).
-- Ce script est IDEMPOTENT : il ne s'exécute que dans l'établissement DEMO
-- et n'écrase rien (ON CONFLICT DO NOTHING partout). Il ne fait partie
-- d'AUCUNE migration : il est appelé manuellement pour les captures et les tests.
\set ON_ERROR_STOP on

-- 1. Classes
INSERT INTO classes (id, tenant_id, name, level, school_year, max_students)
SELECT x.id::uuid, t.id, x.name, x.level, '2026-2027', x.max
  FROM tenants t
  CROSS JOIN (VALUES
    ('a0000000-0000-4000-8000-000000000001', '6ème A', 'Collège', 40),
    ('a0000000-0000-4000-8000-000000000002', '5ème B', 'Collège', 40),
    ('a0000000-0000-4000-8000-000000000003', 'Terminale C', 'Lycée', 35)
  ) AS x(id, name, level, max)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

-- 2. Enseignants
INSERT INTO teachers (id, tenant_id, matricule, first_name, last_name, email, specialties)
SELECT x.id::uuid, t.id, x.mat, x.fn, x.ln, x.mail, x.spec
  FROM tenants t
  CROSS JOIN (VALUES
    ('b0000000-0000-4000-8000-000000000001', 'ENS001', 'Awa', 'Traoré', 'awa.traore@demo.local', ARRAY['Mathématiques']),
    ('b0000000-0000-4000-8000-000000000002', 'ENS002', 'Moussa', 'Diarra', 'moussa.diarra@demo.local', ARRAY['Français']),
    ('b0000000-0000-4000-8000-000000000003', 'ENS003', 'Fatou', 'Keïta', 'fatou.keita@demo.local', ARRAY['Sciences'])
  ) AS x(id, mat, fn, ln, mail, spec)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

-- 3. Élèves
INSERT INTO students (id, tenant_id, matricule, first_name, last_name, date_of_birth, gender, status, class_id)
SELECT x.id::uuid, t.id, x.mat, x.fn, x.ln, x.dob::date, x.g, 'active', x.cls::uuid
  FROM tenants t
  CROSS JOIN (VALUES
    ('c0000000-0000-4000-8000-000000000001', 'ELV101', 'Mariam', 'Konaté', '2013-04-12', 'F', 'a0000000-0000-4000-8000-000000000001'),
    ('c0000000-0000-4000-8000-000000000002', 'ELV102', 'Ibrahim', 'Coulibaly', '2013-09-03', 'M', 'a0000000-0000-4000-8000-000000000001'),
    ('c0000000-0000-4000-8000-000000000003', 'ELV103', 'Aminata', 'Sissoko', '2012-01-25', 'F', 'a0000000-0000-4000-8000-000000000002'),
    ('c0000000-0000-4000-8000-000000000004', 'ELV104', 'Oumar', 'Diallo', '2012-11-17', 'M', 'a0000000-0000-4000-8000-000000000002'),
    ('c0000000-0000-4000-8000-000000000005', 'ELV105', 'Aïcha', 'Bamba', '2009-06-08', 'F', 'a0000000-0000-4000-8000-000000000003')
  ) AS x(id, mat, fn, ln, dob, g, cls)
 WHERE t.code = 'DEMO'
ON CONFLICT (tenant_id, matricule) DO NOTHING;

-- 4. Affectation enseignants → classes
INSERT INTO class_teachers (tenant_id, class_id, teacher_id, subject, is_main)
SELECT t.id, x.c::uuid, x.e::uuid, x.s, x.main
  FROM tenants t
  CROSS JOIN (VALUES
    ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Mathématiques', true),
    ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'Français', false),
    ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Mathématiques', true),
    ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', 'Sciences', false)
  ) AS x(c, e, s, main)
 WHERE t.code = 'DEMO'
ON CONFLICT DO NOTHING;

-- 5. Emploi du temps (lundi → vendredi)
INSERT INTO timetable_slots (id, tenant_id, class_id, teacher_id, subject, day_of_week, start_time, end_time, room)
SELECT x.id::uuid, t.id, x.c::uuid, x.e::uuid, x.s, x.d, x.st::time, x.et::time, x.r
  FROM tenants t
  CROSS JOIN (VALUES
    ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Mathématiques', 1, '08:00', '10:00', 'Salle 12'),
    ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'Français', 1, '10:15', '12:15', 'Salle 8'),
    ('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Mathématiques', 2, '08:00', '10:00', 'Salle 12'),
    ('d0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Mathématiques', 2, '10:15', '12:15', 'Salle 5'),
    ('d0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', 'Sciences', 3, '08:00', '10:00', 'Labo 2'),
    ('d0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'Français', 4, '08:00', '10:00', 'Salle 8')
  ) AS x(id, c, e, s, d, st, et, r)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

-- 6. Notes
INSERT INTO grades (id, tenant_id, student_id, subject, evaluation_type, score, coefficient, date, status)
SELECT x.id::uuid, t.id, x.st::uuid, x.sub, x.ev, x.sc, x.co, x.dt::date, 'validee'
  FROM tenants t
  CROSS JOIN (VALUES
    ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Mathématiques', 'Devoir surveillé', 15.5, 2, '2026-11-18'),
    ('e0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Français', 'Composition', 13.0, 1, '2026-11-25'),
    ('e0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002', 'Mathématiques', 'Devoir surveillé', 11.5, 2, '2026-11-18'),
    ('e0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000003', 'Mathématiques', 'Devoir surveillé', 17.0, 2, '2026-11-20'),
    ('e0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000005', 'Sciences', 'Composition', 14.5, 1, '2026-11-28'),
    ('e0000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000004', 'Français', 'Devoir', 12.0, 1, '2026-12-02')
  ) AS x(id, st, sub, ev, sc, co, dt)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

-- 7. Présences sur 20 jours
INSERT INTO attendances (tenant_id, student_id, class_id, date, status)
SELECT t.id, x.st::uuid, x.c::uuid, current_date - x.d, x.s
  FROM tenants t
  CROSS JOIN (VALUES
    ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 1, 'present'),
    ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 2, 'present'),
    ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 3, 'late'),
    ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 8, 'absent'),
    ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 1, 'present'),
    ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 2, 'absent'),
    ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', 1, 'present'),
    ('c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', 2, 'present'),
    ('c0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000003', 1, 'present')
  ) AS x(st, c, d, s)
 WHERE t.code = 'DEMO'
ON CONFLICT DO NOTHING;

-- 8. Événements à venir
INSERT INTO school_events (id, tenant_id, title, description, category, starts_at, ends_at, all_day, location, audience)
SELECT x.id::uuid, t.id, x.ti, x.de, x.ca, now() + (x.d || ' days')::interval, NULL, false, x.lo, 'tous'
  FROM tenants t
  CROSS JOIN (VALUES
    ('f0000000-0000-4000-8000-000000000001', 'Conseil de classe — 6ème A', 'Bilan du premier trimestre', 'reunion', 3, 'Salle des professeurs'),
    ('f0000000-0000-4000-8000-000000000002', 'Sortie pédagogique', 'Musée national', 'sortie', 9, 'Départ 7 h 30'),
    ('f0000000-0000-4000-8000-000000000003', 'Remise des bulletins', 'Trimestre 1', 'ceremonie', 14, 'Secrétariat')
  ) AS x(id, ti, de, ca, d, lo)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

-- 9. Factures et impayé
INSERT INTO fee_structures (id, tenant_id, label, amount)
SELECT x.id::uuid, t.id, x.l, x.a
  FROM tenants t
  CROSS JOIN (VALUES
    ('fa000000-0000-4000-8000-000000000001', 'Scolarité — Trimestre 1', 85000),
    ('fa000000-0000-4000-8000-000000000002', 'Inscription', 25000)
  ) AS x(id, l, a)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

INSERT INTO student_invoices (id, tenant_id, student_id, invoice_number, issued_on, due_on, total, status)
SELECT x.id::uuid, t.id, x.st::uuid, x.num, current_date - 10, current_date + x.due, x.tot, 'emise'
  FROM tenants t
  CROSS JOIN (VALUES
    ('fb000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'FAC-000101', 12, 85000),
    ('fb000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000004', 'FAC-000102', 25, 85000)
  ) AS x(id, st, num, due, tot)
 WHERE t.code = 'DEMO'
ON CONFLICT (tenant_id, invoice_number) DO NOTHING;

-- 10. Paiement encaissé ce mois
INSERT INTO payments (id, tenant_id, student_id, amount, fee_type, method, receipt_number, status, paid_at)
SELECT x.id::uuid, t.id, x.st::uuid, x.amt, 'Scolarité', 'Espèces', x.rc, 'paye', now() - interval '2 days'
  FROM tenants t
  CROSS JOIN (VALUES
    ('fc000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', 85000, 'REC-000201')
  ) AS x(id, st, amt, rc)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

-- 11. Responsable légal + liaison parent (mère de Mariam et d'Ibrahim)
INSERT INTO parents (id, tenant_id, first_name, last_name, email, phone)
SELECT 'fd000000-0000-4000-8000-000000000001'::uuid, t.id, 'Aïssata', 'Konaté', 'aissata.konate@demo.local', '+223 70 00 00 01'
  FROM tenants t WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

INSERT INTO student_parents (tenant_id, student_id, parent_id, relationship, is_primary)
SELECT t.id, x.st::uuid, 'fd000000-0000-4000-8000-000000000001'::uuid, 'Mère', true
  FROM tenants t
  CROSS JOIN (VALUES ('c0000000-0000-4000-8000-000000000001'), ('c0000000-0000-4000-8000-000000000002')) AS x(st)
 WHERE t.code = 'DEMO'
ON CONFLICT (student_id, parent_id) DO NOTHING;

-- 12. Cours LMS publié + leçons → alimente le bloc « Devoirs et travaux » du tableau de bord.
INSERT INTO lms_courses (id, tenant_id, title, description, class_id, status)
SELECT 'e0000000-0000-4000-8000-000000000001'::uuid, t.id, 'Mathématiques — Chapitre 4',
       'Fractions, décimaux et proportionnalité.', 'a0000000-0000-4000-8000-000000000001'::uuid, 'publie'
  FROM tenants t WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;

INSERT INTO lms_lessons (id, tenant_id, course_id, title, content, position)
SELECT x.id::uuid, t.id, 'e0000000-0000-4000-8000-000000000001'::uuid, x.title, x.content, x.pos
  FROM tenants t
  CROSS JOIN (VALUES
    ('e1000000-0000-4000-8000-000000000001', 'Exercices 1 à 5 — additions de fractions', 'À rendre pour le prochain cours.', 1),
    ('e1000000-0000-4000-8000-000000000002', 'Problème de proportionnalité', 'Résoudre les deux situations proposées.', 2)
  ) AS x(id, title, content, pos)
 WHERE t.code = 'DEMO'
ON CONFLICT (id) DO NOTHING;
