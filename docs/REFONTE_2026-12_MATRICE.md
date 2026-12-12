# Refonte 2026-12 — Matrice de correspondance A / B / C / D / E

**Référentiel :** `docs/REFONTE_2026-12_AUDIT.md` · commit `ef51688` · 2026-12-06
**Règle :** chaque fonctionnalité du produit est classée une fois, avec l'action recommandée. Aucune ligne ne peut être supprimée sans décision explicite.

## Légende

| Classe | Signification | Action |
|---|---|---|
| **A** | Existante et fonctionnelle | Conserver, moderniser visuellement |
| **B** | Existante mais partielle | Préserver, compléter |
| **C** | Visible sur les maquettes, absente du produit | Développer |
| **D** | Existante mais non représentée sur les maquettes | Conserver et rendre accessible |
| **E** | Non terminée ou en attente | Documenter sans prétendre qu'elle fonctionne |

Colonnes : **Module** · **Profils concernés** · **Permissions** · **État réel** · **Interface** · **Action recommandée**.

---

## 1. Classe A — existante et fonctionnelle, à conserver et moderniser

| # | Module | Profils | Permissions | État réel | Interface | Action |
|---|---|---|---|---|---|---|
| A01 | Authentification (connexion, mot de passe oublié, changement) | Tous | public / authentifié | Code + tests unitaires | Web + mobile | Moderniser l'écran de connexion (identité, dégradé, états d'erreur) |
| A02 | Tableau de bord générique (stats SQL) | Tous sauf parent | `stats` ouvert | Code + doc testée | Web + mobile | Remplacer par les dashboards par profil (voir C) en conservant l'endpoint |
| A03 | Élèves : liste, fiche, dossier individuel | Admin, gérant, staff, enseignant (R) | `students` R/W | Code + doc testée | Web + mobile | Moderniser liste + fiche ; ajouter accès depuis l'onglet Élèves |
| A04 | Suppression logique d'élève | Admin, gérant | `students.delete` | Code | Web | Conserver, ajouter confirmation explicite |
| A05 | Photos d'élèves | Admin, staff | `students` W | Code + migration 020 | Web | Conserver, moderniser le téléversement |
| A06 | Classes | Admin, gérant, staff | `classes` | Code | Web | Moderniser ; exposer en cartes « Mes classes » |
| A07 | Enseignants | Admin, gérant | `teachers` | Code | Web | Moderniser |
| A08 | Notes (saisie, barème, corrections) | Admin, enseignant | `grades` W | Code + migrations 028/032/033 | Web + mobile | Moderniser ; ajouter saisie rapide mobile |
| A09 | Bulletins PDF (moyennes, rang, appréciation) | Admin, enseignant, parent (lecture) | `grades` R | Code + doc testée | Web + mobile | Conserver ; bouton visible sur fiche élève et portail |
| A10 | Délibérations / conseil de classe | Admin, gérant | `grades` + `council.close` | Code (15 routes) | Web | Conserver, moderniser |
| A11 | Présences (saisie, correction) | Admin, enseignant | `attendances` W | Code | Web + mobile | Moderniser ; intégrer à l'onglet Calendrier |
| A12 | Appel de classe hors ligne + synchronisation | Enseignant | `attendances` W | Code + migration 037 | Mobile (PWA) | Conserver ; rendre l'état de synchronisation visible |
| A13 | Emploi du temps (grille, conflits) | Tous (R), admin (W) | `timetable` | Code + migration 014 | Web + mobile | Moderniser ; widget « Prochains cours » |
| A14 | Emploi du temps intelligent | Admin, gérant | `timetable` | Code (9 routes) | Web | Conserver, moderniser |
| A15 | Discipline (incidents, sanctions) | Admin, gérant, enseignant | `discipline` | Code + migration 036 | Web | Conserver, moderniser |
| A16 | Calendrier et événements | Tous | `events` | Code + migration 036 | Web + mobile | Moderniser ; onglet Calendrier mobile |
| A17 | Tickets de demandes et incidents | Tous | `tickets` | Code + migration 036 | Web | Conserver, moderniser |
| A18 | Cours en ligne (LMS) | Admin, enseignant, élève | `grades` | Code (11 routes) | Web | Conserver, moderniser |
| A19 | Cartes scolaires + QR d'authenticité | Admin, staff | `students` | Code | Web | Conserver |
| A20 | Import en masse, passage, redoublement | Admin, gérant | `students` | Code | Web | Conserver |
| A21 | Paiements + reçus numérotés | Admin, comptable | `payments` W | Code | Web + mobile | Moderniser ; onglet dédié comptable |
| A22 | Reçus PDF (montant en lettres) | Admin, comptable, parent | `payments` R | Code | Web + mobile | Conserver |
| A23 | Factures familiales + affectation de paiements | Admin, comptable | `payments` | Code + migration 035 | Web | Conserver, moderniser |
| A24 | PDF factures/avoirs + envoi e-mail + relances | Admin, comptable | `payments` | Code | Web | Conserver |
| A25 | TVA, remises, avoirs | Admin, comptable | `payments` | Code + migration 019 | Web | Conserver |
| A26 | Portefeuille scolaire | Admin, comptable | `payments` | Code | Web | Conserver |
| A27 | Exports CSV (élèves, notes, paiements) | Admin, gérant, comptable | `*.export` | Code | Web | Conserver ; uniformiser le bouton |
| A28 | Personnel (RH) | Admin | `hr` | Code | Web | Conserver, moderniser |
| A29 | Paie, congés, recrutement | Admin | `hr` + `payroll.validate` | Code (13 routes) | Web | Conserver |
| A30 | Bibliothèque | Admin, staff | `library` | Code | Web | Conserver |
| A31 | Cantine | Admin, staff | `canteen` | Code | Web | Conserver |
| A32 | Transport | Admin, staff | `transport` | Code | Web | Conserver |
| A33 | Flotte (carburant, assurance, maintenance) | Admin, staff | `transport` | Code | Web | Conserver |
| A34 | Stocks, achats, inventaire | Admin, staff | `stocks` | Code | Web | Conserver |
| A35 | Documents (dépôt, publication) | Admin, enseignant | `documents` | Code | Web | Conserver, moderniser |
| A36 | Messagerie (conversations, participants, pièces jointes, vocaux) | Tous | `messages` | Code (9 routes) | Web + mobile | Moderniser ; onglet Messagerie mobile |
| A37 | Accusés de lecture | Tous | `messages` | Code + migration 031 | Web + mobile | Conserver |
| A38 | Annonces / communication groupée | Admin, gérant | `notifications` | Code (8 routes) | Web | Conserver |
| A39 | Centre de notifications (modèles, file de reprise) | Admin | `notifications` | Code (11 routes) | Web | Conserver |
| A40 | Rapports + export CSV | Admin, comptable | `reports` | Code | Web | Conserver, moderniser |
| A41 | Intelligence (comparatif, finance, RH, enseignants, assistant IA, alertes) | Admin, gérant | `reports`/`stats` | Code (9 routes) | Web | Conserver ; widgets sur dashboard admin |
| A42 | Groupes scolaires multi-établissements | Admin, superadmin | `groups` | Code (11 routes) | Web | Conserver |
| A43 | Vitrine publique + préinscription | Admin | `public-site` | Code | Web (public) | Conserver |
| A44 | Assistant de configuration (18 étapes) | Admin | `settings` | Code | Web | Conserver ; proposer à la première connexion |
| A45 | Aide & Support | Tous | ouvert | Code | Web + mobile | Conserver ; entrée dans le menu « Plus » |
| A46 | Préférences (thème clair/sombre/auto, langue FR/EN) | Tous | `preferences` | Code | Web + mobile | Conserver ; bascule dans l'en-tête et « Plus » |
| A47 | Journal d'audit | Admin | `admin` | Code | Web | Conserver |
| A48 | Consentements + journal des mineurs | Admin, gérant | `consents` | Code + migration 038 | Web | Conserver |
| A49 | Sauvegarde / restauration | Admin (CLI) | — | Code + doc | Hors interface | Conserver |
| A50 | Espace plateforme superadmin (8 écrans) | Superadmin | `superadmin` | Code (26 routes) | Web | Moderniser ; dashboard superadmin dédié |
| A51 | Abonnements, licences, quotas, facturation plateforme | Superadmin | `superadmin` | Code | Web | Conserver |
| A52 | Menu latéral Web repliable (8 rubriques) | Tous | filtré par permissions | Code | Web | Moderniser (couleurs, icônes, badges) |
| A53 | En-tête Web (recherche, notifications, profil) | Tous | — | Code | Web | Moderniser |
| A54 | Pied de page professionnel | Tous | — | Code | Web | Compléter (Aide · Contact · À propos) |
| A55 | PWA installable + hors ligne | Tous | — | Code + doc testée | Mobile | Conserver ; revoir le manifeste (couleurs) |
| A56 | Thème sombre | Tous | — | Code | Web + mobile | Conserver ; étendre aux nouveaux composants |

