# Audit complet — suivi d'exécution (lecture seule)

**Cadre :** `Audit_complet.md` (prompt officiel). Audit uniquement : aucun code, aucune migration, aucune donnée modifiés. Corrections après validation du rapport par le commanditaire.
**Base auditée :** `main` au commit `5abd0a9` (2026-12-13). **Méthode :** lecture via le connecteur GitHub ; aucune exécution (ni `npm test`, ni migrations, ni serveur).
**Statuts :** FONCTIONNEL / PARTIEL / NON FONCTIONNEL / NON CONNECTÉ / NON TESTÉ / BLOQUÉ. Rien n'est « FONCTIONNEL » sans test exécuté.

## Couverture (lots 1 et 2 — 2026-12-13)
| Périmètre | Éléments | Inspectés | Statut |
|---|---|---|---|
| Inventaire racine, `docs/`, `scripts/`, `backend/src`, `utils/`, `modules/` | — | inventorié | Fait |
| Migrations (liste 001 à 040) | 42 fichiers | liste + exécuteur `scripts/migrate.js` | Contenu SQL non inspecté |
| Enregistrement des routes (`backend/src/index.js`) | 1 | 1 | **NON FONCTIONNEL (A-001)** |
| Fichiers touchés par la fusion `51b9030` | 12 (hors docs) | `config.js`, `quota.js`, `http.js`, `index.js`, `permissions.js` lus | `config.js`, `quota.js`, `http.js` sains ; `index.js`, `permissions.js` défectueux |
| Fichiers restant à lire pour A-004 | — | `security.js`, `identity.js`, `settings.js`, `students.js`, `attendances.js`, `README.md`, `.env.example` | Non inspectés |
| Modules `backend/src/modules/` | 52 fichiers | 0 lus en détail | NON TESTÉ |
| Chaînes frontend → API | — | 0 | Non commencé |
| Tests exécutés | — | 0 | Impossible dans cet environnement |

## Anomalies
| Id | Gravité | Fichier | Description | Cause | Solution recommandée (non appliquée) |
|---|---|---|---|---|---|
| A-001 | **Critique** | `backend/src/index.js` | Lignes de conflit de fusion non résolues (`<lot-a-contrat-licence`, `lot-a-contrat-licence`, `main`) en deux endroits : JavaScript invalide, le serveur ne peut pas démarrer. | Fusion `main` → `lot-a-contrat-licence` (`51b9030`, interface web GitHub), puis PR #5 dans `main`. | Résoudre en gardant les deux côtés utiles : `enforceReadOnlyLicense`, contrôle `foreign_tenant`, `/license`, quota `contacts`, blocs parent et `/broadcasts`. Vérifier par `node --check`. |
| A-006 | **Critique** | `backend/src/utils/permissions.js` | Même résidu de fusion. En plus, `MODULES` est déclaré deux fois : importé depuis `./contract` ligne 15, puis `const MODULES = {…}` : erreur « Identifier 'MODULES' has already been declared », indépendante de l'affichage des marqueurs. Tout module qui charge `permissions.js` (donc `index.js`) échoue. | Même fusion. | Supprimer la déclaration locale et compléter le catalogue de `contract.js` (voir A-005). |
| A-005 | Élevée | `backend/src/utils/contract.js` | Le catalogue `MODULES` ne contient pas `discipline`, `events`, `tickets`, `consents` (présents dans la version locale de `permissions.js`). `normalizeModules` rejetterait ces modules comme « inconnus » et le superadmin ne pourrait pas les inclure dans un contrat. | Lot A et lot « vie scolaire » développés en parallèle. | Ajouter les 4 clés à `contract.js` ; écrire un test dédié. Impact : contrats existants avec liste explicite de modules (ces 4 modules refusés par `module_not_in_contract`). |
| A-002 | Moyenne | `docs/ETAT_ACTUEL.md`, `docs/ROADMAP_SUIVI.md` | Mêmes résidus. | Même fusion. | **Corrigé** (PR #13). |
| A-003 | Faible | `database/migrations/` | Deux fichiers 036 et deux 037. L'exécuteur trie par nom complet : 036_contract…, 036_vie_scolaire, 037_action…, 037_attendance…, sans collision. | Numérotation parallèle de deux branches. | Aucun correctif requis ; renuméroter seulement avec autorisation spécifique. Vérifier l'absence de dépendance entre les deux 036. |
| A-004 | À instruire | fichiers listés ci-dessus comme non inspectés | Présence éventuelle des mêmes résidus. | — | Contrôle local `git grep -n "<<<<<<<\|>>>>>>>"` sur tout le dépôt. |
| A-007 | À vérifier | `quota.js` / migrations | Le quota « contacts » lit `tenants.max_contacts` : existence de la colonne dans les migrations non vérifiée. | — | Rechercher la colonne dans 036 à 040. |

## Éléments non vérifiés
Exécution des tests sur `main` (le dépôt ne peut pas démarrer en l'état si A-001 et A-006 sont confirmés), contenu des migrations, routes des 52 modules, correspondance frontend/API, permissions réelles, tâches planifiées, intégrations externes.

## Prochain lot
Lire les 7 fichiers restants de A-004, vérifier A-007 (colonne `max_contacts`), puis lot 3 : routes module par module et SQL des migrations 036 à 040.
