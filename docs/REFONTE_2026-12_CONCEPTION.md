# Refonte 2026-12 — Dossier de conception et plan technique

**Statut :** proposition soumise à validation. **Aucune modification de code n'a été faite.**
**Référentiels :** `REFONTE_2026-12_AUDIT.md`, `REFONTE_2026-12_MATRICE.md`, maquettes 1 (mobile) et 2 (Web).

---

## 1. Principes directeurs

1. **Ne rien perdre.** Chaque ligne A et D de la matrice reste accessible après refonte. Un écran peut changer de place, jamais disparaître.
2. **Une seule identité visuelle.** Un fichier de tokens unique alimente Web et mobile ; aucune couleur en dur dans les écrans.
3. **Le métier ne bouge pas.** Aucune route API renommée, aucun schéma modifié sans migration dédiée et validée.
4. **Mobile et Web sont deux navigations, un seul produit.** Mêmes données, mêmes permissions, présentation adaptée.
5. **La sécurité reste côté serveur.** Le masquage d'un menu n'est jamais une permission.
6. **Aucune promesse non tenue.** Une fonction en simulation (paiement, SMS) s'affiche comme indisponible.

---

## 2. Design system centralisé

### 2.1 Fichiers cibles

```
frontend/styles/
  tokens.css        ← NOUVEAU : variables (couleurs, espacements, rayons, ombres, typo)
  components.css    ← NOUVEAU : boutons, cartes, formulaires, tableaux, badges, modales…
  main.css          ← conservé, allégé (ne garde que les règles de page)
  dark.css          ← conservé, réécrit sur les tokens
  tailwind.css      ← généré (ne pas éditer à la main)
```

`tokens.css` est importé **avant** `tailwind.css`. Les tokens sont exposés en variables CSS **et** en thème Tailwind (via `@theme` dans `build-css.mjs`) pour que les deux systèmes partagent la même source.

### 2.2 Palette officielle

| Rôle | Token | Valeur | Usage |
|---|---|---|---|
| Bleu royal (primaire) | `--smp-primary` | `#1D5FD8` | Boutons principaux, liens, actif |
| Bleu profond | `--smp-primary-deep` | `#0A1F4F` | Sidebar, en-têtes, dégradés |
| Bleu très profond | `--smp-primary-ink` | `#061233` | Texte sur fond clair, pied de page |
| Blanc | `--smp-surface` | `#FFFFFF` | Cartes, fonds de contenu |
| Fond application | `--smp-bg` | `#F4F7FC` | Arrière-plan général |
| Vert vif | `--smp-success` | `#22C55E` | Absences, présences, validations |
| Vert profond | `--smp-success-deep` | `#15803D` | Messagerie, dégradés verts |
| Orange | `--smp-warning` | `#F59E0B` | Notes à vérifier, échéances |
| Violet | `--smp-accent` | `#8B5CF6` | Devoirs, éléments secondaires |
| Rouge | `--smp-danger` | `#EF4444` | Erreurs, badges de notification |
| Texte principal | `--smp-text` | `#111827` | Titres |
| Texte secondaire | `--smp-text-muted` | `#6B7280` | Sous-titres, métadonnées |
| Bordure | `--smp-border` | `#E5E7EB` | Séparateurs, champs |

**Dégradés officiels**
- En-tête / bannière : `linear-gradient(135deg, #1D5FD8, #0A1F4F)`
- Carte bleue : `linear-gradient(135deg, #1D5FD8, #2E7CF6)`
- Carte verte : `linear-gradient(135deg, #15803D, #22C55E)`
- Carte orange : `linear-gradient(135deg, #EA8A0C, #FBBF24)`
- Carte violette : `linear-gradient(135deg, #6D28D9, #A855F7)`

> Les valeurs actuelles du dépôt (`#1d5fd8`, `#0a1f4f`, `#22c55e`, `#f59e0b`, `#a855f7`) sont **déjà très proches**. L'alignement est donc un travail de **nommage et de centralisation**, pas de rupture chromatique.

### 2.3 Typographie

| Élément | Spécification |
|---|---|
| Police | **À trancher** : Poppins (actuelle, provisoire) ou Inter (maquettes). Recommandation : **Inter** pour l'interface, Poppins pour les titres de marque — ou une seule famille pour rester économe. |
| Échelle | `--fs-xs` 12 px · `--fs-sm` 14 px · `--fs-base` 16 px · `--fs-lg` 18 px · `--fs-xl` 22 px · `--fs-2xl` 28 px · `--fs-3xl` 34 px |
| Graisses | 400 (texte), 500 (labels), 600 (sous-titres), 700 (titres) |
| Interligne | 1.5 (texte), 1.2 (titres) |
| Chargement | **local uniquement** (CSP stricte, aucun CDN) — `frontend/assets/fonts/` |

