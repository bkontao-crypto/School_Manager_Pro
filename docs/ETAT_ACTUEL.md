# État actuel — SCHOOL MANAGER PRO
**Date :** 2026-12-06 — **Branche de travail :** `main` (livraison v2.23.0) — **Dernier commit :** voir `git log -1`

## Dernière phase terminée et vérifiée
v2.23.0 — **Aide & Support** (écran réel à la place de l'entrée « À venir » : contact du support configurable, informations de diagnostic, copie ; `GET /api/help`) et **affiche d'accueil sur téléphone** (image au-dessus, texte en dessous). Détail : `CHANGELOG.md` 2.23.0.

## Tests exécutés (sur ce commit)
- Unitaires : 32/32
- Intégration (PostgreSQL 15.20 réel, Express 4.22.3 / `pg` 8.23.1 réels, migrations 001→035 rejouées) : 125/125
- Recette navigateur `tests/browser/recette-aide.js` : 13/13 (desktop + 390 px, aucune erreur JS, aucune violation CSP)

## Problèmes ouverts
- Déploiement Render : après fusion, exécuter `npm run migrate` sur la base de production ; Render suit `main`.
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
