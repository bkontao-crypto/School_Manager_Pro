-- 036 : Lot A — modules limités au contrat, statuts de contrat étendus (essai, résilié).
-- Additive : aucune donnée existante n'est modifiée. modules = NULL signifie « tous les modules » (comportement historique).
-- Les modules d'un établissement sont une COPIE figée de ceux de son pack au moment de l'attribution du pack (Art. 7 :
-- modifier un pack ne modifie pas rétroactivement les contrats existants) ; le superadmin peut ensuite les ajuster.
-- Retour arrière : DROP TRIGGER trg_tenants_copy_plan_modules ON tenants; DROP FUNCTION tenants_copy_plan_modules();
--                  ALTER TABLE tenants DROP COLUMN modules; ALTER TABLE plans DROP COLUMN modules;
--                  ALTER TABLE tenants DROP CONSTRAINT tenants_status_check;

ALTER TABLE plans   ADD COLUMN IF NOT EXISTS modules TEXT[];
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS modules TEXT[];

-- Statuts stockés : preparation, trial (essai), active, suspended, terminated (résilié, final).
-- « Expiré » et « en attente de renouvellement » sont calculés à partir de la date de fin de licence.
-- Une éventuelle contrainte homonyme plus restrictive est d'abord retirée (sinon « trial » et « terminated » seraient refusés
-- sans erreur visible) ; NOT VALID : les lignes existantes ne sont pas revérifiées, seules les nouvelles écritures le sont.
ALTER TABLE tenants DROP CONSTRAINT IF EXISTS tenants_status_check;
ALTER TABLE tenants ADD CONSTRAINT tenants_status_check
  CHECK (status IN ('preparation', 'trial', 'active', 'suspended', 'terminated')) NOT VALID;

CREATE OR REPLACE FUNCTION tenants_copy_plan_modules() RETURNS trigger AS $fn$
BEGIN
  IF NEW.plan_id IS NOT NULL AND (
       (TG_OP = 'INSERT' AND NEW.modules IS NULL)
    OR (TG_OP = 'UPDATE' AND NEW.plan_id IS DISTINCT FROM OLD.plan_id)) THEN
    NEW.modules := (SELECT p.modules FROM plans p WHERE p.id = NEW.plan_id);
  END IF;
  RETURN NEW;
END
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tenants_copy_plan_modules ON tenants;
CREATE TRIGGER trg_tenants_copy_plan_modules
  BEFORE INSERT OR UPDATE OF plan_id ON tenants
  FOR EACH ROW EXECUTE FUNCTION tenants_copy_plan_modules();
