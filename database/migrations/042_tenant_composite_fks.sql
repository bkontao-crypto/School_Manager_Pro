-- 042 : isolation entre établissements au niveau de la base (anomalies A-009 et A-023 de l'audit). ADDITIVE et idempotente.
--
-- A-009 : de nombreuses tables enfants de la migration 040 pointent vers leur parent par « id » seul. On ajoute, pour chacune,
--   une clé étrangère composite (colonne, tenant_id) -> parent (id, tenant_id) : la base refuse désormais qu'un enregistrement
--   d'un établissement référence le parent d'un autre. Les clés existantes ne sont pas retirées.
--   Les nouvelles clés sont créées « NOT VALID » : elles s'appliquent aux lignes créées ou modifiées à partir de maintenant et
--   NE BLOQUENT PAS les données existantes (aucune lecture ni échec sur l'existant). Pour les valider une fois les données
--   contrôlées :  ALTER TABLE <enfant> VALIDATE CONSTRAINT <nom>;   (noms : <enfant>_<colonne>_tenant_fk)
--
-- A-023 : les clés composites « ON DELETE SET NULL » (038, 040) tentent de mettre aussi tenant_id (NOT NULL) à NULL : la
--   suppression de la ligne référencée échoue. Sur PostgreSQL 15 ou plus, elles sont recréées avec « SET NULL (colonne) »
--   qui n'annule que la colonne concernée. Sur une version antérieure, rien n'est modifié (message d'information).
--
-- Retour arrière : ALTER TABLE <enfant> DROP CONSTRAINT <enfant>_<colonne>_tenant_fk; (et DROP CONSTRAINT uq_<parent>_id_tenant).
-- Aucune donnée n'est supprimée ni modifiée. Sauvegarder avant de migrer (npm run backup) et essayer d'abord sur une copie.

CREATE FUNCTION pg_temp.smp_add_tenant_fk(p_child text, p_col text, p_parent text, p_delete text) RETURNS void AS $fn$
DECLARE
  uq_name text := 'uq_' || p_parent || '_id_tenant';
  fk_name text := p_child || '_' || p_col || '_tenant_fk';
BEGIN
  IF to_regclass('public.' || p_child) IS NULL OR to_regclass('public.' || p_parent) IS NULL THEN
    RAISE NOTICE 'smp_add_tenant_fk : table absente (% ou %), ignoré', p_child, p_parent;
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = uq_name AND conrelid = ('public.' || p_parent)::regclass) THEN
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I UNIQUE (id, tenant_id)', p_parent, uq_name);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = fk_name AND conrelid = ('public.' || p_child)::regclass) THEN
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I, tenant_id) REFERENCES public.%I (id, tenant_id) ON DELETE %s NOT VALID',
      p_child, fk_name, p_col, p_parent, p_delete);
  END IF;
END
$fn$ LANGUAGE plpgsql;

-- Enfant, colonne, parent, comportement à la suppression (identique à la clé existante).
SELECT pg_temp.smp_add_tenant_fk('payroll_lines',        'run_id',        'payroll_runs',     'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('job_applications',     'opening_id',    'job_openings',     'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('purchase_order_items', 'order_id',      'purchase_orders',  'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('fleet_events',         'vehicle_id',    'fleet_vehicles',   'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('document_versions',    'document_id',   'documents',        'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('council_decisions',    'council_id',    'class_councils',   'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('meeting_minutes',      'council_id',    'class_councils',   'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('action_items',         'minutes_id',    'meeting_minutes',  'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('lms_lessons',          'course_id',     'lms_courses',      'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('lms_enrollments',      'course_id',     'lms_courses',      'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('lms_progress',         'enrollment_id', 'lms_enrollments',  'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('lms_progress',         'lesson_id',     'lms_lessons',      'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('wallet_transactions',  'wallet_id',     'student_wallets',  'CASCADE');
SELECT pg_temp.smp_add_tenant_fk('ai_messages',          'conversation_id', 'ai_conversations', 'CASCADE');
-- Non traités ici : retake_sessions.council_id (SET NULL sur clé composite, voir A-023 ci-dessous).

-- A-023 : « SET NULL (colonne) » sur les clés composites existantes (PostgreSQL 15 ou plus).
DO $$
DECLARE r record;
BEGIN
  IF current_setting('server_version_num')::int < 150000 THEN
    RAISE NOTICE '042 / A-023 : PostgreSQL < 15, clés composites SET NULL inchangées (la suppression physique de la ligne référencée reste refusée).';
    RETURN;
  END IF;
  FOR r IN
    SELECT c.conrelid::regclass AS tbl, c.conname, pg_get_constraintdef(c.oid) AS def,
           (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) FROM pg_attribute a
             WHERE a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey) AND a.attname <> 'tenant_id') AS cols
      FROM pg_constraint c
     WHERE c.contype = 'f' AND c.confdeltype = 'n' AND array_length(c.conkey, 1) > 1
       AND c.connamespace = 'public'::regnamespace
       AND pg_get_constraintdef(c.oid) NOT LIKE '%SET NULL (%'
  LOOP
    IF r.cols IS NULL THEN CONTINUE; END IF;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', r.tbl, r.conname,
                   replace(r.def, 'ON DELETE SET NULL', 'ON DELETE SET NULL (' || r.cols || ')'));
    RAISE NOTICE '042 / A-023 : % . % recréée avec SET NULL (%)', r.tbl, r.conname, r.cols;
  END LOOP;
END
$$;
