# Audit complet — suivi d'exécution (lecture seule)

**Cadre :** `Audit_complet.md`. Audit en lecture seule ; les corrections sont faites sur des branches séparées après autorisation du commanditaire.
**Bases lues :** `main` (`5abd0a9`) puis `fix/audit-corrections` (corrections non testées). **Méthode :** lecture via le connecteur GitHub, aucune exécution (ni tests, ni migrations, ni serveur).
**Statuts :** FONCTIONNEL / PARTIEL / NON FONCTIONNEL / NON CONNECTÉ / NON TESTÉ / BLOQUÉ. Rien n'est « FONCTIONNEL » sans test exécuté.

## Couverture (lots 1 à 7 — 2026-12-14)
| Périmètre | Lus | Reste |
|---|---|---|
| Modules `backend/src/modules/` (52) | `attendances`, `students`, `settings`, `identity`, `onlinePayments`, `securityCenter`, `auth`, `payments`, `publicSite`, `cards`, `schoolGroups`, `access`, `portal`, `consents`, `grades`, `parents`, `platformContract`, `documents`, `messages`, `classes`, `teachers` (21) | 31 : `platform`, `platformBanner`, `platformMail`, `license`, `invoices`, `messaging`, `stocks*`, `notifications`, `notificationCenter`, `hr*`, `stats*`, `library`, `canteen`, `transport`, `fleet`, `periods`, `timetable*`, `reports`, `discipline`, `events`, `tickets`, `help`, `broadcasts`, `bulk`, `lms`, `wallets`, `deliberations`, `intelligence`, `setupWizard`, `preferences`, `bannerImages`, `actionPermissions` |
| Middlewares / utils | `auth`, `session`, `quota`, `security`, `http`, `permissions`, `contract`, `jwt`, `audit`, `secretBox`, `mfa`, `resource`, `studentData` | `actions`, `profiles`, `minorAccess`, `consultationLog`, `db`, `license`… |
| Migrations | 006, 008, 010, 013, 023, 029, 036_contract, 038, 040 à 043 | 31 autres, dont 039 |
| Interface ↔ API | 0 | tout |
| Tests exécutés | 0 | impossible dans cet environnement |

## Anomalies des lots 1 à 4 : état
Corrigées sur `fix/resolution-fusion-lot-a` et `fix/audit-corrections` (non testées) : A-001, A-002, A-004 à A-015, A-017 à A-024. A-016 partiellement. A-003 sans objet. Détail : `docs/ETAT_ACTUEL.md`.

## Anomalies des lots 5 à 7 — aucune corrigée
### Sécurité et isolation
| Id | Gravité | Module | Constat |
|---|---|---|---|
| N-014 | **Élevée** | `students`, `studentData` | `GET /students/:id/profile` renvoie notes, présences, **paiements** et coordonnées des responsables (dont e-mail du compte) à tout rôle ayant la lecture « élèves » (par défaut tous) : la matrice « paiements » (D1) est contournée. |
| N-015 | **Élevée** | `grades`, `attendances`, `students` | Aucun filtre par classe ou affectation : un enseignant lit et saisit les notes de tous les élèves. `permission_scopes` n'est lu par aucun module inspecté ; `scope` de `makeResource` inutilisé par `grades`. Contredit Art. 16 et Art. 66. |
| N-001 | **Élevée** | `schoolGroups` | Un administrateur rattache n'importe quel établissement à son groupe sans accord, puis lit ses effectifs et son encaissement du mois (Art. 44, 52). |
| N-002 | Élevée | `schoolGroups` | `POST /:id/staff` : `user_id` non rattaché à l'établissement ; nom complet d'un utilisateur d'un autre établissement exposé. |
| N-005 | **Élevée** | `publicSite` | `GET /public-site/pre-registrations` sans restriction de rôle : enfants (nom, naissance) et contacts des responsables lisibles par tout compte non-parent (Art. 32, 60). |
| N-003 | Moyenne | `schoolGroups` | Option multi-établissements non contrôlée par le contrat ; chiffres financiers visibles de tous les rôles. |
| N-016 | Moyenne | `contract.js`, `index.js` | Options commerciales (SMS, e-mail, IA, visio, multi-établissements, analyses, cours en ligne : Art. 5, 8) absentes du contrat ; `/groups`, `/intelligence`, `/setup`, `/security`, `/access`, `/public-site`, `/preferences` sans contrôle de module ; `/lms` soumis au module « notes ». |
| N-011 | Moyenne | `consents` | Journal des consultations de mineurs (avec IP) et consentements « soins » lisibles par tout rôle. |
| N-024 | Moyenne | `messages` | L'administrateur lit toutes les conversations privées (décision D3) sans journalisation des lectures (Art. 28, 60) ; aucune règle de communication par rôle ; parents exclus de la messagerie. |
| N-018 | Moyenne | `platformContract` | Résiliation et changements de statut du contrat sans ré-authentification ; MFA non imposée aux superadmins (Art. 53). |
| N-007 | Moyenne | `cards` | Jeton d'authenticité non lié à un document réel ; pas de révocation de jeton de document. |
| N-006, N-008, N-013 | Faible | `publicSite`, `cards`, `minorAccess` | Référence de préinscription non unique, limitation en mémoire, pas d'anti-robot ni de consentement ; jetons de documents listés ; traçabilité des mineurs partielle. |

