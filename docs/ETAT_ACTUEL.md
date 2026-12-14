# État actuel — SCHOOL MANAGER PRO

**Mis à jour :** 2026-12-14 — **Branche de travail :** `fix/audit-corrections` (issue de `fix/resolution-fusion-lot-a`, elle-même issue de `main` `5abd0a9`) — non fusionnée, **aucun test exécuté**
**Règle :** le code du dépôt fait foi. Les points « non vérifié » n'ont pas été contrôlés.

## Dernière intervention : correction de toutes les anomalies de l'audit (décisions du commanditaire du 2026-12-14)
Rien n'a pu être exécuté dans l'environnement de l'agent (ni `node --check`, ni tests, ni migration) : tout ce qui suit est **développé, non testé**.

| Anomalie | Correction | Fichiers |
|---|---|---|
| A-001, A-005, A-006 | Conflits de fusion résolus ; catalogue de modules du contrat complété | `index.js`, `permissions.js`, `contract.js` (branche `fix/resolution-fusion-lot-a`) |
| A-008 | Secrets chiffrés AES-256-GCM (clés d'opérateurs, secret MFA) ; codes de secours MFA hachés ; anciennes valeurs en clair lisibles | `utils/secretBox.js`, `utils/mfa.js`, `onlinePayments.js`, `securityCenter.js`, migration 041 |
| A-009 | Clés composites `(colonne, tenant_id)` additives, en `NOT VALID` (données existantes non bloquées) sur 14 liens parent-enfant de la migration 040 | migration 042 |
| A-010 | Politiques RLS `smp_tenant_isolation` **créées mais non activées** ; fonctions `smp_rls_enable()` / `smp_rls_disable()` ; procédure et prérequis documentés | migration 043, `docs/RLS_ACTIVATION.md` |
| A-011 | `/settings/payment-providers` reflète la configuration réelle (sans secret) | `settings.js` |
| A-012 | Rôle `staff` créable (accepté par la base depuis la migration 029) | `settings.js` |
| A-013 | Quota « contacts » aussi appliqué à la création d'un responsable depuis la fiche élève | `students.js` |
| A-014 | Webhook de paiement public, avant l'analyseur JSON, signature sur les octets reçus, limitation de débit | `index.js`, `onlinePayments.js` |
| A-015 | Sauvegardes limitées à l'établissement ; fichiers en mode 0600 | `securityCenter.js` |
| A-016 (partiel) | `BACKUP_DIR` documenté « hors application » ; reste l'export à 8 tables, sans restauration depuis l'écran | `securityCenter.js`, `.env.example` |
| A-017 | Sessions créées à la connexion, révoquées à la déconnexion, à la révocation, au changement et à la réinitialisation de mot de passe (y compris par l'administrateur) ; jeton refusé si session révoquée | `middleware/auth.js`, `modules/auth.js`, `middleware/session.js`, `settings.js` |
| A-018, A-019, A-020, A-021 | Écriture « payments » exigée ; URL d'opérateur https non privée ; config partielle sûre ; simulation ignorée en production | `onlinePayments.js` |
| A-022 | Reçus en ligne dans la série `R-AAAA-nnnnnn` | `onlinePayments.js` |
| A-023 | `SET NULL (colonne)` sur les clés composites existantes (PostgreSQL 15 ou plus ; sinon inchangé) | migration 042 |
| A-024 | MFA vérifiée à la connexion, **désactivée par défaut** (`MFA_ENFORCE_LOGIN=true` pour l'activer) | `modules/auth.js` |
| A-004 | `README.md` relu : sans résidu ; mis à jour | `README.md` |

## À faire avant fusion (chez le commanditaire)
1. `node --check` sur les fichiers modifiés ; `npm test` ; `npm run test:integration` (base `_test`). Des tests existants peuvent devoir être adaptés (webhook et signature, lecture de `mfa_secret`, jetons avec `sid`, rôles créables, numéro de reçu `OM-…`, réponse de `/settings/payment-providers`).
2. `npm run backup`, puis `npm run migrate` (applique 036 à 043) sur une **copie** avant la production. La migration 042 crée des clés `NOT VALID` ; les valider plus tard par `ALTER TABLE … VALIDATE CONSTRAINT …` après contrôle des données.
3. Définir `DATA_ENCRYPTION_KEY` et `BACKUP_DIR` (hors application) en production.
4. Écrire des tests pour : webhook signé via l'application complète, révocation de session, filtre `tenant_id` des sauvegardes, refus d'URL privée, quota contacts, clés composites (insertion croisée refusée).

## Points ouverts
- Interface : écran de connexion sans champ `mfa_code` ; liste déroulante des rôles à vérifier pour `staff` ; écran des sessions non vérifié.
- RLS : à activer plus tard, après adaptation de `utils/db.js` (contexte par requête) et des accès inter-établissements.
- A-016 : sauvegarde logique partielle, pas de restauration depuis l'écran (utiliser `npm run backup` / `npm run restore`).
- Production (Render suit `main`) : possiblement en panne depuis le 2026-12-12 (conflits de fusion) ; non vérifié. Migrations 036 à 043 à appliquer.
- Hérités : lots A, B, C à vérifier manuellement ; jeton dans `localStorage` ; rôle « user » (lecture des dossiers) ; branches `retrait-audit-cookies-traceurs` (et `-v2`) ; arbitrage ZIP à chaque réponse ou en fin de phase ; SMTP, Orange / Moov Money réels, fournisseur de notifications non configurés ; `SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` obsolète ; archivage `docs/archive/` non fait.
- Audit : lots 1 à 4 faits (environ 25 % du périmètre) ; reste le contrôle des 46 autres modules et de la correspondance interface/API.

## Prochaine tâche
Tests locaux ; si réussis, fusion de `fix/resolution-fusion-lot-a` puis de `fix/audit-corrections` dans `main` sur autorisation ; puis reprise de l'audit (modules restants, interface/API).
