# Suivi des fonctionnalités partielles et non faites — SCHOOL MANAGER PRO

**Date de création :** 06/12/2026 — **Version du dépôt :** 2.22.0 — **Référentiel :** Ordonnance générale v1.1 + Avenant n°1  
**Sources :** README, ROADMAP_SUIVI, ETAT_ACTUEL, AUDIT_SUIVI du dépôt (lecture documentaire).

**Statut de ce fichier :** suivi de référence des fonctionnalités partielles et non faites. Décision du commanditaire (06/12/2026) : ce fichier est joint à chaque livraison, avec les fonctionnalités effectuées mises à jour.

## Méthode de calcul du taux de réalisation

- Chaque fonctionnalité est découpée en sous-tâches vérifiables tirées de la documentation et de l'ordonnance.
- **Taux = sous-tâches faites ÷ sous-tâches totales.** C'est un comptage, pas une estimation d'effort ou de temps : une sous-tâche difficile pèse autant qu'une sous-tâche simple.
- « Faite » signifie déclarée réalisée dans la documentation du dépôt. Le code n'a pas été lu et les tests n'ont pas été exécutés par l'auteur de ce document (Art. 71).
- Les fonctionnalités « non documentées » sont à 0 % par défaut : elles peuvent exister en partie dans le code, à vérifier.
- Le découpage en sous-tâches est modifiable ; un autre découpage donnerait d'autres taux.

## 1. Tableau récapitulatif — fonctionnalités partielles

| # | Fonctionnalité | Faites / Total | Taux | Progression |
|---|---|---|---|---|
| 1 | Paiement en ligne Orange Money / Moov Money | 1 / 5 | **20 %** | ██░░░░░░░░ |
| 2 | Notifications SMS / WhatsApp / e-mail | 5 / 8 | **63 %** | ██████░░░░ |
| 3 | E-mails (SMTP) | 3 / 6 | **50 %** | █████░░░░░ |
| 4 | Permissions et profils | 2 / 8 | **25 %** | ██░░░░░░░░ |
| 5 | Messagerie interne | 2 / 8 | **25 %** | ██░░░░░░░░ |
| 6 | RH, bibliothèque, cantine, transport, stocks, documents | 6 / 13 | **46 %** | ████░░░░░░ |
| 7 | Affichage mobile et tablette | 4 / 7 | **57 %** | █████░░░░░ |
| 8 | PWA et fonctionnement hors connexion | 4 / 8 | **50 %** | █████░░░░░ |
| 9 | Sauvegarde et restauration | 4 / 8 | **50 %** | █████░░░░░ |
| 10 | Sécurité avancée | 1 / 8 | **13 %** | █░░░░░░░░░ |
| 11 | Environnement de tests | 3 / 6 | **50 %** | █████░░░░░ |
| 12 | Délibération et conseil de classe | 2 / 7 | **29 %** | ██░░░░░░░░ |
| 13 | Emploi du temps intelligent | 4 / 8 | **50 %** | █████░░░░░ |
| 14 | Multi-établissements (groupes scolaires) | 1 / 6 | **17 %** | █░░░░░░░░░ |
| | **Total des fonctionnalités partielles** | **42 / 106** | **40 %** | ████░░░░░░ |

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

### 4. Permissions et profils — 25 % (2 / 8)

| Sous-tâche | Statut |
|---|---|
| Matrice par module et par rôle | Faite |
| Rôle parent à accès fixe | Faite |
| 19 profils de l'ordonnance | À faire |
| Profils personnalisés | À faire |
| Droits par action (valider, exporter, annuler…) | À faire |
| Droits par classe, niveau ou période | À faire |
| Validation hiérarchique | À faire |
| Retrait de l'accès lecture historique du rôle « user » | À faire |

### 5. Messagerie interne — 25 % (2 / 8)

| Sous-tâche | Statut |
|---|---|
| Fil de messages et conversations | Faite |
| Recette navigateur 9/9 | Faite |
| Coches envoyé / délivré / lu | À faire |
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

### 10. Sécurité avancée — 13 % (1 / 8)

| Sous-tâche | Statut |
|---|---|
| Audit de sécurité interne | Faite |
| Cookie HttpOnly à la place de localStorage | À faire |
| Journal de consultation des dossiers de mineurs | À faire |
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

## 4. Réserves et incohérences à lever

- Les statuts viennent de la documentation ; aucune exécution de tests ni lecture du code par l'auteur de ce document.
- Incohérence entre AUDIT_SUIVI (banc de simulation pour Express et pg) et ETAT_ACTUEL (122 tests d'intégration sur PostgreSQL de test) : à clarifier.
- ROADMAP_SUIVI n'est pas alignée sur les 19 phases ; aucun pourcentage par phase n'est donné ici.
- Le taux global ci-dessus ne concerne que les fonctionnalités partielles ; il n'est pas l'avancement du projet.
- Procédure en conflit : l'Avenant n°1 demande des pourcentages calculés sur des tâches vérifiables, l'ancienne PROCEDURE_AGENT interdisait les pourcentages inventés. Ce comptage de sous-tâches vise à rester vérifiable ; ZIP à chaque réponse et format du compte rendu : arbitrage en attente.

## 5. Règle de mise à jour

Ce fichier est joint à chaque livraison, avec les fonctionnalités effectuées mises à jour. Une sous-tâche ne passe à « Faite » qu'après vérification réelle (code lu ou test exécuté, avec résultat). Toute baisse de taux (régression) est signalée avec son motif. Une fonctionnalité entièrement faite quitte ce tableau et est reportée dans `ROADMAP_SUIVI.md` (section « Fait »).
