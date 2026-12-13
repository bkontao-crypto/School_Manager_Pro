# Cahier des charges — SCHOOL MANAGER PRO

**Référence centrale du projet.** Contenu : ordonnance générale v1.1 (avec Avenant n°1), transcrite sans modification des exigences à partir de `SCHOOL_MANAGER_PRO_Objectifs_Complets_v1.1.md` (source : `SCHOOL_MANAGER_PRO_Ordonnance_Generale.pdf`, 47 pages). La table des matières paginée n'est pas reprise. En cas de doute de mise en page ou d'extraction, le PDF source v1.1 fait foi. Toute modification de ce fichier est une demande de changement (Art. 70 ter).

Les 30 propositions validées antérieurement sont citées par la directive finale, mais leur contenu ne figure pas dans la source : il n'est pas reproduit ici.

## Règles métier permanentes complémentaires (déjà en vigueur dans le dépôt)
- Le site (logo, nom, slogan) ne se modifie que par le superadmin.
- Chaque établissement gère son propre compte, ses sous-comptes, son logo de documents, son affiche et ses textes, dans les limites de son contrat.
- Un administrateur local ne peut jamais activer un module que le contrat ne prévoit pas.
- Les données d'un établissement ne sont jamais visibles d'un autre.

## Principes de lecture et d'exécution
1. Les exigences fonctionnelles et règles métier sont à respecter dans leur ordre et leur sens.
2. La présence d'une interface ne prouve jamais que la fonctionnalité fonctionne.
3. Une fonctionnalité doit être développée, reliée à PostgreSQL, testée et validée selon les critères applicables.
4. Les données de chaque établissement doivent rester isolées.
5. Les données existantes doivent être protégées lors de toute évolution.
6. Aucun service payant ou déploiement Internet ne peut être activé sans autorisation expresse.
7. La première cible est une application locale fonctionnelle ; le passage au cloud est ultérieur et conditionné à validation.
8. Chaque intervention de l'agent doit être accompagnée du ZIP complet du projet et de la feuille de route actualisée, conformément à l'Avenant n°1 (arbitrage en cours avec `PROCEDURE_AGENT.md`, voir `ETAT_ACTUEL.md`).

---

# ORDONNANCE GÉNÉRALE DE CRÉATION ET DE DÉVELOPPEMENT

**SCHOOL MANAGER PRO — ERP scolaire universel – Plateforme intelligente de gestion des établissements, d'apprentissage, de communication et de pilotage**

| | |
|---|---|
| Nature du projet | Application Web moderne, évolutive et installable en PWA |
| Nom officiel | SCHOOL MANAGER PRO |
| Technologies imposées | PostgreSQL · Node.js · HTML5, CSS3, JavaScript · API sécurisée, modulaire et multi-tenant · PWA |
| Environnement initial | Serveur local sur PC Windows ; déploiement cloud ultérieur, après validation et autorisation |
| Destinataire | Agent IA chargé de la conception, de la réalisation, des tests, des audits et de la livraison |
| Statut | Cahier des charges maître et référence centrale de développement |
| Version | 1.1 — incluant l'Avenant n°1 |

## AVENANT n°1 — Exigences ajoutées à la présente ordonnance
1. Chaque réponse de l'agent IA doit être accompagnée du dossier complet du projet au format ZIP (Article 70 bis).
2. Chaque réponse doit aussi être accompagnée d'une feuille de route de suivi : tâches exécutées, tâches restantes et acquis confirmés, pour savoir à tout moment où en est précisément le projet (Article 70 bis).
3. Le code reste modifiable et ajustable à tout moment ; ce document lance les premières fondations du projet (Article 70 ter).

---

## PARTIE I — ORDRE GÉNÉRAL DE MISSION

### Article 1 — Objet de la mission
Il est ordonné la conception de SCHOOL MANAGER PRO, une plateforme numérique complète destinée à la gestion intégrale des établissements scolaires, de la maternelle à l'enseignement secondaire, technique et professionnel.

Le projet ne doit pas être une simple application de gestion des élèves ou de saisie des notes.

Il doit devenir un véritable système centralisé de gestion et de pilotage scolaire permettant de gérer toutes les activités d'un établissement, depuis l'inscription d'un élève jusqu'à son parcours scolaire, en passant par les finances, les ressources humaines, les cours, les examens, les parents, les enseignants, les équipements et la communication.

La plateforme devra être suffisamment évolutive pour accueillir :
- Les écoles maternelles.
- Les écoles primaires.
- Les collèges.
- Les lycées.
- Les établissements techniques.
- Les centres de formation professionnelle.
- Les établissements privés et publics.
- Les groupes scolaires disposant de plusieurs établissements.

Elle devra pouvoir être adaptée aux réalités administratives, pédagogiques, financières et réglementaires de différents pays africains.

### Article 2 — Vision du produit
L'objectif est de créer une plateforme supérieure à un logiciel scolaire traditionnel.

SCHOOL MANAGER PRO devra réunir dans une seule application :
1. Un ERP scolaire complet.
2. Un système de gestion académique.
3. Un système de gestion financière.
4. Un système de gestion des ressources humaines.
5. Un système de communication interne.
6. Un environnement d'apprentissage en ligne (LMS).
7. Un portail parents et élèves.
8. Un système de gestion des stocks et équipements.
9. Un système de statistiques et d'intelligence décisionnelle.
10. Un système de gestion commerciale des licences et abonnements.
11. Un système de gestion documentaire.
12. Un système de suivi et d'évaluation des performances.

Tous ces modules devront fonctionner ensemble, sans créer des bases de données indépendantes qui empêcheraient les informations de communiquer entre elles.

### Article 3 — Principe fondamental
La plateforme sera construite autour d'une architecture commune.

Un élève inscrit dans une classe doit automatiquement être identifiable dans :
- Les listes de présence.
- Les bulletins.
- Les examens.
- Les paiements.
- Les statistiques.
- Les communications avec les parents.
- Les cours en ligne.
- Les historiques scolaires.

Un enseignant affecté à une classe doit automatiquement être identifiable dans :
- Son emploi du temps.
- Ses matières.
- Les listes d'élèves.
- Les évaluations.
- Les statistiques de progression.
- Les résultats des examens.
- Son historique professionnel.

Une opération ne doit jamais nécessiter de ressaisir inutilement une information déjà présente dans le système.

---

## PARTIE II — ARCHITECTURE COMMERCIALE ET ADMINISTRATION CENTRALE

### Article 4 — Organisation générale des comptes
La plateforme fonctionnera selon une architecture multi-tenant.

Chaque établissement client disposera de son propre espace de travail, avec ses données, ses utilisateurs, ses paramètres, ses autorisations et ses historiques.

Trois niveaux principaux sont obligatoires :

- **Niveau 1 : Superadmin de la plateforme.** Il contrôle la plateforme commerciale et technique.
- **Niveau 2 : Administrateur local / compte client.** Il représente l'établissement ou le groupe scolaire sous contrat.
- **Niveau 3 : Utilisateurs du compte client.** Ils représentent les différents acteurs de l'établissement : directeur, enseignants, comptables, élèves, parents, surveillants, gestionnaires, etc.

### Article 5 — Superadmin
Le Superadmin possède un tableau de bord indépendant de celui des établissements clients.

Il doit pouvoir :
- Créer un compte client.
- Créer une licence.
- Générer un identifiant unique.
- Créer un accès initial pour l'administrateur local.
- Définir la durée du contrat.
- Définir les dates de début et de fin.
- Attribuer un pack d'abonnement.
- Personnaliser un pack existant.
- Ajouter ou retirer des modules.
- Activer ou désactiver des fonctionnalités.
- Définir les quotas d'utilisation.
- Définir le nombre maximal d'utilisateurs.
- Définir le nombre d'établissements autorisés.
- Définir le nombre de classes et d'élèves autorisés.
- Autoriser ou interdire les services SMS.
- Autoriser ou interdire les services e-mail.
- Autoriser ou interdire la messagerie.
- Autoriser ou interdire les cours en ligne.
- Autoriser ou interdire la gestion de stock.
- Consulter l'état des licences.
- Suspendre ou réactiver un compte.
- Renouveler un contrat.
- Consulter les statistiques d'utilisation.
- Consulter les incidents techniques.
- Gérer les demandes d'assistance.
- Consulter les journaux d'activité nécessaires au support.
- Gérer les annonces générales de la plateforme.