### Fonctionnalités absentes ou partielles (Art. 3, 10 à 17, 28, 30)
| Id | Gravité | Module | Constat |
|---|---|---|---|
| N-020 | **Élevée** | `users`, `portal`, `lms`, `messages` | **Aucun compte élève** : `users_role_check` n'admet pas de rôle « élève ». Portail élève, LMS côté élève, messagerie élève (Art. 10, 12, 27, 28) non implémentés dans les modules lus ; à confirmer dans `lms`. |
| N-021 | Moyenne | `classes`, `students` | Classes : création et lecture seulement (pas de modification ni d'archivage) ; effectif maximal non contrôlé à l'inscription ou au changement de classe ; pas de niveaux, sections, filières, professeur principal, historique des effectifs (Art. 15). PARTIEL. |
| N-022 | Moyenne | `teachers` | Enseignants : création et lecture seulement ; pas de dossier professionnel (diplômes, contrat, affectations, historique), pas de lien avec le compte utilisateur (Art. 3, 16). PARTIEL ; à croiser avec `hr`, `timetablePlanner`, `intelligence`. |
| N-023 | Moyenne | `documents` | Documents : création et téléversement seulement ; pas de modification, de publication d'un brouillon, de suppression logique, de versions, de date d'expiration, de catégories ni de droits par document ; un document publié est lisible par tous les rôles (y compris contrats ou pièces RH) ; titres des brouillons listés à tous (Art. 30). PARTIEL. |
| N-017 | Moyenne | `parents` | Aucune route pour créer, lister ou modifier un responsable hors fiche élève ; `POST /parents` (garde de quota) mène à une route inexistante ; pas de changement obligatoire du mot de passe provisoire ; pas de droits différenciés entre responsables (Art. 14). |
| N-009 | Moyenne | `access` | Profils personnalisés rattachés à aucun compte ; périmètres non appliqués. NON CONNECTÉ (Art. 10, 11). |
| N-010 | Moyenne | `access`, `payments` | `approval_requests` n'est appelée par aucune action sensible lue. Les corrections de notes ont, elles, un circuit correct (demandeur ≠ décideur, motif, traçabilité). |
| N-004 | Moyenne | `schoolGroups` | Transferts d'élèves : statut seul, établissement d'accueil non consulté, aucune donnée déplacée. NON CONNECTÉ. |
| N-019 | Faible | `grades` | Note sans date non soumise au contrôle de période clôturée ; mentions et seuils fixes (Art. 20, 59). |
| N-012 | Clos | `portal` | Bulletin du portail : notes validées uniquement (vérifié). |

## Éléments non vérifiés
Exécution de tous les tests ; 31 modules ; `utils/actions.js`, `profiles.js`, `minorAccess.js` ; interface ↔ API ; migration 039 et 31 autres.

## Prochain lot
Lot 8 : `platform`, `license`, `invoices`, `messaging`, `lms`, `hr`, `hrExtras`, `discipline`.
