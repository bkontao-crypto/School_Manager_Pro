# Suivi des fonctionnalités partielles et non faites — SCHOOL MANAGER PRO

**Dernière mise à jour :** 2026-12-06 (audit du code) — **Version du dépôt :** 2.22.0 — **Référentiel :** Ordonnance générale v1.1 + Avenant n°1  
**Branche de travail :** `lot-a-contrat-licence` (lots A, B et C, code développé et non testé) — **Sources :** lecture directe du code (voir `docs/AUDIT_CODE_2026-12-06.md`) et documentation du dépôt.

**Statut de ce fichier :** suivi de référence des fonctionnalités partielles et non faites. Décisions du commanditaire (06/12/2026) : ce fichier est joint à chaque livraison, avec les fonctionnalités effectuées mises à jour ; à chaque réponse, un lot est mis en place effectivement ; le pourcentage estimé de la tâche effectuée est indiqué en première position de chaque réponse.

## Méthode de calcul du taux de réalisation

- Chaque fonctionnalité est découpée en sous-tâches vérifiables tirées de la documentation, de l'ordonnance et du code.
- **Taux = sous-tâches « Faites » ÷ sous-tâches totales.** C'est un comptage, pas une estimation d'effort ou de temps.
- Statuts d'une sous-tâche : **Faite** (vérifiée : test exécuté avec résultat, ou code lu et fonctionnement confirmé par lecture), **Développée** (code écrit et poussé, non testé : ne compte pas dans le taux), **À faire**.
- Le code livré par l'agent n'est « Développé » qu'après relecture ; il ne devient « Faite » qu'après exécution des tests sur la machine du commanditaire, résultats communiqués.
- Une sous-tâche « Faite (code lu) » signifie que le code existe et correspond à l'exigence ; elle n'a pas été exécutée par l'agent.
- Le pourcentage placé en tête de chaque réponse est une estimation de l'achèvement de la tâche demandée, distincte du taux vérifié ci-dessous.

## 0. État d'actualisation du 06/12/2026

| Lot / intervention | Contenu | Statut | Fiche |
|---|---|---|---|
| A | Contrat et licence : modules limités au contrat, licence expirée en consultation seule, statuts essai et résilié, migration 036 | Développé, non testé | `docs/LOT_A_CONTRAT_LICENCE.md` |
| B | Droits par action : annulation de paiement avec motif, réglage par l'administrateur, migration 037 | Développé, non testé | `docs/LOT_B_DROITS_PAR_ACTION.md` |
| C | Sécurité : cookie de session HttpOnly avec CSRF, déconnexion, journal de consultation des dossiers d'élèves | Développé côté serveur, non testé ; interface non migrée | `docs/LOT_C_SECURITE.md` |
| Audit du code | Lecture d'environ 60 % du code backend ; 7 constats majeurs, 12 moyens ; 2 défauts de mes lots corrigés | Terminé pour le périmètre lu | `docs/AUDIT_CODE_2026-12-06.md` |

Mouvements de taux depuis la livraison précédente (tous issus de la lecture du code) :

- **Passent à « Faite (code lu) » :** validation hiérarchique des corrections de notes (fonctionnalité 4), accusés de réception et de lecture des messages côté serveur et cloisonnement des conversations (fonctionnalité 5).
- **Sous-tâches ajoutées (À faire) :** modification et suppression de 12 modules (nouvelle fonctionnalité 16), comptabilité scolaire de l'Art. 23 (nouvelle fonctionnalité 17), sessions révocables et journal des connexions (10), sauvegarde des documents (9), alerte de retard et fiabilité de l'alerte d'absence (2), modification d'un créneau (13), annulation de facture avec motif (4).
- **Total :** 50 / 157, soit 32 % (34 % auparavant). La baisse vient du détail supplémentaire, pas d'une régression.
- **Sous-tâches développées en attente de test :** 11 (7 lot A, 2 lot B, 2 lot C).
- **Aucune sous-tâche n'est passée à « Faite » par exécution de tests** : l'agent ne peut pas les lancer.

## 1. Tableau récapitulatif — fonctionnalités partielles

