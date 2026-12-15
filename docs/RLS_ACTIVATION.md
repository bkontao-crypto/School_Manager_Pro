# Activation de la sécurité par ligne (RLS) — préparée, non activée

**État :** la migration `043_rls_prepared_disabled.sql` crée une politique `smp_tenant_isolation` sur chaque table ayant une colonne `tenant_id`, mais n'active pas la RLS. Aucun effet tant que `SELECT smp_rls_enable();` n'est pas exécuté. Décision du commanditaire (2026-12-14) : préparer, activer plus tard.

## Ce que la RLS ajoute
Une deuxième barrière, dans PostgreSQL, en plus du code (jeton, middleware, requêtes SQL filtrées, clés composites) : même une requête SQL oubliant `WHERE tenant_id = …` ne verrait que l'établissement courant (ordonnance Art. 52).

## Prérequis AVANT d'activer (non faits)
1. **Contexte par requête.** L'application doit poser, dans la transaction de chaque requête, `SET LOCAL app.tenant_id = '<uuid de l'établissement du jeton>'`. Aujourd'hui `utils/db.js` ne le fait pas : activée telle quelle, la RLS ne montrerait aucune ligne.
2. **Mode plateforme** (`SET LOCAL app.platform = 'on'`) pour les accès qui précèdent ou dépassent le cadre d'un établissement : connexion (recherche du compte), espace superadmin, webhook des opérateurs de paiement, pages publiques (vitrine, vérification de QR), tâches planifiées (rappels, file de notifications), groupes scolaires (accès inter-établissements), sauvegardes de scripts.
3. **Rôle de connexion.** Un propriétaire de table contourne la RLS sauf `smp_rls_enable(TRUE)` (FORCE). Idéalement : un rôle applicatif distinct du propriétaire des tables.
4. **Tests.** Ajouter des tests d'isolation SQL (requête sans filtre sous établissement A ne voit pas B), rejouer toute la suite (unitaires, intégration, E2E), mesurer les performances.
5. **Sauvegarde** (`npm run backup`) et essai sur une copie de la base.

## Activer / revenir en arrière
```sql
SELECT smp_rls_enable();       -- active (ajouter TRUE pour FORCE)
SELECT smp_rls_disable();      -- retour arrière immédiat
```

## Limites
Les politiques sont génériques (même règle pour toutes les tables). Certaines tables légitimement inter-établissements (`school_group_members`, `staff_assignments`, `student_transfers`, `shared_stock_pools`) exigeront le mode plateforme ou des politiques propres avant activation. À valider table par table.
