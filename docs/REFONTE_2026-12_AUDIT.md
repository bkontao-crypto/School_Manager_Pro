# Refonte 2026-12 — Rapport d'audit exhaustif

**Dépôt :** https://github.com/bkontao-crypto/School_Manager_Pro
**Branche auditée :** `main` — commit `ef5168841b57a29eb2b0de899110d2148f2072fb` (2026-12-06 20:20 UTC)
**Version déclarée :** 2.27.0 (`package.json`)
**Date de l'audit :** 2026-12-06
**Nature :** audit en lecture seule. Aucune ligne de code métier modifiée, aucune migration, aucun déploiement.

---

## 0. Méthode et limites de vérification

| Ce qui a été fait | Comment |
|---|---|
| Clonage et inspection du dépôt | `git clone`, `git log`, lecture de l'arborescence (219 fichiers hors `.git`/`node_modules`) |
| Lecture des documents de suivi | `ETAT_ACTUEL.md`, `AUDIT_SUIVI.md`, `ROADMAP_SUIVI.md`, `SUIVI_FONCTIONNALITES_PARTIELLES_ET_NON_FAITES.md`, `PHASE0_*`, `PROCEDURE_AGENT.md`, `CHANGELOG.md` |
| Inventaire des routes | lecture de `backend/src/index.js` (montages) + `grep` sur `backend/src/modules/*.js` |
| Inventaire des écrans | lecture de `frontend/index.html` (navigation `data-module`), `frontend/app.js` (registre `MODULES`, `openModule`), `frontend/modules-extra.js` (`EXTRA_SCREENS`) |
| Rôles et permissions | `backend/src/utils/profiles.js`, `backend/src/utils/permissions.js`, `backend/src/middleware/auth.js` |
| Tests unitaires | `npm install` puis `npm test` → **32/32 au vert** |
| Tests d'intégration | **NON EXÉCUTÉS** : aucun serveur PostgreSQL disponible dans l'environnement d'audit |
| Recette navigateur | **NON EXÉCUTÉE** : pas de base de données pour alimenter l'application |

**Conséquence à assumer :** tout ce qui suit décrit l'état du **code** et des **documents**, pas un comportement observé en exécution. Les mentions « vérifié » du dépôt proviennent des documents de suivi ; elles ne sont pas re-testées ici. Les tests d'intégration (159/159 annoncés) et les recettes navigateur restent à rejouer en Phase 0 de la refonte, sur une base réelle.

---

## 1. Identité technique du produit

| Élément | Réalité constatée |
|---|---|
| Type | ERP scolaire multi-établissements, installable (PWA) |
| Backend | Node.js ≥ 18, Express 4, PostgreSQL 13+, `pg`, `multer`, `dotenv` |
| Frontend | HTML + JavaScript **vanilla** (pas de framework), Tailwind **compilé localement** |
| Poids du frontend | `app.js` 2 704 lignes · `index.html` 514 lignes · `modules-extra.js` 82 Ko · `invoices.js` 22 Ko · `offline-attendance.js` 15 Ko |
| CSS | `tailwind.css` 51 Ko généré + `main.css` (design system maison) + `dark.css` (thème sombre) |
| Sécurité | CSP stricte, aucun CDN, JWT, isolation par `tenant_id` issu du jeton, limitation de débit |
| Base | 40 migrations (`001` → `040`) |
| Tests | 4 fichiers unitaires, 1 fichier d'intégration, 7 recettes navigateur |
| Déploiement | Render suit `main` ; scripts Windows `.bat` ; sauvegarde/restauration |

**Point structurant pour la refonte :** il n'y a **ni framework frontend, ni routeur client, ni composants réutilisables**. L'interface est un monolithe DOM : `index.html` contient la coquille, `app.js` injecte du HTML par concaténation de chaînes dans `#module-view`. Toute refonte visuelle doit donc soit (a) conserver ce modèle en centralisant les tokens et les composants en CSS/JS, soit (b) introduire une couche de composants — décision d'architecture à valider en Phase 1. **Recommandation : (a)**, pour ne pas perdre de fonctionnalité ni réécrire 2 700 lignes.

---

## 2. Inventaire quantifié

