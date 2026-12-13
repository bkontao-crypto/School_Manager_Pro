# Audit complet — suivi d'exécution (lecture seule)

**Cadre :** `Audit_complet.md` (prompt officiel). Audit uniquement, sauf la correction critique autorisée le 2026-12-13 (A-001, A-005, A-006), faite sur la branche `fix/resolution-fusion-lot-a`.
**Base auditée :** `main` au commit `5abd0a9` (2026-12-13). **Méthode :** lecture via le connecteur GitHub ; aucune exécution (ni `npm test`, ni migrations, ni serveur).
**Statuts :** FONCTIONNEL / PARTIEL / NON FONCTIONNEL / NON CONNECTÉ / NON TESTÉ / BLOQUÉ. Rien n'est « FONCTIONNEL » sans test exécuté.

## Couverture (lots 1 à 4 — 2026-12-13)
| Périmètre | Éléments | Inspectés | Statut |
|---|---|---|---|
| Inventaire racine, `docs/`, `scripts/`, `backend/src` | — | inventorié | Fait |
| Migrations (001 à 040) | 42 fichiers | exécuteur ; 006, 008, 010, 013, 023, 036_contract, 038, 040 lus | 034 autres non lus (dont 039) |
| Enregistrement des routes (`index.js`) | 1 | 1 | Corrigé sur branche, NON TESTÉ |
| Fichiers touchés par la fusion `51b9030` | 12 hors docs | 11 lus ; `README.md`, `.env.example` non lus | Résidus : seulement `index.js` et `permissions.js` |
| Modules `backend/src/modules/` | 52 | `attendances`, `students`, `settings`, `identity`, `onlinePayments`, `securityCenter` lus | 46 non lus : NON TESTÉ |
| Chaînes frontend → API | — | 0 | Non commencé |
| Tests exécutés | — | 0 | Impossible dans cet environnement |

