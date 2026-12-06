// Session par cookie HttpOnly : émission à la connexion et déconnexion.
//
// Mode de transition : à la connexion, le serveur pose le cookie ET renvoie toujours le jeton dans la réponse JSON,
// pour que l'interface actuelle (qui le range dans le navigateur) continue de fonctionner. Quand l'interface sera passée
// au cookie seul, définir AUTH_TOKEN_IN_BODY=false : le jeton n'est alors plus renvoyé dans le corps de la réponse.

const { sessionCookie, clearSessionCookie } = require('../utils/cookies');

// À monter AVANT le routeur /auth, sur POST /auth/login : enveloppe res.json pour poser le cookie après une connexion réussie.
function issueSessionCookie(req, res, next) {
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200 && body && body.data && body.data.token) {
      res.append('Set-Cookie', sessionCookie(body.data.token, body.data.expires_in, req.secure));
      res.setHeader('Cache-Control', 'no-store');
      if (process.env.AUTH_TOKEN_IN_BODY === 'false') delete body.data.token;
    }
    return json(body);
  };
  next();
}

// POST /auth/logout : efface le cookie (sans exiger de session valide : se déconnecter doit toujours fonctionner).
function logout(req, res) {
  res.append('Set-Cookie', clearSessionCookie(req.secure));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ data: { logged_out: true } });
}

module.exports = { issueSessionCookie, logout };
