# Audit complet — suivi d'exécution (lecture seule)

**Cadre :** `Audit_complet.md`. Audit en lecture seule ; les corrections sont faites sur des branches séparées après autorisation du commanditaire.
**Bases lues :** `main` (`5abd0a9`) puis `fix/audit-corrections` (corrections non testées). **Méthode :** lecture via le connecteur GitHub, aucune exécution (ni tests, ni migrations, ni serveur).
**Statuts :** FONCTIONNEL / PARTIEL / NON FONCTIONNEL / NON CONNECTÉ / NON TESTÉ / BLOQUÉ. Rien n'est « FONCTIONNEL » sans test exécuté.

## Couverture (lots 1 à 5 — 2026-12-14)
| Périmètre | Lus | Reste |
|---|---|---|
| Modules `backend/src/modules/` (52) | `attendances`, `students`, `settings`, `identity`, `onlinePayments`, `securityCenter`, `auth`, `payments`, `publicSite`, `cards`, `schoolGroups`, `access`, `portal`, `consents` (14) | 38 : `platform*`, `license`, `parents`, `classes`, `teachers`, `grades`, `invoices`, `messages`, `messaging`, `documents`, `stocks*`, `notifications`, `notificationCenter`, `hr*`, `stats*`, `library`, `canteen`, `transport`, `fleet`, `periods`, `timetable*`, `reports`, `discipline`, `events`, `tickets`, `help`, `broadcasts`, `bulk`, `lms`, `wallets`, `deliberations`, `intelligence`, `setupWizard`, `preferences`, `bannerImages`, `actionPermissions`, `platformBanner`, `platformMail`, `platformContract` |
| Middlewares / utils | `auth`, `session`, `quota`, `security`, `http`, `permissions`, `contract`, `jwt`, `audit`, `secretBox`, `mfa` | `actions`, `profiles`, `studentData`, `minorAccess`, `consultationLog`, `db`, `license`… |
| Migrations | 006, 008, 010, 013, 023, 029, 036_contract, 038, 040, 041, 042, 043 | 31 autres, dont 039 |
| Interface ↔ API | 0 | tout |
| Tests exécutés | 0 | impossible dans cet environnement |

## Anomalies des lots 1 à 4 : état
Corrigées sur `fix/resolution-fusion-lot-a` et `fix/audit-corrections` (non testées) : A-001, A-002, A-004 à A-015, A-017 à A-024. A-016 partiellement (sauvegarde logique partielle, pas de restauration depuis l'écran). A-003 sans objet. Détail : `docs/ETAT_ACTUEL.md`.

## Nouvelles anomalies (lot 5) — aucune corrigée
| Id | Gravité | Module | Constat |
|---|---|---|---|
| N-001 | **Élevée** | `schoolGroups` | L'administrateur qui crée un groupe peut y rattacher **n'importe quel établissement** (seule l'existence de l'UUID est vérifiée), sans accord de celui-ci. Il lit ensuite via `/:id/overview` les effectifs, enseignants, classes et le **chiffre d'encaissement du mois** de cet établissement, et via `/:id/staff` les noms complets d'utilisateurs. Violation de l'isolation (Art. 44, 52). |
| N-002 | Élevée | `schoolGroups` | `POST /:id/staff` ne vérifie pas que `user_id` appartient à l'établissement : `GET /:id/staff` renvoie `full_name` de tout utilisateur désigné par son UUID, y compris d'un autre établissement. |
| N-003 | Moyenne | `schoolGroups`, `index.js` | L'option commerciale « gestion multi-établissements » (Art. 8) n'est pas contrôlée : aucun `gateRead` ni vérification du contrat ; tout administrateur peut créer un groupe. Les lectures (`overview`, `staff`) sont ouvertes à tous les rôles de l'établissement membre (enseignant, personnel…), y compris les chiffres financiers. |
| N-004 | Moyenne | `schoolGroups` | Transferts d'élèves : la demande n'existe que dans l'établissement d'origine, qui décide lui-même (`accepte` / `refuse` / `effectue`) ; l'établissement cible n'est jamais consulté, n'est pas vérifié comme membre du même groupe, et aucune donnée d'élève n'est déplacée. NON CONNECTÉ (statut seulement). |
| N-005 | **Élevée** | `publicSite` + `index.js` | `GET /api/public-site/pre-registrations` n'est limité par aucun rôle ni module : tout compte non-parent de l'établissement (enseignant, personnel, utilisateur) lit les nom, date de naissance de l'enfant et téléphone / e-mail du responsable. Art. 32 : accès réservé aux agents habilités ; Art. 60. |
| N-006 | Faible | `publicSite` | Préinscription publique : référence `PRE-<horodatage>` non unique en cas de demandes simultanées ; limitation par IP en mémoire non bornée et non partagée entre instances ; pas d'anti-robot ni de mention de consentement pour des données de mineurs ; `theme_color` texte libre (à valider comme couleur). |
| N-007 | Moyenne | `cards` | Jeton d'authenticité de document : `document_ref` libre, jamais rapproché d'un reçu ou bulletin réel. N'importe quel utilisateur avec écriture « élèves » peut créer un jeton « valide » pour une référence inventée ; la vérification publique ne prouve donc pas le contenu (Art. 21). Aucune route ne permet de révoquer un jeton de document. |
| N-008 | Faible | `cards` | `GET /cards/documents` renvoie tous les jetons à tout utilisateur ayant la lecture « élèves » ; émission de jetons de reçus / bulletins rattachée au droit « élèves » et non « paiements » / « notes ». |
| N-009 | Moyenne | `access` | Les « profils personnalisés » (`custom_roles`) ne sont rattachés à aucun compte (aucune route ni colonne d'affectation) : NON CONNECTÉ (Art. 10). Les « périmètres » (`permission_scopes`) ne sont lus par aucun des modules inspectés (`students`, `attendances`, `settings`) : NON CONNECTÉ (Art. 11) à vérifier sur les autres modules. |
| N-010 | Moyenne | `access`, `payments` | Validation hiérarchique : `approval_requests` n'est appelée par aucune action sensible lue (`payments.cancel` utilise un droit direct) ; un administrateur peut approuver sa propre demande. NON CONNECTÉ (Art. 11). |
| N-011 | Moyenne | `consents` | Le journal des consultations de dossiers de mineurs (`/consents/access-log`, avec IP) et les consentements de type `soins` sont lisibles par tout rôle disposant de la lecture par défaut du module « consents » ; aucune restriction à la direction (Art. 13, 60, 71). |
| N-012 | À vérifier | `portal` | `report-card` et `report-card.pdf` du portail parent n'utilisent pas l'option « notes validées uniquement » appliquée au dossier (`validatedGradesOnly`) : un parent pourrait voir des notes non validées (dépend de `studentData.js`, non lu). Les droits différenciés entre responsables (Art. 14) n'existent pas : tout responsable lié voit tout le dossier de l'enfant. |
| N-013 | Faible | `consents`, `minorAccess` | La traçabilité des consultations de mineurs (`logMinorAccess`) ne couvre que quelques routes de `students` ; non vue dans `discipline`, `grades`, `attendances`, `payments`, `cards`, exports. |

## Éléments non vérifiés
Exécution de tous les tests ; 38 modules ; `utils/actions.js`, `profiles.js`, `studentData.js`, `minorAccess.js` ; correspondance interface ↔ API ; migration 039 et 31 autres ; `permission_scopes` hors modules lus.

## Prochain lot
Lot 6 : `platform*`, `license`, `parents`, `classes`, `teachers`, `grades`, `invoices`, puis `messages` / `messaging` / `documents` (isolation et droits).
