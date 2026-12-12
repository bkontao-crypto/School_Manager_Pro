# Refonte 2026-12 — Rapport de réalisation

**Branche :** `refonte-2026-12-audit`
**Base de départ :** `main` @ `ab59953` (audit + matrice + conception)
**Date :** 2026-12-07
**Périmètre :** Phases 1 à 7 — design system, coquille mobile/Web, tableaux de bord multiprofils, fonctions manquantes, tests, recette.

> **Règle de ce rapport :** chaque affirmation est adossée à une commande réellement exécutée ou à une capture réellement produite. Ce qui n'a pas été testé est écrit comme non testé.

---

## 1. Ce qui a été livré

### Phase 1 — Design system centralisé

`frontend/styles/design-system.css` (718 lignes) + `frontend/styles/refonte-extras.css` (116 lignes).

| Élément | Contenu |
|---|---|
| Palette | bleu royal `#1D5FD8`, bleu profond `#0A1F4F`, marine `#0B172A`, blanc, vert `#22C55E`, orange `#F59E0B`, violet `#8B5CF6`, rouge d'alerte |
| Jetons | couleurs, typographie, rayons, ombres, espacements, transitions — tous en variables CSS |
| Composants | `ds-card`, `ds-stat` (4 tonalités), `ds-tile`, `ds-btn` (primary/light/ghost/sm), `ds-badge`, `ds-banner`, `ds-table`, `ds-alert`, `ds-skeleton`, `ds-sheet`, `ds-tabbar`, `ds-child` |
| Thème | clair + sombre complet (`html.dark`), bascule instantanée |

**Preuve :** les 14 captures de `docs/captures/` utilisent ces composants ; aucune couleur codée en dur dans `dashboards.js` (tout passe par `var(--ds-*)`).

### Phase 2 — Refonte mobile

`frontend/shell.js` (290 lignes).

- Barre fixe à **cinq onglets** : Accueil, Calendrier, Élèves, Messagerie, Plus.
- Bouton **Plus** = centre de navigation secondaire, **9 rubriques catégorisées** (Scolarité, Pédagogie, Finances, Vie scolaire, Communication, Personnel, Établissement, Système, Aide) avec **recherche interne** filtrant en direct.
- **Aucun menu hamburger sur téléphone** : le bouton est masqué sous 1024 px.
- Chaque onglet déclenche un clic sur le lien `nav [data-module]` **existant** → aucune route, API ni permission modifiée.

**Preuve :** `docs/captures/recette.json` — pour les 7 profils en mobile : `onglets=5`, `barre=true`, `hamburger=false`. Vérifié aussi visuellement sur `parent-mobile.png`.

### Phase 3 — Refonte Web

- Menu latéral bleu avec logo, rubriques repliables, bloc promotionnel, déconnexion.
- En-tête : barre de recherche, cloche de notifications, menu profil.
- Bannière de bienvenue dégradée, tuiles, cartes, sections, pied de page professionnel (© 2026, statut En ligne, version).

**Preuve :** `admin-desktop.png` — sidebar, en-tête, bannière, 4 tuiles, actions rapides, devoirs, événements, notes, pied de page. `hamburger=true` en desktop uniquement (comportement attendu).

### Phase 4 — Tableaux de bord multiprofils

**Backend** — `backend/src/modules/statsHome.js` (447 lignes), **additif** :

| Route | Profils | Contenu |
|---|---|---|
| `GET /api/stats/home` | admin, gérant, enseignant, comptable, staff, user, parent | bannière, tuiles, métriques, classes, sections |
| `GET /api/stats/home?child_id=` | parent | bascule entre enfants, vérifiée en base |
| `GET /api/platform/stats/home` | superadmin | agrégats de plateforme uniquement |

Garanties de sécurité implémentées :
- toutes les requêtes filtrent par `req.tenantId` (jamais un identifiant client) ;
- chaque bloc est conditionné par `permissionsFor(tenant, role)` — un module refusé n'est **jamais interrogé** ;
- un enseignant ne voit que **ses** classes (`class_teachers` + `timetable_slots`) ;
- un enfant d'un autre responsable → **404** (jamais 403 révélateur) ;
- le superadmin ne reçoit **aucune** donnée scolaire privée.

**Frontend** — `frontend/dashboards.js` (330 lignes) : bannière contextuelle, tuiles colorées, actions rapides filtrées par permission, sections, sélecteur d'enfants. **Le tableau de bord historique n'est pas supprimé** : il est replié sous « Vue détaillée et graphiques » et reprend la main si l'API échoue.

**Preuve :** `scripts/probe-home.js` exécuté contre l'API réelle — 7 profils, données réelles :

```
admin      → Élèves 6 | Enseignants 3 | Classes 3 | Recettes 85 000 F
teacher    → Mes classes 2 | Notes 5 | Présence 77,8 % | Non lus 0
accountant → Encaissé 85 000 F | Impayés 170 000 F | Élèves 6 | Échéances 2
staff      → Élèves 6 | Enseignants 3 | Classes 3 | Notes 6
user       → Élèves 6 | Enseignants 3 | Classes 3 | Notes 6
parent     → Présence 50 % | Absences 1 | Notes 1 | Solde 0 F · 2 enfants
superadmin → Établissements 1 | Actifs 1 | Superadmins 1
```

### Phase 5 — Fonctionnalités des maquettes absentes

| Fonction | Source réelle | État |
|---|---|---|
| **Bloc « Devoirs et travaux »** | `lms_lessons` + `lms_courses` (`status='publie'`) — aucune table « devoirs » n'existe, rien n'a été inventé | Ajouté, alimenté, testé |
| **Bascule multi-enfants enrichie** | `parent_accounts` → `student_parents` → `students` | Avatar à initiales, nom, classe, matricule, coche d'état actif, `aria-pressed` |