| # | Fonctionnalité | Faites / Total | Taux | Développées (non testées) | Progression |
|---|---|---|---|---|---|
| 1 | Paiement en ligne Orange Money / Moov Money | 1 / 5 | **20 %** | 0 | ██░░░░░░░░ |
| 2 | Notifications SMS / WhatsApp / e-mail | 5 / 10 | **50 %** | 0 | █████░░░░░ |
| 3 | E-mails (SMTP) | 3 / 6 | **50 %** | 0 | █████░░░░░ |
| 4 | Permissions et profils | 3 / 12 | **25 %** | **2** | ██░░░░░░░░ |
| 5 | Messagerie interne | 4 / 9 | **44 %** | 0 | ████░░░░░░ |
| 6 | RH, bibliothèque, cantine, transport, stocks, documents | 6 / 13 | **46 %** | 0 | ████░░░░░░ |
| 7 | Affichage mobile et tablette | 4 / 7 | **57 %** | 0 | █████░░░░░ |
| 8 | PWA et fonctionnement hors connexion | 4 / 8 | **50 %** | 0 | █████░░░░░ |
| 9 | Sauvegarde et restauration | 4 / 9 | **44 %** | 0 | ████░░░░░░ |
| 10 | Sécurité avancée | 1 / 12 | **8 %** | **2** | █░░░░░░░░░ |
| 11 | Environnement de tests | 3 / 6 | **50 %** | 0 | █████░░░░░ |
| 12 | Délibération et conseil de classe | 2 / 7 | **29 %** | 0 | ██░░░░░░░░ |
| 13 | Emploi du temps intelligent | 4 / 9 | **44 %** | 0 | ████░░░░░░ |
| 14 | Multi-établissements (groupes scolaires) | 1 / 6 | **17 %** | 0 | █░░░░░░░░░ |
| 15 | Contrat et licence (Lot A) | 0 / 12 | **0 %** | **7** | ░░░░░░░░░░ |
| 16 | **Données de base : modification et règles (nouveau)** | 0 / 14 | **0 %** | 0 | ░░░░░░░░░░ |
| 17 | **Comptabilité scolaire, Art. 23 (nouveau)** | 5 / 12 | **42 %** | 0 | ████░░░░░░ |
| | **Total des fonctionnalités partielles** | **50 / 157** | **32 %** | **11** | ███░░░░░░░ |

## 2. Tableau récapitulatif — fonctionnalités pas faites

Statuts mis à jour par le code : « Absente du code » = aucune table, aucune route, aucun module trouvés (liste complète des migrations et des modules vérifiée).

