# Suivi des fonctionnalités partielles et non faites — SCHOOL MANAGER PRO

**Dernière mise à jour :** 2026-12-06 (Lot C) — **Version du dépôt :** 2.22.0 — **Référentiel :** Ordonnance générale v1.1 + Avenant n°1  
**Branche de travail :** `lot-a-contrat-licence` (lots A, B et C, code développé et non testé) — **Sources :** documentation du dépôt et lecture du code des modules concernés.

**Statut de ce fichier :** suivi de référence des fonctionnalités partielles et non faites. Décisions du commanditaire (06/12/2026) : ce fichier est joint à chaque livraison, avec les fonctionnalités effectuées mises à jour ; à chaque réponse, un lot est mis en place effectivement ; le pourcentage estimé de la tâche effectuée est indiqué en première position de chaque réponse.

## Méthode de calcul du taux de réalisation

- Chaque fonctionnalité est découpée en sous-tâches vérifiables tirées de la documentation et de l'ordonnance.
- **Taux = sous-tâches « Faites » ÷ sous-tâches totales.** C'est un comptage, pas une estimation d'effort ou de temps.
- Statuts d'une sous-tâche : **Faite** (vérifiée : test exécuté avec résultat, ou fonctionnement constaté), **Développée** (code écrit et poussé, non testé : ne compte pas dans le taux), **À faire**.
- Le code livré par l'agent n'est « Développé » qu'après relecture ; il ne devient « Faite » qu'après exécution des tests sur la machine du commanditaire, résultats communiqués.
- Les fonctionnalités « non documentées » sont à 0 % par défaut : elles peuvent exister en partie dans le code, à vérifier.
- Le pourcentage placé en tête de chaque réponse est une estimation de l'achèvement de la tâche demandée (code, documentation), distincte du taux vérifié ci-dessous.

## 0. État d'actualisation du 06/12/2026

| Lot | Contenu | Statut | Fiche |
|---|---|---|---|
| A | Contrat et licence : modules limités au contrat, licence expirée en consultation seule, statuts essai et résilié, `GET /api/license`, migration 036 | Développé, non testé | `docs/LOT_A_CONTRAT_LICENCE.md` |
| B | Droits par action : registre d'actions sensibles, annulation de paiement avec motif, réglage par l'administrateur, migration 037 | Développé, non testé | `docs/LOT_B_DROITS_PAR_ACTION.md` |
| C | Sécurité : cookie de session HttpOnly avec protection CSRF, déconnexion, journal de consultation des dossiers d'élèves | Développé côté serveur, non testé ; interface non migrée | `docs/LOT_C_SECURITE.md` |

Mouvements de taux depuis la livraison précédente :

- **Fonctionnalité 10, Sécurité avancée :** passe de 8 à 10 sous-tâches (cookie serveur et interface séparés, journal élèves et autres dossiers séparés) ; 2 sous-tâches développées, 1 faite, taux vérifié 10 %.
- **Total :** 42 / 122, soit 34 % (35 % auparavant), parce que 2 sous-tâches ont été ajoutées sans qu'aucune ne soit encore vérifiée.
- **Sous-tâches développées en attente de test :** 11 (7 pour le lot A, 2 pour le lot B, 2 pour le lot C).
- **Aucune fonctionnalité n'est passée au statut « Faite » depuis la livraison précédente** : l'agent ne peut pas exécuter les tests.

## 1. Tableau récapitulatif — fonctionnalités partielles