**Preuve :** `probe-home.js` → `homework:2` pour admin, enseignant, comptable et parent. `parent-mobile.png` montre les deux cartes d'enfants avec avatars et coche verte.

### Phase 6 — Tests et non-régression

| Suite | Résultat | Commande |
|---|---|---|
| Unitaires | **32 / 32** | `npm test` |
| Intégration (dont 11 nouveaux) | **170 / 170** | `TEST_DATABASE_URL=… npm run test:integration` |

Les 11 tests ajoutés couvrent : profil admin, cloisonnement A/B, enseignant restreint à ses classes, comptable, utilisateur simple, superadmin (agrégats seuls + routes croisées 403), parent (bascule, 404 sur enfant étranger, UUID malformé), portail parent cloisonné, bloc devoirs, non-régression `/api/stats/dashboard` et 7 routes existantes.

**Deux anomalies réelles trouvées et corrigées pendant les tests :**
1. `class_teachers` exige `tenant_id` (colonne ajoutée par une migration ultérieure) — insertion de test corrigée.
2. Deux assertions initiales reposaient sur une forme de réponse supposée (`data.counts`) au lieu de la forme réelle (`data.students`) — corrigées après lecture du code, pas en assouplissant le test.

### Phase 7 — Recette

- **14 captures** Chromium headless (7 profils × mobile 390×844 / desktop 1440×900) dans `docs/captures/`.
- `docs/captures/recette.json` : trace machine des vérifications par profil.
- Ce rapport, mise à jour du README et de la matrice.

---

## 2. Matrice des fonctionnalités conservées

**Aucune fonctionnalité, route, API, permission ou donnée n'a été supprimée.** Vérifications :

- `backend/src/index.js` : seules des lignes **ajoutées** (`scoped.use('/stats', …)`, `platformRouter.use('/stats', …)`).
- `statsHome.js` est un fichier **nouveau** ; `stats.js` (tableau de bord historique) est **intact**.
- `dashboards.js` et `shell.js` sont **nouveaux** ; `app.js` n'a pas été modifié sur ses fonctions métier.
- Aucune migration ajoutée, aucune table modifiée, aucune donnée supprimée.
- Les 159 tests d'intégration préexistants passent **toujours** — c'est la preuve de non-régression la plus solide disponible.

Détail complet : `docs/REFONTE_2026-12_MATRICE.md` (149 lignes, classes A/B/C/D/E).

---

## 3. Fonctionnalités ajoutées ou complétées

| # | Fonction | Type | Preuve |
|---|---|---|---|
| 1 | Design system centralisé (jetons + 12 composants) | Ajout | 14 captures |
| 2 | Barre mobile 5 onglets | Ajout | `recette.json` |
| 3 | Menu « Plus » catégorisé + recherche | Ajout | `shell.js`, captures |
| 4 | Suppression du hamburger mobile | Correction | `hamburger=false` en mobile |
| 5 | `GET /api/stats/home` multiprofils | Ajout | `probe-home.js` |
| 6 | `GET /api/platform/stats/home` | Ajout | `probe-home.js` |
| 7 | Bascule multi-enfants vérifiée en base | Ajout | test parent |
| 8 | Bloc « Devoirs et travaux » | Ajout | `homework:2` |
| 9 | Bascule multi-enfants enrichie (avatars) | Complément | `parent-mobile.png` |
| 10 | Repli automatique sur le dashboard historique | Robustesse | code + test non-régression |

---

## 4. Anomalies restantes

| # | Anomalie | Gravité | Statut |
|---|---|---|---|
| 1 | Aucun compte de démonstration pour le rôle **gérant** → profil non capturé | Moyenne | **Ouvert** — le code gère `gerant`, mais aucune preuve d'exécution |
| 2 | Rôles **personnalisés** (`custom_roles`) : le dashboard retombe sur le profil `admin` générique | Moyenne | **Ouvert** — non implémenté, documenté comme tel |
| 3 | Le bloc devoirs n'apparaît pas pour `staff` et `user` (conditionné à `reports`/`teacher`/`admin`) | Faible | **Choix assumé** — cohérent avec la matrice de permissions |
| 4 | Tests **navigateur** (Playwright/Cypress) absents : la recette est faite par captures + assertions DOM, pas par scénarios cliqués | Moyenne | **Ouvert** |
| 5 | Accessibilité : contrastes et navigation clavier non audités formellement (WCAG 2.1 AA) | Moyenne | **Ouvert** |
| 6 | Le nom du produit reste « SCHOOL MANAGER PRO » alors que les maquettes disent « École Pro Connect » | Faible | **Décision utilisateur requise** |
| 7 | Police : Poppins conservée (maquettes : Inter) | Faible | **Décision utilisateur requise** |

---

## 5. Ce qui n'a pas été vérifié

- **Aucun test sur appareil physique** (Android/iOS réels) : uniquement Chromium headless aux dimensions correspondantes.
- **Aucun test de charge** ni mesure de performance réelle.
- **Aucun test multi-établissements en production** : le cloisonnement est prouvé par tests d'intégration sur base de test, pas sur données réelles.
- **Aucune revue de sécurité externe.**

---

## 6. Reproduire les vérifications

```bash
npm install
npm test                                                    # 32/32
TEST_DATABASE_URL=postgresql://…/smp_test npm run test:integration   # 170/170
npm start                                                   # puis, dans un autre terminal :
node scripts/probe-home.js                                  # 7 profils
node scripts/shoot.js                                       # 14 captures
```
