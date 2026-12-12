# Feuille de route de suivi — SCHOOL MANAGER PRO
lot-a-contrat-licence
**Version :** 2.22.0 — **Date :** 2026-11-15 — **Mise à jour du 2026-12-06 :** renvoi vers le suivi des fonctionnalités

**Version :** 2.26.0 — **Date :** 2026-12-06
main
Le détail des corrections issues de l'audit est dans `docs/AUDIT_SUIVI.md`.
**Suivi des fonctionnalités partielles et non faites (avec taux de réalisation) : `docs/SUIVI_FONCTIONNALITES.md`.** Ce fichier-ci conserve l'historique des fonctionnalités terminées ; une fonctionnalité entièrement faite y est reportée depuis le suivi.

## Fait (socle)
- [x] Multi-établissements strict : isolation par jeton, clés composites, `NOT NULL` (migration 013)
- [x] Authentification JWT, rôles, limitation de débit, en-têtes de sécurité
- [x] Écrans : emploi du temps, rapports (+ export CSV), paramètres, utilisateurs, fil de messages, RH, documents, stocks
- [x] Modules connectés : élèves (dossier individuel, suppression logique), classes, enseignants, présences, notes, paiements (reçus numérotés), messagerie, documents, stocks, notifications, RH, bibliothèque, cantine, transport
- [x] Tableau de bord alimenté par des statistiques SQL
- [x] Refonte UI phase 4 : pages de liste des modules alignées sur la maquette (ordinateur et tablette vérifiés)
- [x] Refonte UI phase 3 : menu latéral à rubriques repliables selon la maquette, mobile 390 px (branche `refonte-ui-phase1`)
- [x] Refonte UI phase 2 : tableau de bord selon la maquette (tendances serveur ou « Pas de donnée »), affiche d'accueil en diaporama de 6 images maximum (branche `refonte-ui-phase1`)
- [x] Interface locale (sans CDN), connexion, modales, PWA testée hors ligne
- [x] Tests automatisés (unitaires + intégration)
- [x] Affiche d'accueil personnalisable par établissement (exigences de format, taille, résolution) + affiche par défaut
- [x] Espace superadmin : établissements, packs, licences, quotas, suspension sans suppression, mots de passe des administrateurs, journal
- [x] Facturation des abonnements (factures, encaissement, prolongation de licence, export CSV) et export CSV des établissements
- [x] Identité personnalisable (nom, slogan, logo) : plateforme et établissements
- [x] Rappels automatiques par e-mail (licences, factures impayées), journal et écran « E-mails » (v2.11.0)
- [x] Factures : envoi par e-mail, TVA, remises, avoirs, mentions légales (v2.11.0)
- [x] Factures familiales (refonte finances, migration 035) : grilles de frais par établissement, factures par élève numérotées FAC-000001, lignes calculées côté serveur, affectation de paiements encaissés (même élève, pas de sur-affectation, verrous de ligne), retrait d’une affectation, annulation qui libère les affectations
- [x] Factures familiales : PDF de facture (solde, paiements affectés, montant en lettres) et envoi aux responsables de l’élève ayant une adresse e-mail (file d’envoi, journalisé, réessayable)
- [x] Lien facture ↔ reçu : le reçu PDF liste les factures affectées et le reste non affecté ; facture PDF multi-pages (en-tête répétée)
- [x] Envoi réel vérifié par SMTP de test (message avec pièce jointe PDF)
- [x] Relance d’un envoi de facture familiale : pièce jointe régénérée à partir de l’état actuel ; facture annulée non envoyée
- [x] Accueil connecté : nom réel de l’établissement dans l’affiche par défaut, pastilles de tendance intégrées sans chevauchement, libellés français de toutes les actions du journal
- [x] Mot de passe oublié par e-mail (v2.11.0)
- [x] Bulletin : appréciation de l'enseignant et décision du conseil, impression / PDF (v2.11.0)
- [x] Sauvegarde / restauration et guide de déploiement Windows (v2.11.0)
- [x] Photos d'élèves téléversées de façon sécurisée ; emploi du temps : vue par enseignant et salles en conflit (v2.12.0)
- [~] Paiement en ligne Orange Money / Moov Money : présent dans l'interface mais **désactivé (indisponible)** — intégration réelle à faire (suivi : `SUIVI_FONCTIONNALITES.md`, ligne 1)

