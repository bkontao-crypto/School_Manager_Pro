# Lot C — Sécurité : cookie de session HttpOnly et journal de consultation des dossiers d'élèves

**Branche :** `lot-a-contrat-licence` (commune avec les lots A et B) — **Date :** 2026-12-06  
**Statut :** développé côté serveur, **non testé**. Aucune migration. L'interface n'est pas migrée.

## Ce que fait le lot

1. **Cookie de session HttpOnly.** À la connexion réussie, le serveur pose le cookie `smp_session` (HttpOnly, SameSite=Strict, Secure en HTTPS, durée du jeton). Le jeton est lu dans l'en-tête `Authorization: Bearer` (comportement historique, prioritaire) ou, à défaut, dans ce cookie.
2. **Protection CSRF des requêtes par cookie.** Une requête qui s'authentifie par cookie et qui modifie des données doit porter l'en-tête `X-Requested-With: smp` et, si elle envoie `Origin`, celui-ci doit être le site lui-même ; sinon 403 `csrf`. La lecture n'est pas concernée. Les requêtes avec `Authorization: Bearer` ne sont pas concernées.
3. **Déconnexion.** `POST /api/auth/logout` efface le cookie (sans exiger de session valide).
4. **Mode de transition.** Le jeton reste renvoyé dans le corps de la réponse de connexion, pour que l'interface actuelle continue de fonctionner. Quand l'interface sera migrée, définir `AUTH_TOKEN_IN_BODY=false` : le jeton n'est alors plus renvoyé dans la réponse.
5. **Journal de consultation des dossiers d'élèves (Art. 55 et 60).** Chaque consultation réussie (réponse 200) de `GET /api/students/:id` ou `/api/students/:id/<section>` est tracée dans le journal d'audit (`student.view`, avec la section), pour tous les rôles. Une même consultation répétée par le même utilisateur dans les 10 minutes n'est tracée qu'une fois (cache en mémoire, par instance du serveur). L'écriture du journal ne bloque jamais la réponse.

## Fichiers

- Ajoutés : `backend/src/utils/cookies.js`, `backend/src/utils/consultationRules.js`, `backend/src/utils/consultationLog.js`, `backend/src/middleware/session.js`, `tests/unit/security-session.test.js`.
- Modifiés : `backend/src/middleware/auth.js` (lecture du cookie, CSRF), `backend/src/index.js` (montage), `package.json` (script `test`).

## Procédure de vérification (sur votre machine, après les lots A et B)

1. `npm run backup`, puis `git checkout lot-a-contrat-licence`.
2. `npm test` : attendu, tous les tests passent, dont `security-session.test.js` (8 tests).
3. `npm run test:integration` (après `npm run migrate` des migrations 036 et 037 sur une copie de la base) : l'authentification par en-tête Bearer ne change pas.
4. Manuel (avec `curl -i` ou un client HTTP) :
   - (a) `POST /api/auth/login` : la réponse contient `Set-Cookie: smp_session=…; HttpOnly; SameSite=Strict` ;
   - (b) `GET /api/auth/me` avec seulement le cookie (sans en-tête Authorization) → 200 ;
   - (c) `POST` d'écriture avec seulement le cookie, sans `X-Requested-With: smp` → 403 `csrf` ; avec l'en-tête → traité normalement ;
   - (d) `POST /api/auth/logout` : la réponse efface le cookie (`Max-Age=0`) ;
   - (e) ouvrir une fiche élève (`GET /api/students/:id`) deux fois de suite : le journal contient une seule ligne `student.view` ; avec un autre utilisateur, une ligne de plus ;
   - (f) avec `AUTH_TOKEN_IN_BODY=false`, la réponse de connexion ne contient plus `token` et la session fonctionne par cookie.

## Retour arrière

Annuler la fusion du lot. Aucune migration, aucune donnée modifiée. Un cookie déjà posé dans un navigateur expire seul à la fin du jeton.

## Limites et reste à faire

- **L'interface (`frontend/app.js`, 227 Ko) n'est pas modifiée** : elle range encore le jeton dans `localStorage`, donc le risque visé (vol du jeton par un script injecté) n'est pas encore supprimé. À faire : stocker la session uniquement par cookie, envoyer `X-Requested-With: smp` sur chaque appel, appeler `POST /api/auth/logout`, retirer le jeton de `localStorage`, puis activer `AUTH_TOKEN_IN_BODY=false`.
- Le journal ne couvre que les dossiers d'élèves. Les autres dossiers sensibles (RH, discipline, informations médicales) et le portail parent ne sont pas tracés.
- Le dédoublonnage des traces est en mémoire : après un redémarrage, ou avec plusieurs instances, une consultation peut être tracée plus d'une fois.
- Les nouveaux libellés d'actions du journal (`student.view`) s'affichent bruts dans l'écran du journal.
- Les journaux ne sont pas protégés contre la modification par un administrateur de base de données (Art. 55) : non traité.
