-- 040 — Complètement des fonctionnalités partielles et non faites (additif et idempotent).
-- Références : ordonnance Art. 13, 16, 21, 27, 32, 36-45, 47, 49, 58, 60.
-- Aucune table existante n'est supprimée ; les colonnes ajoutées sont facultatives.
-- Retour arrière : DROP des tables créées, DROP COLUMN des colonnes ajoutées.

-- =====================================================================================
-- 1. Paiement en ligne (Orange Money / Moov Money) — Art. 43 / suivi ligne 1
-- =====================================================================================
-- Une intention de paiement est créée côté serveur ; la confirmation vient d'une
-- notification signée de l'opérateur (webhook) ou d'une réconciliation manuelle.
CREATE TABLE IF NOT EXISTS payment_provider_config (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  provider VARCHAR(20) NOT NULL DEFAULT 'orange_money',
  merchant_id VARCHAR(120),
  api_key VARCHAR(300),
  api_secret VARCHAR(300),
  webhook_secret VARCHAR(300),
  base_url VARCHAR(300),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payment_provider_config_provider_check CHECK (provider IN ('orange_money', 'moov_money'))
);

CREATE TABLE IF NOT EXISTS payment_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reference VARCHAR(30) NOT NULL,
  provider VARCHAR(20) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'XOF',
  payer_phone VARCHAR(32) NOT NULL,
  student_id UUID,
  invoice_id UUID,
  purpose VARCHAR(30) NOT NULL DEFAULT 'scolarite',
  status VARCHAR(20) NOT NULL DEFAULT 'en_attente',
  provider_txn_id VARCHAR(120),
  payment_id UUID,
  failure_reason VARCHAR(300),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ,
  CONSTRAINT payment_intents_reference_uq UNIQUE (tenant_id, reference),
  CONSTRAINT payment_intents_provider_check CHECK (provider IN ('orange_money', 'moov_money')),
  CONSTRAINT payment_intents_status_check CHECK (status IN ('en_attente', 'paye', 'echoue', 'annule', 'rembourse')),
  CONSTRAINT payment_intents_amount_check CHECK (amount > 0),
  CONSTRAINT payment_intents_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE SET NULL,
  CONSTRAINT payment_intents_creator_fk FOREIGN KEY (created_by, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_payment_intents_tenant_status ON payment_intents (tenant_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_intents_provider_txn
  ON payment_intents (tenant_id, provider, provider_txn_id) WHERE provider_txn_id IS NOT NULL;

-- =====================================================================================
-- 2. Notifications : modèles, préférences, file de reprise — Art. 42 / suivi ligne 2
-- =====================================================================================
CREATE TABLE IF NOT EXISTS notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code VARCHAR(60) NOT NULL,
  channel VARCHAR(20) NOT NULL,
  language VARCHAR(8) NOT NULL DEFAULT 'fr',
  subject VARCHAR(200),
  body TEXT NOT NULL,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  provider_template_id VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT notification_templates_uq UNIQUE (tenant_id, code, channel, language),
  CONSTRAINT notification_templates_channel_check CHECK (channel IN ('sms', 'whatsapp', 'email', 'push')),
  CONSTRAINT notification_templates_language_check CHECK (language IN ('fr', 'en'))
);

-- File d'envoi unifiée (SMS, WhatsApp, e-mail, push) avec reprise et plafond journalier.
CREATE TABLE IF NOT EXISTS notification_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  channel VARCHAR(20) NOT NULL,
  recipient VARCHAR(255) NOT NULL,
  subject VARCHAR(200),
  body TEXT NOT NULL,
  template_code VARCHAR(60),
  payload JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'en_attente',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT,
  provider_id VARCHAR(120),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  CONSTRAINT notification_queue_channel_check CHECK (channel IN ('sms', 'whatsapp', 'email', 'push')),
  CONSTRAINT notification_queue_status_check CHECK (status IN ('en_attente', 'envoye', 'echec', 'annule'))
);
CREATE INDEX IF NOT EXISTS idx_notification_queue_due ON notification_queue (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_notification_queue_tenant ON notification_queue (tenant_id, created_at DESC);

-- =====================================================================================
-- 3. Messagerie : pièces jointes, présence, modération — suivi ligne 5
-- =====================================================================================
CREATE TABLE IF NOT EXISTS message_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  message_id UUID NOT NULL,
  kind VARCHAR(20) NOT NULL DEFAULT 'fichier',
  original_name VARCHAR(255),
  mime_type VARCHAR(100),
  size_bytes INTEGER,
  storage_name VARCHAR(80),
  duration_seconds INTEGER,
  sha256 CHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT message_attachments_message_fk FOREIGN KEY (message_id, tenant_id)
    REFERENCES messages (id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT message_attachments_kind_check CHECK (kind IN ('fichier', 'vocal', 'image')),
  CONSTRAINT message_attachments_size_check CHECK (size_bytes IS NULL OR size_bytes > 0)
);
CREATE INDEX IF NOT EXISTS idx_message_attachments_message ON message_attachments (tenant_id, message_id);

CREATE TABLE IF NOT EXISTS message_presence (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  -- « conversation_id » participe à la clé primaire : il ne peut donc pas être NULL.
  -- L'UUID nul représente la présence globale (hors conversation) ; la route le traduit en null.
  conversation_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
  state VARCHAR(20) NOT NULL DEFAULT 'en_ligne',
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id, conversation_id),
  CONSTRAINT message_presence_user_fk FOREIGN KEY (user_id, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT message_presence_state_check CHECK (state IN ('en_ligne', 'absent', 'ecrit'))
);

CREATE TABLE IF NOT EXISTS message_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  message_id UUID NOT NULL,
  reported_by UUID,
  reason VARCHAR(300) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ouvert',
  handled_by UUID,
  handled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT message_reports_message_fk FOREIGN KEY (message_id, tenant_id)
    REFERENCES messages (id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT message_reports_status_check CHECK (status IN ('ouvert', 'traite', 'rejete'))
);
CREATE INDEX IF NOT EXISTS idx_message_reports_tenant ON message_reports (tenant_id, status, created_at DESC);

-- =====================================================================================
-- 4. RH : paie, congés, recrutement — suivi ligne 6
-- =====================================================================================
CREATE TABLE IF NOT EXISTS payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  period VARCHAR(7) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'brouillon',
  total_gross NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_net NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  validated_at TIMESTAMPTZ,
  CONSTRAINT payroll_runs_uq UNIQUE (tenant_id, period),
  CONSTRAINT payroll_runs_period_check CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT payroll_runs_status_check CHECK (status IN ('brouillon', 'valide', 'paye'))
);