Le Superadmin ne doit pas être confondu avec l'administrateur local.

Il ne doit pas être nécessairement membre de l'établissement client.

Toute intervention de support sur les données d'un client devra être contrôlée, justifiée et journalisée.

### Article 6 — Gestion des licences et contrats
Chaque établissement devra disposer d'une licence unique.

Une licence contiendra notamment :
- Code de licence.
- Nom de l'établissement.
- Identifiant du compte client.
- Administrateur principal.
- Pack attribué.
- Modules autorisés.
- Fonctionnalités autorisées.
- Nombre maximal d'utilisateurs.
- Nombre maximal d'élèves.
- Nombre maximal d'établissements.
- Date de création.
- Date d'activation.
- Date d'expiration.
- Statut du contrat.
- Historique des modifications.

Statuts possibles :
- En préparation.
- En période d'essai.
- Actif.
- En attente de renouvellement.
- Expiré.
- Suspendu.
- Résilié.

Une expiration de licence ne devra jamais entraîner une suppression automatique des données scolaires.

Les données doivent rester conservées conformément aux règles de conservation applicables et aux obligations contractuelles.

L'établissement pourra disposer d'un accès limité pour consulter ses informations et effectuer les démarches de renouvellement selon les règles définies.

### Article 7 — Packs d'abonnement préétablis
Créer par défaut les packs suivants, entièrement personnalisables par le Superadmin.

| Pack | Destination | Fonctionnalités principales |
|---|---|---|
| Découverte | Petits établissements | Gestion scolaire fondamentale |
| Essentiel | Écoles primaires | Élèves, classes, présences, notes, finances |
| Professionnel | Collèges et lycées | Gestion académique complète |
| Premium | Grands établissements | Modules avancés et statistiques |
| Excellence | Groupes scolaires | Multiétablissements et pilotage centralisé |
| Sur mesure | Contrats spéciaux | Modules et quotas personnalisés |

Les packs ne doivent pas être des configurations rigides.

Le Superadmin doit pouvoir :
- Modifier leur nom.
- Modifier leur description.
- Définir leur tarif.
- Définir leur durée.
- Définir leur nombre d'utilisateurs.
- Définir les quotas.
- Ajouter ou retirer des modules.
- Créer de nouveaux packs.
- Dupliquer un pack.
- Archiver un pack.
- Attribuer des options supplémentaires.

Une modification d'un pack ne doit pas modifier rétroactivement les contrats existants sans décision explicite.

### Article 8 — Gestion des options commerciales
Prévoir une architecture permettant de commercialiser séparément :
- SMS.
- Notifications e-mail.
- Messagerie avancée.
- Cours en ligne.
- Visioconférence.
- Stock et logistique.
- Gestion multiétablissements.
- Analyses avancées.
- Stockage documentaire supplémentaire.
- Services d'intelligence artificielle.
- Génération avancée de documents.
- Portails supplémentaires.

Les services payants devront être techniquement présents mais désactivés lorsqu'ils ne sont pas autorisés.

Aucun appel payant externe ne devra être déclenché sans autorisation contractuelle et configuration valide.

Les consommations doivent être mesurées et traçables.

---

## PARTIE III — GESTION DES AUTORISATIONS ET DES UTILISATEURS

### Article 9 — Gestion des permissions à deux niveaux
Le système doit impérativement distinguer :

- **Première autorisation : Superadmin vers administrateur local.** Le Superadmin détermine les fonctionnalités auxquelles l'établissement a droit.
- **Deuxième autorisation : Administrateur local vers utilisateurs.** L'administrateur local attribue les droits de travail à chaque utilisateur, dans la limite des fonctionnalités autorisées par son contrat.

La règle fondamentale est :

> **Une autorisation utilisateur ne peut jamais dépasser les droits accordés à l'établissement par le Superadmin.**

### Article 10 — Gestion des profils
Prévoir des profils par défaut, modifiables :
- Directeur général.
- Directeur des études.
- Administrateur local.
- Secrétaire.
- Comptable.
- Caissier.
- Responsable des ressources humaines.
- Enseignant.
- Professeur principal.
- Surveillant général.
- Surveillant.
- Responsable des examens.
- Responsable de la discipline.
- Bibliothécaire.
- Responsable du stock.
- Gestionnaire logistique.
- Élève.
- Parent ou tuteur.
- Responsable informatique.

L'administrateur devra pouvoir créer des profils personnalisés.

### Article 11 — Permissions détaillées
Les autorisations doivent être configurables par :
- Module.
- Sous-module.
- Fonctionnalité.
- Action.
- Donnée.
- Classe.
- Niveau scolaire.
- Établissement.
- Période.
- Type de document.

Actions possibles :
- Consulter.
- Ajouter.
- Modifier.
- Supprimer logiquement.
- Archiver.
- Valider.
- Rejeter.
- Exporter.
- Imprimer.
- Télécharger.
- Partager.
- Envoyer.
- Approuver.
- Annuler.

Prévoir également les autorisations sensibles nécessitant une validation hiérarchique.

Exemple : un caissier peut enregistrer un paiement, mais seul le directeur ou le comptable autorisé peut annuler une opération validée.

Chaque action sensible doit être enregistrée dans un journal d'audit.

---

## PARTIE IV — MODULES FONCTIONNELS DE L'ÉTABLISSEMENT

### Article 12 — Tableau de bord général
Chaque profil doit posséder un tableau de bord adapté à ses responsabilités.

Le tableau de bord ne doit pas être identique pour tous.

Il doit présenter des informations utiles, actualisées et exploitables.

**Pour le directeur**
- Effectif total.
- Répartition par classe.
- Présences du jour.
- Absences et retards.
- Résultats scolaires.
- Évolution des moyennes.
- Situation financière.
- Dépenses.
- Recettes.
- Dettes.
- Effectifs du personnel.
- Alertes importantes.
- Activités récentes.

**Pour l'enseignant**
- Classes affectées.
- Matières enseignées.
- Emploi du temps.
- Présences à compléter.
- Notes à saisir.
- Examens à préparer.
- Progression des élèves.
- Messages reçus.
- Documents pédagogiques.

**Pour le parent**
- Enfants rattachés.
- Présences et absences.
- Notes et moyennes.
- Bulletins.
- Retards.
- Paiements.
- Messages.
- Notifications.
- Devoirs.
- Informations de l'établissement.

**Pour l'élève**
- Emploi du temps.
- Notes.
- Bulletins.
- Absences.
- Devoirs.
- Cours.
- Documents.
- Messages.
- Calendrier.
- Progression personnelle.

Chaque tableau de bord doit proposer des graphiques, indicateurs, raccourcis et alertes intelligentes.

### Article 13 — Gestion des inscriptions et des élèves
Créer un dossier numérique complet par élève.

Informations :
- Matricule unique.
- Nom et prénom.
- Date et lieu de naissance.
- Sexe.
- Photo.
- Nationalité.
- Adresse.
- Contact.
- Établissement.
- Niveau.
- Classe.
- Année scolaire.
- Date d'inscription.
- Situation administrative.
- Situation financière.
- Informations médicales strictement nécessaires et protégées.
- Documents administratifs.
- Responsable légal.
- Historique scolaire.

Fonctionnalités :
- Préinscription.
- Inscription définitive.
- Réinscription.
- Transfert.
- Changement de classe.
- Redoublement.
- Passage en classe supérieure.
- Radiation.
- Archivage.
- Réintégration.
- Importation en masse.
- Impression de cartes scolaires.
- QR Code de vérification.
- Recherche multicritère.

Un élève doit conserver le même identifiant permanent même lorsqu'il change de classe ou d'établissement au sein du même groupe, selon les règles de rattachement.

Les anciennes classes et années doivent rester consultables.

### Article 14 — Gestion des parents et tuteurs
Un parent peut avoir plusieurs enfants inscrits.

Un élève peut avoir plusieurs responsables légaux, avec des droits de consultation différenciés.

