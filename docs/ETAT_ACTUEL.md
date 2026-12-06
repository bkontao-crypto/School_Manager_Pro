# État actuel — SCHOOL MANAGER PRO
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

## Prochaine tâche
À proposer : page d’accueil publique (vitrine) si vous la souhaitez, ou prochain module à traiter.
