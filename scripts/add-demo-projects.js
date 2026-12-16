'use strict';
// Adds the 12 built-in demo projects per class to a database that was created earlier (only if it has no teams yet).
//   npm run seed:demo
const fs = require('node:fs');
const path = require('node:path');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch { /* no .env */ }
const { loadConfig } = require('../src/config');
const { createMysqlRepo, ensureDatabase } = require('../src/repo/mysqlRepo');
const { seedDemoProjects } = require('../src/services/demoProjects');

(async () => {
  const config = loadConfig();
  if (config.memoryDb) { console.error('MEMORY_DB=1 is set: remove it from .env first, this script works on the MySQL database.'); process.exit(1); }
  await ensureDatabase(config.db, fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  const repo = createMysqlRepo(config.db);
  const n = await seedDemoProjects(repo, { domain: config.emailDomain, perClass: 50 });
  console.log(n ? `Added ${n} demo projects.` : 'Nothing added: the database already has teams, or the starting accounts are missing.');
  await repo.pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
