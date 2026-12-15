'use strict';
const { hashPassword } = require('../auth');
const { generatePassword } = require('./validators');

// DUMMY roster for development: 3 classes (sections A, B, C). The server seeds ids 01-50 per class (SEED_PER_CLASS, default 50);
// set it to 48 to leave ids 49 and 50 free for showing the "request access" flow. Tests use 48. Edit names here.
const NAMED = {
  A: { 45: 'Jarvis', 41: 'Santosh', 42: 'Prem', 40: 'Divya Menon' },
  B: { 43: 'Ebenezer', 44: 'Vinay Kumar', 48: 'Ananya Reddy' },
  C: { 46: 'Arvind', 47: 'Yoanika', 39: 'Rohan Nair' },
};
const FIRST = ['Aarav', 'Diya', 'Kavya', 'Rahul', 'Sneha', 'Manoj', 'Pooja', 'Nikhil', 'Meera', 'Varun', 'Anjali', 'Rohit', 'Lakshmi', 'Sanjay', 'Bhavana', 'Harish'];
const LAST = ['Shetty', 'Gowda', 'Iyer', 'Pillai', 'Kumar', 'Rao', 'Naik', 'Hegde', 'Bhat', 'Joseph', 'Mathew', 'Shah'];
const SECTIONS = ['A', 'B', 'C'];
const PER_CLASS = 48;
function buildStudents(perClass = PER_CLASS) {
  const out = [];
  SECTIONS.forEach((sec, si) => {
    for (let n = 1; n <= perClass; n++) {
      const name = NAMED[sec][n] || `${FIRST[(n * 5 + si * 3) % FIRST.length]} ${LAST[(n * 7 + si) % LAST.length]}`;
      out.push([name, `26mca${sec.toLowerCase()}${String(n).padStart(2, '0')}`]);
    }
  });
  return out;
}
const STUDENTS = buildStudents();
const FACULTY = [
  ['Aishwarya', 'aishwarya'],
  ['Karthik', 'karthik'],
  ['Shankar', 'shankar'],
  ['Ebenezer (Faculty)', 'ebenezer.faculty'],
  ['Maithili', 'maithili'],
];
const ADMIN = ['Project Admin', 'projectadmin'];

/**
 * Creates the starting accounts. Every one is already active (approved).
 * If `password` is empty, each account gets its own random password.
 * `forceChange` makes each account choose a new password at first login.
 * Returns the list so it can be shown once.
 */
async function seedUsers(repo, { domain, password, forceChange = true, perClass = PER_CLASS }) {
  const creds = [];
  const sharedHash = password ? hashPassword(password) : null;   // one shared password (tests/dev): hash it once, it is slow on purpose
  const add = async (name, local, role) => {
    const pw = password || generatePassword();
    const email = `${local}@${domain}`;
    await repo.addUser({ name, email, role, passwordHash: sharedHash || hashPassword(pw), status: 'active', mustChangePassword: forceChange });
    creds.push({ name, email, role, password: pw });
  };
  await add(ADMIN[0], ADMIN[1], 'admin');
  for (const [n, l] of FACULTY) await add(n, l, 'guide');
  for (const [n, l] of buildStudents(perClass)) await add(n, l, 'student');
  return creds;
}
module.exports = { seedUsers, STUDENTS, FACULTY, ADMIN };
