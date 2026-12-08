const path = require('path');
const express = require('express');
const session = require('express-session');

const shopRoutes = require('./routes/shop');
const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');

function createApp(config, db) {
  const app = express();

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));

  app.use(express.static(path.join(__dirname, 'public')));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));
  app.use(
    session({
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true },
    })
  );

  app.use((req, res, next) => {
    res.locals.user = req.session.userId
      ? db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(req.session.userId) ||
        null
      : null;
    res.locals.secureMode = config.secureMode;
    next();
  });

  app.use(shopRoutes(config, db));
  app.use(authRoutes(config, db));
  app.use(orderRoutes(config, db));

  app.use((req, res) => {
    res.status(404).render('error', { title: 'Not found', message: 'Page not found.' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Something went wrong.' });
  });

  return app;
}

module.exports = { createApp };
