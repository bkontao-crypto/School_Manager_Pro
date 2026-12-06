-- 037 : Lot B — droits par action (actions sensibles) et annulation d'un paiement avec motif.
-- Additive : aucune donnée existante n'est modifiée.
-- Retour arrière : DROP TABLE action_permissions;
--                  ALTER TABLE payments DROP COLUMN cancel_reason, DROP COLUMN cancelled_by, DROP COLUMN cancelled_at;

-- Dérogations de droits par action, par établissement et par rôle (seules les dérogations sont stockées ;
-- le défaut est défini dans le code : backend/src/utils/actionRules.js).
CREATE TABLE IF NOT EXISTS action_permissions (
  tenant_id  UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  role       VARCHAR(100) NOT NULL,
  action     VARCHAR(60)  NOT NULL,
  allowed    BOOLEAN      NOT NULL,
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, role, action)
);

-- Traçabilité de l'annulation d'un paiement encaissé (motif obligatoire côté API, auteur, date).
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(300),
  ADD COLUMN IF NOT EXISTS cancelled_by  UUID,
  ADD COLUMN IF NOT EXISTS cancelled_at  TIMESTAMPTZ;
