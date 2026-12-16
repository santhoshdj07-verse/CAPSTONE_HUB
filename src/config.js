'use strict';
const crypto = require('node:crypto');

function loadConfig(env = process.env) {
  const prod = env.NODE_ENV === 'production';
  let secret = env.TOKEN_SECRET;
  if (!secret) {
    if (prod) throw new Error('TOKEN_SECRET must be set in production');
    secret = crypto.randomBytes(32).toString('hex');
    console.warn('[config] TOKEN_SECRET not set: using a random one (logins reset on restart)');
  }
  const port = Number(env.PORT) || 3000;
  return {
    port,
    tokenSecret: secret,
    emailDomain: (env.ALLOWED_EMAIL_DOMAIN || 'kristujayanti.com').trim().toLowerCase(),
    appUrl: env.APP_URL || `http://localhost:${port}`,
    seedPassword: env.SEED_PASSWORD || '',
    seedForceChange: env.SEED_FORCE_CHANGE === '1',
    memoryDb: env.MEMORY_DB === '1',
    seedDemoProjects: env.SEED_DEMO_PROJECTS !== '0',   // 12 built-in dummy projects per class on the first start
    trustProxy: env.TRUST_PROXY === '1',   // set to 1 when a hosting platform puts HTTPS in front of the app
    githubToken: env.GITHUB_TOKEN || '',
    seedPerClass: Math.min(50, Math.max(1, Number(env.SEED_PER_CLASS) || 50)),
    smtp: env.SMTP_HOST
      ? {
          host: env.SMTP_HOST,
          port: Number(env.SMTP_PORT) || 587,
          user: env.SMTP_USER || '',
          pass: env.SMTP_PASS || '',
          from: env.SMTP_FROM || 'Capstone Hub <no-reply@localhost>',
        }
      : null,
    db: {
      host: env.DB_HOST || 'localhost',
      port: Number(env.DB_PORT) || 3306,
      user: env.DB_USER || 'hub',
      password: env.DB_PASSWORD || '',
      database: env.DB_NAME || 'campus_hub',
    },
  };
}
module.exports = { loadConfig };