---

## 2. Classe B — existante mais partielle, à préserver et compléter

| # | Module | Profils | Permissions | État réel | Interface | Action |
|---|---|---|---|---|---|---|
| B01 | Recherche globale | Tous | — | Élèves uniquement (nom, prénom, matricule) | Web + mobile | Étendre aux classes, documents, messages, factures ; unifier le composant |
| B02 | Responsive | Tous | — | Émulation Chromium 390/768/1024 px ; **jamais sur appareil réel** | Web + mobile | Valider Android bas de gamme + Safari iOS en Phase 6 |
| B03 | Design system | Tous | — | Tokens Tailwind dans `build-css.mjs` + `main.css` ; pas de fichier unique | Web + mobile | Créer `tokens.css` + `components.css` documentés (Phase 1) |
| B04 | Palette | Tous | — | navy #0a1f4f, royal #1d5fd8, vert #22c55e, orange #f59e0b, violet #a855f7 | Web + mobile | Aligner sur la palette officielle de la demande (bleu royal/profond, blanc, vert vif, orange, violet) |
| B05 | Typographie | Tous | — | Poppins (choix provisoire, à confirmer) | Web + mobile | Trancher la police ; définir l'échelle typographique |
| B06 | Notifications SMS / WhatsApp / e-mail | Admin | `notifications` | 88 % — Twilio et modèles Meta non configurés | Web | Conserver le code ; documenter la configuration requise |
| B07 | E-mails SMTP | Admin | `settings` | 83 % — SMTP réel non validé | Web | Conserver ; écran de test déjà présent |
| B08 | Paiement en ligne Orange/Moov Money | Admin, comptable, parent | `payments` | 80 % — mode simulation | Web + mobile | Conserver, afficher « indisponible » ; ne pas promettre |
| B09 | MFA / sessions révocables | Admin | `security` | Code présent, non rejoué | Web | Vérifier en Phase 0 |
| B10 | Rôle `user` | Utilisateur | `user` | Lecture des dossiers d'élèves non retirée | Web | Trancher la politique (portail parent) |
| B11 | `/api/stats/dashboard` | Tous | ouvert | Filtrage interne, pas la matrice | Web | Ajouter `gateRead` et découper par profil |
| B12 | Portail parent | Parent | `parent` (fixe) | Liste des enfants puis dossier ; pas de bascule rapide | Web + mobile | Ajouter la bascule multi-enfants persistante |
| B13 | Thème sombre | Tous | — | Couvre les classes existantes | Web + mobile | Étendre aux nouveaux composants |
| B14 | Langue FR/EN | Tous | `preferences` | Dictionnaire i18n partiel | Web + mobile | Recenser les chaînes non traduites |
| B15 | Affiche d'accueil | Admin | `settings` | Diaporama 6 images, cadrage | Web + mobile | Conserver ; intégrer à la bannière de la maquette |
| B16 | Badges de notification | Tous | — | Cloche sans compteur dynamique visible | Web + mobile | Ajouter le compteur (maquette : badge rouge « 1 ») |
| B17 | États de chargement | Tous | — | « Chargement… » textuel | Web + mobile | Ajouter squelettes et spinners normalisés |
| B18 | Messages d'erreur / réussite | Tous | — | `toast()` + `<p role="alert">` | Web + mobile | Normaliser (couleurs, icônes, durée) |
| B19 | Accessibilité | Tous | — | `aria-label` partiels, contrastes non audités | Web + mobile | Audit WCAG 2.1 AA en Phase 6 |
| B20 | Performance | Tous | — | Aucun test de charge ; `app.js` 2 704 lignes | Web + mobile | Mesurer (LCP < 1,5 s) ; découper `app.js` si besoin |

