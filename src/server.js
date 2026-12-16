'use strict';
const fs = require('node:fs');
const path = require('node:path');
// Read the .env file (Node 20.12+). Real environment variables (Docker) win over the file.
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch { /* no .env file: defaults are used */ }

const { loadConfig } = require('./config');
const { createApp } = require('./app');
const { createMemoryRepo } = require('./repo/memoryRepo');
const { createMysqlRepo, ensureDatabase } = require('./repo/mysqlRepo');
const { createMailer } = require('./services/mailer');
const { createLimiter } = require('./services/ratelimit');
const { seedUsers } = require('./services/seed');
const { seedDemoProjects } = require('./services/demoProjects');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openRepo(config) {
  if (config.memoryDb) return createMemoryRepo();
  const schema = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  for (let i = 1; ; i++) {                      // wait for MySQL to accept connections
    try { await ensureDatabase(config.db, schema); break; } catch (e) {
      if (i >= 15) {
        console.error(`\nCould not connect to MySQL at ${config.db.host}:${config.db.port} as "${config.db.user}".`);
        console.error(`Reason: ${e.message}\nCheck that MySQL is running and that DB_HOST, DB_USER and DB_PASSWORD in the .env file are right.\n`);
        process.exit(1);
      }
      console.log(`[db] waiting for MySQL (${i}/15): ${e.message}`);
      await sleep(2000);
    }
  }
  return createMysqlRepo(config.db);
}

async function main() {
  const config = loadConfig();
  if (config.memoryDb) {
    console.warn('\n*** WARNING: MEMORY_DB=1 is set (in your .env file). Everything is kept only in memory: all data and ALL PASSWORDS are lost and re-created');
    console.warn('*** every time the server restarts. To keep your data, delete the MEMORY_DB line from .env and run MySQL (see README).\n');
  }
  const repo = await openRepo(config);

  // First start only (empty users table): create the starting accounts.
  if ((await repo.listUsers()).length === 0) {
    const creds = await seedUsers(repo, { domain: config.emailDomain, password: config.seedPassword, forceChange: config.seedForceChange, perClass: config.seedPerClass });
    const lines = ['role,name,email,password', ...creds.map((c) => `${c.role},${c.name},${c.email},${c.password}`)];
    const file = path.join(__dirname, '..', 'seed-credentials.csv');
    let saved = true;
    try { fs.writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600 }); } catch { saved = false; }   // read-only folder (Docker)
    console.log(`\n[seed] Created ${creds.length} accounts. Their passwords (also saved in seed-credentials.csv):`);
    // When the CSV could not be saved (Docker), print everyone: otherwise those passwords would be lost.
    const show = saved ? creds.filter((c) => c.role !== 'student' || /^26mca[abc](45|41|43|46)@/.test(c.email)) : creds;
    for (const c of show) console.log(`  ${c.role.padEnd(8)} ${c.email.padEnd(36)} ${c.password}`);
    if (saved) console.log(`  ... and ${creds.length - show.length} more students: see seed-credentials.csv`);
    else console.log('  (seed-credentials.csv could not be saved here, so every password is listed above. Copy them now, then clear the logs.)');
    console.log('');
    if (config.seedDemoProjects) {
      const n = await seedDemoProjects(repo, { domain: config.emailDomain, perClass: config.seedPerClass });
      if (n) console.log(`[seed] Added ${n} built-in demo projects (12 per class, approved and allocated to the guides).\n`);
    }
  }

  const mailer = createMailer({ repo, smtp: config.smtp });
  const app = createApp({ repo, config, mailer, limiter: createLimiter() });
  app.listen(config.port, () => console.log(`Capstone Hub running at ${config.appUrl} (${config.memoryDb ? 'in-memory data: resets on restart' : `MySQL database "${config.db.database}": data is kept`})`));
}
main().catch((e) => { console.error(e); process.exit(1); });