| # | Fonctionnalité | Faites / Total | Taux | Développées (non testées) | Progression |
|---|---|---|---|---|---|
| 1 | Paiement en ligne Orange Money / Moov Money | 1 / 5 | **20 %** | 0 | ██░░░░░░░░ |
| 2 | Notifications SMS / WhatsApp / e-mail | 5 / 8 | **63 %** | 0 | ██████░░░░ |
| 3 | E-mails (SMTP) | 3 / 6 | **50 %** | 0 | █████░░░░░ |
| 4 | Permissions et profils | 2 / 10 | **20 %** | **2** | ██░░░░░░░░ |
| 5 | Messagerie interne | 2 / 8 | **25 %** | 0 | ██░░░░░░░░ |
| 6 | RH, bibliothèque, cantine, transport, stocks, documents | 6 / 13 | **46 %** | 0 | ████░░░░░░ |
| 7 | Affichage mobile et tablette | 4 / 7 | **57 %** | 0 | █████░░░░░ |
| 8 | PWA et fonctionnement hors connexion | 4 / 8 | **50 %** | 0 | █████░░░░░ |
| 9 | Sauvegarde et restauration | 4 / 8 | **50 %** | 0 | █████░░░░░ |
| 10 | Sécurité avancée | 1 / 10 | **10 %** | **2** | █░░░░░░░░░ |
| 11 | Environnement de tests | 3 / 6 | **50 %** | 0 | █████░░░░░ |
| 12 | Délibération et conseil de classe | 2 / 7 | **29 %** | 0 | ██░░░░░░░░ |
| 13 | Emploi du temps intelligent | 4 / 8 | **50 %** | 0 | █████░░░░░ |
| 14 | Multi-établissements (groupes scolaires) | 1 / 6 | **17 %** | 0 | █░░░░░░░░░ |
| 15 | Contrat et licence (Lot A) | 0 / 12 | **0 %** | **7** | ░░░░░░░░░░ |
| | **Total des fonctionnalités partielles** | **42 / 122** | **34 %** | **11** | ███░░░░░░░ |

## 2. Tableau récapitulatif — fonctionnalités pas faites

| # | Fonctionnalité | Référence | Statut | Taux |
|---|---|---|---|---|
| 1 | Aide et Support | Affichée « À venir », sans implémentation | Confirmée non faite | **0 %** |
| 2 | Page d'accueil publique (vitrine) | Proposée, non réalisée | Confirmée non faite | **0 %** |
| 3 | Quota « contacts / responsables » | Non défini dans le modèle de contrat | Confirmée non faite | **0 %** |
| 4 | Cours en ligne (LMS) | Art. 27 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 5 | Gestion de la discipline | Art. 22 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 6 | Calendrier et événements | Art. 31 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 7 | Tickets de demandes et d'incidents | Art. 34 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 8 | Portail public de préinscription | Art. 32 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 9 | Cartes scolaires numériques avec QR Code | Art. 13 et 41 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 10 | Importation en masse, transferts, redoublement, passage | Art. 13 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 11 | QR Code d'authenticité des documents | Art. 21 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 12 | Intelligence pédagogique, financière et RH | Art. 36 à 39 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 13 | Assistant IA scolaire | Art. 40 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 14 | Alertes intelligentes | Art. 42 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 15 | Portefeuille scolaire | Art. 43 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 16 | Analyse comparative historique | Art. 45 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 17 | Analyse des performances des enseignants | Art. 16 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 18 | Assistant de configuration guidé (18 étapes) | Art. 58 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 19 | Thème sombre, recherche globale, langues multiples | Art. 47 et 49 | Non documentée comme réalisée (à vérifier) | **0 %** |
| 20 | Gestion des consentements | Art. 60 | Non documentée comme réalisée (à vérifier) | **0 %** |

Note : le paiement en ligne réel figure dans le tableau des fonctionnalités partielles (ligne 1).

## 3. Détail par fonctionnalité partielle

### 1. Paiement en ligne Orange Money / Moov Money — 20 % (1 / 5)

| Sous-tâche | Statut |
|---|---|
| Interface présente (désactivée, « indisponible ») | Faite |
| Contrat marchand | À faire |
| Intégration API réelle | À faire |
| Notification serveur de paiement | À faire |
| Tests avec fournisseur réel | À faire |

### 2. Notifications SMS / WhatsApp / e-mail — 63 % (5 / 8)

| Sous-tâche | Statut |
|---|---|
| Envoi groupé | Faite |
| Alerte d'absence | Faite |
| Préférences des parents | Faite |
| Plafond journalier par établissement | Faite |
| Test avec faux fournisseur | Faite |
| Compte Twilio réel configuré | À faire |
| Modèles WhatsApp approuvés par Meta | À faire |
| Test avec fournisseur réel | À faire |

### 3. E-mails (SMTP) — 50 % (3 / 6)

| Sous-tâche | Statut |
|---|---|
| Envoi vérifié sur SMTP de test | Faite |
| Pièces jointes PDF | Faite |
| Rappels automatiques | Faite |
| STARTTLS / TLS implicite testés en réel | À faire |
| SMTP d'établissement réel testé | À faire |
| Relance de file ouverte aux établissements | À faire |

### 4. Permissions et profils — 20 % (2 / 10), 2 développées non testées

Détail du lot B : `docs/LOT_B_DROITS_PAR_ACTION.md`.

