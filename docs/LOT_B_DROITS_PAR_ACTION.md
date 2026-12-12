# Lot B — Droits par action

**Branche :** `lot-a-contrat-licence` (commune avec le lot A) — **Date :** 2026-12-06  
**Statut :** développé, **non testé**. Migration 037 non appliquée. Dépend de la migration 036 (lot A).

## Ce que fait le lot

1. **Droits par action (Art. 11).** Un registre d'actions sensibles (`backend/src/utils/actionRules.js`). Première action : `payments.cancel` (annuler un paiement encaissé). Par défaut : administrateur seulement ; l'administrateur peut l'accorder à un rôle précis (ex. comptable) ou la retirer. Le droit sur l'action s'ajoute à l'écriture sur le module : il ne la remplace pas.
2. **Respect du contrat (Art. 9).** Une action dont le module n'est pas au contrat est refusée et ne peut pas être accordée (422).
3. **Annulation de paiement avec motif (Art. 23).** `POST /api/payments/:id/cancel` avec `{ "reason": "…" }` (5 à 300 caractères). Le paiement n'est jamais supprimé : statut `annule`, motif, auteur et date conservés, reçu conservé. Refusé si le paiement est déjà annulé (409) ou affecté à des factures (409 : retirer d'abord les affectations). Tracé dans le journal (`payment.cancel`).
4. **Réglage par l'administrateur.** `GET /api/settings/action-permissions` (matrice des actions par rôle, avec le défaut) et `PUT /api/settings/action-permissions` avec `{ "role", "action", "allowed": true | false | null }` (`null` rétablit le défaut). Tracé (`permission.action_update`).

## Fichiers

- Ajoutés : `database/migrations/037_action_permissions_payment_cancel.sql`, `backend/src/utils/actionRules.js`, `backend/src/utils/actions.js`, `backend/src/modules/actionPermissions.js`, `tests/unit/actions.test.js`.
- Modifiés : `backend/src/modules/payments.js` (route d'annulation ; la liste renvoie `cancel_reason` et `cancelled_at`), `backend/src/index.js`, `package.json` (script `test`).

## Procédure de vérification (sur votre machine, après le lot A)

1. `npm run backup`, puis `git checkout lot-a-contrat-licence`.
2. `npm test` : attendu, tous les tests passent, dont `actions.test.js` (7 tests).
3. `npm run migrate` sur une **copie** de la base (036 puis 037).
4. `npm run test:integration` : noter les échecs éventuels (liste des paiements avec les nouvelles colonnes, licence expirée).
5. Manuel : (a) avec le comptable, `POST /api/payments/:id/cancel` → 403 `action_forbidden` ; (b) l'administrateur accorde l'action (`PUT /api/settings/action-permissions` avec `role: accountant`, `action: payments.cancel`, `allowed: true`) puis le comptable annule avec un motif → 200, statut `annule` ; (c) même requête sans motif → 400 ; (d) annuler deux fois → 409 ; (e) paiement affecté à une facture → 409.

## Retour arrière

Voir l'en-tête de la migration 037 (suppression de la table `action_permissions` et des trois colonnes de `payments`). Annuler la fusion du lot. Aucun paiement existant n'est modifié par la migration.

## Limites et reste à faire

- Une seule action est branchée. Valider, exporter, supprimer, approuver et les autres opérations sensibles sont à brancher une à une.
- Pas de validation hiérarchique en deux temps (demande puis approbation par un supérieur) : seul le droit dédié est contrôlé.
- Pas de rôle « caissier » distinct : le comptable est le rôle financier existant.
- Le tableau d'interface pour régler ces droits n'existe pas encore (API seulement).
- Un paiement annulé reste visible dans la liste (filtre `status=annule`) ; les états financiers qui le comptent doivent être revérifiés dans les rapports.
