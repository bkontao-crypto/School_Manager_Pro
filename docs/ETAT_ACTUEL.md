# État actuel — SCHOOL MANAGER PRO

**Mis à jour :** 2026-12-13 — **Branche de travail :** `docs-continuite` (issue de `main`, commit `655c124`, PR #5 fusionnée le 2026-12-12) — non fusionnée, en attente de validation
**Règle :** le code du dépôt fait foi ; ce fichier peut être en retard. Les points marqués « non vérifié » n'ont pas été contrôlés à cette date.

## Dernière intervention
Étape 1 de la directive de continuité terminée : `ETAT_ACTUEL.md` unifié, `ROADMAP_SUIVI.md` nettoyé (suivi unique), `docs/INDEX.md` créé, ordonnance v1.1 déposée dans `CAHIER_DES_CHARGES.md` (commit `261ac32`, relu à l'écriture : 65 890 octets). Aucune modification de code, de migration ni de donnée.

## Situation du dépôt (constatée dans GitHub le 2026-12-13)
- `main` contient les lots 2 et 3 (PR #10, 2026-12-06) et le lot A (PR #5, 2026-12-12, contrat et licence ; les lots B et C figuraient dans cette branche selon l'état précédent).
- Le tableau de bord unique (consolidation des interfaces) est dans `main`.
- Migrations présentes dans `main` : 001 à 040. Deux fichiers portent le numéro 036 et deux le numéro 037 (`036_contract_modules_license_states` / `036_vie_scolaire`, `037_action_permissions_payment_cancel` / `037_attendance_offline`) : ordre d'exécution à vérifier par l'exécuteur de migrations (anomalie à instruire, rien modifié).
- v2.27.0 (migration 040, 19 modules) : commits `5b20d05` et correctif `5a5aebc` (`fix/v2.27.0-erreurs-affichage`). La migration 040 est dans `main` ; la fusion du correctif et de l'ensemble du frontend v2.27.0 est non vérifiée.

## Tests (déclarés par les commits, non rejoués)
- Branche `fix/v2.27.0-erreurs-affichage` (2026-12-06) : unitaires 32/32 ; intégration 159/159 (PostgreSQL 15). Aucun test exécuté lors des interventions du 2026-12-13.
- Recettes navigateur : non rejouées depuis le 2026-12-06.

## Problèmes ouverts
- Déploiement Render : `main` suivi par Render ; migrations 036 à 040 à appliquer sur la base de production (`npm run backup` puis `npm run migrate`). État réel non vérifié.
- Lots A, B, C : déclarés « développés, non testés » dans l'état précédent ; vérifications manuelles des fiches `LOT_A`, `LOT_B`, `LOT_C` à communiquer par le commanditaire.
- Interface non migrée vers le cookie de session (`localStorage` encore utilisé, lot C).
- Rôle « user » (portail parent) : lecture des dossiers d'élèves non retirée ; décision de politique à trancher.
- Branches `retrait-audit-cookies-traceurs` et `retrait-audit-cookies-traceurs-v2` : décision de fusion en attente.
- Procédure : ZIP à chaque réponse (Avenant n°1) contre ZIP en fin de phase (`PROCEDURE_AGENT.md`) : arbitrage en attente.
- Isolation : schéma par client (mémoire du projet) ou `tenant_id` / clés composites (code, README) : à documenter.
- Quota « contacts / responsables » non défini ; police Poppins à confirmer ; tablettes et téléphones réels non vérifiés.
- Factures : SMTP d'établissement réel non testé. Paiement en ligne Orange Money / Moov Money non configuré. Notifications : fournisseur réel (Twilio, modèles WhatsApp) à configurer.
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` : obsolète ; suppression à confirmer par le commanditaire (non supprimé).
- Archivage des documents historiques dans `docs/archive/` : non fait, décision en attente.
- Audit complet demandé (`Audit_complet.md`) : non exécuté.

## Prochaine tâche
Validation de la branche `docs-continuite` par le commanditaire (fusion dans `main` sur autorisation), puis au choix : `AUDITER` (audit complet), vérification des lots A, B, C, ou Lot D (messagerie temps réel).