CREATE TABLE IF NOT EXISTS payroll_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  staff_id UUID,
  employee_name VARCHAR(200) NOT NULL,
  gross NUMERIC(14,2) NOT NULL DEFAULT 0,
  deductions NUMERIC(14,2) NOT NULL DEFAULT 0,
  net NUMERIC(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT payroll_lines_gross_check CHECK (gross >= 0 AND deductions >= 0)
);
CREATE INDEX IF NOT EXISTS idx_payroll_lines_run ON payroll_lines (tenant_id, run_id);

CREATE TABLE IF NOT EXISTS leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  staff_id UUID,
  user_id UUID,
  kind VARCHAR(30) NOT NULL DEFAULT 'conge',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days INTEGER NOT NULL DEFAULT 1,
  reason TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'demande',
  decided_by UUID,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT leave_requests_kind_check CHECK (kind IN ('conge', 'maladie', 'maternite', 'formation', 'autre')),
  CONSTRAINT leave_requests_status_check CHECK (status IN ('demande', 'approuve', 'refuse', 'annule')),
  CONSTRAINT leave_requests_dates_check CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_leave_requests_tenant ON leave_requests (tenant_id, status, start_date);

CREATE TABLE IF NOT EXISTS job_openings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  contract_type VARCHAR(30) NOT NULL DEFAULT 'cdi',
  status VARCHAR(20) NOT NULL DEFAULT 'ouvert',
  opened_on DATE NOT NULL DEFAULT CURRENT_DATE,
  closed_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT job_openings_status_check CHECK (status IN ('ouvert', 'clos', 'pourvu'))
);

