# État actuel — SCHOOL MANAGER PRO
lot-a-contrat-licence
**Date :** 2026-12-06 — **Branche de travail :** `lot-a-contrat-licence` (lots A, B et C, issue de `docs-directive-tokens`, elle-même issue de `refonte-ui-phase1`) — **Dernier état de code vérifié :** 2026-11-21, PR #3 fusionnée dans `main` (commit `8c59246`)

## Dernières interventions (code développé, NON testé)
- **Lot A, contrat et licence :** modules limités au contrat (Art. 9), modules de pack copiés à l'attribution (Art. 7), licence expirée en consultation seule, statuts essai et résilié, `GET /api/license`, migration 036. Fiche : `docs/LOT_A_CONTRAT_LICENCE.md`.
- **Lot B, droits par action :** registre d'actions sensibles, annulation d'un paiement avec motif et droit dédié, réglage par l'administrateur, migration 037. Fiche : `docs/LOT_B_DROITS_PAR_ACTION.md`.
- **Lot C, sécurité :** cookie de session HttpOnly avec protection CSRF et déconnexion, journal de consultation des dossiers d'élèves, aucune migration. L'interface n'est pas migrée (`localStorage` toujours utilisé). Fiche : `docs/LOT_C_SECURITE.md`.
- Suivi chiffré : `docs/SUIVI_FONCTIONNALITES.md` (34 % vérifié, 11 sous-tâches développées en attente de test).

## À exécuter par le commanditaire avant de déclarer les lots « Testés »
`npm run backup`, `npm test`, `npm run migrate` sur une copie de la base (036 et 037), `npm run test:integration`, puis les vérifications manuelles des trois fiches. Communiquer les résultats et la liste des tests d'intégration en échec.

## Tests déclarés au 2026-11-21 (non rejoués depuis)
- Unitaires : 32/32 ; intégration : 122/122 ; recettes navigateur : phase1 18/18, messagerie 9/9, factures 10/10.

## Problèmes ouverts
- Déploiement Render : après fusion, exécuter `npm run migrate` sur la base de production ; Render suit `main`. État réel non vérifié le 2026-12-06. Ne pas fusionner les lots A, B et C dans `main` avant vérification.
- Branche `retrait-audit-cookies-traceurs` : décision de fusion en attente.
- Procédure : ZIP à chaque réponse et format du compte rendu (Avenant n°1 contre ancienne procédure) : arbitrage en attente. Tranchés : suivi des fonctionnalités joint, un lot par réponse, pourcentage de la tâche en tête de réponse.
- Isolation : schéma par client (mémoire du projet) ou clés composites (README) : le code utilise `tenant_id` ; à documenter.
- Quota « contacts / responsables » non défini ; « Aide & Support » non implémenté ; police Poppins à confirmer ; tablettes réelles non vérifiées.
- Factures : SMTP d'établissement réel non testé ; relance de file réservée au superadmin.
- Paiement en ligne Orange Money / Moov Money non configuré.
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` : obsolète ; suppression à confirmer par le commanditaire.

**Date :** 2026-12-06 — **Branche de travail :** `lot-3-securite` (livraison v2.26.0) — **Dernier commit :** voir `git log -1`

## Dernière phase terminée et vérifiée
v2.26.0 — **Sécurité et conformité** : journal de consultation des dossiers de mineurs (Art. 71), gestion des consentements avec retrait daté et preuve conservée (Art. 60), limitation de débit partagée entre instances (`RATE_LIMIT_STORE=postgres`), audit des dépendances exploitable en intégration. Détail : `CHANGELOG.md` 2.26.0.

## Tests exécutés (sur ce commit)
- Unitaires : 32/32
- Intégration (PostgreSQL 15.20 réel, Express 4.22.3 / `pg` 8.23.1 réels, migrations 001→039 rejouées) : 130/130
- Recette navigateur `tests/browser/recette-securite.js` : 19/19 (desktop + 390 px, aucune erreur JS, aucune violation CSP, aucun débordement)

## Problèmes ouverts
- Déploiement Render : après fusion, exécuter `npm run migrate` sur la base de production (migrations 036 à 039 en attente) ; Render suit `main`.
- Trois branches en revue : `lot-1-vie-scolaire` (v2.24.0), `lot-2-hors-ligne` (v2.25.0), `lot-3-securite` (v2.26.0) — empilées, à fusionner dans cet ordre.
- Rôle « user » : la lecture des dossiers d'élèves n'a pas été retirée (décision de politique à trancher : ce rôle est le portail parent ; un retrait sec casserait l'accès des parents à leurs propres enfants).
- Branche `retrait-audit-cookies-traceurs` : décision de fusion en attente.
- Quota « contacts / responsables » non défini dans le modèle de contrat.
- Police Poppins : choix provisoire, à confirmer.
- Tablettes et téléphones réels : non vérifiés (émulation Chromium 390, 768 et 1024 px uniquement).
- Factures : SMTP d'établissement réel non testé ; la relance de la file est réservée au superadmin.
- Paiement en ligne Orange Money / Moov Money : non configuré (voir `ROADMAP_SUIVI.md`).
- Notifications : fournisseur réel (Twilio, modèles WhatsApp approuvés) à configurer.
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` : non régénéré depuis la phase 2 (sur demande uniquement).
main

## Prochaine tâche
Résultats des vérifications des lots A, B et C, puis migration de l'interface (`frontend/app.js`) vers le cookie de session et la bannière « consultation seule », ou Lot D (messagerie : coches de lecture, présence, WebSocket).
