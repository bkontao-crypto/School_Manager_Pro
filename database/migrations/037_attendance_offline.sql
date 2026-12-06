-- 037 — Saisie des présences hors connexion et synchronisation (additif).
-- Ordonnance §8.5 : « saisie hors ligne, synchronisation au retour de connexion, gestion des conflits ».
--
-- Chaque ligne saisie hors ligne porte un identifiant d'appareil (client_id) : le serveur s'en sert pour
--  1. rendre l'envoi IDEMPOTENT — renvoyer deux fois la même saisie ne crée pas de doublon ;
--  2. détecter un CONFLIT — si la ligne existante a été modifiée après l'heure d'observation du poste,
--     la saisie n'écrase rien : elle est renvoyée au client avec l'état du serveur.
-- Retour arrière : DROP INDEX uq_attendances_client ; ALTER TABLE attendances DROP COLUMN ...

ALTER TABLE attendances ADD COLUMN IF NOT EXISTS client_id UUID;
ALTER TABLE attendances ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'saisie';
ALTER TABLE attendances ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'attendances_source_check') THEN
    ALTER TABLE attendances ADD CONSTRAINT attendances_source_check
      CHECK (source IN ('saisie', 'hors_ligne', 'import'));
  END IF;
END $$;

-- Un même identifiant d'appareil ne peut désigner qu'une seule présence par établissement.
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendances_client
  ON attendances (tenant_id, client_id) WHERE client_id IS NOT NULL;

-- Journal des lots de synchronisation : trace ce que chaque appareil a envoyé, pour l'audit et le diagnostic.
CREATE TABLE IF NOT EXISTS attendance_sync_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID,
  device_id UUID,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  entries_total INTEGER NOT NULL DEFAULT 0,
  entries_applied INTEGER NOT NULL DEFAULT 0,
  entries_conflict INTEGER NOT NULL DEFAULT 0,
  entries_rejected INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT attendance_sync_batches_user_fk FOREIGN KEY (user_id, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_attendance_sync_batches_tenant
  ON attendance_sync_batches (tenant_id, received_at DESC);
