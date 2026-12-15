'use strict';
// Checks your SMTP settings by sending one real email.   Usage:  npm run mail:test -- you@example.com
const fs = require('node:fs');
const path = require('node:path');
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const { loadConfig } = require('../src/config');
const { createMailer } = require('../src/services/mailer');

(async () => {
  const to = process.argv[2];
  const config = loadConfig(process.env);
  if (!to) { console.error('Give the address to send to:  npm run mail:test -- you@example.com'); process.exit(2); }
  if (!config.smtp) { console.error('SMTP is not set. Fill SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM in .env first.'); process.exit(2); }
  const saved = [];
  const mailer = createMailer({ repo: { addMail: async (m) => saved.push(m) }, smtp: config.smtp });
  const r = await mailer.send(to, 'Capstone Hub: test email', `This is a test from Capstone Hub.\nIf you can read this, SMTP works.\nSent ${new Date().toISOString()}`);
  if (r.sent) console.log(`OK: email sent to ${to} through ${config.smtp.host}:${config.smtp.port}. Check the inbox (and spam).`);
  else { console.error(`FAILED: ${r.error}`); process.exit(1); }
})();
