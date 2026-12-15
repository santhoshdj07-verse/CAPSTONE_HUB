'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../src/services/validators');
const { findSimilar } = require('../src/services/similarity');
const { createLimiter } = require('../src/services/ratelimit');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('../src/auth');

const D = 'kristujayanti.com';

test('college email: exact domain only', () => {
  assert.equal(V.isCollegeEmail('26mcaa45@kristujayanti.com', D), true);
  assert.equal(V.isCollegeEmail('  26MCAA45@KristuJayanti.com ', D), true);
  for (const bad of ['x@gmail.com', 'x@kristujayanti.com.evil.com', 'x@evilkristujayanti.com',
    'x@mail.kristujayanti.com', 'kristujayanti.com', 'a@b@kristujayanti.com', '', null, undefined, 42]) {
    assert.equal(V.isCollegeEmail(bad, D), false, String(bad));
  }
});

test('password policy', () => {
  assert.ok(V.passwordProblems('short1').length);
  assert.ok(V.passwordProblems('allletters').length);
  assert.ok(V.passwordProblems('12345678').length);
  assert.deepEqual(V.passwordProblems('goodPass1'), []);
  for (let i = 0; i < 20; i++) assert.deepEqual(V.passwordProblems(V.generatePassword()), []);
});

test('registration, faculty and project validation', () => {
  assert.equal(V.validateRegistration({ name: 'A', email: 'a@x.com', password: 'x' }, D).ok, false);
  assert.equal(V.validateRegistration({ name: 'Asha', email: '26mcaa01@kristujayanti.com', password: 'Passw0rdX' }, D).ok, true);
  assert.equal(V.validateFaculty({ name: 'Ravi', email: 'ravi@gmail.com' }, D).ok, false);
  assert.equal(V.validateFaculty({ name: 'Ravi', email: 'ravi@kristujayanti.com' }, D).ok, true);
  const p = { title: 'Capstone Hub platform', abstract: 'x'.repeat(40), domain: 'Campus systems' };
  assert.equal(V.validateProject(p).ok, true);
  assert.equal(V.validateProject({ ...p, domain: 'Nope' }).ok, false);
  assert.equal(V.validateProject({ ...p, abstract: 'short' }).ok, false);
});

const capstone = {
  id: 1, domain: 'Campus systems', title: 'Capstone Hub: A Web Platform for Project Teams, Guides and Reviews',
  abstract: 'Role-based portal where students register project teams, admins allocate guides and guides enter review marks.',
};
test('similarity: same idea is blocked, different ideas are not', () => {
  const same = findSimilar({ title: 'Project Portal for Teams, Guides and Reviews', abstract: 'A portal that registers teams, guides and review marks for project courses.' }, [capstone]);
  assert.equal(same[0].level, 'block');
  const different = [
    { title: 'Smart Attendance System', abstract: 'QR code check-in for classes with shortage alerts for students and faculty reports.' },
    { title: 'Blood Donor and Volunteer App', abstract: 'Donor registry with location based alerts for hospitals and volunteers on campus.' },
    { title: 'Canteen Pre-Order and Queue', abstract: 'Students order food from the canteen menu, pay online and skip the queue.' },
    { title: 'Online Examination Portal', abstract: 'Question bank, random tests and auto grading for course exams taken by students.' },
  ];
  for (const d of different) assert.deepEqual(findSimilar(d, [capstone]), [], d.title);
});
test('similarity: ignores nothing but the list it is given (rejected teams are filtered by the caller)', () => {
  assert.deepEqual(findSimilar(capstone, []), []);
});

test('login limiter blocks after max failures and resets', () => {
  let t = 0; const l = createLimiter({ max: 3, windowMs: 1000, now: () => t });
  l.fail('k'); l.fail('k'); assert.equal(l.blocked('k'), false);
  l.fail('k'); assert.equal(l.blocked('k'), true);
  t = 2000; assert.equal(l.blocked('k'), false);
  l.fail('k'); l.reset('k'); assert.equal(l.blocked('k'), false);
});

test('password hashing and tokens', () => {
  const h = hashPassword('abc12345');
  assert.equal(verifyPassword('abc12345', h), true);
  assert.equal(verifyPassword('abc12346', h), false);
  assert.notEqual(h, hashPassword('abc12345'));         // random salt
  const tok = signToken({ uid: 7 }, 's');
  assert.equal(verifyToken(tok, 's').uid, 7);
  assert.equal(verifyToken(tok, 'other'), null);
  assert.equal(verifyToken(tok.slice(0, -2) + 'xx', 's'), null);
  assert.equal(verifyToken(signToken({ uid: 7 }, 's', -10), 's'), null);   // expired
});
