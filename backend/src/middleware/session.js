// Session par cookie HttpOnly : émission à la connexion et déconnexion.
//
// Mode de transition : à la connexion, le serveur pose le cookie ET renvoie toujours le jeton dans la réponse JSON,
// pour que l'interface actuelle (qui le range dans le navigateur) continue de fonctionner. Quand l'interface sera passée
// au cookie seul, définir AUTH_TOKEN_IN_BODY=false : le jeton n'est alors plus renvoyé dans le corps de la réponse.
//
// Attribut Secure : posé si la requête est en HTTPS (req.secure, qui exige TRUST_PROXY=true derrière un proxy comme Render)
// OU si NODE_ENV=production (la production est toujours servie en HTTPS) ; ainsi un oubli de TRUST_PROXY ne produit pas
// un cookie envoyable en clair.

const config = require('../config');
const db = require('../utils/db');
const { sessionCookie, clearSessionCookie } = require('../utils/cookies');

const isSecure = (req) => !!req.secure || config.isProd;

// À monter AVANT le routeur /auth, sur POST /auth/login : enveloppe res.json pour poser le cookie après une connexion réussie.
function issueSessionCookie(req, res, next) {
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200 && body && body.data && body.data.token) {
      res.append('Set-Cookie', sessionCookie(body.data.token, body.data.expires_in, isSecure(req)));
      res.setHeader('Cache-Control', 'no-store');
      if (process.env.AUTH_TOKEN_IN_BODY === 'false') delete body.data.token;
    }
    return json(body);
  };
  next();
}

// POST /auth/logout : efface le cookie et termine la session côté serveur (le jeton cesse d'être accepté).
// Sans session valide, se déconnecter fonctionne quand même. Les anciens jetons sans identifiant de session
// restent valables jusqu'à leur expiration.
async function logout(req, res) {
  if (req.user && req.user.sessionId) {
    try {
      await db.query('UPDATE user_sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL',
        [req.user.sessionId, req.user.id]);
    } catch (e) { console.error('[sessions] fin de session impossible :', e.message); }
  }
  res.append('Set-Cookie', clearSessionCookie(isSecure(req)));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ data: { logged_out: true } });
}

module.exports = { issueSessionCookie, logout };