| Objet | Nombre | Source |
|---|---|---|
| Routes littérales (`router.get/post/put/patch/delete`) | **295** | `grep` sur `backend/src/modules/*.js` |
| Routes générées par `makeResource` | **32** (15 modules × GET/POST + 2 exports CSV) | `utils/resource.js` |
| **Total points d'accès API** | **≈ 327** | somme |
| Modules backend | **57** fichiers dans `backend/src/modules/` | arborescence |
| Entrées de navigation (`data-module`) | **55** | `frontend/index.html` |
| Groupes de menu repliables | **8** (`etab`, `users`, `acad`, `fin`, `stock`, `comm`, `rep`, `set`) | `index.html` |
| Écrans « compléments » (`EXTRA_SCREENS`) | **18** | `modules-extra.js` |
| Modules de permission configurables | **20** | `utils/permissions.js` |
| Rôles techniques | **8** : `superadmin`, `admin`, `gerant`, `teacher`, `accountant`, `staff`, `user`, `parent` | `auth.js`, `permissions.js` |
| Profils métier nommés | **19** | `utils/profiles.js` |
| Actions sensibles contrôlées | **15** | `utils/profiles.js` |
| Migrations | **40** | `database/migrations/` |

> ⚠️ Le document `docs/PHASE0_INVENTAIRE_ROUTES.md` annonce 132 points d'accès. **Ce chiffre est obsolète** : il précède les migrations 036 à 040 et les modules de compléments. Le chiffre réel est ≈ 327.

---

## 3. Cartographie de la navigation actuelle

### 3.1 Menu latéral (Web) — 8 rubriques repliables

| Rubrique | Entrées |
|---|---|
| *(racine)* | Tableau de bord · Mes enfants (parent) |
| **Établissement** | Classes · Emploi du temps · Documents · Consentements · Emploi du temps intelligent · Délibérations · Cours en ligne · Cartes et QR · Import et passage · Vitrine et préinscription |
| **Utilisateurs** | Élèves · Enseignants · Personnel (RH) · Paie, congés et recrutement |
| **Gestion académique** | Notes · Présences · Appel de la classe · Synchronisation · Discipline · Calendrier |
| **Finances** | Paiements · Factures · Paiement en ligne · Portefeuille scolaire |
| **Stocks & services** | Stocks · Achats et équipement · Bibliothèque · Cantine · Transport · Flotte et carburant |
| **Communication** | Messages · Communication · Tickets · Centre de notifications |
| **Pilotage** | Rapports · Intelligence et pilotage |
| **Configuration** | Configuration · Assistant de configuration · Accès et profils · Sécurité · Préférences · Groupes scolaires · Aide & Support |
| **Plateforme** (superadmin) | Vue d'ensemble · Établissements · Packs · Facturation · E-mails · Journal · Identité · Mon compte |

### 3.2 Navigation mobile actuelle

- **Aucune barre d'onglets.** `grep` sur `bottom-nav`, `tabbar`, `tab-bar` → **0 occurrence**.
- Le menu latéral devient un **panneau coulissant** déclenché par un **bouton hamburger** (`#toggle-sidebar`, `index.html:327`, `app.js:2080`), avec voile `#sidebar-backdrop`.
- **C'est exactement ce que la demande interdit** sur téléphone. Écart majeur, classe **C**.

### 3.3 Tableau de bord actuel (unique, tous profils)

Contenu réel de `index.html` (lignes 350-460) :
1. Affiche d'accueil (diaporama d'images de l'établissement, 6 max)
2. Ligne de bienvenue + date du jour
3. **4 cartes statistiques** : Élèves inscrits · Enseignants · Classes · Recettes du mois (avec tendance)
4. Ligne secondaire : Notes saisies · Présence moyenne
5. **Actions rapides** (6 boutons) : Inscrire un élève · Planifier une séance · Générer un bulletin · Enregistrer un paiement · Gérer le stock · Voir les rapports
6. Évolution des effectifs (6 mois) · Répartition par niveau · Activités récentes
7. Pied de page

**Un seul endpoint** : `GET /api/stats/dashboard` (`modules/stats.js`). Il renvoie les mêmes indicateurs à tous les rôles, avec deux filtrages : les montants si `payments` est lisible, le journal d'audit si `admin`.

**Conséquence :** il n'existe **aucun tableau de bord par profil**. Un enseignant, un comptable, un parent et un superadmin voient la même page (à filtrage près). Classe **C** pour les 8 tableaux de bord demandés.

---

## 4. Inventaire fonctionnel par domaine