Prévoir :
- Identité du parent.
- Contacts téléphoniques.
- E-mails.
- Adresse.
- Profession facultative.
- Lien avec l'élève.
- Responsabilité légale.
- Contact d'urgence.
- Autorisation de réception des alertes.
- Préférences de communication.
- Historique des échanges.

Le système doit permettre de relier automatiquement le parent aux informations autorisées de ses enfants.

La séparation des accès entre responsables doit être possible.

### Article 15 — Gestion des classes et effectifs
Fonctionnalités :
- Création des niveaux.
- Création des classes.
- Sections.
- Séries.
- Filières.
- Groupes pédagogiques.
- Effectif maximal.
- Effectif actuel.
- Liste des élèves.
- Enseignants affectés.
- Professeur principal.
- Matières.
- Historique des effectifs.
- Transferts.
- Répartition automatique proposée.

Le système doit empêcher les dépassements d'effectifs autorisés, sauf dérogation validée.

Les classes doivent être historisées par année scolaire.

### Article 16 — Gestion des enseignants
Créer un dossier professionnel complet pour chaque enseignant.

Informations :
- Matricule.
- Identité.
- Photo.
- Contacts.
- Diplômes.
- Parcours académique.
- Qualifications.
- Spécialités.
- Matières maîtrisées.
- Expériences.
- Ancienneté.
- Contrat.
- Situation administrative.
- Affectations.
- Historique des classes.
- Formations suivies.
- Évaluations professionnelles.

**Gestion pédagogique.** L'enseignant doit pouvoir consulter :
- Ses classes actuelles.
- Ses anciennes classes.
- Ses matières.
- Ses emplois du temps.
- Ses listes d'élèves.
- Ses programmes.
- Ses évaluations.
- Ses résultats historiques.

**Historique des classes.** Pour chaque année scolaire, conserver :
- Classe enseignée.
- Matière.
- Effectif.
- Nombre d'élèves admissibles.
- Nombre d'élèves non admissibles.
- Nombre de redoublants.
- Moyenne générale de la classe.
- Taux de réussite.
- Progression par rapport aux années précédentes.

**Analyse des performances des enseignants.** Développer un tableau de bord statistique permettant de comparer :
- Résultats par matière.
- Résultats par classe.
- Progression annuelle.
- Taux de réussite.
- Taux d'échec.
- Évolution des moyennes.
- Répartition des notes.
- Progression individuelle des élèves.

> **Attention : les statistiques ne doivent pas attribuer automatiquement les résultats scolaires à la seule performance d'un enseignant.**

Les comparaisons doivent tenir compte du niveau initial, des effectifs, des changements de programme, des absences et des conditions pédagogiques.

Les indicateurs doivent servir à l'amélioration, pas à produire des sanctions automatiques.

### Article 17 — Gestion des matières et programmes
Fonctionnalités :
- Création des matières.
- Coefficients.
- Volumes horaires.
- Programmes.
- Chapitres.
- Objectifs pédagogiques.
- Compétences.
- Niveaux concernés.
- Affectation des enseignants.
- Progression pédagogique.
- Suivi des programmes réalisés.

Permettre la création de programmes différents selon les pays, les établissements et les filières.

### Article 18 — Gestion des emplois du temps
Créer un générateur intelligent d'emplois du temps.

Prendre en compte :
- Disponibilités des enseignants.
- Classes.
- Salles.
- Matières.
- Durées.
- Horaires.
- Pauses.
- Contraintes particulières.

Détecter automatiquement :
- Les chevauchements d'enseignants.
- Les conflits de salles.
- Les conflits de classes.
- Les volumes horaires insuffisants.
- Les dépassements.

Prévoir les modifications, validations, publications et notifications.

Les emplois du temps doivent être consultables sur mobile et téléchargeables.

### Article 19 — Présence et surveillance scolaire
Créer un système complet d'appel numérique.

Fonctionnalités :
- Appel par classe.
- Appel par matière.
- Appel par séance.
- Appel général.
- Retard.
- Absence.
- Absence justifiée.
- Absence non justifiée.
- Départ anticipé.
- Présence aux examens.
- Historique.
- Justificatifs.
- Validation.

L'enseignant pourra effectuer l'appel depuis son téléphone.

Le système doit afficher la liste de ses élèves et permettre une saisie rapide.

**Alertes automatiques.** Lorsqu'un élève est absent ou en retard, le système doit pouvoir déclencher :
- SMS au parent.
- E-mail au parent.
- Notification dans le portail parent.
- Message interne.
- Alerte à l'administration.

Les destinataires doivent être configurables.

Prévoir les modèles de messages personnalisables, les langues, les heures d'envoi et les règles de répétition.

Une absence ne doit pas produire plusieurs alertes identiques.

Les envois doivent être tracés avec leur état : en attente, envoyé, délivré, échec.

L'envoi externe doit respecter les autorisations du contrat et les consentements ou obligations applicables.

### Article 20 — Examens, évaluations et notes
Créer un système complet de gestion des évaluations.

Types :
- Devoirs.
- Interrogations.
- Compositions.
- Examens.
- Évaluations pratiques.
- Travaux personnels.
- Contrôles continus.
- Évaluations par compétences.

Fonctionnalités :
- Saisie des notes.
- Importation.
- Modification contrôlée.
- Validation.
- Publication.
- Coefficients.
- Calcul automatique des moyennes.
- Classement.
- Délibération.
- Admissibilité.
- Rattrapage.
- Historique.

Le calcul des moyennes devra être paramétrable selon les règles de l'établissement et du système éducatif concerné.

Les résultats validés doivent être verrouillés, sauf procédure de correction autorisée et journalisée.

### Article 21 — Bulletins et documents scolaires
Générer automatiquement :
- Bulletins trimestriels.
- Bulletins semestriels.
- Bulletins annuels.
- Relevés de notes.
- Attestations de scolarité.
- Certificats.
- Convocations.
- Cartes scolaires.
- Certificats de transfert.
- Décisions de passage.
- Listes d'admissibilité.

Les documents devront être personnalisables avec le logo, les couleurs, les signatures et les mentions de l'établissement.

Prévoir les PDF et les exports Excel.

Ajouter un QR Code ou un identifiant unique permettant de vérifier l'authenticité des documents publiés, sans exposer les données personnelles.

### Article 22 — Gestion de la discipline
Prévoir :
- Retards.
- Incidents.
- Avertissements.
- Blâmes.
- Sanctions.
- Exclusions.
- Convocations.
- Justifications.
- Suivi des récidives.
- Historique disciplinaire.

Les accès aux dossiers disciplinaires doivent être strictement limités.

Les parents concernés doivent être informés selon les règles de l'établissement.

### Article 23 — Gestion financière
Créer un véritable module de comptabilité scolaire et de gestion financière.

Fonctionnalités :
- Frais d'inscription.
- Frais de scolarité.
- Mensualités.
- Tranches de paiement.
- Frais d'examen.
- Frais de transport.
- Frais de cantine.
- Frais de fournitures.
- Frais exceptionnels.
- Réductions.
- Bourses.
- Exonérations.
- Paiements partiels.
- Dettes.
- Échéances.
- Remboursements.
- Reçus.
- Factures.
- Journaux de caisse.
- Dépenses.
- Budgets.
- Rapports financiers.

Moyens de paiement configurables :
- Espèces.
- Virement.
- Chèque.
- Mobile Money.
- Autres moyens locaux.

Prévoir une gestion multi-caisses et multi-comptes bancaires.

**Contrôles financiers**
- Numérotation unique des reçus.
- Traçabilité des paiements.
- Interdiction des suppressions silencieuses.
- Annulations avec motif.
- Validations hiérarchiques.
- Rapprochements.
- Gestion des impayés.
- Historique des modifications.
- Rapports journaliers et mensuels.

Les données financières devront être cohérentes avec les dossiers des élèves et les autorisations de chaque utilisateur.

### Article 24 — Gestion du stock et de la logistique
Créer un module complet et indépendant, mais connecté aux finances et aux achats.

Catégories :
- Fournitures scolaires.
- Matériel pédagogique.
- Mobilier.
- Ordinateurs.
- Imprimantes.
- Matériel informatique.
- Équipements sportifs.
- Matériel de laboratoire.
- Produits d'entretien.
- Matériel administratif.
- Matériel de cantine.
- Équipements de sécurité.
- Véhicules.