### 2.4 Espacements, rayons, ombres

| Token | Valeur |
|---|---|
| `--sp-1` … `--sp-8` | 4, 8, 12, 16, 20, 24, 32, 40 px |
| `--radius-sm` | 8 px (badges, champs) |
| `--radius-md` | 12 px (boutons, cartes) |
| `--radius-lg` | 16 px (panneaux, modales) |
| `--radius-full` | 9999 px (pastilles, avatars) |
| `--shadow-sm` | `0 1px 2px rgba(11,31,74,.06)` |
| `--shadow-md` | `0 6px 18px -10px rgba(11,31,74,.18)` |
| `--shadow-lg` | `0 12px 28px -14px rgba(11,31,74,.28)` |

### 2.5 Composants à normaliser (dans `components.css`)

| Composant | Variantes | États |
|---|---|---|
| **Bouton** | primaire, secondaire, fantôme, danger, icône | normal, survol, actif, focus visible, désactivé, chargement |
| **Carte** | simple, statistique (4 couleurs), action, classe | survol (élévation), actif |
| **Champ** | texte, recherche, sélection, date, zone de texte, fichier | normal, focus, erreur, désactivé, lecture seule |
| **Tableau** | liste, compact, avec actions | survol de ligne, tri, vide, chargement |
| **Badge** | notification (rouge), statut (payé/attente/annulé), rôle | — |
| **Menu** | latéral Web, onglets mobile, « Plus » | actif, survol, replié |
| **Modale** | confirmation, formulaire, aperçu | ouverture, fermeture, focus piégé |
| **Notification** | toast succès, erreur, information | entrée/sortie, durée |
| **État vide** | icône + message + action | — |
| **Chargement** | squelette de carte, de tableau, spinner | — |
| **Fil d'Ariane** | Web uniquement | — |
| **Onglets** | internes à un module | actif |

### 2.6 Règles d'accessibilité

- Contraste minimum **4,5:1** pour le texte, **3:1** pour les éléments d'interface.
- **Focus visible** sur tout élément interactif (jamais `outline: none` sans remplacement).
- Cible tactile **≥ 44 × 44 px** sur mobile.
- Chaque icône seule porte un `aria-label`.
- Les messages d'erreur sont liés au champ (`aria-describedby`) et annoncés (`role="alert"`).
- Respect de `prefers-reduced-motion` (déjà présent pour la bannière).

---

## 3. Navigation mobile — cinq onglets fixes

### 3.1 Structure

```
┌─────────────────────────────────────────┐
│  En-tête : logo · cloche · avatar       │
│  « Bonjour, {prénom} 👋 »               │
│  Recherche                              │
├─────────────────────────────────────────┤
│                                         │
│           Contenu de l'onglet           │
│                                         │
├─────────────────────────────────────────┤
│ Accueil  Calendrier  Élèves  Messagerie  Plus │
└─────────────────────────────────────────┘
```

| Onglet | Contenu | Source de données |
|---|---|---|
| **Accueil** | Dashboard du profil (voir §5) | `/api/stats/dashboard` + endpoints dédiés |
| **Calendrier** | Emploi du temps + événements + échéances | `/api/timetable`, `/api/events` |
| **Élèves** | Liste/recherche, fiche, dossier | `/api/students` |
| **Messagerie** | Conversations, non-lus | `/api/messages`, `/api/messaging` |
| **Plus** | Centre de navigation secondaire | — |

### 3.2 Le bouton « Plus »

- **Interdit :** menu hamburger sur téléphone. Le bouton `#toggle-sidebar` est **masqué** sous 1024 px et la sidebar n'est plus un panneau coulissant sur mobile.
- « Plus » ouvre une **page plein écran** (pas un tiroir latéral), avec :
  1. **Barre de recherche interne** (filtre les entrées par libellé)
  2. **Catégories fonctionnelles** :