Légende de l'état : **OK** = code présent et documenté comme testé · **PARTIEL** = code présent, dépendance externe ou couverture incomplète · **NON TESTÉ ICI** = présent dans le code, non rejoué pendant cet audit.

### 4.1 Socle et sécurité

| Fonction | État | Preuve / remarque |
|---|---|---|
| Authentification JWT | OK | `modules/auth.js`, `middleware/auth.js` |
| Isolation multi-établissements | OK | `tenant_id` issu du jeton ; `x-tenant-id` ignoré |
| Rôles et matrice de permissions (20 modules × 5 rôles) | OK | `utils/permissions.js`, migration 021 |
| 19 profils métier + rôles personnalisés | OK | `utils/profiles.js`, `modules/access.js`, table `custom_roles` |
| 15 actions sensibles (valider/annuler/exporter…) | OK | `ACTIONS` dans `profiles.js` |
| Portail parent cloisonné | OK | `index.js` (filtre `role === 'parent'`), `modules/portal.js` |
| Journal d'audit | OK | `utils/audit.js`, `audit_logs` |
| Journal de consultation des dossiers de mineurs | OK | migration 038, `utils/minorAccess.js` |
| Consentements (retrait daté, preuve) | OK | `modules/consents.js` |
| Limitation de débit partagée | OK | migration 039, `RATE_LIMIT_STORE=postgres` |
| MFA / sessions révocables | PARTIEL | `modules/securityCenter.js` — à confirmer en exécution |
| Cookie `HttpOnly` | **NON FAIT** | jeton en `localStorage` (`app.js:17`) — assumé dans les docs |
| RLS PostgreSQL | **NON FAIT** | isolation applicative uniquement |
| Test d'intrusion | **NON FAIT** | dépendance tierce |

### 4.2 Élèves et vie scolaire

| Fonction | État | Remarque |
|---|---|---|
| Liste/fiche élève, dossier individuel | OK | `modules/students.js` (14 routes) |
| Suppression logique | OK | `deleted_at` |
| Photos d'élèves (téléversement sécurisé) | OK | migration 020, `utils/image.js` |
| Import en masse, passage, redoublement, transfert | OK | `modules/bulk.js` |
| Cartes scolaires + QR d'authenticité | OK | `modules/cards.js` |
| Classes | OK | `modules/classes.js` (via `makeResource`) |
| Emploi du temps (grille, conflits de salle) | OK | `modules/timetable.js`, migration 014 |
| Emploi du temps intelligent (génération) | OK | `modules/timetablePlanner.js` (9 routes) |
| Notes, barème 10/20, corrections, réouverture | OK | `modules/grades.js`, migrations 028/032/033 |
| Bulletins (moyennes pondérées, rang, appréciation) | OK | `utils/reportCardPdf.js` |
| Délibérations / conseil de classe | OK | `modules/deliberations.js` (15 routes) |
| Présences | OK | `modules/attendances.js` |
| Appel de classe hors ligne + synchronisation | OK | `offline-attendance.js`, migration 037 |
| Discipline (incidents, sanctions) | OK | `modules/discipline.js`, migration 036 |
| Calendrier et événements | OK | `modules/events.js` |
| Tickets de demandes et incidents | OK | `modules/tickets.js` |
| Cours en ligne (LMS) | OK | `modules/lms.js` (11 routes) |

### 4.3 Finances

| Fonction | État | Remarque |
|---|---|---|
| Paiements, reçus numérotés `R-AAAA-NNNNNN` | OK | `modules/payments.js` |
| Reçus PDF (montant en lettres) | OK | `utils/receiptPdf.js` |
| Factures familiales `FAC-000001`, affectation de paiements | OK | `modules/invoices.js`, migration 035 |
| PDF factures/avoirs, envoi e-mail, relances | OK | `utils/familyInvoicePdf.js`, `utils/reminders.js` |
| TVA, remises, avoirs | OK | migration 019 |
| Portefeuille scolaire (crédit/débit/remboursement) | OK | `modules/wallets.js` |
| Exports CSV (élèves, notes, paiements) | OK | `utils/csv.js`, plafond 20 000 lignes |
| Paiement en ligne Orange/Moov Money | **PARTIEL 80 %** | `modules/onlinePayments.js` — mode simulation, pas de compte marchand |
| Abonnements, licences, quotas, facturation plateforme | OK | `modules/platform.js` (26 routes) |