---

## 3. Classe C — visible sur les maquettes, absente du produit

| # | Module | Profils | Permissions | État réel | Interface | Action |
|---|---|---|---|---|---|---|
| C01 | **Barre d'onglets mobile fixe** : Accueil · Calendrier · Élèves · Messagerie · Plus | Tous | filtrée | **Absente** (hamburger) | Mobile | Développer ; supprimer le hamburger sur téléphone |
| C02 | **Bouton « Plus » = centre de navigation secondaire** par catégories | Tous | filtrée | Absent | Mobile | Développer : catégories fonctionnelles + recherche interne |
| C03 | **Recherche dans le menu « Plus »** | Tous | — | Absente | Mobile | Développer |
| C04 | En-tête mobile dégradé bleu + logo + cloche + avatar | Tous | — | En-tête blanc + hamburger | Mobile | Développer |
| C05 | Message « Bonjour, {prénom} 👋 » personnalisé | Tous | — | Générique | Web + mobile | Développer (prénom réel de la session) |
| C06 | Widget « Prochains Cours » (2 créneaux, salle, matière) | Enseignant, élève, parent | `timetable` R | Absent | Web + mobile | Développer (endpoint dédié) |
| C07 | Tuile « Absences » (vert, « 2 aujourd'hui ») | Enseignant, admin | `attendances` | Absente | Web + mobile | Développer |
| C08 | Tuile « Notes » (orange, « 3 à vérifier ») | Enseignant | `grades` | Absente | Web + mobile | Développer |
| C09 | Tuile « Devoirs » (violet, « 2 en retard ») | Enseignant, élève | `grades`/`lms` | Absente | Web + mobile | Développer (nécessite un modèle « devoirs » — voir E) |
| C10 | Tuile « Messagerie » (vert foncé, « 4 non lus ») | Tous | `messages` | Absente | Web + mobile | Développer (compteur réel) |
| C11 | Boutons « Emploi du Temps » et « Événements » | Tous | `timetable`/`events` | Actions rapides différentes | Web + mobile | Développer |
| C12 | Section « Mes Classes » (cartes, effectif, « Voir les détails ») | Enseignant, admin | `classes` R | Absente | Web + mobile | Développer |
| C13 | Bloc « Informations » (3 échéances colorées) | Tous | `events` R | Absent | Web | Développer (à partir des événements) |
| C14 | **Tableau de bord Superadmin plateforme** | Superadmin | `superadmin` | Absent (vue d'ensemble existante) | Web | Développer : établissements, licences, revenus, alertes |
| C15 | **Tableau de bord Administrateur d'établissement** | Admin | tous | Absent (dashboard générique) | Web + mobile | Développer : effectifs, finances, présence, alertes |
| C16 | **Tableau de bord Enseignant** | Enseignant | `grades`,`attendances` | Absent | Web + mobile | Développer : cours du jour, classes, saisies en attente |
| C17 | **Tableau de bord Comptable** | Comptable | `payments` | Absent | Web + mobile | Développer : encaissements, impayés, factures |
| C18 | **Tableau de bord Personnel / Staff** | Staff | selon profil | Absent | Web + mobile | Développer : tâches, tickets, services |
| C19 | **Tableau de bord Utilisateur** | Utilisateur | `user` | Absent | Web + mobile | Développer : accès rapides, annonces |
| C20 | **Tableau de bord Parent** (avec bascule enfants) | Parent | `parent` | Absent (portail liste) | Web + mobile | Développer : notes, absences, paiements, prochains cours par enfant |
| C21 | **Tableau de bord rôles personnalisés** | Rôles `custom_roles` | selon profil | Absent | Web + mobile | Développer : composition à partir des widgets autorisés |
| C22 | Zone de bienvenue dédiée (maquette Web) | Tous | — | Bannière existante, texte différent | Web | Développer |
| C23 | Badge rouge de notification avec compteur | Tous | — | Absent | Web + mobile | Développer |
| C24 | Bouton « Voir tout → » sur les widgets | Tous | — | Absent | Web + mobile | Développer |
| C25 | Pied de page : liens Aide · Contact · À propos | Tous | — | © + marque seulement | Web | Développer |

---

## 4. Classe D — existante mais non représentée sur les maquettes, à conserver et rendre accessible

| # | Module | Profils | Permissions | État réel | Interface | Action |
|---|---|---|---|---|---|---|
| D01 | Délibérations / conseil de classe | Admin, gérant | `grades` | Code | Web | Conserver ; entrée dans « Plus » (mobile) et rubrique Académique |
| D02 | Emploi du temps intelligent | Admin | `timetable` | Code | Web | Conserver ; « Plus » → Académique |
| D03 | Cours en ligne (LMS) | Admin, enseignant, élève | `grades` | Code | Web | Conserver ; « Plus » → Pédagogie |
| D04 | Cartes et QR | Admin, staff | `students` | Code | Web | Conserver ; « Plus » → Élèves |
| D05 | Import et passage | Admin | `students` | Code | Web | Conserver ; « Plus » → Élèves |
| D06 | Discipline | Admin, enseignant | `discipline` | Code | Web | Conserver ; « Plus » → Vie scolaire |
| D07 | Tickets | Tous | `tickets` | Code | Web | Conserver ; « Plus » → Support |
| D08 | Consentements + journal mineurs | Admin | `consents` | Code | Web | Conserver ; « Plus » → Conformité |
| D09 | Factures familiales | Admin, comptable | `payments` | Code | Web | Conserver ; « Plus » → Finances |
| D10 | Portefeuille scolaire | Admin, comptable | `payments` | Code | Web | Conserver ; « Plus » → Finances |
| D11 | Paie, congés, recrutement | Admin | `hr` | Code | Web | Conserver ; « Plus » → RH |
| D12 | Flotte et carburant | Admin, staff | `transport` | Code | Web | Conserver ; « Plus » → Services |
| D13 | Achats et équipement | Admin, staff | `stocks` | Code | Web | Conserver ; « Plus » → Services |
| D14 | Bibliothèque | Admin, staff | `library` | Code | Web | Conserver ; « Plus » → Services |
| D15 | Cantine | Admin, staff | `canteen` | Code | Web | Conserver ; « Plus » → Services |
| D16 | Transport | Admin, staff | `transport` | Code | Web | Conserver ; « Plus » → Services |
| D17 | Annonces / communication | Admin | `notifications` | Code | Web | Conserver ; « Plus » → Communication |
| D18 | Centre de notifications | Admin | `notifications` | Code | Web | Conserver ; « Plus » → Communication |
| D19 | Intelligence et pilotage | Admin | `reports` | Code | Web | Conserver ; widgets dashboard admin |
| D20 | Groupes scolaires | Admin, superadmin | `groups` | Code | Web | Conserver ; « Plus » → Établissement |
| D21 | Vitrine et préinscription | Admin | `public-site` | Code | Web | Conserver ; « Plus » → Établissement |
| D22 | Assistant de configuration | Admin | `settings` | Code | Web | Conserver ; « Plus » → Configuration |
| D23 | Accès et profils (19 profils, rôles personnalisés) | Admin | `settings` | Code | Web | Conserver ; « Plus » → Configuration |
| D24 | Sécurité (MFA, sessions, sauvegardes) | Admin | `security` | Code | Web | Conserver ; « Plus » → Configuration |
| D25 | Préférences (thème, langue) | Tous | `preferences` | Code | Web + mobile | Conserver ; « Plus » → Réglages |
| D26 | Aide & Support | Tous | ouvert | Code | Web + mobile | Conserver ; « Plus » → Aide |
| D27 | Journal d'audit | Admin | `admin` | Code | Web | Conserver ; « Plus » → Configuration |
| D28 | Espace plateforme (8 écrans) | Superadmin | `superadmin` | Code | Web | Conserver ; sidebar dédiée |
| D29 | Sauvegarde / restauration | Admin | CLI | Code | Hors interface | Conserver ; documenter |
| D30 | Exports CSV | Admin, comptable | `*.export` | Code | Web | Conserver ; uniformiser |
| D31 | Thème sombre | Tous | — | Code | Web + mobile | Conserver ; « Plus » → Réglages |
| D32 | PWA hors ligne | Tous | — | Code | Mobile | Conserver ; état visible |
| D33 | Groupes de menu repliables (8) | Tous | filtré | Code | Web | Conserver ; réorganiser selon la maquette |

---

## 5. Classe E — non terminée ou en attente, à documenter sans prétendre qu'elle fonctionne

| # | Module | Profils | Permissions | État réel | Interface | Action |
|---|---|---|---|---|---|---|
| E01 | Paiement en ligne Orange Money / Moov Money | Admin, comptable, parent | `payments` | **Simulation** — aucun compte marchand, aucun webhook réel validé | Web + mobile | Documenter « indisponible » ; ne jamais afficher un succès simulé |
| E02 | Notifications SMS / WhatsApp | Admin | `notifications` | **Simulation** — Twilio absent, modèles Meta non approuvés | Web | Documenter la configuration requise |
| E03 | E-mails SMTP réels | Admin | `settings` | Testé contre un faux serveur ; STARTTLS/TLS réels non validés | Web | Écran de test existant ; à valider avec les identifiants du client |
| E04 | MFA | Admin | `security` | Code présent, non rejoué | Web | Vérifier avant d'annoncer |
| E05 | RLS PostgreSQL | — | — | **Non fait** | — | Décision d'architecture |
| E06 | Cookie `HttpOnly` | — | — | **Non fait** (localStorage) | — | Décision d'architecture |
| E07 | Test d'intrusion | — | — | **Non fait** | — | Prestataire tiers |
| E08 | Test de charge | — | — | **Non fait** | — | Outil k6/Artillery |
| E09 | Validation sur appareils réels | — | — | **Non fait** (émulation seulement) | Mobile | Phase 6 |
| E10 | Modèle « Devoirs » | Enseignant, élève | — | **Inexistant** — la tuile C09 n'a pas de source de données | Web + mobile | Décider : créer le modèle ou dériver des `documents`/`lms` |
| E11 | Bascule multi-enfants persistante | Parent | `parent` | Partielle (liste → dossier) | Web + mobile | Développer en Phase 4 |
| E12 | Rôle `user` et accès aux dossiers | Utilisateur | `user` | Politique non tranchée | Web | Décision de politique |
| E13 | Branches `lot-1`, `lot-2`, `lot-3` | — | — | Empilées, non fusionnées | — | Arbitrer avant refonte |
| E14 | `SUIVI_EXECUTION_...xlsx` | — | — | Non régénéré depuis la phase 2 | — | Sur demande |
| E15 | Quota « contacts / responsables » | Admin | `contacts` | Documenté comme fait, à re-vérifier | Web | Vérifier en Phase 0 |

---

## 6. Comptage

| Classe | Nombre de lignes |
|---|---|
| A | 56 |
| B | 20 |
| C | 25 |
| D | 33 |
| E | 15 |
| **Total** | **149** |

## 7. Règles de tenue de la matrice

1. Une ligne ne change de classe qu'avec une preuve (test exécuté ou capture).
2. Une ligne **E** ne devient **A** qu'après un test réussi, jamais sur déclaration.
3. Aucune ligne **A** ou **D** ne peut être supprimée : elle peut être déplacée, regroupée ou modernisée.
4. Toute nouvelle fonctionnalité demandée hors maquettes s'ajoute en **C** avec sa justification.

---

## 8. Mise à jour après réalisation (2026-12-07)

Les lignes ci-dessous ont changé de statut **sur preuve d'exécution** (tests ou captures), conformément à la règle 2.

| Ligne d'origine | Classe avant | Classe après | Preuve |
|---|---|---|---|
| Tableau de bord unique pour tous les profils | A02 | **A02 + C (réalisé)** | `GET /api/stats/home` testé pour 7 profils (`probe-home.js`, 11 tests d'intégration) |
| Tableau de bord superadmin (agrégats plateforme) | C | **Réalisé** | `GET /api/platform/stats/home` + test dédié |
| Bascule multi-enfants (parent) | C | **Réalisé** | test « parent : bascule entre ses enfants » + `parent-mobile.png` |
| Bloc « Devoirs » | C | **Réalisé** | `homework:2` sur 4 profils + test dédié |
| Barre mobile 5 onglets | C | **Réalisé** | `recette.json` : `onglets=5`, `barre=true` |
| Menu « Plus » catégorisé + recherche | C | **Réalisé** | `shell.js` + captures |
| Suppression du hamburger mobile | C | **Réalisé** | `hamburger=false` en mobile sur 7 profils |
| Design system centralisé | C | **Réalisé** | `design-system.css` + 14 captures |
| Tableaux de bord des rôles personnalisés | C | **Reste ouvert (E)** | non implémenté — retombe sur le profil `admin` |
| Tests navigateur (scénarios cliqués) | E | **Reste ouvert (E)** | recette par captures, pas par scénarios |

**Nouvelles lignes ajoutées :**

| # | Module | Profils | Permissions | État réel | Interface | Action |
|---|---|---|---|---|---|---|
| C26 | Bloc « Devoirs et travaux » (leçons LMS publiées) | admin, gérant, enseignant, comptable, parent | `reports` ou rôle teacher/admin | Testé (170/170) | Web + mobile | Étendre à `staff`/`user` si la matrice l'autorise |
| C27 | Bascule multi-enfants enrichie (avatar, classe, matricule) | parent | portail parent | Testé + capture | Web + mobile | — |
| E16 | Tableau de bord des rôles personnalisés (`custom_roles`) | rôles personnalisés | selon rôle | Non implémenté | — | Concevoir un profil dérivé de la matrice de permissions |
| E17 | Tests navigateur automatisés | — | — | Absents | — | Ajouter Playwright sur les 5 onglets et la bascule parent |

**Décompte après mise à jour :** A 56 · B 20 · C 25 (dont **8 réalisés**) · D 33 · E 15 (+2 nouvelles) · **Total 151 lignes**.
