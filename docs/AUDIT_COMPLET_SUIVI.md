# Audit complet — suivi d'exécution (lecture seule)

**Cadre :** `Audit_complet.md`. Audit en lecture seule ; les corrections sont faites sur des branches séparées après autorisation du commanditaire.
**Bases lues :** `main` (`5abd0a9`) puis `fix/audit-corrections` (corrections non testées). **Méthode :** lecture via le connecteur GitHub, aucune exécution (ni tests, ni migrations, ni serveur).
**Statuts :** FONCTIONNEL / PARTIEL / NON FONCTIONNEL / NON CONNECTÉ / NON TESTÉ / BLOQUÉ. Rien n'est « FONCTIONNEL » sans test exécuté.

## Couverture (lots 1 à 6 — 2026-12-14)
| Périmètre | Lus | Reste |
|---|---|---|
| Modules `backend/src/modules/` (52) | `attendances`, `students`, `settings`, `identity`, `onlinePayments`, `securityCenter`, `auth`, `payments`, `publicSite`, `cards`, `schoolGroups`, `access`, `portal`, `consents`, `grades`, `parents`, `platformContract` (17) | 35 : `platform`, `platformBanner`, `platformMail`, `license`, `classes`, `teachers`, `invoices`, `messages`, `messaging`, `documents`, `stocks*`, `notifications`, `notificationCenter`, `hr*`, `stats*`, `library`, `canteen`, `transport`, `fleet`, `periods`, `timetable*`, `reports`, `discipline`, `events`, `tickets`, `help`, `broadcasts`, `bulk`, `lms`, `wallets`, `deliberations`, `intelligence`, `setupWizard`, `preferences`, `bannerImages`, `actionPermissions` |
| Middlewares / utils | `auth`, `session`, `quota`, `security`, `http`, `permissions`, `contract`, `jwt`, `audit`, `secretBox`, `mfa`, `resource`, `studentData` | `actions`, `profiles`, `minorAccess`, `consultationLog`, `db`, `license`… |
| Migrations | 006, 008, 010, 013, 023, 029, 036_contract, 038, 040 à 043 | 31 autres, dont 039 |
| Interface ↔ API | 0 | tout |
| Tests exécutés | 0 | impossible dans cet environnement |

## Anomalies des lots 1 à 4 : état
Corrigées sur `fix/resolution-fusion-lot-a` et `fix/audit-corrections` (non testées) : A-001, A-002, A-004 à A-015, A-017 à A-024. A-016 partiellement. A-003 sans objet. Détail : `docs/ETAT_ACTUEL.md`.

## Anomalies des lots 5 et 6 — aucune corrigée
| Id | Gravité | Module | Constat |
|---|---|---|---|
| N-014 | **Élevée** | `students` + `studentData` | `GET /students/:id/profile` renvoie notes, présences, **paiements** (montants, reçus) et coordonnées des responsables (téléphone, e-mail, e-mail du compte) à tout rôle ayant la lecture « élèves », soit par défaut tous les rôles. La matrice « paiements » (décision D1 : masqués pour gérant, enseignant, personnel, utilisateur) est contournée. |
| N-015 | **Élevée** | `grades`, `attendances`, `students` | Aucun filtre par classe, niveau ou affectation : un enseignant lit et saisit les notes de tous les élèves et de toutes les matières. Les « périmètres » (`permission_scopes`) ne sont lus par aucun module inspecté ; l'option `scope` de `makeResource` n'est pas utilisée par `grades`. Contredit Art. 16 et le test de l'Art. 66 (« un enseignant ne peut pas consulter les dossiers non autorisés »). |
| N-001 | **Élevée** | `schoolGroups` | L'administrateur qui crée un groupe peut y rattacher n'importe quel établissement sans son accord, puis lire ses effectifs et son encaissement du mois (Art. 44, 52). |
| N-002 | Élevée | `schoolGroups` | `POST /:id/staff` n'exige pas que `user_id` appartienne à l'établissement : nom complet d'un utilisateur d'un autre établissement exposé. |
| N-005 | **Élevée** | `publicSite` | `GET /public-site/pre-registrations` : aucune restriction de rôle ; nom et date de naissance de l'enfant et contacts du responsable lisibles par tout compte non-parent (Art. 32, 60). |
| N-003 | Moyenne | `schoolGroups`, `index.js` | Option « multi-établissements » non contrôlée par le contrat ; chiffres financiers du groupe visibles de tous les rôles. |
| N-016 | Moyenne | `contract.js`, `index.js` | Les options commerciales (SMS, e-mail, IA, visioconférence, multi-établissements, analyses avancées, cours en ligne : Art. 5 et 8) ne sont pas des éléments du contrat. `/groups`, `/intelligence`, `/setup`, `/security`, `/access`, `/public-site`, `/preferences` n'ont aucun contrôle de module ; `/lms` est soumis au module « notes ». |
| N-004 | Moyenne | `schoolGroups` | Transferts d'élèves : statut seul, l'établissement d'accueil n'est pas consulté, aucune donnée déplacée. NON CONNECTÉ. |
| N-007 | Moyenne | `cards` | Jeton d'authenticité non lié à un document réel ; pas de révocation de jeton de document. |
| N-009 | Moyenne | `access` | Profils personnalisés rattachés à aucun compte ; périmètres non appliqués. NON CONNECTÉ (Art. 10, 11). |
| N-010 | Moyenne | `access`, `payments` | `approval_requests` n'est appelée par aucune action sensible lue ; un administrateur approuve sa propre demande. En revanche, les corrections de notes ont leur propre circuit correct (demandeur ≠ décideur, motif, traçabilité). |
| N-011 | Moyenne | `consents` | Journal des consultations de mineurs (avec IP) et consentements « soins » lisibles par tout rôle disposant de la lecture par défaut. |
| N-017 | Moyenne | `parents` | Il n'existe pas de route pour créer, lister ou modifier un responsable en dehors de la fiche élève ; `POST /parents` (garde de quota) pointe vers une route inexistante (404). Art. 14 partiel. Le mot de passe provisoire d'un compte parent n'a pas de changement obligatoire à la première connexion. Les droits différenciés entre responsables n'existent pas. |
| N-018 | Moyenne | `platformContract` | Résiliation et changements de statut du contrat : aucune ré-authentification ni confirmation renforcée pour le superadmin (Art. 53) ; la MFA n'est pas imposée aux comptes superadmin. |
| N-006 | Faible | `publicSite` | Référence de préinscription non unique en cas de simultanéité ; limitation en mémoire non partagée ; pas d'anti-robot ni de mention de consentement ; `theme_color` libre. |
| N-008 | Faible | `cards` | Jetons de documents listés pour tout lecteur « élèves ». |
| N-013 | Faible | `minorAccess` | Traçabilité des consultations de mineurs limitée à quelques routes de `students`. |
| N-019 | Faible | `grades` | Une note sans date ne passe pas le contrôle de période clôturée ; mentions fixes (seuils de réussite, admissibilité non paramétrables dans le bulletin : Art. 20, 59). |
| N-012 | Clos | `portal` | Le bulletin n'utilise que les notes validées (vérifié dans `studentData.js`). Reste l'absence de droits différenciés entre responsables (voir N-017). |

## Éléments non vérifiés
Exécution de tous les tests ; 35 modules ; `utils/actions.js`, `profiles.js`, `minorAccess.js` ; interface ↔ API ; migration 039 et 31 autres.

## Prochain lot
Lot 7 : `platform`, `license`, `classes`, `teachers`, `invoices`, `documents`, `messages`, `messaging`.