Fonctionnalités :
- Articles.
- Catégories.
- Unités.
- Fournisseurs.
- Entrées.
- Sorties.
- Transferts.
- Inventaires.
- Seuils d'alerte.
- Commandes.
- Réceptions.
- Retours.
- Pertes.
- Casse.
- Réformes.
- Affectations.
- Historique.

Chaque équipement durable doit pouvoir disposer d'une fiche individuelle avec numéro d'inventaire, état, localisation, responsable et historique d'entretien.

**Gestion logistique.** Prévoir :
- Véhicules.
- Transport scolaire.
- Conducteurs.
- Itinéraires.
- Carburant.
- Maintenance.
- Assurance.
- Contrôle technique.
- Affectation des véhicules.
- Suivi des coûts.

### Article 25 — Gestion des ressources humaines
Créer un module RH complet.

Fonctionnalités :
- Dossiers du personnel.
- Recrutements.
- Contrats.
- Fonctions.
- Départements.
- Affectations.
- Présences du personnel.
- Congés.
- Permissions.
- Absences.
- Retards.
- Sanctions.
- Formations.
- Évaluations.
- Paie.
- Primes.
- Avances.
- Retenues.
- Historique professionnel.

Les règles de paie devront être paramétrables selon le pays et la réglementation applicable.

Les bulletins de salaire et informations sensibles seront accessibles uniquement aux utilisateurs autorisés.

### Article 26 — Bibliothèque et ressources pédagogiques
Prévoir :
- Catalogue des livres.
- Auteurs.
- Éditeurs.
- Catégories.
- Exemplaires.
- Emprunts.
- Retours.
- Retards.
- Pénalités éventuelles.
- Réservations.
- Historique des emprunts.

Permettre également la mise à disposition de documents numériques.

---

## PARTIE V — APPRENTISSAGE EN LIGNE ET COMMUNICATION

### Article 27 — Plateforme de cours en ligne
SCHOOL MANAGER PRO doit intégrer un véritable environnement d'apprentissage.

Chaque enseignant pourra créer des espaces pédagogiques associés à ses classes et matières.

Fonctionnalités :
- Publication de cours.
- Dépôt de documents.
- PDF.
- Word.
- Présentations.
- Images.
- Vidéos.
- Liens pédagogiques.
- Exercices.
- Devoirs.
- Quiz.
- Tests.
- Correction.
- Évaluation.
- Dates limites.
- Suivi de consultation.
- Suivi de progression.

**Diffusion des documents.** L'enseignant pourra publier un document :
- Pour toute une classe.
- Pour plusieurs classes.
- Pour une matière.
- Pour un groupe.
- Pour un élève particulier.
- Pour tous les élèves d'un niveau.

Les documents pourront être publics à l'intérieur de l'espace autorisé ou réservés aux destinataires sélectionnés.

Prévoir la possibilité de programmer une publication et une date d'expiration.

**Suivi pédagogique.** Le système devra mesurer :
- Les documents publiés.
- Les documents consultés.
- Les élèves ayant lu les documents.
- Les devoirs remis.
- Les devoirs en retard.
- Les résultats aux quiz.
- Le taux de participation.
- La progression.

La consultation ne doit être considérée comme une preuve de lecture complète que si le système dispose d'un indicateur suffisamment fiable.

### Article 28 — Messagerie interne moderne
La messagerie sera un module central du projet.

Elle devra être inspirée des meilleures fonctionnalités de WhatsApp, tout en conservant une identité visuelle propre à SCHOOL MANAGER PRO.

**Types de communication**
- Discussion individuelle.
- Groupes de discussion.
- Classes.
- Enseignants.
- Parents.
- Élèves.
- Direction.
- Personnel administratif.
- Groupes pédagogiques.
- Annonces officielles.

Tous les utilisateurs d'un même compte client pourront communiquer uniquement dans les limites de leurs autorisations.

Les communications entre comptes clients distincts seront interdites par défaut.

**Interface de discussion.** Prévoir :
- Liste des conversations.
- Recherche.
- Photo de profil.
- Nom.
- Statut en ligne.
- Dernière activité.
- Zone de saisie.
- Messages texte.
- Images.
- Documents.
- Notes vocales.
- Pièces jointes.
- Réactions.
- Réponses à un message.
- Transfert contrôlé.
- Modification.
- Suppression logique.
- Messages épinglés.
- Messages importants.
- Recherche dans la conversation.
- Notifications.
- Archivage.

**Indicateurs de communication.** L'interface doit afficher des indicateurs distincts :
- Message en cours d'envoi.
- Message envoyé.
- Message délivré.
- Message lu.
- Heure d'envoi.
- Heure de lecture.

Prévoir un système visuel de coches comparable au modèle WhatsApp :
- Une coche : envoyé au serveur.
- Deux coches : délivré au destinataire.
- Deux coches colorées : lu par le destinataire.

Pour les groupes, permettre de consulter la liste des membres ayant lu le message, sous réserve des permissions.

**Présence en ligne.** Afficher :
- En ligne.
- Hors ligne.
- Dernière connexion.
- En train d'écrire.
- Disponible.
- Ne pas déranger.

L'utilisateur devra pouvoir contrôler sa visibilité lorsque cela est compatible avec les exigences de sécurité et d'administration.

**Confidentialité**
- Conversations privées.
- Groupes avec membres autorisés.
- Historique.
- Contrôle des pièces jointes.
- Signalement.
- Blocage selon les règles de l'établissement.
- Modération.
- Journalisation des actions administratives.

Les échanges concernant les élèves mineurs doivent bénéficier de protections particulières.

### Article 29 — Notifications centralisées
Créer un centre de notifications unifié.

Canaux :
- Notifications internes.
- SMS.
- E-mails.
- Notifications PWA.
- Alertes dans les tableaux de bord.

Événements configurables :
- Absence.
- Retard.
- Nouvelle note.
- Publication d'un bulletin.
- Paiement.
- Impayé.
- Devoir.
- Nouveau cours.
- Message.
- Réunion.
- Convocation.
- Incident.
- Échéance.
- Modification d'emploi du temps.
- Annonce officielle.

Chaque notification doit avoir :
- Un événement déclencheur.
- Un destinataire.
- Un canal.
- Un modèle.
- Une priorité.
- Une date.
- Un état d'envoi.
- Un historique.

L'administrateur doit pouvoir configurer les notifications par profil, classe, groupe ou personne.

Prévoir des plages horaires et des limites anti-spam.

---

## PARTIE VI — GESTION ADMINISTRATIVE ET SERVICES COMPLÉMENTAIRES

### Article 30 — Gestion documentaire
Créer un espace centralisé permettant de gérer :
- Documents des élèves.
- Documents des parents.
- Documents du personnel.
- Documents administratifs.
- Contrats.
- Courriers.
- Procès-verbaux.
- Rapports.
- Documents pédagogiques.
- Archives.

Prévoir les catégories, versions, autorisations, dates d'expiration, recherche et historique des consultations.

Les documents doivent être stockés de façon sécurisée, sans dépendre uniquement des fichiers publics du serveur Web.

### Article 31 — Calendrier et événements
Prévoir :
- Calendrier scolaire.
- Rentrée.
- Vacances.
- Examens.
- Réunions.
- Conseils de classe.
- Activités.
- Sorties pédagogiques.
- Événements sportifs.
- Cérémonies.
- Échéances financières.

Les événements pourront être destinés à des profils, classes ou groupes précis.

### Article 32 — Gestion des admissions et demandes en ligne
Prévoir un portail public de préinscription avec :
- Formulaire.
- Pièces justificatives.
- Choix du niveau.
- Informations du responsable.
- Suivi du dossier.
- Validation administrative.
- Rejet motivé.
- Conversion en inscription définitive.

Les dossiers devront être accessibles uniquement aux agents habilités.

### Article 33 — Cantine et services scolaires
Prévoir, selon les modules autorisés :
- Gestion des repas.
- Menus.
- Commandes.
- Paiements.
- Présence à la cantine.
- Allergènes.
- Régimes alimentaires.
- Stocks alimentaires.
- Fournisseurs.
- Coûts.
- Rapports.

Ajouter la gestion des activités extrascolaires et des inscriptions associées.