| Catégorie | Entrées |
|---|---|
| **Vie scolaire** | Discipline · Tickets · Consentements |
| **Pédagogie** | Notes · Délibérations · Cours en ligne · Emploi du temps intelligent |
| **Finances** | Paiements · Factures · Portefeuille · Paiement en ligne |
| **Personnel** | Enseignants · RH · Paie et congés |
| **Services** | Bibliothèque · Cantine · Transport · Flotte · Stocks · Achats |
| **Établissement** | Classes · Documents · Cartes et QR · Import · Vitrine · Groupes scolaires |
| **Communication** | Annonces · Centre de notifications |
| **Pilotage** | Rapports · Intelligence |
| **Configuration** | Paramètres · Accès et profils · Sécurité · Assistant · Préférences |
| **Aide** | Aide & Support · À propos |

- Chaque entrée est **filtrée par les permissions** (même logique que `app.js:2311`).
- Les entrées sans droit sont **masquées**, pas grisées (sauf décision contraire).

### 3.3 Comportement responsive

| Largeur | Navigation |
|---|---|
| < 640 px (téléphone) | Onglets fixes en bas, en-tête compact, pas de hamburger |
| 640–1023 px (tablette) | Onglets fixes **ou** sidebar repliée en icônes — à trancher |
| ≥ 1024 px (portable/bureau) | Sidebar latérale complète, onglets masqués |

---

## 4. Navigation Web

```
┌──────────┬──────────────────────────────────────────────┐
│          │  Recherche      🔔(1)   Avatar  Nom  ▾       │
│  LOGO    ├──────────────────────────────────────────────┤
│          │  Bannière de bienvenue (dégradé + visuel)    │
│  Accueil │  « Bonjour, {prénom} »                       │
│  ...     │                                              │
│  (8      │  Cartes statistiques / widgets du profil     │
│  rubri-  │                                              │
│  ques)   │  Prochains cours · Mes classes · Infos       │
│          │                                              │
│  [promo] │  ────────────────────────────────────────    │
│          │  © 2026 … · Aide · Contact · À propos        │
└──────────┴──────────────────────────────────────────────┘
```

| Élément | Spécification |
|---|---|
| Sidebar | Largeur 264 px, fond `--smp-primary-deep`, logo en haut, 8 rubriques repliables, bloc promo en bas |
| Repli | Bouton de repli → mode icônes (72 px), état mémorisé en `localStorage` |
| En-tête | Hauteur 64 px, recherche à gauche, cloche + badge, profil à droite |
| Bannière | Dégradé + affiche de l'établissement, titre et sous-titre |
| Zone de bienvenue | « Bonjour, {prénom} » + date du jour |
| Cartes / widgets | Grille 12 colonnes, cartes de 3, 4 ou 6 colonnes selon le profil |
| Pied de page | © année + marque · Aide · Contact · À propos |
| Recherche | Unifiée (élèves, classes, documents, factures) — voir B01 |

---

## 5. Tableaux de bord par profil

Chaque dashboard est **composé de widgets** dont l'affichage dépend du rôle et des permissions. Un widget non autorisé n'est **pas rendu** (pas seulement masqué).

### 5.1 Superadmin plateforme

| Widget | Données |
|---|---|
| Établissements actifs / suspendus | `/api/platform/tenants` |
| Licences expirant sous 30 jours | `/api/platform` |
| Revenus du mois / impayés | `/api/platform/billing` |
| Quotas dépassés | `/api/platform` |
| Journal plateforme (6 dernières actions) | `/api/platform/audit` |
| Alertes anomalies (Phase 0) | à définir |

### 5.2 Administrateur d'établissement

| Widget | Données |
|---|---|
| Effectifs (élèves, enseignants, classes) + tendance | `/api/stats/dashboard` |
| Recettes du mois + tendance | idem |
| Taux de présence 30 jours | idem |
| Notes saisies | idem |
| Prochains cours | **nouvel endpoint** `/api/dashboard/upcoming` |
| Mes classes | `/api/classes` |
| Échéances (3 prochaines) | `/api/events` |
| Alertes (impayés, absences, décrochage) | `/api/intelligence/alerts` |
| Activités récentes | `/api/stats/dashboard` |

### 5.3 Enseignant

| Widget | Données |
|---|---|
| Prochains cours du jour | `/api/dashboard/upcoming` |
| Mes classes (avec effectif) | `/api/classes?teacher=me` |
| Notes à vérifier | `/api/grades?status=brouillon` |
| Absences du jour | `/api/attendances?date=today` |
| Devoirs en retard | **dépend de E10** |
| Messages non lus | `/api/messaging/unread` |
| Actions rapides : appel, saisie de notes, message | — |

### 5.4 Comptable

