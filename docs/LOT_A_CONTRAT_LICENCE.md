# Lot A — Contrat et licence

**Branche :** `lot-a-contrat-licence` (issue de `docs-directive-tokens`) — **Date :** 2026-12-06  
**Statut :** développé, **non testé** (aucune exécution possible côté agent). Migration 036 non appliquée.

## Ce que fait le lot

1. **Modules limités au contrat (Art. 9).** `tenants.modules` (NULL = tous les modules). Un module hors contrat est refusé (403, code `module_not_in_contract`) pour tous les rôles, administrateur compris, quelles que soient les dérogations stockées. La matrice effective et `/auth/me` reflètent le contrat.
2. **Modules d'un pack (Art. 7).** `plans.modules` sert de modèle : un trigger copie les modules du pack sur l'établissement à la création ou au changement de pack. Modifier un pack ne modifie pas les contrats existants.
3. **Licence expirée : consultation seule.** La connexion reste possible ; toute écriture sous `/api` métier est refusée (403, code `license_read_only`). Les routes d'authentification (changement de mot de passe, mot de passe oublié) restent utilisables.
4. **Statuts de contrat (Art. 6).** Stockés : `preparation`, `trial` (essai), `active`, `suspended`, `terminated` (résilié, final). Calculés : `expiring` (en attente de renouvellement, 30 jours) et `expired`. Suspendu et résilié bloquent l'accès ; la réactivation d'un contrat résilié est refusée.
5. **Interface API.** `GET /api/license` (état, fin, modules du contrat) pour l'établissement connecté.

## API superadmin ajoutée (sous `/api/platform`)

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/modules` | Catalogue des modules |
| GET, PUT | `/plans/:id/modules` | Modèle de modules d'un pack ; corps `{ "modules": [..] }` ou `null` (tous) |
| GET, PUT | `/tenants/:id/modules` | Modules du contrat d'un établissement |
| POST | `/tenants/:id/terminate` | Résiliation (`reason` facultatif), statut final |
| PUT | `/tenants/:id/contract-status` | `preparation`, `trial` ou `active` |
| POST | `/tenants/:id/reactivate` | Garde : refusée si résilié (traitement habituel sinon) |

Chaque action est journalisée (`platform.plan_modules`, `platform.tenant_modules`, `platform.tenant_terminate`, `platform.tenant_status`).

## Fichiers

- Ajoutés : `database/migrations/036_contract_modules_license_states.sql`, `backend/src/utils/contract.js`, `backend/src/modules/license.js`, `backend/src/modules/platformContract.js`, `tests/unit/license-contract.test.js`.
- Modifiés : `backend/src/utils/license.js`, `backend/src/utils/permissions.js`, `backend/src/middleware/auth.js`, `backend/src/index.js`, `package.json` (script `test`), documentation.

## Procédure de vérification (à exécuter sur votre machine)

1. Sauvegarde : `npm run backup`.
2. Récupérer la branche : `git fetch && git checkout lot-a-contrat-licence`.
3. Tests unitaires : `npm test`. Attendu : tous les tests passent, dont `license-contract.test.js` (7 tests).
4. Migration **sur une copie** de la base : `npm run migrate` (036). Attendu : aucune erreur ; les établissements existants gardent `modules = NULL` (tous les modules).
5. Tests d'intégration : `npm run test:integration`. Attendu : tout passe **sauf** d'éventuels tests qui supposaient qu'une licence expirée refuse la connexion ou la requête (403 `license_expired`) : le comportement validé est désormais la consultation seule. Communiquer la liste des tests en échec.
6. Vérifications manuelles : (a) `PUT /api/platform/tenants/:id/modules` avec `["students"]` puis `GET /api/payments` avec l'administrateur de l'établissement → 403 `module_not_in_contract` ; (b) fin de licence dans le passé puis `POST /api/students` → 403 `license_read_only`, `GET /api/students` → 200 ; (c) `POST /api/platform/tenants/:id/terminate` puis connexion → 403 `tenant_terminated`, puis `reactivate` → 409.

## Retour arrière

Annuler la fusion du lot ; pour la base : voir l'en-tête de la migration 036 (suppression du trigger, des colonnes `modules` et de la contrainte `tenants_status_check`). Aucune donnée existante n'est modifiée par la migration.

## Limites connues et reste à faire

- « En préparation » n'est pas encore bloquant : la valeur par défaut de `tenants.status` est `preparation` et le seed ou les tests peuvent créer des établissements sans statut ; à activer après revue.
- `/api/stats` n'est pas filtré par module : les chiffres d'un module hors contrat peuvent encore y apparaître.
- Le tableau de bord superadmin compte un contrat résilié comme « actif » et l'export CSV n'a pas de libellé pour les nouveaux états (`platform.js` non modifié).
- Les nouveaux libellés d'actions du journal (`platform.tenant_modules`, etc.) s'affichent bruts dans l'interface.
- Interface (bannière de consultation seule, masquage des modules hors contrat, écran superadmin des modules) et demande de renouvellement : non réalisées.
- Le contrôle de quota (élèves, utilisateurs) est inchangé.