### Article 34 — Gestion des demandes et incidents
Mettre en place un système de tickets internes :
- Demande administrative.
- Demande pédagogique.
- Incident informatique.
- Réclamation parent.
- Demande de document.
- Incident disciplinaire.
- Maintenance.
- Problème logistique.

Chaque ticket disposera d'un responsable, d'un statut, d'une priorité, d'une échéance et d'un historique.

### Article 35 — Gestion des réunions et conseils de classe
Prévoir :
- Convocations.
- Participants.
- Ordres du jour.
- Présences.
- Comptes rendus.
- Décisions.
- Recommandations.
- Suivi des actions.

Les résultats et décisions des conseils de classe devront être intégrés au dossier scolaire selon les droits autorisés.

---

## PARTIE VII — INTELLIGENCE ARTIFICIELLE ET STATISTIQUES AVANCÉES

### Article 36 — Intelligence décisionnelle
La plateforme devra intégrer un système avancé d'analyse.

Les tableaux de bord devront aller au-delà des simples nombres et graphiques.

Ils devront identifier les tendances, les anomalies, les évolutions et les points nécessitant une intervention.

### Article 37 — Intelligence pédagogique
Créer un moteur d'analyse permettant de détecter :
- Les élèves en baisse de niveau.
- Les élèves en progression.
- Les matières les plus difficiles.
- Les classes présentant des difficultés.
- Les absences répétées.
- Les élèves à risque de décrochage.
- Les écarts entre les évaluations.
- Les difficultés par compétence.

Les recommandations seront présentées aux utilisateurs autorisés.

Aucune décision grave concernant un élève ne devra être prise automatiquement par une intelligence artificielle.

### Article 38 — Intelligence financière
Prévoir :
- Prévisions de recettes.
- Analyse des impayés.
- Détection des paiements inhabituels.
- Comparaison des dépenses.
- Évolution des recettes.
- Prévision budgétaire.
- Analyse des frais par élève.
- Comparaison des périodes.

### Article 39 — Intelligence RH
Prévoir :
- Évolution des effectifs.
- Répartition des enseignants.
- Charges horaires.
- Besoins en recrutement.
- Formation du personnel.
- Suivi des absences.
- Analyse des compétences.

### Article 40 — Assistant IA scolaire
Prévoir un assistant intelligent qui pourra, selon les droits :
- Aider à rechercher un élève.
- Produire des rapports.
- Résumer des statistiques.
- Préparer des courriers.
- Générer des modèles de documents.
- Aider à élaborer des exercices.
- Proposer des quiz.
- Aider à organiser les emplois du temps.
- Expliquer des tendances.
- Répondre aux questions sur les données autorisées.

L'assistant devra respecter strictement les permissions du compte et les protections des données personnelles.

Les fonctions d'IA dépendant d'un service externe devront être désactivables et soumises à autorisation contractuelle.

---

## PARTIE VIII — FONCTIONNALITÉS INNOVANTES À INTÉGRER

### Article 41 — Carte scolaire numérique
Chaque élève pourra disposer d'une carte scolaire numérique avec QR Code.

Elle permettra de vérifier les informations essentielles autorisées et de faciliter certaines opérations de contrôle.

Ne jamais exposer les données sensibles dans un QR Code directement lisible.

### Article 42 — Gestion des alertes intelligentes
Détecter automatiquement :
- Absences inhabituelles.
- Retards répétés.
- Baisse importante de résultats.
- Paiements en retard.
- Stock critique.
- Contrats expirants.
- Documents manquants.
- Conflits d'emploi du temps.
- Anomalies de saisie.
- Activités inhabituelles sur les comptes.

Chaque alerte devra proposer une explication et une action possible.

### Article 43 — Portefeuille scolaire
Prévoir une fiche de situation financière par élève et un historique de ses opérations.

Le système pourra proposer un espace de paiement numérique lorsque les services concernés seront autorisés.

Ne pas confondre ce portefeuille comptable interne avec un compte bancaire ou un portefeuille électronique réglementé.

### Article 44 — Gestion des établissements multiples
Pour les groupes scolaires :
- Administration centrale.
- Plusieurs établissements.
- Directions locales.
- Personnel partagé ou affecté.
- Élèves transférables selon autorisation.
- Statistiques consolidées.
- Finances séparées.
- Stocks séparés ou mutualisés.
- Rapports globaux.
- Gestion centralisée des contrats.

Les données de chaque établissement doivent conserver leur identité et leurs règles d'accès.

### Article 45 — Analyse comparative historique
Permettre de comparer :
- Année scolaire actuelle et précédente.
- Classes.
- Matières.
- Enseignants.
- Effectifs.
- Taux de réussite.
- Moyennes.
- Absences.
- Recettes.
- Dépenses.

Toutes les comparaisons devront préciser les périodes et les méthodes de calcul.

---

## PARTIE IX — DESIGN ET EXPÉRIENCE UTILISATEUR

### Article 46 — Identité visuelle
Créer une identité moderne, professionnelle, élégante et adaptée aux établissements scolaires.

Couleurs principales :
- Bleu professionnel.
- Blanc.
- Nuances de bleu clair.
- Gris doux.
- Couleurs secondaires réservées aux alertes et indicateurs.

Le design doit être cohérent sur ordinateur, tablette et téléphone.

### Article 47 — Interface personnalisée
Chaque utilisateur doit disposer d'un espace de travail adapté à son rôle.

Prévoir :
- Menu latéral.
- Tableau de bord.
- Cartes statistiques.
- Graphiques.
- Notifications.
- Recherche globale.
- Profil utilisateur.
- Paramètres.
- Raccourcis.
- Historique.

L'utilisateur pourra personnaliser certains éléments autorisés :
- Thème clair.
- Thème sombre.
- Photo.
- Préférences.
- Notifications.
- Disposition de certains widgets.

Les personnalisations ne doivent pas dégrader la cohérence de l'application.

### Article 48 — Design de la messagerie
Le modèle visuel fourni en référence pour la messagerie WhatsApp devra être suivi dans son organisation :
- Liste des conversations à gauche sur ordinateur.
- Conversation active à droite.
- Interface adaptée sur mobile.
- Bulles de messages.
- Photos de profil.
- Statuts.
- Coche de lecture.
- Indicateurs de connexion.
- Zone de saisie moderne.

L'interface devra être conçue spécifiquement pour SCHOOL MANAGER PRO et ne pas copier les éléments protégés d'une marque.

### Article 49 — Accessibilité et simplicité
- Navigation claire.
- Textes lisibles.
- Boutons adaptés au tactile.
- Contrastes suffisants.
- Formulaires organisés.
- Messages d'erreur explicites.
- Confirmation des actions sensibles.
- Navigation clavier.
- Interfaces accessibles.

Prévoir le français comme langue initiale et une architecture permettant d'ajouter d'autres langues.

---

## PARTIE X — ARCHITECTURE TECHNIQUE OBLIGATOIRE

### Article 50 — Technologies
Technologies principales :

| Couche | Technologie |
|---|---|
| Base de données | PostgreSQL |
| Backend | Node.js |
| API | REST sécurisée |
| Frontend | HTML5, CSS3, JavaScript |
| Interface | Architecture modulaire |
| Communication temps réel | WebSocket |
| PWA | Service Worker et Web App Manifest |
| Authentification | Sessions ou jetons sécurisés |
| Documents | Stockage privé |
| Graphiques | Bibliothèque moderne compatible |
| Tests | Tests unitaires, intégration et E2E |

L'agent peut proposer des bibliothèques complémentaires, à condition qu'elles soient compatibles avec les technologies imposées et justifiées.

### Article 51 — Architecture PostgreSQL
La base de données doit être conçue avant le développement des modules.

Prévoir notamment les ensembles de tables suivants :

