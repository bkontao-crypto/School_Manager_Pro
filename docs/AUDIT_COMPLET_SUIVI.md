# Audit complet — suivi d'exécution (lecture seule)

**Cadre :** `Audit_complet.md` (prompt officiel). Audit uniquement, sauf la correction critique autorisée par le commanditaire le 2026-12-13 (A-001, A-005, A-006), faite sur la branche `fix/resolution-fusion-lot-a`.
**Base auditée :** `main` au commit `5abd0a9` (2026-12-13). **Méthode :** lecture via le connecteur GitHub ; aucune exécution (ni `npm test`, ni migrations, ni serveur).
**Statuts :** FONCTIONNEL / PARTIEL / NON FONCTIONNEL / NON CONNECTÉ / NON TESTÉ / BLOQUÉ. Rien n'est « FONCTIONNEL » sans test exécuté.

## Couverture (lots 1 à 3 — 2026-12-13)
| Périmètre | Éléments | Inspectés | Statut |
|---|---|---|---|
| Inventaire racine, `docs/`, `scripts/`, `backend/src` | — | inventorié | Fait |
| Migrations (001 à 040) | 42 fichiers | exécuteur ; 008, 010, 023, 036_contract, 040 lus en entier | 36 autres non lus |
| Enregistrement des routes (`index.js`) | 1 | 1 | Corrigé sur branche, NON TESTÉ |
| Fichiers touchés par la fusion `51b9030` | 12 hors docs | 11 lus ; `README.md`, `.env.example` non lus | Résidus : seulement `index.js` et `permissions.js` |
| Modules `backend/src/modules/` | 52 | `attendances`, `students`, `settings`, `identity` lus | 48 non lus : NON TESTÉ |
| Chaînes frontend → API | — | 0 | Non commencé |
| Tests exécutés | — | 0 | Impossible dans cet environnement |

## Anomalies
| Id | Gravité | Fichier | Description | Statut |
|---|---|---|---|---|
| A-001 | Critique | `backend/src/index.js` | Résidus de fusion non résolus : JavaScript invalide. | **Corrigé sur `fix/resolution-fusion-lot-a`** (`e1ef69d`), à tester |
| A-006 | Critique | `backend/src/utils/permissions.js` | Résidu de fusion + `MODULES` déclaré deux fois. | **Corrigé** (`27b4c7b`), à tester |
| A-005 | Élevée | `backend/src/utils/contract.js` | Catalogue sans `discipline`, `events`, `tickets`, `consents`. | **Corrigé** (`5dfbc7a`), à tester |
| A-007 | Moyenne | `quota.js` / migrations | `tenants.max_contacts` est créée par la migration 040 (§18). Sur une base où 040 n'est pas appliquée, `POST /api/parents` échoue (erreur interne : colonne absente). | Clos pour le code ; **dépend de l'application de 040 en production** |
| A-002 | Moyenne | `docs/` | Résidus de fusion dans `ETAT_ACTUEL.md`, `ROADMAP_SUIVI.md`. | Corrigé (PR #13) |
| A-003 | Faible | `database/migrations/` | Doublons 036 et 037 : sans effet (tri par nom complet). | Clos |
| A-004 | Faible | `README.md`, `.env.example` | Non lus ; pas de risque d'exécution. | Ouvert |
| A-008 | **Élevée (à vérifier)** | migration 040 + `onlinePayments`, `securityCenter` | `payment_provider_config.api_key / api_secret / webhook_secret` et `users.mfa_secret` sont des colonnes texte simples : aucun chiffrement visible dans le schéma. À contrôler dans le code des modules concernés. | Ouvert |
| A-009 | Moyenne | migration 040 | Isolation par établissement (Art. 52) assurée par `tenant_id` mais, pour de nombreuses tables enfants (`payroll_lines`, `purchase_order_items`, `fleet_events`, `lms_lessons`, `lms_enrollments`, `council_decisions`, `job_applications`, `lms_progress`…), la clé étrangère vers le parent est sur `id` seul, sans clé composite `(id, tenant_id)`. La base n'empêche donc pas un enregistrement enfant d'un établissement de pointer le parent d'un autre : seul le code l'empêche. | Ouvert |
| A-010 | Moyenne | migration 040 §22 | Le titre annonce des « politiques par ligne » : aucune instruction `CREATE POLICY` dans 040. Le niveau RLS d'Art. 52 est non vérifié ailleurs (038 et 039 non lues). | Ouvert |
| A-011 | Faible | `settings.js` / `index.js` | `GET /settings/payment-providers` répond `enabled: false` et `pay-online` répond 503 (« non disponible »), alors que le module `/online-payments` (migration 040) est monté. Deux comportements contradictoires pour le même service. | Ouvert |
| A-012 | Faible | `settings.js` | Le rôle `staff` existe dans la matrice de permissions et la contrainte de `custom_roles`, mais pas dans la liste des rôles créables (`admin, gerant, teacher, accountant, user`). | Ouvert |
| A-013 | Faible | `students.js`, `index.js`, `quota.js` | Le quota « contacts » n'est contrôlé que sur `POST /parents` ; `POST /students/:id/parents` crée aussi des responsables sans ce contrôle. | Ouvert |

## Éléments non vérifiés
Exécution de tous les tests ; SQL des migrations non listées ci-dessus (dont 013, 036_vie_scolaire, 037, 038, 039) ; routes des 48 autres modules ; correspondance frontend/API ; permissions réelles ; tâches planifiées ; intégrations externes.

## Prochain lot
Lot 4 : migrations 038 et 039 (RLS, consentements, limitation de débit) ; modules `onlinePayments`, `securityCenter`, `access` (A-008) ; puis correspondance frontend/API.