| Widget | Données |
|---|---|
| Encaissements du jour / du mois | `/api/payments` |
| Impayés (nombre, montant) | `/api/invoices` |
| Factures à relancer | `/api/invoices?status=impaye` |
| Paiements en attente de validation | `/api/payments?status=en_attente` |
| Évolution des recettes (6 mois) | `/api/stats/dashboard` |
| Actions rapides : encaisser, facturer, exporter | — |

### 5.5 Personnel / Staff

| Widget | Données |
|---|---|
| Tâches assignées | `/api/tickets?assigned=me` |
| Tickets ouverts | `/api/tickets` |
| Services (selon profil : bibliothèque, cantine, transport…) | modules concernés |
| Annonces | `/api/broadcasts` |

### 5.6 Utilisateur

| Widget | Données |
|---|---|
| Accès rapides autorisés | permissions |
| Annonces | `/api/broadcasts` |
| Messages non lus | `/api/messaging/unread` |
| Aide | `/api/help` |

### 5.7 Parent (avec bascule multi-enfants)

| Widget | Données |
|---|---|
| **Sélecteur d'enfant** (persistant) | `/api/portal/children` |
| Notes / moyenne | `/api/portal/children/:id` |
| Absences | idem |
| Paiements / solde | idem |
| Prochains cours | `/api/portal/children/:id/timetable` |
| Bulletin (PDF) | `/api/portal/children/:id/report-card.pdf` |
| Reçus (PDF) | `/api/portal/children/:id/payments/:pid/receipt.pdf` |

La bascule est un **composant unique** en haut du dashboard ; le choix est mémorisé et s'applique à tous les widgets.

### 5.8 Rôles personnalisés

Un rôle `custom_roles` hérite d'un rôle technique de base et d'un ensemble d'actions. Son dashboard est **composé automatiquement** : on affiche les widgets dont les permissions sont satisfaites, dans l'ordre de priorité défini. Aucun dashboard « sur mesure » codé en dur.

### 5.9 Contrat d'API proposé

```
GET /api/dashboard            → { profile, widgets: [...] }   (composition)
GET /api/dashboard/upcoming   → prochains cours (enseignant/élève/parent)
GET /api/dashboard/summary    → indicateurs du profil
```

**Règle :** le serveur décide de la composition ; le client ne fait qu'afficher. Cela garantit qu'aucune donnée interdite n'est envoyée.

---

## 6. Sécurité et permissions

| Exigence | Mise en œuvre |
|---|---|
| Cloisonnement entre établissements | Déjà en place (`tenant_id` du jeton). **Ne pas toucher.** |
| Rôles et permissions | Matrice existante (20 modules × 5 rôles) + 19 profils + rôles personnalisés. **Conserver.** |
| Licences / abonnements | `utils/license.js`, `middleware/quota.js`. **Conserver.** |
| Confidentialité scolaire / financière / RH | Vérifier que chaque widget de dashboard appelle un endpoint **déjà gardé**. Ajouter `gateRead` sur `/api/stats/dashboard` (anomalie A1). |
| Masquage de menu ≠ permission | Le filtrage visuel reste un confort ; la garde serveur reste la seule autorité. |
| Anomalies Phase 0 | Rejouer les tests d'intégration (159 annoncés) et les recettes navigateur sur une base réelle **avant** toute refonte. |
| Nouveaux endpoints | Chacun doit passer par `requireAuth`, `requireTenant`, `gateRead(module)` et être couvert par un test. |

**Points à trancher (hors périmètre de cette phase) :** cookie `HttpOnly`, RLS PostgreSQL, MFA, test d'intrusion.

---

## 7. Plan d'exécution par phases

### Phase 0 — Audit et vérification (cette livraison + rejeu)

| Livrable | État |
|---|---|
| Rapport d'audit exhaustif | ✅ fourni |
| Matrice A/B/C/D/E | ✅ fournie |
| Dossier de conception | ✅ fourni |
| Rejeu des tests d'intégration sur base réelle | ⬜ à faire |
| Rejeu des 7 recettes navigateur | ⬜ à faire |
| Validation des anomalies A1–A10 | ⬜ à faire |
| Arbitrage du nom (School Manager Pro / École Pro Connect) | ⬜ **décision client** |
| Arbitrage police (Poppins / Inter) | ⬜ **décision client** |
| Arbitrage branches `lot-1/2/3` | ⬜ **décision client** |

**Critère de sortie :** matrice validée par le client, anomalies confirmées ou levées, décisions tranchées.

### Phase 1 — Conception

