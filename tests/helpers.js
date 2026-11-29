const { loadConfig } = require('../src/config');
const { openDb } = require('../src/db');
const { seed } = require('../src/db/seed');
const { createApp } = require('../src/app');

// Fresh app with an in-memory database for each test file.
function makeApp(env = {}) {
  const config = loadConfig({ DB_PATH: ':memory:', ...env });
  const db = openDb(':memory:');
  seed(db);
  return { app: createApp(config, db), db, config };
}

module.exports = { makeApp };
