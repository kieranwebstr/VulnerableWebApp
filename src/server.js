const { loadConfig, assertSafeBind } = require('./config');
const { openDb } = require('./db');
const { seed } = require('./db/seed');
const { createApp } = require('./app');

const config = loadConfig();
assertSafeBind(config);

const db = openDb(config.dbPath);
seed(db);

const app = createApp(config, db);
app.listen(config.port, config.host, () => {
  console.log('==================================================================');
  console.log(' INTENTIONALLY VULNERABLE TRAINING APP. Do not expose to a network.');
  console.log('==================================================================');
  if (config.allowNonLoopback) {
    // Docker setup: the app listens on all interfaces inside the container, but it
    // is only attached to an internal network. The gateway container publishes it
    // on the host's 127.0.0.1 only.
    console.log(`Listening on ${config.host}:${config.port} inside the container.`);
    console.log('Open http://127.0.0.1:3000 on your own machine (loopback only).');
  } else {
    console.log(`Listening on http://${config.host}:${config.port}`);
  }
  console.log(`Mode: ${config.secureMode ? 'SECURE (fixes enabled)' : 'VULNERABLE'}`);
});