| Domaine | Tables |
|---|---|
| Administration centrale | superadmins, tenants, licenses, contracts, subscription_packs, pack_modules, tenant_modules, subscription_options |
| Utilisateurs | users, roles, permissions, role_permissions, user_permissions, user_sessions, audit_logs |
| Établissements | schools, academic_years, educational_levels, classes, subjects, class_subjects, enrollments |
| Élèves et parents | students, guardians, student_guardians, student_documents, student_history |
| Personnel | employees, teachers, teacher_qualifications, teacher_assignments, teacher_class_history, staff_attendance |
| Pédagogie | schedules, lessons, assessments, grades, report_cards, academic_decisions, attendance_records |
| Finances | fee_types, student_invoices, payments, payment_allocations, expenses, cash_registers, financial_periods |
| Stock | products, categories, suppliers, stock_movements, inventories, purchase_orders, assets, maintenance_records |
| Communication | conversations, conversation_members, messages, message_receipts, attachments, notifications, notification_templates, notification_logs |
| Cours en ligne | courses, course_sections, learning_resources, assignments, submissions, quizzes, quiz_attempts |
| Services complémentaires | library_books, library_loans, transport_routes, vehicles, canteen_menus, support_tickets, events |

Cette liste constitue un socle indicatif à compléter pendant la conception.

L'agent doit produire un véritable dictionnaire de données et un diagramme relationnel avant d'implémenter les fonctionnalités.

### Article 52 — Isolation multi-tenant
L'isolation des établissements est une exigence absolue.

Chaque donnée appartenant à un client doit être rattachée à son tenant et, lorsque nécessaire, à son établissement.

Les protections doivent exister à plusieurs niveaux :
- Authentification.
- Autorisation.
- Middleware.
- Requêtes SQL.
- Contraintes de base de données.
- Politiques PostgreSQL de sécurité au niveau des lignes lorsque pertinentes.
- Tests d'isolation.

Il est interdit de se contenter de masquer les données dans l'interface.

Un utilisateur ne doit jamais pouvoir accéder aux informations d'un autre établissement en modifiant un identifiant dans une URL ou une requête.

### Article 53 — Sécurité
Prévoir :
- Mots de passe hachés avec un algorithme moderne.
- Authentification sécurisée.
- Gestion des sessions.
- Déconnexion.
- Réinitialisation des mots de passe.
- Protection contre les injections SQL.
- Protection XSS.
- Protection CSRF selon l'architecture.
- Limitation des tentatives de connexion.
- Validation des entrées.
- Contrôle des fichiers téléversés.
- Protection des API.
- Gestion des secrets.
- Journalisation.
- Surveillance des connexions.
- Authentification renforcée pour les opérations sensibles.

Les comptes Superadmin devront bénéficier de protections supplémentaires.

### Article 54 — Sauvegardes et restauration
Mettre en place :
- Sauvegardes automatiques quotidiennes.
- Sauvegardes hors du répertoire de l'application.
- Copies hors machine lorsque le stockage externe sera configuré.
- Historique des sauvegardes.
- Contrôle de leur intégrité.
- Procédure de restauration.
- Tests de restauration.
- Documentation des incidents.

Une sauvegarde n'est considérée comme fiable qu'après vérification de sa restauration.

Les données doivent pouvoir être restaurées sans provoquer de mélange entre établissements.

### Article 55 — Journalisation et traçabilité
Enregistrer les événements importants :
- Connexion.
- Déconnexion.
- Échec de connexion.
- Création.
- Modification.
- Archivage.
- Validation.
- Annulation.
- Exportation.
- Changement de permissions.
- Consultation de dossiers particulièrement sensibles.
- Actions Superadmin.

Les journaux devront préciser l'utilisateur, l'action, la date, la ressource concernée et le résultat.

Ils devront être protégés contre les modifications non autorisées.

---

## PARTIE XI — PWA ET FONCTIONNEMENT HORS CONNEXION

### Article 56 — Application installable
SCHOOL MANAGER PRO doit être une PWA.

Elle devra pouvoir être installée sur :
- Windows.
- macOS.
- Linux.
- Android.
- iPhone et iPad, selon les possibilités du navigateur.

Prévoir :
- Icônes.
- Écran de démarrage.
- Manifest.
- Service Worker.
- Mise en cache.
- Notifications push lorsque prises en charge.
- Gestion des mises à jour.

### Article 57 — Mode hors connexion
Prévoir un mode hors connexion limité et sécurisé.

Fonctionnalités envisageables :
- Consultation des informations récemment synchronisées et autorisées.
- Consultation des emplois du temps.
- Consultation des documents mis en cache.
- Saisie temporaire de présences.
- Préparation de certaines opérations.

Les opérations financières sensibles et les modifications critiques ne devront pas être validées définitivement hors ligne.

Lors du retour de la connexion :
- Détection des opérations en attente.
- Synchronisation.
- Vérification des conflits.
- Présentation des conflits.
- Validation manuelle lorsque nécessaire.
- Journalisation.

En cas de conflit, ne jamais écraser silencieusement une donnée plus récente.

---

## PARTIE XII — CONFIGURATION INITIALE ET PARAMÈTRES MÉTIER

### Article 58 — Paramétrage de l'établissement
À la première connexion, l'administrateur local doit être accompagné dans une configuration guidée :
1. Informations de l'établissement.
2. Logo.
3. Coordonnées.
4. Pays.
5. Devise.
6. Fuseau horaire.
7. Année scolaire.
8. Niveaux.
9. Classes.
10. Matières.
11. Système de notation.
12. Frais scolaires.
13. Personnel.
14. Profils.
15. Notifications.
16. Documents.
17. Paramètres de présence.
18. Paramètres de messagerie.

Le système doit proposer des valeurs par défaut adaptées, mais chaque paramètre doit être modifiable selon les autorisations.

### Article 59 — Paramètres métier
Les règles suivantes doivent être configurables :
- Nombre de trimestres ou semestres.
- Calcul des moyennes.
- Coefficients.
- Seuils de réussite.
- Conditions d'admissibilité.
- Règles de passage.
- Règles de redoublement.
- Seuils d'absence.
- Règles de justification.
- Frais et échéances.
- Réductions.
- Règles de paiement.
- Notifications.
- Modèles de bulletins.
- Calendrier scolaire.

Ne jamais imposer une règle scolaire universelle à tous les pays.

Le système doit distinguer les règles générales du logiciel et les règles métier propres à chaque établissement.

---

## PARTIE XIII — PROTECTION DES DONNÉES ET CONFORMITÉ

### Article 60 — Protection des mineurs
Les élèves étant majoritairement mineurs, une protection renforcée est obligatoire.

Prévoir :
- Accès parentaux contrôlés.
- Limitation des informations visibles.
- Confidentialité des dossiers.
- Contrôle des pièces jointes.
- Gestion des autorisations.
- Traçabilité des consultations sensibles.
- Protection des communications.
- Gestion des consentements lorsque requis.

### Article 61 — Cadre juridique
Prévoir une architecture permettant de s'adapter à la législation de chaque pays.

Pour le Mali, prendre en considération les obligations applicables en matière de protection des données personnelles, notamment le cadre légal relatif à l'APDP.

Avant la commercialisation, faire vérifier les obligations juridiques, les durées de conservation, les transferts internationaux et les modalités de traitement des données scolaires.

L'application ne doit pas prétendre être juridiquement conforme sans vérification appropriée.

---

## PARTIE XIV — ORGANISATION DU DÉVELOPPEMENT

### Article 62 — Environnement initial
Le développement et les premiers essais se feront exclusivement en local sur le PC.

L'agent doit prévoir :
- Installation de Node.js.
- Installation de PostgreSQL.
- Configuration de l'environnement.
- Variables d'environnement.
- Création de la base locale.
- Scripts de démarrage.
- Scripts de migration.
- Scripts de sauvegarde.
- Scripts de restauration.
- Documentation d'installation.

Le projet doit pouvoir démarrer facilement après installation.

Prévoir une configuration distincte pour le développement, les tests et la future production.

Aucun secret ne doit être inscrit directement dans le code source.

### Article 63 — Structure du projet
Organiser le code de façon modulaire.

Exemple de structure :

```text
school-manager-pro/
├── backend/
│   ├── src/
│   │    ├── modules/
│   │    ├── middleware/
│   │    ├── services/
│   │    ├── controllers/
│   │    ├── routes/
│   │    ├── database/
│   │    └── security/
│   └── tests/
├── frontend/
│   ├── pages/
│   ├── components/
│   ├── styles/
│   ├── scripts/
│   └── assets/
├── database/
│   ├── migrations/
│   ├── seeds/
│   └── documentation/
├── pwa/
├── storage/
├── scripts/
├── docs/
├── tests/
├── .env.example
├── package.json
└── README.md
```

