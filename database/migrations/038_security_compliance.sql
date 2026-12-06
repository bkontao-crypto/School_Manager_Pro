-- 038 — Sécurité et conformité (additif).
-- Ordonnance Art. 60 (consentements) et Art. 71 (traçabilité) ; sous-tâches « journal de consultation des
-- dossiers de mineurs » et « gestion des consentements » du suivi.
--
-- 1. minor_record_access : qui a consulté le dossier d'un élève mineur, quand, depuis quelle adresse.
--    Table séparée de audit_logs : elle est volumineuse (une ligne par consultation) et doit pouvoir être
--    purgée selon une durée de conservation propre, sans toucher au journal d'audit général.
-- 2. consents : consentements explicites (image, sortie, soins, données) avec preuve et retrait.
--    Un retrait n'efface pas la ligne : il la date (retiré_le), pour conserver la preuve du retrait.

CREATE TABLE IF NOT EXISTS minor_record_access (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID,
  student_id UUID NOT NULL,
  action VARCHAR(40) NOT NULL,
  route VARCHAR(200),
  ip VARCHAR(64),
  user_agent VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT minor_record_access_user_fk FOREIGN KEY (user_id, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT minor_record_access_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_minor_record_access_student ON minor_record_access (tenant_id, student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_minor_record_access_user ON minor_record_access (tenant_id, user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  kind VARCHAR(30) NOT NULL,
  granted BOOLEAN NOT NULL DEFAULT TRUE,
  granted_by VARCHAR(200),
  relationship VARCHAR(60),
  evidence VARCHAR(300),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT consents_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT consents_kind_check
    CHECK (kind IN ('image', 'sortie', 'soins', 'donnees', 'transport', 'autre'))
);
-- Un seul consentement ACTIF par (élève, type) : le retrait date la ligne, il ne la supprime pas.
CREATE UNIQUE INDEX IF NOT EXISTS uq_consents_active
  ON consents (tenant_id, student_id, kind) WHERE withdrawn_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_consents_student ON consents (tenant_id, student_id);
