-- 039 — Compteurs de limitation de débit partagés entre instances (additif).
-- RATE_LIMIT_STORE=postgres active ce mode : plusieurs instances derrière un répartiteur partagent alors le
-- même quota, au lieu d'en autoriser chacune le plafond complet.
--
-- La clé est (bucket, window_start) : une ligne par fenêtre et par clé. L'incrément est atomique
-- (INSERT … ON CONFLICT DO UPDATE), donc sans course entre instances.
-- Purge : les fenêtres passées ne servent plus ; un DELETE périodique (ou un index sur window_start) suffit.

CREATE TABLE IF NOT EXISTS rate_limit_hits (
  bucket VARCHAR(200) NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_hits_window ON rate_limit_hits (window_start);
