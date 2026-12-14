# État actuel — SCHOOL MANAGER PRO

**Mis à jour :** 2026-12-14 — **Branche de travail :** `fix/audit-corrections` (issue de `fix/resolution-fusion-lot-a`, elle-même issue de `main` `5abd0a9`) — non fusionnée, **aucun test exécuté**
**Règle :** le code du dépôt fait foi. Les points « non vérifié » n'ont pas été contrôlés.

## Dernière intervention (correction des anomalies de l'audit, demandée par le commanditaire)
Rien n'a pu être exécuté dans l'environnement de l'agent (ni `node --check`, ni tests, ni migration) : toutes les corrections ci-dessous sont **développées, non testées**.

| Anomalie | Correction | Fichiers |
|---|---|---|
| A-001, A-005, A-006 | Conflits de fusion résolus ; catalogue de modules du contrat complété | `index.js`, `permissions.js`, `contract.js` (branche `fix/resolution-fusion-lot-a`) |
| A-008 | Secrets chiffrés AES-256-GCM (clés d'opérateurs de paiement, secret MFA) ; codes de secours MFA hachés. Anciennes valeurs en clair toujours lisibles, rechiffrées à la prochaine écriture | `utils/secretBox.js` (nouveau), `onlinePayments.js`, `securityCenter.js`, `utils/mfa.js` (nouveau), migration `041_widen_secret_columns.sql` (colonnes en TEXT, additive) |
| A-014 | Webhook de paiement public, monté avant l'analyseur JSON, signature HMAC calculée sur les octets reçus, limitation de débit | `index.js`, `onlinePayments.js` |
| A-015 | Liste et vérification des sauvegardes limitées à l'établissement ; fichiers en mode 0600 | `securityCenter.js` |
| A-017 | Sessions créées à la connexion (`user_sessions`, `sid` dans le jeton) ; session révoquée = jeton refusé ; déconnexion et changement de mot de passe terminent les sessions | `middleware/auth.js`, `modules/auth.js`, `middleware/session.js` |
| A-018 | `POST /online-payments/intents` exige l'écriture sur « payments » | `onlinePayments.js` |
| A-019 | URL d'opérateur : https obligatoire, adresses locales et privées refusées, pas de redirection | `onlinePayments.js` |
| A-020 | `PUT /config` conserve les valeurs omises du même opérateur ; changer d'opérateur n'hérite pas des clés de l'ancien | `onlinePayments.js` |
| A-021 | Simulation de paiement ignorée en production | `onlinePayments.js` |
| A-024 | MFA vérifiée à la connexion, **désactivée par défaut** (`MFA_ENFORCE_LOGIN=true` pour l'activer) car l'écran de connexion ne demande pas encore le code | `modules/auth.js`, `utils/mfa.js` |
| Autre | `POST /security/mfa/setup` refusé si la MFA est déjà active | `securityCenter.js` |

## À faire avant fusion (chez le commanditaire)
1. `node --check` sur les fichiers modifiés ; `npm test` ; `npm run test:integration` (base `_test`). Des tests existants peuvent devoir être adaptés (webhook et signature, lecture de `mfa_secret`, jetons avec `sid`).
2. `npm run backup`, puis `npm run migrate` (applique 036 à 041) sur une copie avant la production.
3. Définir `DATA_ENCRYPTION_KEY` en production (voir `.env.example`).
4. Écrire des tests pour : webhook signé via le serveur complet, révocation de session, filtre `tenant_id` des sauvegardes, refus d'URL privée.

## Anomalies restantes (non corrigées, décisions ou migrations à valider)
- **A-009** clés composites `(id, tenant_id)` manquantes sur de nombreuses tables enfants de 040 ; **A-010** politiques de sécurité par ligne absentes ; **A-023** `ON DELETE SET NULL` sur clés composites : exigent des migrations sur données existantes (Art. 64 et 68) : sauvegarde, test sur copie, autorisation expresse.
- **A-016** sauvegarde logique partielle (8 tables), pas de restauration depuis l'écran ; stockage par défaut dans le dossier de l'application (variable `BACKUP_DIR` à définir hors application).
- **A-022** reçus en ligne `OM-PAY-nnnnnn` hors de la série des reçus ; **A-011** `/settings/payment-providers` toujours « non disponible » ; **A-012** rôle `staff` non créable ; **A-013** quota contacts non contrôlé sur `POST /students/:id/parents` ; **A-004** `README.md` non relu.
- Interface de connexion : pas d'écran pour saisir `mfa_code` ; pas d'écran de gestion des sessions vérifié.

## Problèmes ouverts (hérités)
- Production (Render suit `main`) : possiblement en panne depuis le 2026-12-12 (conflits de fusion) ; non vérifié. Migrations 036 à 040 à appliquer.
- Lots A, B, C : vérifications manuelles à communiquer. `localStorage` (jeton) non migré vers le cookie seul. Rôle « user » (portail parent) : lecture des dossiers non retirée.
- Branches `retrait-audit-cookies-traceurs` (et `-v2`) : décision en attente. Arbitrage ZIP à chaque réponse ou en fin de phase : en attente.
- SMTP d'établissement, Orange / Moov Money réels, fournisseur de notifications : non configurés. `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` obsolète (non supprimé). Archivage `docs/archive/` non fait.
- Audit : lots 1 à 4 faits (environ 25 % du périmètre) ; reste le contrôle des 46 autres modules et de la correspondance interface/API.

## Prochaine tâche
Tests locaux de `fix/audit-corrections` ; si réussis, fusion (d'abord `fix/resolution-fusion-lot-a`, puis cette branche) sur autorisation ; ensuite décision sur A-009, A-010 et A-023, puis reprise de l'audit.