| Livrable |
|---|
| `tokens.css` + `components.css` (design system) |
| Maquettes HTML statiques des composants (bouton, carte, champ, tableau, badge, modale, toast) |
| Spécification de la navigation mobile (5 onglets + « Plus ») |
| Spécification de la navigation Web (sidebar, en-tête, pied de page) |
| Spécification des 8 dashboards (widgets, endpoints, permissions) |
| Contrat d'API `/api/dashboard*` |
| Plan de tests de non-régression |

**Critère de sortie :** validation du design system et des spécifications avant toute intégration.

### Phase 2 — Refonte mobile

| Livrable |
|---|
| Barre d'onglets fixe (5 onglets) |
| Page « Plus » avec catégories + recherche |
| Suppression du hamburger sur téléphone |
| En-tête mobile (logo, cloche, avatar, salutation) |
| Adaptation des écrans existants aux composants du design system |
| Tests : 360, 390, 414, 768 px + appareil réel |

**Critère de sortie :** aucun écran A/D inaccessible depuis les 5 onglets ou « Plus ».

### Phase 3 — Refonte Web

| Livrable |
|---|
| Sidebar modernisée (couleurs, icônes, badges, repli) |
| En-tête (recherche unifiée, notifications, profil) |
| Bannière et zone de bienvenue |
| Pied de page complet |
| Migration de tous les écrans vers les composants |
| Tests : 1024, 1280, 1440, 1920 px |

**Critère de sortie :** parité visuelle avec la maquette 2, sans perte d'écran.

### Phase 4 — Tableaux de bord multiprofils

| Livrable |
|---|
| Endpoints `/api/dashboard*` (composition côté serveur) |
| 8 dashboards (superadmin, admin, enseignant, comptable, staff, utilisateur, parent, rôles personnalisés) |
| Bascule multi-enfants persistante |
| Widgets : prochains cours, mes classes, échéances, tuiles colorées |
| Tests par rôle (un test d'intégration par dashboard) |

**Critère de sortie :** chaque rôle voit un dashboard pertinent, aucun ne voit de données interdites.

### Phase 5 — Intégration des fonctions manquantes

| Livrable |
|---|
| Classe C restante (widgets, badges, « Voir tout ») |
| Décision et implémentation du modèle « Devoirs » (E10) |
| Recherche globale étendue (B01) |
| États de chargement, messages, accessibilité (B17–B19) |

**Critère de sortie :** toutes les lignes C traitées ou explicitement reportées.

### Phase 6 — Tests et non-régression

| Livrable |
|---|
| `npm test` (32 unitaires) au vert |
| Tests d'intégration complets au vert |
| 7 recettes navigateur au vert |
| Tests sur appareils réels (Android bas de gamme, iPhone Safari) |
| Audit accessibilité WCAG 2.1 AA |
| Mesure de performance (LCP < 1,5 s) |
| Rapport de non-régression : chaque ligne A/D re-testée |

**Critère de sortie :** aucune régression sur les lignes A et D.

### Phase 7 — Recette et livraison

| Livrable |
|---|
| Recette client par profil |
| Documentation mise à jour (`ETAT_ACTUEL`, `ROADMAP`, `CHANGELOG`) |
| Guide de déploiement |
| Livraison sur branche dédiée, **sans fusion ni déploiement** sans autorisation |

**Critère de sortie :** validation écrite du client.

---

## 8. Risques et parades

| Risque | Impact | Parade |
|---|---|---|
| `app.js` monolithique (2 704 lignes) | Refonte difficile, régressions | Découper progressivement par module, sans réécriture globale |
| Absence de routeur client | Navigation mobile complexe | Introduire un routeur minimal (hash) ou des fonctions `openTab()` |
| Tests d'intégration non rejoués | Faux sentiment de sécurité | Phase 0 obligatoire avant tout code |
| Nom du produit ambigu | Retravail de toute l'identité | Trancher avant Phase 1 |
| Paiement/SMS en simulation | Promesse non tenue | Afficher « indisponible », documenter |
| Appareils réels non testés | Bugs de production | Phase 6 avec appareils physiques |
| Branches non fusionnées | Conflits | Arbitrer avant refonte |

---

## 9. Ce qui n'est pas fait dans cette livraison

- Aucune ligne de code applicatif modifiée.
- Aucune migration, aucun déploiement, aucune suppression.
- Aucun test d'intégration ni recette navigateur exécuté (pas de PostgreSQL dans l'environnement d'audit).
- Aucune maquette HTML produite (Phase 1, après validation).

**Prochaine étape attendue :** validation de ce dossier, puis Phase 0 (rejeu des tests) et Phase 1 (design system).
