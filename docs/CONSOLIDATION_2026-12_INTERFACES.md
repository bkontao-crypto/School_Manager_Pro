# Consolidation des interfaces — décembre 2026

## 1. Bilan des deux interfaces AVANT consolidation

| | Interface A — « vue par profil » | Interface B — « tableau de bord historique » |
|---|---|---|
| Fichiers | `frontend/dashboards.js`, `frontend/styles/maquette.css`, `frontend/shell.js` | `frontend/index.html` (bloc `#main-content`), `frontend/app.js` (`loadDashboard`) |
| Source de données | `GET /api/stats/home` (`backend/src/modules/statsHome.js`) | `GET /api/stats/dashboard` (`backend/src/modules/stats.js`) |
| Contenu | Bannière de salutation, prochains cours, tuiles Absences/Notes/Devoirs/Messagerie, Mes classes, Informations, bascule multi-enfants | Affiche de l'établissement, 4 cartes statistiques + tendances, actions rapides, évolution des effectifs, répartition par niveau, activités récentes, encaissements 6 mois, paiements récents |
| Destinataire | Tous les rôles (enseignant, parent, comptable, personnel) | Administration (statistiques globales de l'établissement) |

### Cause de la disparition de l'interface B
Le commit `e3b457c` a introduit `hideLegacy()` dans `dashboards.js`, qui posait la classe
`ds-legacy-node` sur **tous** les nœuds historiques de `#main-content`, combinée à
`.ds-legacy-node{display:none!important}` dans `maquette.css`. L'interface B devenait
invisible et **irrécupérable** (aucun bouton de retour).

## 2. Architecture finale

```
#main-content
├── #module-view          → écran d'un module (élèves, notes, paiements…)
├── #ds-home              → ZONE 1 : vue par profil (espace mobile / Android)
└── #legacy-dashboard     → ZONE 2 : tableau de bord détaillé (administration)
    └── .legacy-bar       → barre « Tableau de bord détaillé » + bouton Réduire/Développer
```

Les deux zones sont **visibles simultanément** sur l'accueil pour les rôles administratifs.
La zone 2 est repliable (et repliée par défaut sur téléphone) mais **jamais supprimée**.

## 3. Fonctionnalités conservées

- **Toutes** les statistiques de l'interface B : `metric-students`, `metric-teachers`,
  `metric-classes`, `metric-payments`, `metric-grades`, `metric-attendance`, leurs
  tendances (`trend-*`), `enrolment-chart`, `level-chart` + `level-legend`,
  `payments-chart`, `recent-payments`, `recent-activities`, `hero-banner`.
  Aucun calcul, aucune requête SQL, aucune source de données n'a été modifié.
- **Toutes** les fonctionnalités de l'interface A : bannière, prochains cours, tuiles
  d'action, mes classes, informations, bascule multi-enfants, en-tête de salutation.
- Les 6 actions rapides, la recherche globale, les notifications, le menu latéral complet.

## 4. Fonctionnalités transférées / fusionnées

| Élément | Avant | Après |
|---|---|---|
| En-tête de salutation (`ds-greet`) | injecté dans `#app-header` (id inexistant → jamais affiché) | `#app-header` existe désormais : la salutation mobile s'affiche réellement |
| Visibilité des zones d'accueil | `hideLegacy()` masquait tout | `showDashboard()` / `showView()` pilotent les deux zones explicitement |
| Repli de l'interface B | inexistant | barre `.legacy-bar` + bouton accessible (`aria-expanded`, `aria-controls`) |

## 5. Fichiers supprimés

| Fichier | Justification |
|---|---|
| `frontend/styles/refonte-extras.css` | **Doublon mort.** Toutes ses classes (`.ds-childbar`, `.ds-childlist`, `.ds-child*`) ne sont référencées nulle part : le markup réel utilise `.mk-child*` (défini dans `maquette.css`). La règle `[data-ds-section="homework"]` ne correspond à aucun élément. 116 lignes de CSS contradictoire supprimées. |

## 6. Fichiers modifiés

- `frontend/index.html` — `id="app-header"` ajouté ; `#ds-home` et `#legacy-dashboard` créés ; lien vers `refonte-extras.css` retiré.
- `frontend/dashboards.js` — réécrit (385 lignes lisibles) : plus aucun masquage, panneau repliable, visibilité par rôle.
- `frontend/app.js` — `showDashboard()` / `showView()` gèrent les deux zones ; `dashboardNodes()` exclut les zones.
- `frontend/styles/maquette.css` — `.ds-legacy-node{display:none!important}` supprimé ; styles du panneau ajoutés.
- `pwa/service-worker.js` — `VERSION` 2.28.0 ; `shell.js`, `dashboards.js`, `invoices.js`, `design-system.css`, `maquette.css` ajoutés au cache (hors ligne fonctionnel).
- `package.json` — script `test:coexistence`.

## 7. Rôles et permissions

| Rôle | Zone 1 (profil) | Zone 2 (détaillé) |
|---|---|---|
| `admin`, `superadmin`, `gerant`, `accountant` | oui | **oui** |
| `teacher`, `staff`, `user` | oui | non (pas de statistiques globales) |
| `parent` | oui (bascule enfants) | non |

Le masquage côté client n'est **pas** la protection : `/api/stats/dashboard` reste protégé
côté serveur par `permissionsFor()` (module `payments` pour les encaissements, rôle `admin`
pour le journal d'audit), et `/api/users`, `/api/settings`, `/api/access` par
`requireRole('admin')`.

## 8. Tests exécutés

| Test | Résultat |
|---|---|
| `npm test` (32 tests unitaires) | **32/32 passent** |
| `npm run test:coexistence` (25 contrôles DOM, rôles admin + teacher) | **25/25 passent** |
| `node --check` sur les 6 fichiers JS frontend + `statsHome.js` + `index.js` | OK |
| Équilibre des balises HTML (`div`, `main`, `section`, `aside`, `header`, `footer`, `nav`) | équilibré |

### Non testé (à faire en environnement réel)
- Rendu visuel dans un vrai navigateur (aucun Chromium dans cet environnement).
- Suite d'intégration `npm run test:integration` : exige PostgreSQL (`TEST_DATABASE_URL`).
- Connexion réelle de chaque profil : exige la base et les comptes de l'établissement.
