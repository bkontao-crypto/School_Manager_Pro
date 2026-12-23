-- 043 : politiques de sécurité par ligne (RLS) PRÉPARÉES, NON ACTIVÉES (anomalie A-010 de l'audit, Art. 52 de l'ordonnance).
--
-- Cette migration ne change AUCUN comportement : elle crée des fonctions et une politique « smp_tenant_isolation » par table
-- portant une colonne tenant_id, mais n'exécute pas ENABLE ROW LEVEL SECURITY. Tant que la RLS n'est pas activée, les
-- politiques n'ont aucun effet.
--
-- Activation ultérieure (après adaptation de l'application, voir docs/RLS_ACTIVATION.md) :
--   SELECT smp_rls_enable();        -- active la RLS sur toutes les tables ayant la politique
--   SELECT smp_rls_enable(TRUE);    -- idem avec FORCE (s'applique aussi au propriétaire des tables)
--   SELECT smp_rls_disable();       -- retour arrière immédiat
--
-- Contexte attendu par les politiques (variables de session PostgreSQL, à poser par l'application, par transaction) :
--   app.tenant_id = '<uuid>'  : établissement de la requête ;
--   app.platform  = 'on'      : accès de plateforme (connexion, superadmin, webhook, pages publiques, tâches planifiées).
-- Sans l'une des deux, une table protégée n'affiche aucune ligne et refuse toute écriture.
-- Retour arrière de cette migration : SELECT smp_rls_disable(); puis DROP POLICY smp_tenant_isolation ON <table>; DROP FUNCTION ...

CREATE OR REPLACE FUNCTION app_current_tenant() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_is_platform() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT COALESCE(current_setting('app.platform', true), '') = 'on' $$;

-- Crée (si absente) la politique d'isolation sur chaque table de public qui porte une colonne tenant_id.
CREATE OR REPLACE FUNCTION smp_rls_prepare() RETURNS integer
LANGUAGE plpgsql AS $fn$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN
    SELECT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
     WHERE c.table_schema = 'public' AND c.column_name = 'tenant_id' AND t.table_type = 'BASE TABLE'
       AND c.table_name <> 'schema_migrations'
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = r.table_name AND policyname = 'smp_tenant_isolation') THEN
      EXECUTE format(
        'CREATE POLICY smp_tenant_isolation ON public.%I USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant())',
        r.table_name);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END
$fn$;

-- Active la RLS sur les tables protégées par la politique (nombre de tables traitées renvoyé).
CREATE OR REPLACE FUNCTION smp_rls_enable(p_force boolean DEFAULT FALSE) RETURNS integer
LANGUAGE plpgsql AS $fn$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT tablename FROM pg_policies WHERE schemaname = 'public' AND policyname = 'smp_tenant_isolation' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    IF p_force THEN EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', r.tablename); END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END
$fn$;

-- Retour arrière : désactive la RLS (et le mode FORCE) sur ces tables.
CREATE OR REPLACE FUNCTION smp_rls_disable() RETURNS integer
LANGUAGE plpgsql AS $fn$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT tablename FROM pg_policies WHERE schemaname = 'public' AND policyname = 'smp_tenant_isolation' LOOP
    EXECUTE format('ALTER TABLE public.%I NO FORCE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', r.tablename);
    n := n + 1;
  END LOOP;
  RETURN n;
END
$fn$;

SELECT smp_rls_prepare();