CREATE TABLE IF NOT EXISTS job_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  opening_id UUID NOT NULL REFERENCES job_openings(id) ON DELETE CASCADE,
  candidate_name VARCHAR(200) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(40),
  stage VARCHAR(20) NOT NULL DEFAULT 'recu',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT job_applications_stage_check CHECK (stage IN ('recu', 'entretien', 'offre', 'embauche', 'refuse'))
);
CREATE INDEX IF NOT EXISTS idx_job_applications_opening ON job_applications (tenant_id, opening_id);

-- =====================================================================================
-- 5. Stocks : achats, inventaires, équipement durable — suivi ligne 6
-- =====================================================================================
CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reference VARCHAR(30) NOT NULL,
  supplier VARCHAR(200),
  status VARCHAR(20) NOT NULL DEFAULT 'brouillon',
  ordered_on DATE NOT NULL DEFAULT CURRENT_DATE,
  received_on DATE,
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT purchase_orders_reference_uq UNIQUE (tenant_id, reference),
  CONSTRAINT purchase_orders_status_check CHECK (status IN ('brouillon', 'commande', 'recu', 'annule'))
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  stock_item_id UUID,
  label VARCHAR(200) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT purchase_order_items_qty_check CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS idx_purchase_order_items_order ON purchase_order_items (tenant_id, order_id);

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  stock_item_id UUID NOT NULL,
  kind VARCHAR(20) NOT NULL,
  quantity INTEGER NOT NULL,
  reason VARCHAR(200),
  reference VARCHAR(60),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_movements_kind_check CHECK (kind IN ('entree', 'sortie', 'inventaire', 'ajustement')),
  CONSTRAINT stock_movements_qty_check CHECK (quantity <> 0)
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_item ON stock_movements (tenant_id, stock_item_id, created_at DESC);

CREATE TABLE IF NOT EXISTS equipment_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code VARCHAR(60) NOT NULL,
  label VARCHAR(200) NOT NULL,
  category VARCHAR(60),
  location VARCHAR(120),
  acquired_on DATE,
  value NUMERIC(14,2),
  condition VARCHAR(20) NOT NULL DEFAULT 'bon',
  next_maintenance_on DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'en_service',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT equipment_assets_uq UNIQUE (tenant_id, code),
  CONSTRAINT equipment_assets_condition_check CHECK (condition IN ('neuf', 'bon', 'usage', 'hs')),
  CONSTRAINT equipment_assets_status_check CHECK (status IN ('en_service', 'maintenance', 'reforme'))
);

-- =====================================================================================
-- 6. Transport : flotte détaillée — suivi ligne 6
-- =====================================================================================
CREATE TABLE IF NOT EXISTS fleet_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  route_id UUID,
  plate VARCHAR(30) NOT NULL,
  model VARCHAR(120),
  capacity INTEGER,
  insurance_expiry DATE,
  technical_control_expiry DATE,
  odometer_km INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'actif',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fleet_vehicles_uq UNIQUE (tenant_id, plate),
  CONSTRAINT fleet_vehicles_status_check CHECK (status IN ('actif', 'maintenance', 'hors_service'))
);

CREATE TABLE IF NOT EXISTS fleet_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES fleet_vehicles(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL,
  occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  litres NUMERIC(10,2),
  odometer_km INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fleet_events_kind_check CHECK (kind IN ('carburant', 'assurance', 'maintenance', 'controle', 'autre'))
);
CREATE INDEX IF NOT EXISTS idx_fleet_events_vehicle ON fleet_events (tenant_id, vehicle_id, occurred_on DESC);

-- =====================================================================================
-- 7. Cantine : allergènes — suivi ligne 6
-- =====================================================================================
ALTER TABLE menus ADD COLUMN IF NOT EXISTS allergens TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE menus ADD COLUMN IF NOT EXISTS calories INTEGER;

-- =====================================================================================
-- 8. Documents : versions — suivi ligne 6
-- =====================================================================================
CREATE TABLE IF NOT EXISTS document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  storage_name VARCHAR(80) NOT NULL,
  original_name VARCHAR(255),
  mime_type VARCHAR(100),
  size_bytes INTEGER,
  sha256 CHAR(64),
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT document_versions_uq UNIQUE (tenant_id, document_id, version),
  CONSTRAINT document_versions_version_check CHECK (version > 0)
);
CREATE INDEX IF NOT EXISTS idx_document_versions_doc ON document_versions (tenant_id, document_id, version DESC);

