# Audit complémentaire — SCHOOL MANAGER PRO
**Date :** 23/12/2026  
**Branche de référence auditée :** `main`  
**Commit de référence :** `2a04ac57b1cdb09a5830677ae45bc9f3e4efb6cb`  
**Périmètre :** comparaison du code actuel avec le prompt maître, vérification des évolutions fusionnées depuis les inventaires historiques et audit ciblé des accès enseignants.

## 1. État de référence corrigé

Les documents PHASE 0 datés du 17/11 et certains tableaux de suivi datés du 06/12 ne décrivent plus le dépôt actuel. Le code de `main` fait foi.

Évolutions constatées :
- PR #16 (`Fix/audit lots 5 7`) fusionnée le 23/12 : 32 commits, 28 fichiers modifiés.
- PR #17 (`fix: repair invalid package manifest and restore test scripts`) fusionnée le 23/12.
- `package.json` sur `main` est désormais un JSON valide.
- Les modules `classes.js` et `teachers.js` possèdent chacun une route PUT de modification. L'ancien inventaire qui indiquait l'absence de modification sur ces deux modules est donc dépassé.
- Le dépôt contient 45 fichiers de migration SQL, jusqu'à `043_rls_prepared_disabled.sql`. Les inventaires limités à 26 ou 40 migrations ne sont plus actuels.

Ces fusions et la présence du code ne valent pas validation fonctionnelle : les tests doivent être exécutés sur la version correspondante.

## 2. Écart de sécurité confirmé sur `main` avant correction

### 2.1 Périmètre enseignant incohérent

Le tableau de bord calcule les classes d'un enseignant à partir de `class_teachers` et `timetable_slots`. En revanche, l'ancienne implémentation de `utils/scopes.js` dépendait uniquement des lignes de `permission_scopes`.

Conséquence : si aucun périmètre explicite n'était configuré pour le rôle `teacher`, la fonction renvoyait `null` (absence de restriction). Les listes élèves et notes pouvaient alors être plus larges que le tableau de bord de l'enseignant.

### 2.2 Modules non couverts par le périmètre

Avant correction, les modules `attendances.js` et `discipline.js` ne chargeaient pas de périmètre de classe pour filtrer les lectures et contrôler les écritures. Les contrôles d'établissement (`tenant_id`) ne suffisaient donc pas à limiter un enseignant à ses classes.

### 2.3 Confidentialité des exports

Le dossier individuel élève masquait certains champs de contact du responsable selon le rôle. L'export CSV des élèves sélectionnait toutefois `guardian_phone` et `guardian_email` sans appliquer la même règle de masquage.

## 3. Correction préparée — PR #18

**PR :** https://github.com/bkontao-crypto/School_Manager_Pro/pull/18  
**Branche :** `fix/teacher-class-scope-20261223`  
**État :** ouverte en brouillon ; non fusionnée.

Contenu :
- dériver le périmètre enseignant depuis les affectations réelles dans `class_teachers` et `timetable_slots` ;
- combiner les restrictions explicites de classe/niveau avec les affectations, sans permettre à une portée explicite d'élargir les classes de l'enseignant ;
- refuser l'accès aux élèves si le compte enseignant n'a pas de fiche ou d'affectation ;
- appliquer le périmètre aux listes et dossiers élèves, aux notes, aux présences, à la synchronisation hors ligne, aux corrections de présence et aux incidents disciplinaires ;
- reproduire les règles de confidentialité du dossier individuel dans l'export CSV ;
- ajouter des assertions d'intégration pour les accès hors périmètre et les contacts masqués ;
- aligner la version racine du `package-lock.json` sur `2.27.0`.

Aucune migration n'est ajoutée : les tables et relations déjà existantes sont réutilisées.

## 4. Validation automatisée

Le dépôt ne possédait pas de workflow CI sur `main` au début de cette reprise. Une PR indépendante a été créée :

**PR #19 :** https://github.com/bkontao-crypto/School_Manager_Pro/pull/19  
**Objet :** installer Node.js 22, PostgreSQL 16, lancer `npm ci`, `npm test`, `npm run test:integration` et `npm run build:css`.

La PR #19 ne modifie aucun code métier ni migration. Elle doit être fusionnée dans la branche de base avant que GitHub puisse déclencher ce workflow sur les autres PR.

Vérifications statiques effectuées sur la branche de correction :
- parsing JavaScript réussi pour `scopes.js`, `attendances.js`, `discipline.js`, `students.js` et `tests/integration/api.test.js` ;
- parsing JSON réussi pour `package.json` et `package-lock.json` ;
- versions `package.json`, `package-lock.json` et `packages[""].version` alignées sur `2.27.0`.

**Non exécuté à ce stade :** tests unitaires, tests PostgreSQL, build CSS, démarrage réel du serveur et recette navigateur. Aucune fonctionnalité de cette PR n'est déclarée validée avant ces exécutions.

## 5. Périmètres restant à auditer

Les surfaces suivantes nécessitent une revue dédiée des lectures, écritures et accès aux ressources :
- emploi du temps : `timetable.js` ;
- disponibilité et planification des enseignants : `timetablePlanner.js` ;
- cours et progression des élèves : `lms.js` ;
- documents classés par classe : `documents.js` ;
- événements associés à une classe : `events.js`.

L'audit doit vérifier si les enseignants peuvent consulter des données hors de leurs classes, et si les accès aux fichiers et aux ressources individuelles appliquent les mêmes contrôles que les listes.

## 6. Autres écarts du prompt à traiter après sécurisation

- vérifier les écrans et les routes sur le site déployé ; l'URL de production n'a pas encore été fournie ;
- vérifier les exports Excel natifs `.xlsx` : les exports CSV sont lisibles dans Excel, mais ne sont pas des classeurs `.xlsx` ;
- vérifier les sauvegardes/restaurations sur une base PostgreSQL réelle et complète ;
- réaliser la recette responsive sur téléphones, tablettes et ordinateurs ;
- contrôler les fonctionnalités dépendantes de fournisseurs réels (Orange Money, Moov Money, SMS, SMTP) séparément des modes de simulation.

## 7. Ordre de poursuite

1. Faire fusionner la PR #19 après revue, pour activer la CI.
2. Faire exécuter la CI sur la PR #18 et corriger tous les échecs.
3. Revoir les permissions des modules emploi du temps, LMS, documents et événements.
4. Valider les changements par tests d'intégration et tests négatifs.
5. Poursuivre l'audit UI/UX et la recette du site déployé.
6. Mettre à jour le suivi fonctionnel uniquement sur la base de preuves vérifiées.

**Règle de livraison :** aucune fusion dans `main` et aucune déclaration de finalisation sans validation explicite et résultats de tests effectifs.