### 4.4 Ressources humaines et services

| Fonction | État | Remarque |
|---|---|---|
| Personnel (RH) | OK | `modules/hr.js` |
| Paie, congés, recrutement | OK | `modules/hrExtras.js` (13 routes) |
| Bibliothèque | OK | `modules/library.js` |
| Cantine | OK | `modules/canteen.js` |
| Transport | OK | `modules/transport.js` |
| Flotte (carburant, assurance, maintenance) | OK | `modules/fleet.js` |
| Stocks, achats, inventaire, équipement durable | OK | `modules/stocks.js`, `stocksExtras.js` |
| Documents (dépôt, publication) | OK | `modules/documents.js` |

### 4.5 Communication et pilotage

| Fonction | État | Remarque |
|---|---|---|
| Messagerie (conversations, participants, pièces jointes, vocaux, présence) | OK | `modules/messages.js`, `messaging.js` (9 routes) |
| Accusés de lecture | OK | migration 031 |
| Annonces / communication groupée | OK | `modules/broadcasts.js` (8 routes) |
| Notifications SMS / WhatsApp / e-mail | **PARTIEL 88 %** | `notificationCenter.js` — Twilio et modèles Meta non configurés |
| E-mails SMTP | **PARTIEL 83 %** | `utils/mailer.js` — SMTP réel non validé |
| Centre de notifications (modèles, file de reprise) | OK | `modules/notificationCenter.js` (11 routes) |
| Rapports + export CSV | OK | `modules/reports.js` |
| Intelligence (comparatif, finance, RH, enseignants, assistant IA, alertes) | OK | `modules/intelligence.js` (9 routes) |
| Groupes scolaires multi-établissements | OK | `modules/schoolGroups.js` (11 routes) |
| Vitrine publique + préinscription | OK | `modules/publicSite.js` |
| Assistant de configuration (18 étapes) | OK | `modules/setupWizard.js` |
| Aide & Support | OK | `modules/help.js` |
| Préférences (thème clair/sombre/auto, langue FR/EN) | OK | `modules/preferences.js`, `dark.css` |

### 4.6 Interface

| Fonction | État | Remarque |
|---|---|---|
| Menu latéral Web repliable | OK | 8 rubriques |
| En-tête Web (recherche, notifications, profil) | OK | `index.html:325-355` |
| Pied de page professionnel | OK | `index.html:462-475` |
| Recherche globale | **PARTIEL** | élèves uniquement (nom, prénom, matricule) — pas classes/documents/messages |
| Thème sombre | OK | `dark.css` + bascule |
| Responsive | **PARTIEL** | contrôlé en émulation Chromium 390/768/1024 px ; **jamais sur appareil réel** |
| Barre d'onglets mobile (5 onglets) | **ABSENT** | hamburger à la place |
| Tableaux de bord par profil | **ABSENT** | un seul dashboard |
| Bascule multi-enfants sur le dashboard | **ABSENT** | le portail parent liste puis ouvre un dossier |
| Design system centralisé (tokens) | **PARTIEL** | tokens Tailwind dans `build-css.mjs` + `main.css` ; pas de fichier de tokens unique documenté |

---

## 5. Anomalies et points de vigilance (Phase 0)

| # | Anomalie | Gravité | Statut |
|---|---|---|---|
| A1 | `/api/stats/dashboard` sans `gateRead` : renvoie montants et journal d'audit selon filtrage interne, pas selon la matrice | Moyenne | À re-vérifier en Phase 0 (le filtrage existe mais n'est pas la matrice) |
| A2 | Rôle `user` : lecture des dossiers d'élèves non retirée | Moyenne | Décision de politique en attente (portail parent) |
| A3 | Jeton en `localStorage` | Moyenne | Assumé, à arbitrer |
| A4 | Pas de RLS PostgreSQL | Moyenne | Assumé |
| A5 | Paiement en ligne en simulation | Faible (fonction absente, pas cassée) | Dépendance tierce |
| A6 | Notifications en simulation | Faible | Dépendance tierce |
| A7 | Responsive non validé sur appareil réel | Moyenne | À faire en Phase 6 |
| A8 | `PHASE0_INVENTAIRE_ROUTES.md` obsolète (132 vs ≈327) | Faible | Corrigé par le présent audit |
| A9 | Trois branches empilées non fusionnées (`lot-1`, `lot-2`, `lot-3`) | Moyenne | À arbitrer avant refonte |
| A10 | `SUIVI_EXECUTION_...xlsx` non régénéré depuis la phase 2 | Faible | Sur demande |

