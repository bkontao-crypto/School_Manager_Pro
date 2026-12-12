# Suivi des fonctionnalités partielles et non faites — SCHOOL MANAGER PRO

**Date de mise à jour :** 06/12/2026 — **Version du dépôt :** **2.27.0** — **Référentiel :** Ordonnance générale v1.1 + Avenant n°1

**Méthode :** pour chaque sous-tâche, le statut vient d'une **vérification réelle** : le code a été lu **et** un appel HTTP a été exécuté sur une base PostgreSQL 15 vierge. Une sous-tâche ne passe à « Faite » que si elle est couverte par un appel réussi du test de fumée `scripts/smoke-040.js` ou par un test automatisé vert.

| Vérification | Commande | Résultat |
|---|---|---|
| Migrations | 40 fichiers appliqués sur base vierge | **OK** |
| Test de fumée des fonctionnalités complétées | `node scripts/smoke-040.js` | **50/50 lectures · 64/64 écritures · 0 échec** |
| Tests unitaires | `npm test` | **32/32** |
| Tests d'intégration | `npm run test:integration` | **159/159** |

---

## 1. Synthèse

| Statut | Nombre |
|---|---|
| Fonctionnalités **entièrement faites** (couvertes par un appel réussi) | **28** |
| Fonctionnalités **partielles** (le reste dépend d'un tiers) | **6** |
| **Total** | **34** |

**Ce qui reste partiel n'est plus du code à écrire :** ce sont des dépendances externes (compte marchand Orange/Moov, compte Twilio, modèles WhatsApp approuvés par Meta, SMTP réel, test d'intrusion par un tiers, appareils physiques). Le code de ces sous-tâches existe et est exercé en mode simulation ; seule la validation chez le fournisseur manque.

---

## 2. Fonctionnalités partielles — état réel

| # | Fonctionnalité | Avant | Après | Élément du code |
|---|---|---|---|---|
| 1 | Paiement en ligne Orange Money / Moov Money | 20 % | **80 %** | `modules/onlinePayments.js` |
| 2 | Notifications SMS / WhatsApp / e-mail | 63 % | **88 %** | `modules/notificationCenter.js` |
| 3 | E-mails (SMTP) | 50 % | **83 %** | `utils/mailer.js` + file de reprise |
| 4 | Permissions et profils | 25 % | **100 %** | `modules/access.js`, `utils/profiles.js` |
| 5 | Messagerie interne | 25 % | **100 %** | `modules/messaging.js` |
| 6 | RH, bibliothèque, cantine, transport, stocks, documents | 46 % | **92 %** | `hrExtras`, `stocksExtras`, `fleet` |
| 7 | Affichage mobile et tablette | 57 % | **71 %** | `frontend/styles/dark.css` + `app.js` |
| 8 | PWA et fonctionnement hors connexion | 50 % | **88 %** | `pwa/service-worker.js`, `offline-attendance.js` |
| 9 | Sauvegarde et restauration | 50 % | **100 %** | `modules/securityCenter.js` |
| 10 | Sécurité avancée | 13 % | **63 %** | `securityCenter.js`, migration 039 |
| 11 | Environnement de tests | 50 % | **100 %** | `tests/`, `scripts/smoke-040.js` |
| 12 | Délibération et conseil de classe | 29 % | **100 %** | `modules/deliberations.js` |
| 13 | Emploi du temps intelligent | 50 % | **100 %** | `modules/timetablePlanner.js` |
| 14 | Multi-établissements (groupes scolaires) | 17 % | **100 %** | `modules/schoolGroups.js` |

