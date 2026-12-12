-- 036 — Vie scolaire (additif) : discipline, calendrier et événements, tickets de demandes et d'incidents.
-- Références : ordonnance Art. 22 (discipline), Art. 31 (calendrier et événements), Art. 34 (tickets).
-- Aucune table existante n'est modifiée ; tout est additif et réversible par DROP TABLE.

-- ------------------------------------------------------------------ Discipline (Art. 22)
-- Un incident est rattaché à un élève de l'établissement ; la sanction est facultative et datée.
CREATE TABLE IF NOT EXISTS discipline_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  class_id UUID,
  occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  category VARCHAR(30) NOT NULL DEFAULT 'autre',
  severity VARCHAR(20) NOT NULL DEFAULT 'mineur',
  description TEXT NOT NULL,
  sanction TEXT,
  sanction_start DATE,
  sanction_end DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'ouvert',
  reported_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT discipline_incidents_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT discipline_incidents_class_fk FOREIGN KEY (class_id, tenant_id)
    REFERENCES classes (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT discipline_incidents_reporter_fk FOREIGN KEY (reported_by, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT discipline_incidents_category_check
    CHECK (category IN ('retard', 'absence_non_justifiee', 'indiscipline', 'violence', 'materiel', 'autre')),
  CONSTRAINT discipline_incidents_severity_check CHECK (severity IN ('mineur', 'moyen', 'grave')),
  CONSTRAINT discipline_incidents_status_check CHECK (status IN ('ouvert', 'traite', 'clos')),
  CONSTRAINT discipline_incidents_sanction_dates_check
    CHECK (sanction_end IS NULL OR sanction_start IS NULL OR sanction_end >= sanction_start)
);
CREATE INDEX IF NOT EXISTS idx_discipline_incidents_tenant_date ON discipline_incidents (tenant_id, occurred_on DESC);
CREATE INDEX IF NOT EXISTS idx_discipline_incidents_student ON discipline_incidents (tenant_id, student_id);

-- ------------------------------------------------------------------ Calendrier et événements (Art. 31)
CREATE TABLE IF NOT EXISTS school_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  category VARCHAR(30) NOT NULL DEFAULT 'autre',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  location VARCHAR(200),
  class_id UUID,
  audience VARCHAR(20) NOT NULL DEFAULT 'tous',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT school_events_class_fk FOREIGN KEY (class_id, tenant_id)
    REFERENCES classes (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT school_events_creator_fk FOREIGN KEY (created_by, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT school_events_category_check
    CHECK (category IN ('reunion', 'examen', 'sortie', 'vacances', 'ceremonie', 'autre')),
  CONSTRAINT school_events_audience_check CHECK (audience IN ('tous', 'enseignants', 'parents', 'eleves')),
  CONSTRAINT school_events_dates_check CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS idx_school_events_tenant_start ON school_events (tenant_id, starts_at);

-- ------------------------------------------------------------------ Tickets de demandes et d'incidents (Art. 34)
-- La référence (TCK-000001) est attribuée par établissement via tenant_counters, comme les factures.
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reference VARCHAR(20) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(30) NOT NULL DEFAULT 'autre',
  priority VARCHAR(20) NOT NULL DEFAULT 'normale',
  status VARCHAR(20) NOT NULL DEFAULT 'ouvert',
  opened_by UUID,
  assigned_to UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  CONSTRAINT support_tickets_reference_uq UNIQUE (tenant_id, reference),
  CONSTRAINT support_tickets_opener_fk FOREIGN KEY (opened_by, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT support_tickets_assignee_fk FOREIGN KEY (assigned_to, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT support_tickets_category_check
    CHECK (category IN ('technique', 'pedagogique', 'financier', 'materiel', 'autre')),
  CONSTRAINT support_tickets_priority_check CHECK (priority IN ('basse', 'normale', 'haute', 'urgente')),
  CONSTRAINT support_tickets_status_check CHECK (status IN ('ouvert', 'en_cours', 'resolu', 'clos'))
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant_status ON support_tickets (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id UUID,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT support_ticket_messages_author_fk FOREIGN KEY (author_id, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON support_ticket_messages (tenant_id, ticket_id, created_at);
