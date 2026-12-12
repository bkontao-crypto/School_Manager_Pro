# Audit du code — SCHOOL MANAGER PRO

**Date :** 2026-12-06 — **Branche lue :** `lot-a-contrat-licence` (code de `refonte-ui-phase1` + lots A, B, C) — **Méthode :** lecture directe des fichiers sources, sans exécution (aucun test ni migration lancés).

## 1. Périmètre réellement lu

| Lu | Non lu |
|---|---|
| `config.js`, `index.js`, middlewares (`auth`, `security`, `quota`) | `frontend/app.js` (227 Ko) et `invoices.js` frontend |
| Modules : `auth`, `students`, `grades`, `messages`, `documents`, `settings`, `portal`, `invoices`, `payments`, `timetable`, `attendances`, `classes`, `teachers`, `hr`, `stocks`, `library`, `canteen`, `transport` | `broadcasts`, `stats`, `reports`, `periods`, `parents`, `identity`, `bannerImages`, `platformMail`, `platformBanner` |
| Utilitaires : `jwt`, `password`, `permissions`, `resource`, `audit`, `notify`, `studentData`, `license` | `mailer`, `csv`, `image`, `pdf`, `validate`, `reminders`, `onlinePayments` |
| Migrations 001 (partielle), 013, 035, 036, 037 ; `scripts/backup.js`, `scripts/migrate.js` ; `pwa/service-worker.js` ; `frontend/index.html` ; liste complète des migrations, modules, scripts, tests | `api.test.js` (188 Ko), recettes navigateur, `seed.js`, `restore.js` |

Environ 60 % du code backend est lu ; le frontend applicatif et les tests ne le sont pas. Les conclusions sur l'interface (stockage du jeton, thème, langues) restent donc non vérifiées dans le code.

## 2. Corrections de mes affirmations précédentes (fondées sur le code)