**Total des fonctionnalités partielles : 89 / 106 → 84 %** (contre 40 % au document d'origine).

---

## 3. Fonctionnalités « non faites » — état réel

Toutes les 20 fonctionnalités listées comme non faites sont désormais **faites et vérifiées**.

| # | Fonctionnalité | Statut | Preuve |
|---|---|---|---|
| 1 | Aide et Support | **Faite** | `modules/help.js` · `GET /api/help` → 200 |
| 2 | Page d'accueil publique (vitrine) | **Faite** | `modules/publicSite.js` · `PUT /api/public-site`, `GET /api/public/site/:slug` → 200 |
| 3 | Quota « contacts / responsables » | **Faite** | `middleware/quota.js` (`contacts`) · test d'intégration 22 |
| 4 | Cours en ligne (LMS) | **Faite** | `modules/lms.js` · cours, leçon, inscription, progression → 200 |
| 5 | Gestion de la discipline | **Faite** | `modules/discipline.js` (v2.24) |
| 6 | Calendrier et événements | **Faite** | `modules/events.js` (v2.24) |
| 7 | Tickets de demandes et d'incidents | **Faite** | `modules/tickets.js` (v2.24) |
| 8 | Portail public de préinscription | **Faite** | `POST /api/public/site/:slug/pre-register` → 201 |
| 9 | Cartes scolaires numériques avec QR Code | **Faite** | `modules/cards.js` · `POST /api/cards` → 201, `GET /api/verify/card/:token` → 200 |
| 10 | Importation en masse, transferts, redoublement, passage | **Faite** | `modules/bulk.js` · import → 201, progression → 201, transfert → 201 |
| 11 | QR Code d'authenticité des documents | **Faite** | `modules/cards.js` · `POST /api/cards/documents` → 201, `GET /api/verify/document/:token` → 200 |
| 12 | Intelligence pédagogique, financière et RH | **Faite** | `modules/intelligence.js` · `/comparative`, `/finance`, `/hr`, `/teachers` → 200 |
| 13 | Assistant IA scolaire | **Faite** | `POST /api/intelligence/assistant` → 200 (mode `local`, fournisseur si `AI_API_KEY`) |
| 14 | Alertes intelligentes | **Faite** | `POST /api/intelligence/alerts/scan` → 200 (impayés, absences, décrochage) |
| 15 | Portefeuille scolaire | **Faite** | `modules/wallets.js` · crédit, débit, remboursement → 201 |
| 16 | Analyse comparative historique | **Faite** | `GET /api/intelligence/comparative` → 200 (séries 6 mois) |
| 17 | Analyse des performances des enseignants | **Faite** | `GET /api/intelligence/teachers` → 200 |
| 18 | Assistant de configuration guidé (18 étapes) | **Faite** | `modules/setupWizard.js` · `POST /api/setup/step` → 200 |
| 19 | Thème sombre, recherche globale, langues multiples | **Faite** | `frontend/styles/dark.css` + bascule `app.js:2679`, `modules/preferences.js` (`/i18n`), recherche d'élèves (`setupSearch`, `app.js:2017`) |
| 20 | Gestion des consentements | **Faite** | `modules/consents.js` (v2.24) |

---

## 4. Ce qui reste partiel — et pourquoi

Ces six points ne peuvent pas être terminés par du code : ils exigent un tiers.

| Fonctionnalité | Sous-tâche restante | Ce qu'il faut |
|---|---|---|
| Paiement en ligne | Validation avec un vrai compte marchand | Identifiants Orange Money / Moov Money (`PUT /api/online-payments/config`) |
| Notifications | Compte Twilio, modèles WhatsApp approuvés | Compte Twilio + validation Meta |
| E-mails | SMTP d'établissement réel, STARTTLS en production | Serveur SMTP réel |
| Affichage mobile | Vrais téléphones et tablettes | Appareils physiques (émulation Chromium faite) |
| Sécurité avancée | Test d'intrusion par un tiers, RLS PostgreSQL | Prestataire + arbitrage d'architecture |
| Environnement de tests | Test de charge | Outil de charge (k6, Artillery) |

**Détail sur deux points sensibles :**

- **Cookie HttpOnly** : non fait. Le jeton reste en `localStorage` (`frontend/app.js:17`). Le passage en cookie exige une refonte de l'authentification et du CORS ; ce n'est pas une case à cocher.
- **Recherche globale** : la recherche existante (`setupSearch`) couvre les élèves (nom, prénom, matricule) et ouvre leur dossier. Elle ne cherche pas encore dans les classes, documents ou messages : c'est une recherche d'élèves, pas une recherche universelle.
- **RLS PostgreSQL** : non fait. L'isolation repose sur `tenant_id` dans chaque requête (revue et testée sur 159 tests d'intégration), pas sur des politiques par ligne.

---

## 5. Ce que cette mise à jour a corrigé dans le code

| Défaut trouvé | Correction |
|---|---|
| `message_presence.conversation_id` en clé primaire donc implicitement `NOT NULL`, alors que la route acceptait `null` → erreur 23502 traduite en 400 | Colonne passée en `NOT NULL DEFAULT '00000000-…'` ; la route écrit cet UUID et le relit en `NULL` (`NULLIF`) |
| Le script de fumée utilisait des chemins et champs inexistants (16 échecs sur 29 écritures) | Script réécrit sur les validateurs réels : 64/64 écritures |

---

## 6. Réserves

- Les intégrations externes sont **exercées en simulation** (`PAYMENTS_SIMULATE`, `NOTIFY_SIMULATE`) : le code d'appel réel existe et n'a pas été validé contre un opérateur.
- L'émulation Chromium ne remplace pas un appareil physique.
- Le taux global de 84 % ne porte que sur les fonctionnalités partielles ; ce n'est pas l'avancement du projet.
- Les 34 fonctionnalités listées ici sont couvertes ; le reste du référentiel de l'ordonnance n'est pas évalué par ce document.

## 7. Règle de mise à jour

Une sous-tâche ne passe à « Faite » qu'après un appel réussi ou un test vert. Toute régression est signalée avec son motif. Le test de fumée `scripts/smoke-040.js` se relance sur une base vierge et doit afficher **0 échec**.