Cette structure peut évoluer si une justification technique est fournie.

### Article 64 — Gestion des migrations
Toute modification de la base devra être réalisée par migration versionnée.

Règles impératives :
- Ne jamais supprimer une table existante sans analyse.
- Ne jamais supprimer une colonne contenant des données sans procédure validée.
- Privilégier les modifications additives.
- Conserver la compatibilité avec les données antérieures.
- Tester les migrations.
- Prévoir les procédures de retour arrière lorsque possibles.
- Sauvegarder avant les migrations sensibles.

---

## PARTIE XV — ROADMAP OBLIGATOIRE EN 19 PHASES

Le développement doit respecter l'ordre suivant. L'agent ne doit pas sauter une phase simplement pour présenter rapidement une interface.

| Phase | Travail attendu |
|---|---|
| 1 | Audit des exigences, clarification des règles métier et architecture générale |
| 2 | Maquettes fonctionnelles, identité visuelle et expérience utilisateur |
| 3 | Modèle relationnel PostgreSQL, dictionnaire de données et migrations |
| 4 | Backend, API, authentification et sécurité fondamentale |
| 5 | Superadmin, tenants, licences, contrats et packs |
| 6 | Utilisateurs, profils, permissions et isolation multi-tenant |
| 7 | Paramétrage des établissements, niveaux, classes et années scolaires |
| 8 | Élèves, inscriptions, parents et dossiers numériques |
| 9 | Enseignants, personnel, matières et emplois du temps |
| 10 | Présences, retards, absences et alertes automatiques |
| 11 | Examens, notes, calculs, délibérations et bulletins |
| 12 | Finances, paiements, dépenses et comptabilité |
| 13 | Stocks, achats, équipements et logistique |
| 14 | Messagerie interne, statuts, accusés de lecture et notifications |
| 15 | LMS, cours, documents, devoirs et évaluations en ligne |
| 16 | RH, bibliothèque, cantine, transport et services complémentaires |
| 17 | Statistiques avancées, tableaux de bord et intelligence artificielle |
| 18 | PWA, fonctionnement hors ligne, sécurité renforcée et audits complets |
| 19 | Tests finaux, corrections, documentation, pilote local et préparation au déploiement |

**Règle de passage entre phases.** Une phase n'est considérée comme terminée que lorsque :
- Les fonctionnalités sont réalisées.
- Les données sont correctement enregistrées.
- Les permissions sont testées.
- Les erreurs bloquantes sont corrigées.
- Les tests correspondants sont réussis.
- Les résultats sont documentés.

Les fonctionnalités non terminées doivent rester explicitement identifiées.

---

## PARTIE XVI — TESTS ET CONTRÔLE QUALITÉ

### Article 65 — Tests fonctionnels
Tester chaque module indépendamment puis dans son fonctionnement global.

Exemples :
- Créer un élève.
- L'inscrire dans une classe.
- L'associer à un parent.
- Effectuer l'appel.
- Déclencher une notification.
- Saisir une note.
- Calculer une moyenne.
- Générer un bulletin.
- Enregistrer un paiement.
- Vérifier la situation financière.
- Publier un document.
- Vérifier sa consultation.
- Envoyer un message.
- Vérifier les accusés de lecture.

### Article 66 — Tests des autorisations
Tester notamment :
- Un enseignant ne peut pas consulter les dossiers non autorisés.
- Un parent ne peut consulter que les informations de ses enfants autorisées.
- Un élève ne peut pas modifier ses notes.
- Un caissier ne peut pas effectuer une opération réservée au directeur.
- Un administrateur local ne peut pas activer un module non autorisé par contrat.
- Un utilisateur d'un établissement ne peut pas accéder aux données d'un autre établissement.
- Un Superadmin ne peut pas effectuer d'opérations sensibles sans laisser de trace.

### Article 67 — Tests de résistance
Prévoir des tests sur :
- Nombre élevé d'élèves.
- Importations massives.
- Nombreuses connexions simultanées.
- Messagerie active.
- Génération de bulletins en masse.
- Notifications.
- Sauvegardes.
- Restauration.
- Synchronisation hors ligne.
- Requêtes complexes.

### Article 68 — Protection des données existantes
Toute évolution future devra respecter la règle suivante :

> **Aucune amélioration fonctionnelle ne doit entraîner la perte de données existantes.**

Avant toute modification importante :
1. Analyser l'existant.
2. Identifier les dépendances.
3. Préparer une sauvegarde.
4. Concevoir la migration.
5. Effectuer les tests sur une copie.
6. Vérifier les résultats.
7. Documenter les modifications.

---

## PARTIE XVII — DOCUMENTATION ET LIVRABLES

### Article 69 — Livrables obligatoires
L'agent devra produire :
1. Cahier des charges fonctionnel.
2. Architecture technique.
3. Diagramme relationnel PostgreSQL.
4. Dictionnaire des données.
5. Matrice des permissions.
6. Documentation API.
7. Documentation d'installation.
8. Guide Superadmin.
9. Guide administrateur local.
10. Guide enseignant.
11. Guide parent.
12. Guide élève.
13. Guide de sauvegarde et restauration.
14. Rapport de sécurité.
15. Rapport de tests.
16. Manuel de dépannage.
17. Journal des versions.
18. Documentation des migrations.
19. Guide de préparation au déploiement.
20. [AVENANT 1] Archive ZIP du dossier complet du projet, jointe à chaque réponse de l'agent (Article 70 bis).
21. [AVENANT 1] Feuille de route de suivi des tâches avec registre des acquis confirmés, jointe à chaque réponse de l'agent (Article 70 bis).

Les documents devront être maintenus à jour au fur et à mesure des développements.

---

## PARTIE XVIII — RÈGLES DE COMMUNICATION ENTRE L'AGENT ET LE COMMANDITAIRE

### Article 70 — Compte rendu obligatoire après chaque réponse
À chaque intervention, l'agent doit terminer par un état d'avancement précis.

Format obligatoire :

```text
SUIVI GÉNÉRAL DU PROJET
- Phase actuelle :
- Travail exécuté :
- Travail testé :
- Résultat des tests :
- Travail restant :
- Anomalies détectées :
- Risques identifiés :
- Prochaine étape :
- Documents mis à jour :
```

Afficher également le pourcentage d'avancement par phase.

Ne jamais annoncer 100 % si des fonctionnalités restent inachevées ou non testées.

### Article 70 bis — [AVENANT 1] Livraison systématique du dossier du projet (ZIP) et de la feuille de route de suivi
À chaque réponse de l'agent IA, sans exception, le compte rendu de l'Article 70 devra être accompagné de deux pièces jointes obligatoires :

**1. Le dossier du projet au format ZIP**
- Archive complète du dossier du projet, reflétant l'état exact du code et des documents au moment de la réponse.
- Nom normalisé : `school-manager-pro_vX.Y.Z_AAAA-MM-JJ_phaseNN.zip`.
- Contenu : code source (backend, frontend, PWA), migrations et jeux de données de test, scripts, documentation, README, journal des versions et fichier `.env.example`.
- Exclusions : aucun secret réel, aucun mot de passe, aucune donnée réelle d'élèves, aucun dossier `node_modules`, aucune sauvegarde de données de production.
- L'agent vérifie l'intégrité de l'archive (ouverture, liste des fichiers) et indique la liste des fichiers ajoutés, modifiés et supprimés depuis le ZIP précédent.
- Si la génération du ZIP est impossible dans l'environnement utilisé, l'agent le déclare explicitement, explique la cause et propose une solution de remplacement. Il ne doit jamais prétendre avoir livré une archive qui n'existe pas.

**2. La feuille de route de suivi des tâches**

La feuille de route (fichier `docs/ROADMAP_SUIVI`, au format Markdown et/ou Excel) permet de savoir à tout moment, avec précision, où en est le projet. Elle contient :
- La liste des 19 phases et, pour chacune, ses tâches détaillées.
- Les tâches exécutées, en cours, restantes, bloquées et reportées.
- Le statut précis de chaque tâche, selon l'échelle ci-dessous.
- Le pourcentage d'avancement par phase et global, calculé uniquement sur des tâches vérifiables.
- Le registre des acquis confirmés.
- Les anomalies ouvertes et résolues, les risques et les décisions en attente.
- La date, la version et la référence du ZIP correspondant.

