# État actuel — SCHOOL MANAGER PRO
**Date :** 2026-12-06 — **Branche documentaire :** `docs-directive-tokens` (créée à partir de `refonte-ui-phase1`) — **Dernier état de code documenté :** 2026-11-21, branche `refonte-ui-phase1`, PR #3 fusionnée dans `main` le 2026-11-21 (commit de fusion `8c59246`)

## Dernière intervention (documentaire, aucun code modifié)
Mise en place du suivi des fonctionnalités partielles et non faites avec taux de réalisation : `docs/SUIVI_FONCTIONNALITES.md`. `PROCEDURE_AGENT.md` et `ROADMAP_SUIVI.md` y renvoient. Ce suivi est joint à chaque livraison (décision du commanditaire du 2026-12-06). Aucun test exécuté lors de cette intervention.

## Dernière phase de code terminée et vérifiée (état du 2026-11-21)
Modules financiers, premier périmètre : factures familiales, affectation des paiements, PDF de facture et envoi aux responsables (migration 035, API /api/invoices, onglet Finances › Factures). Détail : `RAPPORT_TESTS_PHASE1.md` section 19.

## Tests exécutés (déclarés au 2026-11-21, non rejoués le 2026-12-06)
- Unitaires : 32/32
- Intégration (PostgreSQL de test, migrations rejouées) : 122/122
- Recettes navigateur : phase1 18/18, messagerie 9/9, factures 10/10

## Problèmes ouverts
- Déploiement Render : après fusion, exécuter `npm run migrate` sur la base de production (migrations 035 et suivantes) ; Render suit `main`. État réel du déploiement non vérifié le 2026-12-06.
- Branche `retrait-audit-cookies-traceurs` : décision de fusion en attente.
- Procédure : l'Avenant n°1 (ZIP et feuille de route à chaque réponse, pourcentages) et l'ancienne procédure (ZIP en fin de phase) divergent ; seul le suivi des fonctionnalités est tranché. ZIP et format du compte rendu : arbitrage en attente.
- Isolation : schéma par client (mémoire du projet) ou clés composites (README) : à trancher et documenter.
- Quota « contacts / responsables » non défini dans le modèle de contrat.
- « Aide & Support » : pas d'implémentation (affiché « À venir »).
- Police Poppins : choix provisoire, à confirmer.
- Messages de champ : vérifiés sur élève, paiement, notes, classes et présences. Enseignants, bibliothèque et stocks vérifiés aussi.
- Tablettes réelles : non vérifiées (émulation Chromium 768 et 1024 px uniquement).
- Factures : SMTP d’établissement réel non testé ; la relance de la file est réservée au superadmin.
- Paiement en ligne Orange Money / Moov Money : non configuré (voir `ROADMAP_SUIVI.md`).
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` : non régénéré depuis la phase 2 (sur demande uniquement) ; suppression ou remplacement à décider.

## Prochaine tâche
Arbitrage des points de procédure ci-dessus, puis AUDITER [rôles et permissions] (fonctionnalité 4 du suivi), ou autre tâche prioritaire à votre choix.
