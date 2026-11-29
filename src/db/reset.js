// Rebuild the database from seed data. Stop the app first.
//   Local:  npm run reset
//   Docker: docker compose down && docker compose run --rm --no-deps app npm run reset
const fs = require('fs');
const { loadConfig } = require('../config');
const { openDb } = require('./index');
const { seed } = require('./seed');

const { dbPath } = loadConfig();

for (const suffix of ['', '-wal', '-shm']) {
  fs.rmSync(dbPath + suffix, { force: true });
}

const db = openDb(dbPath);
seed(db);
db.close();
console.log(`Database reset: ${dbPath}`);
