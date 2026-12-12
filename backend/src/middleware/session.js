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

// POST /auth/logout : efface le cookie (sans exiger de session valide : se déconnecter doit toujours fonctionner).
// Limite connue : le jeton lui-même reste valable jusqu'à son expiration (pas de liste de révocation côté serveur).
function logout(req, res) {
  res.append('Set-Cookie', clearSessionCookie(isSecure(req)));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ data: { logged_out: true } });
}

module.exports = { issueSessionCookie, logout };