| # | Fonctionnalité | Référence | Statut | Taux |
|---|---|---|---|---|
| 1 | Aide et Support | Affichée « À venir » dans `index.html`, sans module | Absente du code | **0 %** |
| 2 | Page d'accueil publique (vitrine) | Proposée | Absente du code | **0 %** |
| 3 | Quota « contacts / responsables » | Non défini dans le modèle de contrat | Absente du code | **0 %** |
| 4 | Cours en ligne (LMS) | Art. 27 | Absente du code (aucune table de cours, devoirs ni quiz) | **0 %** |
| 5 | Gestion de la discipline | Art. 22 | Absente du code | **0 %** |
| 6 | Calendrier et événements | Art. 31 | Absente du code | **0 %** |
| 7 | Tickets de demandes et d'incidents | Art. 34 | Absente du code | **0 %** |
| 8 | Portail public de préinscription | Art. 32 | Absente du code (aucune route publique) | **0 %** |
| 9 | Cartes scolaires numériques avec QR Code | Art. 13 et 41 | Absente du code | **0 %** |
| 10 | Importation en masse, historique de transfert, redoublement, passage | Art. 13 | Absente du code (seuls des statuts d'élève existent) | **0 %** |
| 11 | QR Code d'authenticité des documents | Art. 21 | Absente du code | **0 %** |
| 12 | Intelligence pédagogique, financière et RH | Art. 36 à 39 | Absente du code | **0 %** |
| 13 | Assistant IA scolaire | Art. 40 | Absente du code | **0 %** |
| 14 | Alertes intelligentes | Art. 42 | Absente du code | **0 %** |
| 15 | Portefeuille scolaire | Art. 43 | Absente du code | **0 %** |
| 16 | Analyse comparative historique | Art. 45 | Absente du code | **0 %** |
| 17 | Analyse des performances des enseignants | Art. 16 | Absente du code | **0 %** |
| 18 | Assistant de configuration guidé (18 étapes) | Art. 58 | Absente du code | **0 %** |
| 19 | Thème sombre et langues multiples (la recherche globale existe, pour les élèves seulement) | Art. 47 et 49 | Absente du code (aucun interrupteur de thème ni infrastructure de traduction dans `index.html`) ; `app.js` non lu | **0 %** |
| 20 | Gestion des consentements | Art. 60 | Absente du code | **0 %** |

## 3. Détail par fonctionnalité partielle

### 1. Paiement en ligne Orange Money / Moov Money — 20 % (1 / 5)

| Sous-tâche | Statut |
|---|---|
| Interface présente (désactivée, « indisponible » : `settings.js` renvoie 503) | Faite (code lu) |
| Contrat marchand | À faire |
| Intégration API réelle | À faire |
| Notification serveur de paiement | À faire |
| Tests avec fournisseur réel | À faire |

### 2. Notifications SMS / WhatsApp / e-mail — 50 % (5 / 10)

| Sous-tâche | Statut |
|---|---|
| Envoi groupé (jusqu'à 300 destinataires) | Faite (code lu) |
| Alerte d'absence avec unicité par élève et par jour | Faite (code lu) |
| Préférences des parents par canal | Faite (code lu) |
| Plafond journalier par établissement | Faite (code lu) |
| Test avec faux fournisseur (déclaré par le dépôt) | Faite |
| Alerte aussi pour les retards | À faire |
| Nouvelle tentative de l'alerte d'absence si aucun canal n'était disponible | À faire |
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

### 4. Permissions et profils — 25 % (3 / 12), 2 développées non testées

Détail du lot B : `docs/LOT_B_DROITS_PAR_ACTION.md`.

| Sous-tâche | Statut |
|---|---|
| Matrice par module et par rôle (8 rôles ; code lu) | Faite (code lu) |
| Rôle parent à accès fixe (code lu) | Faite (code lu) |
| Validation hiérarchique des corrections de notes : demande, décision par un autre administrateur, motif (`grades.js`) | Faite (code lu) |
| Registre de droits par action et API de réglage par l'administrateur | Développée |
| Annulation d'un paiement avec motif obligatoire et droit dédié | Développée |
| Annulation d'une facture familiale avec motif et droit dédié (aujourd'hui : simple droit d'écriture) | À faire |
| Validation hiérarchique étendue (paiements, factures) | À faire |
| Autres actions sensibles branchées (exporter, supprimer, approuver) | À faire |
| 19 profils de l'ordonnance | À faire |
| Profils personnalisés | À faire |
| Droits par classe, niveau ou période | À faire |
| Rôle `staff` attribuable et retrait de l'accès lecture historique du rôle « user » | À faire |

Les droits limités au contrat (Art. 9) sont suivis dans la fonctionnalité 15.

### 5. Messagerie interne — 44 % (4 / 9)

| Sous-tâche | Statut |
|---|---|
| Fil de messages et conversations | Faite (code lu) |
| Recette navigateur 9/9 (déclarée par le dépôt) | Faite |
| Accusés de réception et de lecture par message, serveur (`message_receipts`) ; l'affichage des coches n'a pas été lu | Faite (code lu) |
| Participants, gestionnaires et cloisonnement des conversations | Faite (code lu) |
| Présence en ligne et « en train d'écrire » | À faire |
| Notes vocales | À faire |
| Pièces jointes contrôlées | À faire |
| Temps réel par WebSocket (aucune dépendance) | À faire |
| Signalement et modération | À faire |

### 6. RH, bibliothèque, cantine, transport, stocks, documents — 46 % (6 / 13)

| Sous-tâche | Statut |
|---|---|
| RH : liste et création connectées (identité, poste, statut) | Faite (code lu) |
| Bibliothèque : liste et création de livres | Faite (code lu) |
| Cantine : liste et création de menus | Faite (code lu) |
| Transport : liste et création de lignes | Faite (code lu) |
| Stocks : liste et création d'articles | Faite (code lu) |
| Documents : métadonnées, téléversement et téléchargement sécurisés | Faite (code lu) |
| Paie | À faire |
| Congés et recrutement | À faire |
| Achats et inventaires | À faire |
| Versions de documents et rattachement élève, parent, employé | À faire |
| Fiches d'équipement durable | À faire |
| Flotte détaillée (carburant, assurance, maintenance) | À faire |
| Menus : allergènes, commandes, paiements | À faire |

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
| Manifeste | Faite (code lu) |
| Service worker : coquille mise en cache | Faite (code lu) |
| Démarrage hors ligne | Faite |
| API jamais mise en cache | Faite (code lu) |
| Saisie hors ligne (présences) | À faire |
| Synchronisation au retour de connexion | À faire |
| Gestion des conflits | À faire |
| Notifications push | À faire |

### 9. Sauvegarde et restauration — 44 % (4 / 9)

| Sous-tâche | Statut |
|---|---|
| Commande de sauvegarde de la base (`pg_dump` compressé, rotation) | Faite (code lu) |
| Commande de restauration | Faite |
| Guides | Faite |
| Vérification sous Linux | Faite |
| Sauvegarde et restauration des fichiers de documents (`storage/documents`) | À faire |
| Test de restauration sous Windows | À faire |
| Planification quotidienne | À faire |
| Copies hors machine | À faire |
| Historique et contrôle d'intégrité | À faire |

### 10. Sécurité avancée — 8 % (1 / 12), 2 développées non testées

Détail du lot C : `docs/LOT_C_SECURITE.md`.

| Sous-tâche | Statut |
|---|---|
| Audit de sécurité interne (déclaré par le dépôt) | Faite |
| Cookie de session HttpOnly côté serveur : émission, lecture, CSRF, déconnexion, `Secure` en production | Développée |
| Journal de consultation des dossiers d'élèves (mineurs) | Développée |
| Interface passée au cookie seul (suppression du jeton dans `localStorage`) | À faire |
| Sessions révocables : invalidation à la déconnexion et au changement ou à la réinitialisation du mot de passe | À faire |
| Journal des échecs de connexion et des déconnexions, avec adresse IP et résultat | À faire |
| Journal de consultation des autres dossiers sensibles (RH, discipline, médical) | À faire |
| Test d'intrusion par un tiers | À faire |
| Analyse des dépendances (npm audit) | À faire |
| Limitation de débit partagée multi-instances et correcte derrière un proxy | À faire |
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
| Appréciation de l'enseignant sur le bulletin | Faite (code lu) |
| Décision du conseil sur le bulletin (liste de 6 décisions) | Faite (code lu) |
| Délibérations | À faire |
| Rattrapages | À faire |
| Admissibilité et décision de passage | À faire |
| Comptes rendus de réunion | À faire |
| Suivi des actions | À faire |

### 13. Emploi du temps intelligent — 44 % (4 / 9)

| Sous-tâche | Statut |
|---|---|
| Grille hebdomadaire par classe | Faite (code lu) |
| Refus des chevauchements de classe, d'enseignant et de salle | Faite (code lu) |
| Suppression d'un créneau | Faite (code lu) |
| Vue par enseignant | Faite |
| Modification d'un créneau (aujourd'hui : supprimer puis recréer) | À faire |
| Générateur automatique | À faire |
| Disponibilités des enseignants et volumes horaires | À faire |
| Matières structurées (table, coefficients par classe) | À faire |
| Publication et notifications | À faire |

### 14. Multi-établissements (groupes scolaires) — 17 % (1 / 6)

| Sous-tâche | Statut |
|---|---|
| Établissements isolés gérés par le Superadmin | Faite (code lu) |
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

### 16. Données de base : modification et règles — 0 % (0 / 14) — nouveau, issu de l'audit (M1, M5)

La fabrique `makeResource` ne fournit que liste, création et export : aucune route de modification ni de suppression pour ces modules.

| Sous-tâche | Statut |
|---|---|
| Modifier et supprimer logiquement une classe | À faire |
| Modifier et supprimer logiquement un enseignant | À faire |
| Modifier et supprimer logiquement un membre du personnel | À faire |
| Modifier la quantité et la fiche d'un article de stock | À faire |
| Modifier et retirer un livre | À faire |
| Modifier et annuler un menu de cantine | À faire |
| Modifier et retirer une ligne de transport | À faire |
| Corriger une présence (avec trace) | À faire |
| Passer un paiement « en attente » à « payé » | À faire |
| Modifier les métadonnées d'un document | À faire |
| Effectif maximal des classes appliqué à l'inscription et au changement de classe | À faire |
| Affectation enseignants, classes et matières avec historique | À faire |
| Mouvements de stock (entrées, sorties, inventaire) | À faire |
| Prêts, retours et retards de livres | À faire |

### 17. Comptabilité scolaire, Art. 23 — 42 % (5 / 12) — nouveau, issu de l'audit (Mo12)

| Sous-tâche | Statut |
|---|---|
| Grille de frais par établissement | Faite (code lu) |
| Factures par élève numérotées, montants calculés côté serveur, en centimes | Faite (code lu) |
| Affectation des paiements aux factures sans sur-affectation (verrous de ligne) | Faite (code lu) |
| Reçus numérotés par établissement, PDF | Faite (code lu) |
| Rappels d'impayés manuels et automatiques | Faite (code lu) |
| Réductions, bourses et exonérations | À faire |
| Mensualités, tranches et échéances | À faire |
| TVA, remises et avoirs sur les factures familiales | À faire |
| Remboursements | À faire |
| Dépenses, budgets et rapports financiers complets | À faire |
| Journal de caisse, multi-caisses et comptes bancaires | À faire |
| Rapprochement et gestion des dettes | À faire |

## 4. Réserves et incohérences à lever

- Les statuts viennent du code lu (environ 60 % du backend) et de la documentation ; **le frontend applicatif (`app.js`, 227 Ko) et les tests d'intégration (`api.test.js`, 188 Ko) n'ont pas été lus**. Aucun test n'a été exécuté par l'auteur de ce document.
- Incohérence entre AUDIT_SUIVI (banc de simulation pour Express et pg) et ETAT_ACTUEL (122 tests d'intégration sur PostgreSQL de test) : à clarifier.
- ROADMAP_SUIVI n'est pas alignée sur les 19 phases ; aucun pourcentage par phase n'est donné ici. Certaines lignes de cette feuille de route (TVA, remises, avoirs) décrivent la facturation de la plateforme, pas les factures familiales.
- Le taux global ci-dessus ne concerne que les fonctionnalités partielles ; il n'est pas l'avancement du projet.
- Procédure en conflit : ZIP à chaque réponse et format du compte rendu (Avenant n°1 contre ancienne procédure) : arbitrage en attente.
- Lots A, B et C : des tests d'intégration existants peuvent échouer (licence expirée jadis refusée en 403 ; colonnes de la migration 037 dans la liste des paiements). À identifier à la première exécution.
- Les migrations 036 et 037 sont à appliquer ensemble, sur une copie de la base, avant tout essai.
- Le lot C ne supprime pas encore le jeton de `localStorage` : l'interface n'est pas migrée.
- Ne pas fusionner la branche dans `main` avant vérification : Render suit `main`.
- `docs/SUIVI_EXECUTION_SCHOOL_MANAGER_PRO.xlsx` : obsolète, suppression à confirmer par le commanditaire.

## 5. Règle de mise à jour

Ce fichier est joint à chaque livraison, avec les fonctionnalités effectuées mises à jour. Une sous-tâche ne passe à « Faite » qu'après vérification réelle (test exécuté avec résultat, ou code lu et fonctionnement confirmé). Toute baisse de taux (régression ou ajout de sous-tâches) est signalée avec son motif. Une fonctionnalité entièrement faite quitte ce tableau et est reportée dans `ROADMAP_SUIVI.md` (section « Fait »).