-- =====================================================================================
-- 9. Délibération et conseil de classe — suivi ligne 12
-- =====================================================================================
CREATE TABLE IF NOT EXISTS class_councils (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  class_id UUID NOT NULL,
  period_id UUID,
  held_on DATE NOT NULL DEFAULT CURRENT_DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'prepare',
  chair_name VARCHAR(200),
  minutes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  CONSTRAINT class_councils_status_check CHECK (status IN ('prepare', 'tenu', 'clos')),
  CONSTRAINT class_councils_class_fk FOREIGN KEY (class_id, tenant_id)
    REFERENCES classes (id, tenant_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_class_councils_tenant ON class_councils (tenant_id, held_on DESC);

CREATE TABLE IF NOT EXISTS council_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  council_id UUID NOT NULL REFERENCES class_councils(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  decision VARCHAR(30) NOT NULL,
  average NUMERIC(6,2),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT council_decisions_uq UNIQUE (tenant_id, council_id, student_id),
  CONSTRAINT council_decisions_decision_check
    CHECK (decision IN ('admis', 'admis_rattrapage', 'redouble', 'exclu', 'en_attente')),
  CONSTRAINT council_decisions_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS retake_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  council_id UUID REFERENCES class_councils(id) ON DELETE SET NULL,
  student_id UUID NOT NULL,
  subject VARCHAR(100) NOT NULL,
  scheduled_on DATE,
  score NUMERIC(6,2),
  status VARCHAR(20) NOT NULL DEFAULT 'planifie',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT retake_sessions_status_check CHECK (status IN ('planifie', 'reussi', 'echoue')),
  CONSTRAINT retake_sessions_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_retake_sessions_student ON retake_sessions (tenant_id, student_id);

CREATE TABLE IF NOT EXISTS meeting_minutes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  council_id UUID REFERENCES class_councils(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  attendees TEXT[] NOT NULL DEFAULT '{}',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS action_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  minutes_id UUID REFERENCES meeting_minutes(id) ON DELETE CASCADE,
  label VARCHAR(300) NOT NULL,
  owner_id UUID,
  due_on DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'a_faire',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT action_items_status_check CHECK (status IN ('a_faire', 'en_cours', 'fait', 'annule'))
);
CREATE INDEX IF NOT EXISTS idx_action_items_tenant ON action_items (tenant_id, status, due_on);

-- =====================================================================================
-- 10. Emploi du temps intelligent — suivi ligne 13
-- =====================================================================================
CREATE TABLE IF NOT EXISTS teacher_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL,
  day_of_week SMALLINT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  kind VARCHAR(20) NOT NULL DEFAULT 'disponible',
  CONSTRAINT teacher_availability_day_check CHECK (day_of_week BETWEEN 1 AND 7),
  CONSTRAINT teacher_availability_time_check CHECK (end_time > start_time),
  CONSTRAINT teacher_availability_kind_check CHECK (kind IN ('disponible', 'indisponible')),
  CONSTRAINT teacher_availability_teacher_fk FOREIGN KEY (teacher_id, tenant_id)
    REFERENCES teachers (id, tenant_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_teacher_availability_teacher ON teacher_availability (tenant_id, teacher_id, day_of_week);

CREATE TABLE IF NOT EXISTS teacher_hour_limits (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL,
  max_weekly_hours NUMERIC(5,2) NOT NULL DEFAULT 20,
  PRIMARY KEY (tenant_id, teacher_id),
  CONSTRAINT teacher_hour_limits_teacher_fk FOREIGN KEY (teacher_id, tenant_id)
    REFERENCES teachers (id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS timetable_publications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  class_id UUID,
  version INTEGER NOT NULL DEFAULT 1,
  published_by UUID,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note VARCHAR(300),
  CONSTRAINT timetable_publications_class_fk FOREIGN KEY (class_id, tenant_id)
    REFERENCES classes (id, tenant_id) ON DELETE CASCADE
);

-- =====================================================================================
-- 11. Multi-établissements (groupes scolaires) — suivi ligne 14
-- =====================================================================================
CREATE TABLE IF NOT EXISTS school_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  code VARCHAR(50) UNIQUE NOT NULL,
  owner_user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS school_group_members (
  group_id UUID NOT NULL REFERENCES school_groups(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL DEFAULT 'membre',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, tenant_id),
  CONSTRAINT school_group_members_role_check CHECK (role IN ('siege', 'membre'))
);

CREATE TABLE IF NOT EXISTS staff_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES school_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  home_tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  target_tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL DEFAULT 'teacher',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT staff_assignments_uq UNIQUE (group_id, user_id, target_tenant_id)
);

CREATE TABLE IF NOT EXISTS student_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  target_tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'demande',
  requested_by UUID,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  note VARCHAR(300),
  CONSTRAINT student_transfers_status_check CHECK (status IN ('demande', 'accepte', 'refuse', 'effectue')),
  CONSTRAINT student_transfers_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_student_transfers_tenant ON student_transfers (tenant_id, status);

CREATE TABLE IF NOT EXISTS shared_stock_pools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES school_groups(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  unit VARCHAR(50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT shared_stock_pools_qty_check CHECK (quantity >= 0)
);

-- =====================================================================================
-- 12. LMS (cours en ligne) — Art. 27
-- =====================================================================================
CREATE TABLE IF NOT EXISTS lms_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  class_id UUID,
  teacher_id UUID,
  status VARCHAR(20) NOT NULL DEFAULT 'brouillon',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT lms_courses_status_check CHECK (status IN ('brouillon', 'publie', 'archive')),
  CONSTRAINT lms_courses_class_fk FOREIGN KEY (class_id, tenant_id)
    REFERENCES classes (id, tenant_id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_lms_courses_tenant ON lms_courses (tenant_id, status);

CREATE TABLE IF NOT EXISTS lms_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms_courses(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  content TEXT,
  position INTEGER NOT NULL DEFAULT 1,
  resource_url VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lms_lessons_course ON lms_lessons (tenant_id, course_id, position);

CREATE TABLE IF NOT EXISTS lms_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES lms_courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT lms_enrollments_uq UNIQUE (tenant_id, course_id, student_id),
  CONSTRAINT lms_enrollments_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS lms_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  enrollment_id UUID NOT NULL REFERENCES lms_enrollments(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  score NUMERIC(6,2),
  CONSTRAINT lms_progress_uq UNIQUE (tenant_id, enrollment_id, lesson_id)
);

-- =====================================================================================
-- 13. Portefeuille scolaire — Art. 43
-- =====================================================================================
CREATE TABLE IF NOT EXISTS student_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency VARCHAR(8) NOT NULL DEFAULT 'XOF',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT student_wallets_uq UNIQUE (tenant_id, student_id),
  CONSTRAINT student_wallets_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES student_wallets(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  label VARCHAR(200),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wallet_transactions_kind_check CHECK (kind IN ('credit', 'debit', 'remboursement')),
  CONSTRAINT wallet_transactions_amount_check CHECK (amount > 0)
);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_wallet ON wallet_transactions (tenant_id, wallet_id, created_at DESC);

-- =====================================================================================
-- 14. Cartes scolaires et QR d'authenticité — Art. 13, 21, 41
-- =====================================================================================
CREATE TABLE IF NOT EXISTS student_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  card_number VARCHAR(40) NOT NULL,
  qr_token VARCHAR(64) NOT NULL,
  school_year VARCHAR(20),
  issued_on DATE NOT NULL DEFAULT CURRENT_DATE,
  expires_on DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT student_cards_number_uq UNIQUE (tenant_id, card_number),
  CONSTRAINT student_cards_token_uq UNIQUE (qr_token),
  CONSTRAINT student_cards_status_check CHECK (status IN ('active', 'perdue', 'remplacee', 'expiree')),
  CONSTRAINT student_cards_student_fk FOREIGN KEY (student_id, tenant_id)
    REFERENCES students (id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_type VARCHAR(40) NOT NULL,
  document_ref VARCHAR(120) NOT NULL,
  token VARCHAR(64) NOT NULL,
  payload JSONB,
  issued_by UUID,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT document_verifications_token_uq UNIQUE (token)
);
CREATE INDEX IF NOT EXISTS idx_document_verifications_ref ON document_verifications (tenant_id, document_type, document_ref);

-- =====================================================================================
-- 15. Import en masse, redoublement, passage — Art. 13
-- =====================================================================================
CREATE TABLE IF NOT EXISTS import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind VARCHAR(30) NOT NULL DEFAULT 'eleves',
  status VARCHAR(20) NOT NULL DEFAULT 'en_cours',
  total_rows INTEGER NOT NULL DEFAULT 0,
  created_rows INTEGER NOT NULL DEFAULT 0,
  failed_rows INTEGER NOT NULL DEFAULT 0,
  errors JSONB,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  CONSTRAINT import_batches_status_check CHECK (status IN ('en_cours', 'termine', 'echec'))
);

CREATE TABLE IF NOT EXISTS academic_progressions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  school_year VARCHAR(20) NOT NULL,
  kind VARCHAR(20) NOT NULL,
  from_class_id UUID,
  to_class_id UUID,
  students_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT academic_progressions_kind_check CHECK (kind IN ('passage', 'redoublement', 'diplome'))
);

-- =====================================================================================
-- 16. Vitrine publique et préinscription — Art. 32
-- =====================================================================================
CREATE TABLE IF NOT EXISTS public_site_settings (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  slug VARCHAR(80) UNIQUE NOT NULL,
  headline VARCHAR(200),
  about TEXT,
  address VARCHAR(300),
  phone VARCHAR(40),
  email VARCHAR(255),
  logo_url VARCHAR(500),
  theme_color VARCHAR(20) DEFAULT '#1d4ed8',
  published BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pre_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reference VARCHAR(30) NOT NULL,
  child_first_name VARCHAR(100) NOT NULL,
  child_last_name VARCHAR(100) NOT NULL,
  child_birth_date DATE,
  level_requested VARCHAR(60),
  guardian_name VARCHAR(200) NOT NULL,
  guardian_phone VARCHAR(40) NOT NULL,
  guardian_email VARCHAR(255),
  message TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'recue',
  student_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  CONSTRAINT pre_registrations_reference_uq UNIQUE (tenant_id, reference),
  CONSTRAINT pre_registrations_status_check CHECK (status IN ('recue', 'etudiee', 'acceptee', 'refusee', 'inscrite'))
);
CREATE INDEX IF NOT EXISTS idx_pre_registrations_tenant ON pre_registrations (tenant_id, status, created_at DESC);

-- =====================================================================================
-- 17. Assistant de configuration guidé (18 étapes) — Art. 58
-- =====================================================================================
CREATE TABLE IF NOT EXISTS setup_wizard_progress (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  current_step SMALLINT NOT NULL DEFAULT 1,
  completed_steps SMALLINT[] NOT NULL DEFAULT '{}',
  data JSONB NOT NULL DEFAULT '{}',
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT setup_wizard_step_check CHECK (current_step BETWEEN 1 AND 18)
);

-- =====================================================================================
-- 18. Quota « contacts / responsables » — suivi ligne 3
-- =====================================================================================
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS max_contacts INTEGER;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS max_storage_mb INTEGER;

-- =====================================================================================
-- 19. Intelligence, alertes, assistant IA — Art. 36-42
-- =====================================================================================
CREATE TABLE IF NOT EXISTS smart_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind VARCHAR(40) NOT NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'info',
  title VARCHAR(200) NOT NULL,
  detail TEXT,
  entity VARCHAR(40),
  entity_id UUID,
  status VARCHAR(20) NOT NULL DEFAULT 'nouveau',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_by UUID,
  acknowledged_at TIMESTAMPTZ,
  CONSTRAINT smart_alerts_severity_check CHECK (severity IN ('info', 'attention', 'critique')),
  CONSTRAINT smart_alerts_status_check CHECK (status IN ('nouveau', 'vu', 'traite', 'ignore'))
);
CREATE INDEX IF NOT EXISTS idx_smart_alerts_tenant ON smart_alerts (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID,
  title VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ai_messages_role_check CHECK (role IN ('user', 'assistant', 'system'))
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages (tenant_id, conversation_id, created_at);

-- =====================================================================================
-- 20. Notifications push (PWA) — suivi ligne 8
-- =====================================================================================
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  endpoint VARCHAR(500) NOT NULL,
  p256dh VARCHAR(200) NOT NULL,
  auth VARCHAR(100) NOT NULL,
  user_agent VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_uq UNIQUE (tenant_id, endpoint),
  CONSTRAINT push_subscriptions_user_fk FOREIGN KEY (user_id, tenant_id)
    REFERENCES users (id, tenant_id) ON DELETE CASCADE
);

-- =====================================================================================
-- 21. Sauvegarde : historique et intégrité — suivi ligne 9
-- =====================================================================================
CREATE TABLE IF NOT EXISTS backup_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID,
  kind VARCHAR(20) NOT NULL DEFAULT 'complet',
  status VARCHAR(20) NOT NULL DEFAULT 'en_cours',
  file_name VARCHAR(300),
  size_bytes BIGINT,
  sha256 CHAR(64),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  error TEXT,
  CONSTRAINT backup_runs_status_check CHECK (status IN ('en_cours', 'reussi', 'echec'))
);
CREATE INDEX IF NOT EXISTS idx_backup_runs_started ON backup_runs (started_at DESC);

-- =====================================================================================
-- 22. Sécurité : MFA, sessions cookie, politiques par ligne — suivi ligne 10
-- =====================================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_secret VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_recovery_codes TEXT[];

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID,
  user_id UUID NOT NULL,
  token_hash CHAR(64) NOT NULL,
  ip VARCHAR(64),
  user_agent VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  CONSTRAINT user_sessions_token_uq UNIQUE (token_hash)
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id, expires_at DESC);

-- =====================================================================================
-- 23. Permissions avancées : profils, droits par action, périmètres, validation — suivi ligne 4
-- =====================================================================================
CREATE TABLE IF NOT EXISTS custom_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  base_role VARCHAR(20) NOT NULL DEFAULT 'user',
  description VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT custom_roles_uq UNIQUE (tenant_id, code),
  CONSTRAINT custom_roles_base_check CHECK (base_role IN ('gerant', 'teacher', 'accountant', 'staff', 'user'))
);

CREATE TABLE IF NOT EXISTS role_action_permissions (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  role VARCHAR(40) NOT NULL,
  module VARCHAR(40) NOT NULL,
  action VARCHAR(40) NOT NULL,
  allowed BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (tenant_id, role, module, action)
);

CREATE TABLE IF NOT EXISTS permission_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  role VARCHAR(40) NOT NULL,
  module VARCHAR(40) NOT NULL,
  scope_type VARCHAR(20) NOT NULL,
  scope_value VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT permission_scopes_type_check CHECK (scope_type IN ('classe', 'niveau', 'periode', 'etablissement'))
);
CREATE INDEX IF NOT EXISTS idx_permission_scopes_role ON permission_scopes (tenant_id, role, module);

CREATE TABLE IF NOT EXISTS approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  action VARCHAR(60) NOT NULL,
  entity VARCHAR(40),
  entity_id UUID,
  payload JSONB,
  requested_by UUID,
  status VARCHAR(20) NOT NULL DEFAULT 'en_attente',
  decided_by UUID,
  decided_at TIMESTAMPTZ,
  comment VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT approval_requests_status_check CHECK (status IN ('en_attente', 'approuve', 'refuse'))
);
CREATE INDEX IF NOT EXISTS idx_approval_requests_tenant ON approval_requests (tenant_id, status, created_at DESC);

-- =====================================================================================
-- 24. Préférences d'affichage : thème et langue — Art. 47, 49
-- =====================================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS theme VARCHAR(10) NOT NULL DEFAULT 'clair';
ALTER TABLE users ADD COLUMN IF NOT EXISTS language VARCHAR(8) NOT NULL DEFAULT 'fr';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_theme_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_theme_check CHECK (theme IN ('clair', 'sombre', 'auto'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_language_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_language_check CHECK (language IN ('fr', 'en'));
  END IF;
END $$;
