# SCHOOL MANAGER PRO
ERP scolaire multi-établissements (Node.js, Express, PostgreSQL, interface web installable PWA).

**Version 2.27.0** — voir `docs/CHANGELOG.md`. Suivi des corrections : `docs/AUDIT_SUIVI.md`. Feuille de route : `docs/ROADMAP_SUIVI.md`. État du projet : `docs/ETAT_ACTUEL.md`. Où lire quoi : `docs/INDEX.md`.

## Refonte 2026-12 (identité visuelle et tableaux de bord)

- **Design system centralisé** : `frontend/styles/design-system.css` (jetons, composants, thème clair/sombre) et `frontend/styles/refonte-extras.css`.
- **Navigation mobile** : barre fixe à cinq onglets (Accueil, Calendrier, Élèves, Messagerie, Plus) ; le bouton « Plus » ouvre un menu catégorisé avec recherche interne. **Aucun menu hamburger sur téléphone.**
- **Navigation Web** : menu latéral repliable, en-tête (recherche, notifications, profil), bannière, cartes, pied de page.
- **Tableaux de bord par profil** : `GET /api/stats/home` (admin, gérant, enseignant, comptable, personnel, utilisateur, parent avec bascule entre enfants) et `GET /api/platform/stats/home` (superadmin). Toutes les données sont filtrées côté serveur par établissement et par la matrice de permissions.
- Le tableau de bord historique (`/api/stats/dashboard`) est **conservé** et reste le repli automatique.

Documentation : `docs/REFONTE-2026-12_AUDIT.md`, `docs/REFONTE_2026-12_MATRICE.md`, `docs/REFONTE_2026-12_CONCEPTION.md`, `docs/REFONTE-2026-12-RAPPORT.md`.

## Démarrage rapide (Windows, macOS, Linux)
Prérequis : Node.js 18+, PostgreSQL 13+ (15 ou plus recommandé : la migration 042 utilise alors `SET NULL (colonne)`).

```bash
npm install
cp .env.example .env              # puis renseigner DATABASE_URL et JWT_SECRET
npm run backup                    # avant toute migration sur une base existante
npm run migrate                   # applique database/migrations/001 à 043
npm run seed                      # établissement DEMO + admin@demo.local (mot de passe affiché une seule fois)
npm run build:css                 # génère frontend/styles/tailwind.css (déjà fourni dans le ZIP)
npm start                         # http://localhost:3000
```

Créer un compte : `npm run create-user -- directeur@ecole.ml admin CODE_ETABLISSEMENT "Nom Prénom"`
(pour un superadmin : `... superadmin`, sans code d'établissement). Le mot de passe est généré et affiché une fois, ou lu dans `NEW_USER_PASSWORD`.

Générer un secret de jeton : `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

## Tests
```bash
npm test                                            # unitaires, sans base
TEST_DATABASE_URL=postgresql://…/school_manager_pro_test npm run test:integration
```
La base de test doit se terminer par `_test` : son schéma est effacé à chaque exécution.

## Sécurité en bref
- Jeton JWT obligatoire sur toute l'API ; l'établissement vient du jeton, jamais d'un paramètre client.
- **Sessions révocables** : chaque connexion crée une session ; déconnexion, révocation (Sécurité), changement ou réinitialisation du mot de passe la terminent, et le jeton correspondant n'est plus accepté.
- **Secrets chiffrés** (AES-256-GCM) : clés des opérateurs de paiement et secrets MFA. Définir `DATA_ENCRYPTION_KEY` en production (voir `.env.example`) ; la changer rend les secrets déjà chiffrés illisibles.
- **MFA (TOTP)** : activable par l'utilisateur ; exigée à la connexion seulement si `MFA_ENFORCE_LOGIN=true` (à activer quand l'écran de connexion demande le code).
- Facturation des abonnements, identité (nom, slogan, logo), e-mails et rappels : voir `docs/CHANGELOG.md` (2.10.0 et 2.11.0).
- Paiement en ligne Orange Money / Moov Money : intégration prête, à configurer (identifiants de l'établissement, adresse https de l'opérateur, secret de notification). Notification de l'opérateur : `POST /api/online-payments/webhook/:provider`, publique, signée HMAC. La simulation (`PAYMENTS_SIMULATE`) est ignorée en production.
- E-mails (facture, rappels, mot de passe oublié) : renseigner `SMTP_*`, `MAIL_FROM`, `APP_URL` dans `.env` ; sans cela, l'application fonctionne mais n'envoie rien.
- Permissions : Paramètres → « Permissions par module » (aucun accès / lecture / lecture et modification, par rôle). L'administrateur a toujours tous les droits.
- Sauvegarde : `npm run backup` ; restauration : `npm run restore` (voir `docs/SAUVEGARDE_RESTAURATION.md`). Placer `BACKUP_DIR` hors du dossier de l'application. Windows : `docs/DEPLOIEMENT_WINDOWS.md`.
- Isolation : jeton, middleware, requêtes filtrées par établissement, clés composites (migrations 013 et 042). Sécurité par ligne PostgreSQL **préparée mais non activée** (migration 043) : voir `docs/RLS_ACTIVATION.md`.
- Aide & Support : écran intégré (menu latéral). Renseigner `SUPPORT_EMAIL`, `SUPPORT_PHONE` et `SUPPORT_HOURS` dans `.env` pour y afficher vos coordonnées ; sans cela, l'écran indique que le contact n'est pas configuré.
- Superadmin : se connecte sans code d'établissement et accède à l'espace « Plateforme » (établissements, packs, licences, quotas, suspension). Il ne voit jamais les données privées des écoles.
- Rôles : `superadmin`, `admin`, `gerant`, `teacher`, `accountant`, `staff`, `user`, `parent` (écritures limitées par module).
- CSP stricte : aucun script, style, police ou image externe. Rien n'est chargé depuis un CDN.
- Derrière un proxy (nginx, hébergeur) : `TRUST_PROXY=true` et HTTPS en frontal.
- Les réponses de l'API ne sont jamais mises en cache par le service worker.

## Structure
```
backend/src/     config, utils (jwt, mot de passe, validation, http, db, secretBox, mfa), middleware, modules métier
database/        migrations SQL (001-043)
frontend/        index.html, app.js, styles/, assets/ (polices, icônes, images locales)
pwa/             manifest.json, service-worker.js, icons/
scripts/         migrate, seed, create-user, build-css, backup, restore
tests/           unit/ et integration/
docs/            architecture, modèle de données, suivi
```

## Limites connues
Voir `docs/AUDIT_SUIVI.md` (section « Reste à faire ») et `docs/ETAT_ACTUEL.md`.