lot-a-contrat-licence
## Reste à faire (le détail chiffré est dans `docs/SUIVI_FONCTIONNALITES.md`)
- [ ] Vérifier l'ensemble sur un vrai PostgreSQL + Express installés (les tests ont été exécutés avec un banc de simulation, voir AUDIT_SUIVI ; incohérence avec ETAT_ACTUEL à clarifier)
- [x] `package-lock.json` : présent à la racine du dépôt (constaté le 2026-12-06 dans la liste des fichiers)

## Reste à faire
- [x] Vérifier l'ensemble sur un vrai PostgreSQL + Express installés (v2.23.0 : PostgreSQL 15.20 et Express 4.22.3 / `pg` 8.23.1 réels ; 32 unitaires + 125 d'intégration au vert, migrations 001→035 rejouées sur base vierge)
- [x] `package-lock.json` (v2.23.0 : régénéré par `npm install` avec accès au registre, 88 paquets résolus)
main
- [ ] Paiement en ligne réel (contrat marchand Orange Money / Moov Money, API, notification serveur)
- [x] Permissions fines par module et par rôle, configurables par l'administrateur (v2.13.0)
- [x] Portail parent limité aux enfants rattachés (v2.14.0)
- [x] Export PDF serveur des bulletins (v2.15.0)
- [x] Notifications aux parents par SMS, WhatsApp et e-mail : envoi groupé, alerte d'absence, préférences (v2.16.0)
- [x] Affichage sur téléphone : menu en panneau, en-tête et barres d'outils adaptés (v2.22.0)
- [x] Aide & Support : écran réel (contact du support configurable, informations de diagnostic, copie) — plus de mention « À venir » (v2.23.0)
- [x] Affiche d'accueil sur téléphone : image au-dessus, texte en dessous, plus de superposition (v2.23.0)
- [x] Vie scolaire : discipline (Art. 22), calendrier et événements (Art. 31), tickets de demandes et d'incidents (Art. 34) — migration 036 (v2.24.0)
- [x] PWA : saisie des présences hors ligne, synchronisation idempotente au retour du réseau, arbitrage explicite des conflits, correction d'une présence (`PATCH /api/attendances/:id`) — migration 037 (v2.25.0)
- [x] Sécurité : journal de consultation des dossiers de mineurs (Art. 71), gestion des consentements (Art. 60), limitation de débit partagée entre instances, audit des dépendances exploitable en intégration — migrations 038 et 039 (v2.26.0)
- [x] Exports Excel (CSV) des élèves, notes et paiements (v2.21.0)
- [x] Reçus de paiement en PDF avec montant en lettres, côté administration et portail parent (v2.20.0)
- [x] Audit de sécurité final et plafond journalier de SMS / WhatsApp (v2.19.0)
- [x] PDF des factures et avoirs joints aux e-mails + téléchargement (v2.18.0)
- [x] Rappels d'impayés aux parents (manuel et automatique) par SMS, WhatsApp, e-mail (v2.17.0)
- [x] Présences **hors connexion** (§8.5) : appel de classe sur l'appareil, file locale sans donnée nominative, synchronisation idempotente, arbitrage explicite des conflits, correction d'une présence (v2.25.0)
- [ ] Notifications : fournisseur réel à configurer (compte Twilio, numéro expéditeur, modèles WhatsApp approuvés par Meta pour écrire hors fenêtre de 24 h)
- [x] Vie scolaire — **discipline** (Art. 22) : incidents par élève, gravité, sanction avec période, historique et classement (v2.24.0)
- [x] Vie scolaire — **calendrier et événements** (Art. 31) : événements datés, catégories, classe et public concernés, vue par période, prochains événements (v2.24.0)
- [x] Vie scolaire — **tickets de demandes et d'incidents** (Art. 34) : référence TCK-000001 par établissement, priorité, affectation, fil de messages, cycle de statuts (v2.24.0)

## Risques
- Données de mineurs : le journal de consultation et les consentements sont en place (v2.26.0). Restent à traiter : cookie `HttpOnly` à la place de `localStorage`, politiques PostgreSQL par ligne, authentification renforcée du Superadmin, test d'intrusion par un tiers.
- Jeton stocké dans le navigateur (`localStorage`) : acceptable avec la CSP stricte ; à remplacer par un cookie `HttpOnly` si l'exposition l'exige.
