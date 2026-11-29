const express = require('express');
const { verifyPassword } = require('../auth/password');

function authRoutes(config, db) {
  const router = express.Router();

  router.get('/login', (req, res) => {
    res.render('login', { title: 'Log in', error: null });
  });

  router.post('/login', (req, res, next) => {
    const username = String(req.body.username || '');
    const password = String(req.body.password || '');

    // Parameterised query. The SQL injection challenge (phase 3) replaces this
    // with a vulnerable/secure pair built on vulns/select.js.
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).render('login', { title: 'Log in', error: 'Invalid username or password.' });
    }

    // New session id on login.
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      res.redirect('/');
    });
  });

  router.post('/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.redirect('/');
    });
  });

  return router;
}

module.exports = authRoutes;
