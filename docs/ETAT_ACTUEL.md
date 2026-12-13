# État actuel — SCHOOL MANAGER PRO

**Mis à jour :** 2026-12-13 — **Branche de travail :** `fix/resolution-fusion-lot-a` (issue de `main`, commit `5abd0a9`) — non fusionnée, en attente de tests locaux
**Règle :** le code du dépôt fait foi ; ce fichier peut être en retard. Les points marqués « non vérifié » n'ont pas été contrôlés à cette date.

## Dernière intervention
Correction des conflits de fusion laissés dans `main` par la PR #5 (lot A) — anomalies A-001, A-005, A-006 de `docs/AUDIT_COMPLET_SUIVI.md` (branche `audit-complet`) :
- `backend/src/index.js` : lignes de conflit retirées ; conservés ensemble `enforceReadOnlyLicense`, le cloisonnement `foreign_tenant`, la route `/license` et le quota `contacts` (commit `e1ef69d`).
- `backend/src/utils/permissions.js` : résidu retiré et déclaration locale en double de `MODULES` supprimée (le catalogue vient de `./contract`) (commit `27b4c7b`).
- `backend/src/utils/contract.js` : catalogue complété par `discipline`, `events`, `tickets`, `consents` (commit `5dfbc7a`).
**Non vérifié :** aucun test, ni `node --check`, n'a pu être exécuté dans l'environnement de l'agent. À faire localement avant toute fusion : `node --check backend/src/index.js`, `node --check backend/src/utils/permissions.js`, `npm test`, `npm run test:integration`, démarrage du serveur.

## Situation du dépôt (constatée dans GitHub le 2026-12-13)
- `main` (commit `5abd0a9`) contient les lots 2 et 3 (PR #10), le lot A (PR #5) et la continuité documentaire (PR #13). Dans cet état, `index.js` et `permissions.js` sont invalides (voir ci-dessus) : le serveur de `main` ne démarre pas tant que la correction n'est pas fusionnée.
- Migrations 001 à 040. Doublons de numéros 036 et 037 sans effet : l'exécuteur trie par nom de fichier complet.
- Fichiers lus et sains : `config.js`, `quota.js`, `http.js`, `security.js`, `auth.js`, `attendances.js`, `students.js`, `settings.js`, `identity.js`. `README.md` et `.env.example` non contrôlés.
- v2.27.0 (migration 040) : correctif `5a5aebc` (`fix/v2.27.0-erreurs-affichage`) : fusion non vérifiée.

## Tests (déclarés par les commits, non rejoués)
- Branche `fix/v2.27.0-erreurs-affichage` (2026-12-06) : unitaires 32/32 ; intégration 159/159. Aucun test sur `main` après fusion du lot A.

## Problèmes ouverts
- Production (Render suit `main`) : possiblement en panne depuis la fusion du 2026-12-12 ; non vérifié. Migrations 036 à 040 à appliquer (`npm run backup` puis `npm run migrate`).
- Colonne `tenants.max_contacts` (quota contacts) : existence non vérifiée (A-007).
- Contrats avec liste explicite de modules : les 4 nouveaux modules (discipline, événements, tickets, consentements) n'y figurent pas tant que le superadmin ne les ajoute pas ; refus `module_not_in_contract` attendu.
- Rôle `staff` : présent dans la matrice de permissions, absent de la liste des rôles créables (`settings.js`) : à clarifier.
- Lots A, B, C : vérifications manuelles des fiches `LOT_A`, `LOT_B`, `LOT_C` à communiquer.
- Interface non migrée vers le cookie de session (`localStorage`). Rôle « user » (portail parent) : lecture des dossiers non retirée, décision à trancher.
- Branches `retrait-audit-cookies-traceurs` (et `-v2`) : décision de fusion en attente.
- Procédure : ZIP à chaque réponse (Avenant n°1) contre fin de phase (`PROCEDURE_AGENT.md`) : arbitrage en attente.
- Isolation : schéma par client ou `tenant_id` / clés composites : à documenter.
- SMTP d'établissement, paiement Orange / Moov Money, fournisseur de notifications réel : non configurés.
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` obsolète (non supprimé) ; archivage dans `docs/archive/` non fait.
- Audit complet : lots 1 et 2 faits ; lot 3 (routes des modules, SQL des migrations 036 à 040) à faire.

## Prochaine tâche
Tests locaux de la branche `fix/resolution-fusion-lot-a` (commandes ci-dessus) ; si réussis, fusion dans `main` sur autorisation, puis audit lot 3.