**Échelle des statuts**

| Statut | Signification |
|---|---|
| À faire | Tâche non commencée |
| En cours | Développement en cours |
| Développé | Code écrit, non encore relié aux données |
| Connecté à la base | Enregistre et lit réellement dans PostgreSQL |
| Testé | Tests exécutés, résultats documentés |
| Validé | Confirmé par le commanditaire ou par les critères d'acceptation : devient un acquis confirmé |
| Bloqué | Dépend d'une décision, d'un service ou d'une correction |
| Reporté | Différé par décision documentée |

**Registre des acquis confirmés**
- Un acquis confirmé est une fonctionnalité au statut Validé, avec preuve de test et référence de version.
- Le registre est cumulatif : il est repris et complété à chaque réponse.
- Un acquis ne peut être retiré, remis en cause ou modifié qu'avec une mention explicite, un motif et la version concernée (régression, évolution demandée, etc.).
- Toute régression d'un acquis confirmé doit être signalée immédiatement dans le compte rendu.

**Modèle de la feuille de route**

| Phase | Tâche | Statut | Date | Preuve de test | Acquis confirmé |
|---|---|---|---|---|---|
| 1 | Audit des exigences | À faire | - | - | Non |
| 3 | Modèle relationnel et migrations | À faire | - | - | Non |
| 5 | Création d'un tenant et d'une licence | À faire | - | - | Non |

### Article 70 ter — [AVENANT 1] Caractère évolutif du projet et du code
Le code du projet reste modifiable et ajustable à tout moment, selon les besoins ou la volonté du commanditaire de mettre à jour, corriger ou faire évoluer une fonctionnalité.

Le présent document constitue le point de départ du projet : il lance les premières fondations et n'est pas un cadre figé.

Toute modification demandée devra :
- Être enregistrée comme demande de changement, avec date, motif et version.
- Faire l'objet d'une analyse d'impact sur les modules, les données et les acquis confirmés.
- Respecter l'Article 68 (protection des données existantes) et l'Article 64 (migrations versionnées).
- Être reportée dans la feuille de route et dans le journal des versions.
- Ne jamais supprimer une exigence validée sans décision explicite du commanditaire.

En cas de contradiction entre une ancienne version du cahier des charges et une modification validée, la modification validée prévaut, après mise à jour documentée du présent document.

### Article 71 — Interdiction des validations fictives
L'agent ne doit jamais affirmer qu'une fonctionnalité est opérationnelle simplement parce que son interface existe.

Il doit distinguer :
- Conçu.
- Développé.
- Connecté à la base de données.
- Testé.
- Validé.
- Non testé.
- En attente.

Une capture d'écran ne constitue pas une preuve de fonctionnement.

Un formulaire visuellement terminé mais qui n'enregistre pas les données n'est pas une fonctionnalité terminée.

### Article 72 — Respect de l'ordre de priorité
Les règles métier et la sécurité des données sont prioritaires sur le design.

L'agent ne doit pas développer des fonctionnalités secondaires au détriment des fondations.

En cas de contradiction entre une ancienne proposition et une règle métier prioritaire validée, la règle métier prioritaire prévaut.

Toute modification importante du cahier des charges doit être soumise à validation.

---

## PARTIE XIX — AUTORISATION, LIMITES ET CONDITIONS DE DÉPLOIEMENT

### Article 73 — Développement local
Le premier objectif est de disposer d'une application fonctionnelle en local.

Le serveur local doit permettre :
- L'accès par navigateur.
- La connexion PostgreSQL.
- La création de plusieurs comptes clients de test.
- Les tests multi-utilisateurs.
- Les tests de permissions.
- Les sauvegardes.
- Les restaurations.
- Les exports.
- Les essais PWA.

Ne pas rendre le projet dépendant d'un hébergeur cloud pour son fonctionnement initial.

### Article 74 — Services externes
Les intégrations suivantes seront préparées mais pourront rester désactivées :
- Passerelles SMS.
- Serveurs SMTP.
- Services de visioconférence.
- Paiements mobiles.
- IA externe.
- Stockage cloud.
- Notifications push nécessitant un service externe.

Aucun abonnement ou service payant ne devra être activé sans validation.

### Article 75 — Déploiement futur
Le déploiement sur Internet ne sera engagé qu'après :
- Validation du fonctionnement local.
- Validation des données.
- Tests multi-tenant.
- Tests de sécurité.
- Tests de sauvegarde et restauration.
- Vérification des performances.
- Documentation.
- Autorisation expresse du commanditaire.

Préparer une architecture permettant le passage du local au cloud sans reconstruire toute l'application.

---

## PARTIE XX — DIRECTIVE FINALE À L'AGENT IA

Tu es chargé de concevoir et de réaliser SCHOOL MANAGER PRO comme un produit logiciel professionnel destiné à être utilisé par de véritables établissements scolaires.

Tu dois considérer le présent document comme la référence centrale du projet.

Tu ne dois pas réduire le projet à une simple application de gestion des élèves.

Tu dois respecter l'ensemble des modules, règles métier, permissions, exigences de sécurité, exigences techniques et objectifs fonctionnels définis dans cette ordonnance.

**Tes obligations fondamentales**
1. Comprendre l'ensemble du projet avant de commencer.
2. Réunir les 30 propositions précédemment validées et les documents métier joints avec le présent cahier des charges.
3. Identifier les éventuelles contradictions et proposer leur résolution sans supprimer une exigence validée.
4. Construire une architecture cohérente.
5. Concevoir la base de données avant de multiplier les interfaces.
6. Respecter l'isolation des données de chaque établissement.
7. Respecter les deux niveaux d'autorisation.
8. Développer progressivement les modules.
9. Assurer la communication entre tous les modules.
10. Tester réellement chaque fonctionnalité.
11. Maintenir une documentation complète.
12. Produire un état d'avancement après chaque intervention.
13. Préserver les données et éviter les modifications destructrices.
14. Ne pas activer les services payants sans autorisation.
15. Ne pas déployer sur Internet sans validation expresse.
16. [AVENANT 1] Joindre à chaque réponse le ZIP complet du dossier du projet (Article 70 bis).
17. [AVENANT 1] Joindre à chaque réponse la feuille de route de suivi des tâches et le registre des acquis confirmés (Article 70 bis).
18. [AVENANT 1] Accepter et tracer toute modification ou mise à jour du code demandée par le commanditaire (Article 70 ter).

**Première mission à exécuter.** Commence par une phase préparatoire complète :
- Relecture du présent document.
- Récupération et intégration des 30 propositions validées.
- Analyse des règles métier.
- Inventaire des fonctionnalités.
- Identification des dépendances.
- Identification des risques.
- Élaboration de l'architecture générale.
- Proposition du modèle de données.
- Établissement de la roadmap détaillée.
- Préparation du plan de tests.

Présente ensuite un rapport de préparation et les éventuels points nécessitant une décision.

Ne commence aucune modification réelle du projet, création de compte, installation de service ou déploiement avant l'autorisation explicite de démarrage du commanditaire.

Une fois cette autorisation donnée, exécute le développement conformément à la roadmap et rends compte des travaux après chaque intervention.

**Résultat final attendu.** Livrer une plateforme SCHOOL MANAGER PRO :
- Complète.
- Moderne.
- Sécurisée.
- Multiétablissement.
- Multi-utilisateurs.
- Installable en PWA.
- Fonctionnelle en local.
- Évolutive.
- Compatible avec les réalités scolaires africaines.
- Dotée d'une gestion pédagogique, administrative et financière intégrée.
- Dotée d'une messagerie avancée.
- Dotée d'un système d'analyse et de statistiques.
- Prête à évoluer vers une exploitation commerciale.

La finalité n'est pas de livrer un prototype visuellement séduisant, mais un véritable logiciel professionnel, fiable, cohérent et exploitable.

## FIN DE L'ORDONNANCE GÉNÉRALE — SCHOOL MANAGER PRO. Document de référence pour la conception, le développement, les tests, les audits et la livraison du projet.
