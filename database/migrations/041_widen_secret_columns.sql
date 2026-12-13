-- 041 : élargissement des colonnes de secrets (additif, aucune donnée modifiée).
-- Les secrets sont désormais chiffrés (AES-256-GCM, voir backend/src/utils/secretBox.js) : le texte chiffré est plus long que le clair.
-- VARCHAR(n) -> TEXT ne modifie aucune valeur existante et ne réécrit pas les données.
-- Retour arrière : sans objet tant que les valeurs chiffrées dépassent l'ancienne longueur ; sinon
--   ALTER TABLE users ALTER COLUMN mfa_secret TYPE VARCHAR(64); (après avoir déchiffré les valeurs).

ALTER TABLE users ALTER COLUMN mfa_secret TYPE TEXT;
ALTER TABLE payment_provider_config ALTER COLUMN api_key TYPE TEXT;
ALTER TABLE payment_provider_config ALTER COLUMN api_secret TYPE TEXT;
ALTER TABLE payment_provider_config ALTER COLUMN webhook_secret TYPE TEXT;
