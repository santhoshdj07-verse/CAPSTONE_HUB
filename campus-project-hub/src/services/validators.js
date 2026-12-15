'use strict';
const crypto = require('node:crypto');

const DOMAINS = Object.freeze([
  'Campus systems',
  'Education tools',
  'Agile and DevOps tooling',
  'Community and health',
  'Business and everyday',
  'Data and AI',
  'Other',
]);

const EMAIL_RE = /^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const clean = (v) => (typeof v === 'string' ? v.trim() : '');
const normEmail = (v) => clean(v).toLowerCase();

/** True only for a well-formed address whose domain is exactly the college domain. */
function isCollegeEmail(value, domain) {
  const e = normEmail(value);
  if (e.length > 120 || !EMAIL_RE.test(e)) return false;
  return e.endsWith('@' + domain);
}

function passwordProblems(pw) {
  const p = [];
  if (typeof pw !== 'string' || pw.length < 8) p.push('Password must be at least 8 characters');
  else {
    if (pw.length > 100) p.push('Password must be at most 100 characters');
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) p.push('Password must contain a letter and a digit');
  }
  return p;
}

function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  for (;;) {
    let out = '';
    for (const b of crypto.randomBytes(12)) out += chars[b % chars.length];
    if (passwordProblems(out).length === 0) return out;
  }
}

// Student ids look like 26mcaa45: year, "mca", section letter, number 01-50 (one class = 50 students).
const STUDENT_ID_RE = /^\d{2}mca[a-c](0[1-9]|[1-4]\d|50)@/;
const isStudentEmail = (e) => STUDENT_ID_RE.test(normEmail(e));

function validateRegistration(body, domain) {
  const errors = [];
  const name = clean(body && body.name);
  const email = normEmail(body && body.email);
  const password = body && body.password;
  if (name.length < 2 || name.length > 80) errors.push('Name must be 2-80 characters');
  if (!isCollegeEmail(email, domain)) errors.push(`Use your college email (ending @${domain})`);
  else if (!isStudentEmail(email)) errors.push('Student email must look like 26mcaa01@' + domain + ' (section a, b or c, number 01 to 50)');
  errors.push(...passwordProblems(password));
  return { ok: errors.length === 0, errors, value: { name, email, password } };
}

function validateFaculty(body, domain) {
  const errors = [];
  const name = clean(body && body.name);
  const email = normEmail(body && body.email);
  const password = body && body.password ? body.password : '';
  if (name.length < 2 || name.length > 80) errors.push('Name must be 2-80 characters');
  if (!isCollegeEmail(email, domain)) errors.push(`Faculty email must end with @${domain}`);
  if (password) errors.push(...passwordProblems(password));
  return { ok: errors.length === 0, errors, value: { name, email, password } };
}

function validateProject(body) {
  const errors = [];
  const title = clean(body && body.title);
  const abstract = clean(body && body.abstract);
  const domain = clean(body && body.domain);
  const partnerEmail = normEmail(body && body.partnerEmail);
  if (title.length < 5 || title.length > 120) errors.push('Project title must be 5-120 characters');
  if (abstract.length < 30 || abstract.length > 1000) errors.push('Abstract must be 30-1000 characters');
  if (!DOMAINS.includes(domain)) errors.push('Choose a project domain from the list');
  if (partnerEmail && !EMAIL_RE.test(partnerEmail)) errors.push('Partner email is not valid');
  return { ok: errors.length === 0, errors, value: { title, abstract, domain, partnerEmail } };
}

module.exports = {
  DOMAINS, clean, normEmail, isCollegeEmail, isStudentEmail, passwordProblems, generatePassword,
  validateRegistration, validateFaculty, validateProject,
};