| Affirmation précédente | Constat dans le code |
|---|---|
| Validation hiérarchique : à faire | **Existe pour les notes** : une correction de note validée passe par une demande, décidée par un administrateur différent du demandeur, avec motif obligatoire, période clôturée respectée (`grades.js`). À étendre aux paiements et factures. |
| Coches envoyé / délivré / lu : à faire | **Existent côté serveur** : un accusé par destinataire et par message (`message_receipts`, réception et lecture distinctes, `read_count`). L'affichage n'a pas été lu. |
| 5 rôles (mon PDF d'état) | **8 rôles** : superadmin, admin, gerant, teacher, accountant, staff, user, parent ; le rôle `staff` n'est pas attribuable à la création d'un compte. |
| « Factures : TVA, remises, avoirs » comme acquis | Ces fonctions concernent les **factures d'abonnement de la plateforme**. Les **factures familiales** n'ont ni TVA, ni remise, ni avoir, ni échéance. |
| Rapports financiers et alertes | Les rappels d'impayés ignorent bien les paiements annulés (`status = 'en_attente'` seulement). |

## 3. Constats majeurs

| # | Constat | Fichier | Exigence |
|---|---|---|---|
| M1 | **Modification et suppression impossibles pour 12 modules.** La fabrique `makeResource` ne fournit que liste, création et export. Aucune route de modification ni de suppression pour classes, enseignants, personnel, stocks, livres, menus, lignes de transport, présences, paiements, documents (métadonnées), conversations. On ne peut pas corriger une présence, changer une quantité de stock, éditer un enseignant, ni passer un paiement « en attente » à « payé ». Si l'interface propose ces actions, elles reçoivent un 404. | `utils/resource.js` et modules | Art. 13 à 26 |
| M2 | **Sessions non révocables.** Jeton JWT sans état (8 h). La déconnexion est côté client ; changer ou réinitialiser un mot de passe, y compris par l'administrateur, n'invalide pas les jetons existants. Seules la désactivation du compte et le changement de rôle sont immédiats (revérifiés en base). | `middleware/auth.js`, `modules/auth.js`, `modules/settings.js` | Art. 53 |
| M3 | **Journal d'audit incomplet.** Échecs de connexion et déconnexions non tracés ; ni adresse IP ni résultat ; écriture « au mieux » (un échec est ignoré) ; aucune protection contre la modification. | `utils/audit.js`, `modules/auth.js` | Art. 55 |
| M4 | **Sauvegarde partielle.** `npm run backup` ne sauvegarde que la base : les fichiers téléversés (`storage/documents`) ne sont ni copiés ni restaurés. Aucune planification, aucun contrôle d'intégrité, aucune copie hors machine. | `scripts/backup.js`, `modules/documents.js` | Art. 54 |
| M5 | **Effectif maximal des classes non appliqué** à l'inscription ni au changement de classe (`max_students` stocké, jamais contrôlé). | `modules/students.js` | Art. 15 |
| M6 | **Annulation d'une facture familiale** réservée au simple droit d'écriture « Paiements » : ni motif, ni droit dédié, ni validation ; ses affectations sont supprimées définitivement (seule une trace d'audit reste). | `modules/invoices.js` | Art. 23 |
| M7 | **Alerte d'absence fragile.** Le verrou d'unicité est consommé avant l'envoi : si aucun canal n'est disponible, l'alerte est perdue sans nouvelle tentative. Les retards ne déclenchent aucune alerte. | `utils/notify.js`, `modules/attendances.js` | Art. 19 |

## 4. Constats moyens

| # | Constat | Fichier |
|---|---|---|
| Mo1 | Limiteur de débit en mémoire, clé = adresse IP : derrière un proxy sans `TRUST_PROXY=true`, tous les clients partagent la même IP (blocage collectif ou limite inefficace). | `middleware/security.js`, `config.js` |
| Mo2 | Mots de passe : scrypt avec N = 16 384 (valeur basse) et seule règle « 8 caractères minimum ». | `utils/password.js` |
| Mo3 | Le rôle `staff` existe dans la matrice et en base mais ne peut pas être attribué. | `modules/settings.js` |
| Mo4 | `PUT /settings/permissions` accepte des modules hors contrat : stockés sans effet (le refus est bien appliqué à l'accès) ; l'écran peut tromper l'administrateur. | `modules/settings.js` |
| Mo5 | Le portail parent reçoit les champs `notes` des présences (usage interne possible) et des listes plafonnées silencieusement à 500 lignes. | `utils/studentData.js` |
| Mo6 | CSP avec `style-src 'unsafe-inline'`. | `middleware/security.js` |
| Mo7 | Messagerie : texte seul (5 000 caractères), aucune pièce jointe ni note vocale, pas de présence en ligne ni de saisie en cours, pas de temps réel (aucune dépendance WebSocket), comptes parent exclus. | `modules/messages.js`, `package.json` |
| Mo8 | PWA : coquille de l'application seulement ; ni notifications push, ni file hors ligne, ni synchronisation ; version du service worker écrite en dur (`2.22.0`). | `pwa/service-worker.js` |
| Mo9 | Emploi du temps : pas de modification d'un créneau (suppression puis recréation) ; matière en texte libre ; pas de table des matières ni de coefficients par classe (le coefficient est porté par chaque note). | `modules/timetable.js`, `modules/grades.js` |
| Mo10 | Documents : un seul fichier par document, sans versions, rattachés à une classe seulement (pas à un élève, un parent ou un employé) ; pas d'antivirus (documenté) ; stockage sur le disque du serveur, à protéger d'un hébergement à disque éphémère. | `modules/documents.js` |
| Mo11 | Stocks : quantité seule (aucun mouvement, fournisseur, commande, inventaire, fiche d'équipement). Bibliothèque : livres seuls (aucun prêt). Cantine : menus seuls. Transport : lignes seules. RH : identité et poste seulement (ni contrat, ni congés, ni paie). | modules correspondants |
| Mo12 | Finances : grille de frais, factures, affectations, reçus numérotés et rappels d'impayés seulement ; aucune réduction, bourse, exonération, tranche, remboursement, dépense, budget, caisse multiple ni rapprochement. | `modules/invoices.js`, `modules/payments.js` |

## 5. Points solides confirmés dans le code

- **Isolation des établissements :** `tenant_id` dans toutes les requêtes lues, clés étrangères composites (migration 013), établissement déduit du jeton uniquement, superadmin refusé sur les données des écoles.
- **Authentification :** JWT HS256 imposé, comparaison de signature à temps constant, secret obligatoire (32 caractères) en production, scrypt avec sel, réponse identique pour compte absent, limiteur de connexion par IP et e-mail, réinitialisation par jeton haché à usage unique valable 1 h.
- **Notes :** cycle saisie, validée, annulée ; correction avec demande, décision par un autre administrateur et motif ; période clôturée verrouillée ; barème 10 ou 20.
- **Finances :** montants en centimes, verrous de ligne, pas de sur-affectation, reçus et factures numérotés par établissement avec compteur transactionnel.
- **Documents :** type vérifié sur la signature binaire et l'extension, nom de stockage aléatoire, stockage hors dossier public, téléchargement authentifié et journalisé.
- **Portail parent :** accès revérifié en base à chaque requête, 404 sans indice d'existence, notes validées seulement.
- **Migrations :** une transaction par fichier, ajouts non destructifs.

## 6. Défauts de mes propres lots, trouvés et corrigés pendant l'audit

| Lot | Défaut | Correction |
|---|---|---|
| A | La migration 036 ignorait silencieusement une contrainte `tenants_status_check` déjà présente et plus restrictive, ce qui aurait refusé les statuts `trial` et `terminated` | Retrait préalable de la contrainte homonyme avant d'ajouter la nouvelle (commit du 06/12/2026) |
| C | Le cookie de session n'avait l'attribut `Secure` que si `req.secure` (donc seulement avec `TRUST_PROXY=true` derrière Render) | `Secure` aussi quand `NODE_ENV=production` |

## 7. Ordre de correction recommandé

1. **M1 + M5 :** ajouter modification et suppression logique à `makeResource`, avec journal d'audit, puis contrôle de l'effectif maximal des classes.
2. **M2 + M3 :** version de session dans le compte (invalidation au changement de mot de passe et à la déconnexion), journal des échecs de connexion et des déconnexions avec adresse IP.
3. **M4 :** sauvegarde et restauration des documents téléversés, planification, empreinte d'intégrité.
4. **M6 + M7 :** annulation de facture avec motif et droit dédié ; alerte d'absence fiable et alerte de retard.
5. Mo1 à Mo12 selon les priorités du commanditaire.