| Sous-tâche | Statut |
|---|---|
| Matrice par module et par rôle (relue dans le code le 06/12/2026) | Faite |
| Rôle parent à accès fixe (relu dans le code) | Faite |
| Registre de droits par action et API de réglage par l'administrateur | Développée |
| Annulation d'un paiement avec motif obligatoire et droit dédié | Développée |
| Autres actions sensibles branchées (valider, exporter, supprimer, approuver) | À faire |
| 19 profils de l'ordonnance | À faire |
| Profils personnalisés | À faire |
| Droits par classe, niveau ou période | À faire |
| Validation hiérarchique (demande puis approbation) | À faire |
| Retrait de l'accès lecture historique du rôle « user » | À faire |

Les droits limités au contrat (Art. 9) sont suivis dans la fonctionnalité 15.

### 5. Messagerie interne — 25 % (2 / 8)

| Sous-tâche | Statut |
|---|---|
| Fil de messages et conversations | Faite |
| Recette navigateur 9/9 | Faite |
| Coches envoyé / délivré / lu (migration 031 présente : à vérifier) | À faire |
| Présence en ligne et « en train d'écrire » | À faire |
| Notes vocales | À faire |
| Pièces jointes contrôlées | À faire |
| Temps réel par WebSocket | À faire |
| Signalement et modération | À faire |

### 6. RH, bibliothèque, cantine, transport, stocks, documents — 46 % (6 / 13)

| Sous-tâche | Statut |
|---|---|
| RH : écran et API connectés | Faite |
| Bibliothèque connectée | Faite |
| Cantine connectée | Faite |
| Transport connecté | Faite |
| Stocks connectés | Faite |
| Documents connectés | Faite |
| Paie | À faire |
| Congés et recrutement | À faire |
| Achats et inventaires | À faire |
| Versions de documents | À faire |
| Fiches d'équipement durable | À faire |
| Flotte détaillée (carburant, assurance, maintenance) | À faire |
| Menus et allergènes de cantine | À faire |

### 7. Affichage mobile et tablette — 57 % (4 / 7)

| Sous-tâche | Statut |
|---|---|
| Menu en panneau | Faite |
| Barres d'outils adaptées | Faite |
| Contrôle automatique 390 px sur 10 écrans | Faite |
| Tablettes émulées 768 et 1024 px | Faite |
| Vrais téléphones (Android, Safari iOS) | À faire |
| Vraies tablettes | À faire |
| Bandeau d'accueil repensé sur mobile | À faire |

### 8. PWA et fonctionnement hors connexion — 50 % (4 / 8)

| Sous-tâche | Statut |
|---|---|
| Manifeste | Faite |
| Service worker | Faite |
| Démarrage hors ligne vérifié | Faite |
| API jamais mise en cache | Faite |
| Saisie hors ligne (présences) | À faire |
| Synchronisation au retour de connexion | À faire |
| Gestion des conflits | À faire |
| Notifications push | À faire |

### 9. Sauvegarde et restauration — 50 % (4 / 8)

| Sous-tâche | Statut |
|---|---|
| Commande de sauvegarde | Faite |
| Commande de restauration | Faite |
| Guides | Faite |
| Vérification sous Linux | Faite |
| Test de restauration sous Windows | À faire |
| Planification quotidienne | À faire |
| Copies hors machine | À faire |
| Historique et contrôle d'intégrité | À faire |

### 10. Sécurité avancée — 10 % (1 / 10), 2 développées non testées

Détail du lot C : `docs/LOT_C_SECURITE.md`.

| Sous-tâche | Statut |
|---|---|
| Audit de sécurité interne | Faite |
| Cookie de session HttpOnly côté serveur : émission, lecture, protection CSRF, déconnexion | Développée |
| Journal de consultation des dossiers d'élèves (mineurs) | Développée |
| Interface passée au cookie seul (suppression du jeton dans `localStorage`, en-tête `X-Requested-With`) | À faire |
| Journal de consultation des autres dossiers sensibles (RH, discipline, informations médicales) | À faire |
| Test d'intrusion par un tiers | À faire |
| Analyse des dépendances (npm audit) | À faire |
| Limitation de débit partagée multi-instances | À faire |
| Politiques PostgreSQL par ligne | À faire |
| Authentification renforcée du Superadmin | À faire |

### 11. Environnement de tests — 50 % (3 / 6)

| Sous-tâche | Statut |
|---|---|
| Tests unitaires | Faite |
| Tests d'intégration sur PostgreSQL | Faite |
| Recettes navigateur | Faite |
| Clarifier le banc de simulation (Express, pg) | À faire |
| Réexécution avec les vrais paquets | À faire |
| Test de charge | À faire |