---

## 6. Écarts entre les maquettes et l'existant

### 6.1 Maquette 1 — téléphone (« École Pro Connect »)

| Élément de la maquette | Existant | Classe |
|---|---|---|
| Barre d'onglets fixe : Accueil · Calendrier · Élèves · Messagerie · Plus | Hamburger | **C** |
| En-tête dégradé bleu + logo + cloche + avatar | En-tête blanc + hamburger | **C** (à moderniser) |
| Message « Bonjour, {prénom} 👋 » | « Bienvenue sur votre portail… » (générique) | **C** |
| Barre de recherche « élève, classe… » | Recherche élèves seulement | **B** |
| Widget « Prochains Cours » (2 créneaux, salle, matière) | Absent du dashboard | **C** |
| 4 tuiles colorées : Absences (vert), Notes (orange), Devoirs (violet), Messagerie (vert foncé) | 4 cartes stats différentes (élèves, enseignants, classes, recettes) | **C** |
| Boutons « Emploi du Temps » et « Événements » | Actions rapides différentes | **C** |
| Section « Mes Classes » (cartes 4ème B / 6ème A, effectif) | Absente | **C** |
| Palette bleu #0056D2→#003399, vert #2ECC71, orange #FF9800, violet #8E44AD | navy #0a1f4f, royal #1d5fd8, vert #22c55e, orange #f59e0b, violet #a855f7 | **B** (proche, à aligner) |
| Coins arrondis 8-12 px, typographie géométrique | 12-16 px, Poppins | **B** |

### 6.2 Maquette 2 — Web (« École Pro Connect »)

| Élément de la maquette | Existant | Classe |
|---|---|---|
| Sidebar bleu nuit #001a4d, items + badges | Sidebar navy #0a1f4f, 8 rubriques repliables | **A** (à moderniser) |
| Bloc décoratif bas de sidebar (toque + slogan) | `.sidebar-promo` présent | **A** |
| En-tête : recherche + cloche orange + profil | Présent (cloche neutre) | **A** |
| Bannière bleue dégradée avec visuel de bâtiment | Affiche d'accueil diaporama | **A** |
| Bloc « Prochains Cours » | Absent | **C** |
| Grille 6 widgets (Absences, Notes, Devoirs, Messagerie, Emploi du temps, Événements) | 4 cartes stats + 6 actions rapides | **C** |
| « Mes Classes » avec bouton « Voir les détails » | Absent | **C** |
| Bloc « Informations » (3 échéances colorées) | Absent (les événements existent en module) | **C** |
| Pied de page © 2026 + Aide/Contact/À propos | Présent (© + marque) | **A** (à compléter) |
| Fond #F4F7FC | `bg-slate-100` | **B** |

### 6.3 Question d'identité à trancher

Les maquettes portent le nom **« École Pro Connect »** ; le produit, le dépôt, le PWA et la base s'appellent **« SCHOOL MANAGER PRO »**. La demande parle de « School Manager Pro » et d'« identité visuelle unique ». **Décision requise avant Phase 1** : conserver SCHOOL MANAGER PRO (et n'emprunter aux maquettes que le langage visuel), ou adopter École Pro Connect comme nom commercial. Le code ne doit pas être modifié avant cet arbitrage.

---

## 7. Synthèse

- Le produit est **fonctionnellement très riche** (≈327 points d'accès, 40 migrations, 19 profils) et **techniquement sain** (CSP stricte, isolation, tests unitaires au vert).
- Son **interface est en retard sur son métier** : un dashboard unique, un menu hamburger sur mobile, pas de navigation par onglets, pas de widgets métier, pas de design system formalisé.
- La refonte demandée est donc **majoritairement une refonte de présentation et de navigation**, avec un **ajout de contenus de tableau de bord** (widgets, prochains cours, mes classes, échéances) et **deux fonctions réellement nouvelles** : la barre d'onglets mobile et les tableaux de bord par profil.
- **Aucune fonctionnalité existante ne doit être supprimée** : la matrice de correspondance (document séparé) classe chaque ligne et indique l'action.
