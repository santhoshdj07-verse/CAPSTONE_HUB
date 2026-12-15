
'use strict';
const { createApp } = require('../src/app');
const { createMemoryRepo } = require('../src/repo/memoryRepo');
const { createMailer } = require('../src/services/mailer');
const { createLimiter } = require('../src/services/ratelimit');
const { seedUsers } = require('../src/services/seed');

const DOMAIN = 'kristujayanti.com';
const SEED_PW = 'Seed-Test-2026';          // test-only value

// Set TEST_MYSQL_HOST (+ TEST_MYSQL_USER/PASSWORD/DB) to run the same tests against a real MySQL/MariaDB.
async function makeRepo() {
  if (!process.env.TEST_MYSQL_HOST) return createMemoryRepo();
  const { createMysqlRepo, ensureDatabase } = require('../src/repo/mysqlRepo');
  const cfg = {
    host: process.env.TEST_MYSQL_HOST,
    port: 3306,
    user: process.env.TEST_MYSQL_USER || 'hub',
    password: process.env.TEST_MYSQL_PASSWORD || '',
    database: process.env.TEST_MYSQL_DB || 'campus_test',
    allowPublicKeyRetrieval: process.env.TEST_MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  };
  // creates missing tables AND adds new columns to an older database (the same path a real restart takes)
  await ensureDatabase(cfg, require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  const repo = createMysqlRepo(cfg);
  await repo.pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of ['password_resets', 'user_photos', 'review_marks', 'review_evidence', 'settings', 'team_members', 'teams', 'outbox', 'users']) await repo.pool.query(`TRUNCATE TABLE ${t}`);
  await repo.pool.query('SET FOREIGN_KEY_CHECKS = 1');
  return repo;
}

async function startApp({ repo, seed = true } = {}) {
  repo = repo || (await makeRepo());
  const config = { tokenSecret: 'test-secret', emailDomain: DOMAIN, appUrl: 'http://test.local' };
  if (seed) await seedUsers(repo, { domain: DOMAIN, password: SEED_PW });
  const mailer = createMailer({ repo, smtp: null });
  const clock = { today: new Date('2026-12-15T10:00:00Z') };
  const fakeCommits = { logins: {}, total: 0 };
  const app = createApp({ repo, config, mailer, limiter: createLimiter(), now: () => clock.today, fetchCommits: async () => fakeCommits });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, path, { token, body } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    return { status: res.status, data };
  }
  // log in and (if needed) complete the forced first-time password change
  async function login(email, password = SEED_PW, newPassword = 'Changed-Pass-1') {
    let r = await call('POST', '/api/auth/login', { body: { email, password } });
    if (r.status !== 200) return r;
    let token = r.data.token;
    if (r.data.user.mustChangePassword) {
      const c = await call('POST', '/api/auth/change-password', { token, body: { currentPassword: password, newPassword } });
      if (c.status !== 200) return c;
    }
    return { status: 200, token, user: r.data.user };
  }
  return { repo, base, call, login, clock, fakeCommits, close: () => { server.close(); if (repo.pool) repo.pool.end(); }, DOMAIN, SEED_PW };
}
module.exports = { startApp, DOMAIN, SEED_PW };