### 12. Délibération et conseil de classe — 29 % (2 / 7)

| Sous-tâche | Statut |
|---|---|
| Appréciation de l'enseignant sur le bulletin | Faite |
| Décision du conseil sur le bulletin | Faite |
| Délibérations | À faire |
| Rattrapages | À faire |
| Admissibilité | À faire |
| Comptes rendus de réunion | À faire |
| Suivi des actions | À faire |

### 13. Emploi du temps intelligent — 50 % (4 / 8)

| Sous-tâche | Statut |
|---|---|
| Grille | Faite |
| Refus des chevauchements | Faite |
| Salles en conflit | Faite |
| Vue par enseignant | Faite |
| Générateur automatique | À faire |
| Disponibilités des enseignants | À faire |
| Contrôle des volumes horaires | À faire |
| Publication et notifications | À faire |

### 14. Multi-établissements (groupes scolaires) — 17 % (1 / 6)

| Sous-tâche | Statut |
|---|---|
| Établissements isolés gérés par le Superadmin | Faite |
| Administration centrale du groupe | À faire |
| Statistiques consolidées | À faire |
| Personnel partagé ou affecté | À faire |
| Élèves transférables | À faire |
| Stocks mutualisés | À faire |

### 15. Contrat et licence (Lot A) — 0 % vérifié (0 / 12), 7 développées non testées

Détail : `docs/LOT_A_CONTRAT_LICENCE.md`.

| Sous-tâche | Statut |
|---|---|
| Permissions limitées aux modules du contrat, y compris pour l'administrateur (Art. 9) | Développée |
| API superadmin : modules d'un pack et d'un établissement, catalogue | Développée |
| Modules d'un pack copiés sur l'établissement à l'attribution (Art. 7, migration 036) | Développée |
| Licence expirée : accès en consultation seule | Développée |
| Statuts essai et résilié (résilié final) | Développée |
| État de la licence pour l'interface (`GET /api/license`) | Développée |
| Tests unitaires du lot (`tests/unit/license-contract.test.js`) | Développée |
| Statut « en préparation » bloquant | À faire |
| Interface : bannière « consultation seule » et masquage des modules hors contrat | À faire |
| Interface superadmin : choix des modules, résiliation, statut de contrat | À faire |
| Demande de renouvellement par l'établissement | À faire |
| Tests d'intégration du lot et mise à jour des tests existants sur licence expirée | À faire |

## 4. Réserves et incohérences à lever

- Les statuts viennent de la documentation et de la lecture de quelques fichiers de code ; aucun test n'a été exécuté par l'auteur de ce document.
- Incohérence entre AUDIT_SUIVI (banc de simulation pour Express et pg) et ETAT_ACTUEL (122 tests d'intégration sur PostgreSQL de test) : à clarifier.
- ROADMAP_SUIVI n'est pas alignée sur les 19 phases ; aucun pourcentage par phase n'est donné ici.
- Le taux global ci-dessus ne concerne que les fonctionnalités partielles ; il n'est pas l'avancement du projet.
- Procédure en conflit : ZIP à chaque réponse et format du compte rendu (Avenant n°1 contre ancienne procédure) : arbitrage en attente.
- Lots A, B et C : des tests d'intégration existants (`api.test.js`, 188 Ko, non relu) peuvent échouer (licence expirée jadis refusée en 403 ; colonnes de la migration 037 dans la liste des paiements). À identifier à la première exécution.
- Les migrations 036 et 037 sont à appliquer ensemble, sur une copie de la base, avant tout essai.
- Le lot C ne supprime pas encore le jeton de `localStorage` : tant que l'interface n'est pas migrée (fichier `frontend/app.js` de 227 Ko non modifié), le risque d'exposition du jeton par un script injecté reste présent.
- Ne pas fusionner la branche dans `main` avant vérification : Render suit `main`.
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` : obsolète, suppression à confirmer par le commanditaire.

## 5. Règle de mise à jour

Ce fichier est joint à chaque livraison, avec les fonctionnalités effectuées mises à jour. Une sous-tâche ne passe à « Faite » qu'après vérification réelle (test exécuté avec résultat). Toute baisse de taux (régression ou ajout de sous-tâches) est signalée avec son motif. Une fonctionnalité entièrement faite quitte ce tableau et est reportée dans `ROADMAP_SUIVI.md` (section « Fait »).