## Anomalies
| Id | Gravité | Fichier | Description | Statut |
|---|---|---|---|---|
| A-001 | Critique | `backend/src/index.js` | Résidus de fusion : JavaScript invalide. | **Corrigé sur `fix/resolution-fusion-lot-a`** (`e1ef69d`), à tester |
| A-006 | Critique | `backend/src/utils/permissions.js` | Résidu de fusion + `MODULES` déclaré deux fois. | **Corrigé** (`27b4c7b`), à tester |
| A-005 | Élevée | `backend/src/utils/contract.js` | Catalogue sans `discipline`, `events`, `tickets`, `consents`. | **Corrigé** (`5dfbc7a`), à tester |
| A-007 | Moyenne | `quota.js` / migration 040 | `tenants.max_contacts` créée par 040 §18 : sans 040, `POST /api/parents` échoue. | Clos côté code ; dépend de l'application de 040 |
| A-002 | Moyenne | `docs/` | Résidus de fusion. | Corrigé (PR #13) |
| A-003 | Faible | migrations | Doublons 036 et 037 sans effet. | Clos |
| A-004 | Faible | `README.md`, `.env.example` | Non lus. | Ouvert |
| A-008 | **Élevée (confirmée)** | `onlinePayments.js`, `securityCenter.js`, migrations 040 | `api_key`, `api_secret`, `webhook_secret`, `mfa_secret` et les codes de secours MFA sont stockés et lus en clair (aucun chiffrement ni hachage). | Ouvert |
| A-014 | **Élevée** | `index.js` + `onlinePayments.js` | La route `/api/online-payments/webhook/:provider` est montée derrière `requireAuth` et `requireActiveAccount` : l'opérateur, sans jeton, reçoit 401 (l'exception `foreign_tenant` du code ne sert donc à rien). De plus `express.json` global consomme le corps avant `express.raw` : la signature HMAC est calculée sur un JSON re-sérialisé, pas sur les octets reçus. Confirmation automatique des paiements : NON FONCTIONNEL ; restent la simulation et le rapprochement manuel. | Ouvert |
| A-015 | **Élevée** | `securityCenter.js` | `GET /security/backups` et `/backups/:id/verify` lisent `backup_runs` sans filtre `tenant_id` : un administrateur voit les sauvegardes (noms de fichier, tailles, empreintes) de tous les établissements. Violation de l'isolation (Art. 52). | Ouvert |
| A-017 | **Élevée (à confirmer par `middleware/session.js`)** | `auth.js`, `securityCenter.js` | La révocation d'une session (`DELETE /security/sessions/:id`) met à jour `user_sessions`, mais `auth.js` ne consulte jamais cette table : le jeton reste valide jusqu'à son expiration. La fonction annoncée « sessions révocables » n'a, d'après le code lu, aucun effet. | Ouvert |
| A-016 | Moyenne | `securityCenter.js` | La « sauvegarde complète » n'exporte que 8 tables (`students`, `classes`, `teachers`, `grades`, `attendances`, `payments`, `documents`, `staff`), est écrite par défaut dans le dossier de l'application (`storage/backups`, Art. 54 demande un emplacement hors application), n'est pas chiffrée, et il n'existe ni restauration ni test de restauration. Le « contrôle d'intégrité » ne vérifie que l'empreinte du fichier. | Ouvert |
| A-018 | Moyenne | `index.js` / `onlinePayments.js` | `POST /online-payments/intents` n'a pas de `requireWrite('payments')` (`gateRead` ne contrôle que les GET) : tout rôle connecté de l'établissement, hors parent, peut déclencher une demande de paiement auprès de l'opérateur. | Ouvert |
| A-019 | Moyenne | `onlinePayments.js` | `base_url` (saisie par l'administrateur) sert à un appel serveur sortant avec la clé en en-tête : risque de requête vers une adresse interne (SSRF) ; aucune restriction visible. | Ouvert |
| A-021 | Moyenne | `onlinePayments.js` | `PAYMENTS_SIMULATE=true` permet à un administrateur de confirmer de faux paiements ; aucune interdiction en production (`NODE_ENV`). | Ouvert |
| A-009 | Moyenne | migration 040 | Nombreuses tables enfants (`payroll_lines`, `purchase_order_items`, `fleet_events`, `lms_lessons`, `lms_enrollments`, `council_decisions`, `job_applications`, `lms_progress`…) liées à leur parent par `id` seul, sans clé composite `(id, tenant_id)`, contrairement à l'objectif de 013 (M6). | Ouvert |
| A-010 | Moyenne | migrations 013, 038, 040 | Aucune politique de sécurité au niveau des lignes (`CREATE POLICY`) dans les fichiers lus ; 040 §22 l'annonce dans son titre. 039 non lue. | Ouvert |
| A-020 | Faible | `onlinePayments.js` | `payment_provider_config` a pour clé `tenant_id` seul : un seul opérateur par établissement ; chaque `PUT /config` remplace tout (une clé omise est effacée). | Ouvert |
| A-022 | Faible | `onlinePayments.js` | Reçus des paiements en ligne `OM-PAY-nnnnnn` (aussi pour Moov), hors de la série `R-AAAA-nnnnnn` des autres reçus (Art. 23). | Ouvert |
| A-023 | Faible | migrations 038, 040 | Clés étrangères composites avec `ON DELETE SET NULL` (`minor_record_access`, `payment_intents`, `lms_courses`) : la suppression physique de la ligne référencée tenterait de mettre `tenant_id` (NOT NULL) à NULL et échouerait. | Ouvert |
| A-011 | Faible | `settings.js` / `index.js` | `/settings/payment-providers` répond « non disponible » alors que `/online-payments` est monté. | Ouvert |
| A-012 | Faible | `settings.js` | Rôle `staff` absent de la liste des rôles créables. | Ouvert |
| A-013 | Faible | `students.js`, `quota.js` | Quota « contacts » non contrôlé sur `POST /students/:id/parents`. | Ouvert |

## Éléments non vérifiés
Exécution de tous les tests ; application de la MFA à la connexion (`modules/auth.js`) ; création des lignes `user_sessions` (`middleware/session.js`) ; comportement de `audit()` appelé avec un faux `req` (webhook) ; SQL des autres migrations (dont 039) ; routes des 46 autres modules ; correspondance frontend/API ; permissions réelles ; tâches planifiées.

## Prochain lot
Lot 5 : `middleware/session.js`, `modules/auth.js`, `utils/audit.js` (A-017, MFA, audit du webhook) ; modules `access`, `actionPermissions`, `consents` ; migration 039 ; puis correspondance frontend/API.
