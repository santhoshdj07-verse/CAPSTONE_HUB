'use strict';
/**
 * Every email is saved in the outbox table (the admin can read it in the panel).
 * If SMTP_* settings exist it is also really sent with nodemailer.
 */
function createMailer({ repo, smtp }) {
  let transport = null;
  if (smtp) {
    const nodemailer = require('nodemailer');
    transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
  }
  return {
    async send(to, subject, text) {
      let sent = false;
      let error = null;
      if (transport) {
        try {
          await transport.sendMail({ from: smtp.from, to, subject, text });
          sent = true;
        } catch (e) {
          error = String(e.message || e).slice(0, 250);
        }
      }
      await repo.addMail({ to, subject, body: text, sent, error });
      return { sent, error };
    },
  };
}
module.exports = { createMailer };
