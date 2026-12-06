# État actuel — SCHOOL MANAGER PRO
**Date :** 2026-12-06 — **Branche de travail :** `lot-a-contrat-licence` (issue de `docs-directive-tokens`, elle-même issue de `refonte-ui-phase1`) — **Dernier état de code vérifié :** 2026-11-21, PR #3 fusionnée dans `main` (commit `8c59246`)

## Dernière intervention : Lot A, contrat et licence (code développé, NON testé)
Modules limités au contrat (Art. 9), modules de pack copiés à l'attribution (Art. 7), licence expirée en consultation seule, statuts essai et résilié, `GET /api/license`, API superadmin des modules, migration 036, tests unitaires `tests/unit/license-contract.test.js`. Détail, procédure de vérification et retour arrière : `docs/LOT_A_CONTRAT_LICENCE.md`. Suivi chiffré : `docs/SUIVI_FONCTIONNALITES.md` (fonctionnalité 15).

## À exécuter par le commanditaire avant de déclarer le lot « Testé »
`npm run backup`, `npm test`, `npm run migrate` sur une copie de la base, `npm run test:integration`, puis les 3 vérifications manuelles de la fiche. Communiquer les résultats et la liste des tests d'intégration en échec (ceux qui supposaient qu'une licence expirée refuse la connexion).

## Tests déclarés au 2026-11-21 (non rejoués depuis)
- Unitaires : 32/32 ; intégration : 122/122 ; recettes navigateur : phase1 18/18, messagerie 9/9, factures 10/10.

## Problèmes ouverts
- Déploiement Render : après fusion, exécuter `npm run migrate` sur la base de production ; Render suit `main`. État réel non vérifié le 2026-12-06. Ne pas fusionner le lot A dans `main` avant vérification.
- Branche `retrait-audit-cookies-traceurs` : décision de fusion en attente.
- Procédure : ZIP à chaque réponse et format du compte rendu (Avenant n°1 contre ancienne procédure) : arbitrage en attente. Le suivi des fonctionnalités et un lot par réponse sont tranchés.
- Isolation : schéma par client (mémoire du projet) ou clés composites (README) : le code utilise `tenant_id` ; à documenter.
- Quota « contacts / responsables » non défini ; « Aide & Support » non implémenté ; police Poppins à confirmer ; tablettes réelles non vérifiées.
- Factures : SMTP d'établissement réel non testé ; relance de file réservée au superadmin.
- Paiement en ligne Orange Money / Moov Money non configuré.
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` : non régénéré depuis la phase 2 ; suppression à confirmer par le commanditaire.

## Prochaine tâche
Résultats des vérifications du lot A, puis Lot B (permissions : droits par action et validation hiérarchique).
