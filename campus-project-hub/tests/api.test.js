'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

const ADMIN = 'projectadmin@kristujayanti.com';
const SANTOSH = '26mcaa41@kristujayanti.com';
const PREM = '26mcaa42@kristujayanti.com';
const MINE = '26mcaa45@kristujayanti.com';
const proj = (over = {}) => ({
  title: 'Smart Attendance System', domain: 'Campus systems',
  abstract: 'QR code check-in for classes with shortage alerts for students and faculty reports.', ...over,
});

test('login: seeded users only, forced password change, no enumeration', async (t) => {
  const s = await startApp(); t.after(s.close);
  const unknown = await s.call('POST', '/api/auth/login', { body: { email: 'nobody@kristujayanti.com', password: 'Whatever123' } });
  const wrongPw = await s.call('POST', '/api/auth/login', { body: { email: MINE, password: 'Wrong-pass-1' } });
  assert.equal(unknown.status, 401); assert.equal(wrongPw.status, 401);
  assert.equal(unknown.data.error, wrongPw.data.error);

  const ok = await s.call('POST', '/api/auth/login', { body: { email: MINE.toUpperCase(), password: s.SEED_PW } });
  assert.equal(ok.status, 200); assert.equal(ok.data.user.mustChangePassword, true);
  assert.equal(ok.data.user.passwordHash, undefined);
  // blocked until the password is changed
  assert.equal((await s.call('GET', '/api/dashboard', { token: ok.data.token })).status, 403);
  assert.equal((await s.call('GET', '/api/me', { token: ok.data.token })).status, 200);
  const bad = await s.call('POST', '/api/auth/change-password', { token: ok.data.token, body: { currentPassword: s.SEED_PW, newPassword: 'short' } });
  assert.equal(bad.status, 400);
  await s.call('POST', '/api/auth/change-password', { token: ok.data.token, body: { currentPassword: s.SEED_PW, newPassword: 'My-New-Pass-9' } });
  assert.equal((await s.call('GET', '/api/dashboard', { token: ok.data.token })).status, 200);
  assert.equal((await s.call('POST', '/api/auth/login', { body: { email: MINE, password: s.SEED_PW } })).status, 401);   // old password dead
});

test('seeded roster: 1 admin, 5 faculty, 144 students (3 classes of 48), all active', async (t) => {
  const s = await startApp(); t.after(s.close);
  const users = await s.repo.listUsers();
  assert.equal(users.filter((u) => u.role === 'admin').length, 1);
  assert.equal(users.filter((u) => u.role === 'guide').length, 5);
  assert.equal(users.filter((u) => u.role === 'student').length, 144);
  assert.ok(users.every((u) => u.status === 'active'));
  for (const n of ['aishwarya', 'karthik', 'shankar', 'maithili']) assert.ok(users.some((u) => u.email === `${n}@kristujayanti.com`), n);
});

test('registration: outsiders blocked, college email goes to admin, approval mails the student', async (t) => {
  const s = await startApp(); t.after(s.close);
  for (const email of ['someone@gmail.com', 'x@other-university.edu', 'x@kristujayanti.com.evil.org']) {
    const r = await s.call('POST', '/api/auth/register', { body: { name: 'Outsider', email, password: 'Passw0rd-1' } });
    assert.equal(r.status, 400, email);
    assert.equal(await s.repo.findUserByEmail(email), undefined);
  }
  const reg = await s.call('POST', '/api/auth/register', { body: { name: 'New Student', email: '26mcaa49@kristujayanti.com', password: 'Passw0rd-1' } });
  assert.equal(reg.status, 202);
  const early = await s.call('POST', '/api/auth/login', { body: { email: '26mcaa49@kristujayanti.com', password: 'Passw0rd-1' } });
  assert.equal(early.status, 403);                                      // pending: cannot log in
  assert.match(early.data.error, /waiting for admin approval/);
  // registering again for an existing seeded email changes nothing and leaks nothing
  const dup = await s.call('POST', '/api/auth/register', { body: { name: 'Hacker', email: MINE, password: 'Hack3d-pass' } });
  assert.equal(dup.status, 202);
  assert.equal((await s.call('POST', '/api/auth/login', { body: { email: MINE, password: 'Hack3d-pass' } })).status, 401);

  const stud = await s.login(SANTOSH);
  assert.equal((await s.call('GET', '/api/admin/registrations', { token: stud.token })).status, 403);   // not an admin
  assert.equal((await s.call('GET', '/api/admin/registrations')).status, 401);
  const admin = await s.login(ADMIN);
  const list = await s.call('GET', '/api/admin/registrations', { token: admin.token });
  assert.equal(list.data.registrations.length, 1);
  const id = list.data.registrations[0].id;
  assert.equal((await s.call('POST', `/api/admin/registrations/${id}/approve`, { token: admin.token })).status, 200);
  const mail = await s.repo.listMail();
  assert.equal(mail[0].to, '26mcaa49@kristujayanti.com');
  assert.match(mail[0].subject, /approved/);
  const ok = await s.call('POST', '/api/auth/login', { body: { email: '26mcaa49@kristujayanti.com', password: 'Passw0rd-1' } });
  assert.equal(ok.status, 200);
  // approving twice is refused
  assert.equal((await s.call('POST', `/api/admin/registrations/${id}/approve`, { token: admin.token })).status, 404);
});

test('registration: rejected student is mailed, cannot log in, may re-apply', async (t) => {
  const s = await startApp(); t.after(s.close);
  await s.call('POST', '/api/auth/register', { body: { name: 'Late', email: '26mcaa50@kristujayanti.com', password: 'Passw0rd-1' } });
  const admin = await s.login(ADMIN);
  const id = (await s.call('GET', '/api/admin/registrations', { token: admin.token })).data.registrations[0].id;
  await s.call('POST', `/api/admin/registrations/${id}/reject`, { token: admin.token });
  assert.equal((await s.call('POST', '/api/auth/login', { body: { email: '26mcaa50@kristujayanti.com', password: 'Passw0rd-1' } })).status, 403);
  assert.match((await s.repo.listMail())[0].subject, /not approved/);
  await s.call('POST', '/api/auth/register', { body: { name: 'Late', email: '26mcaa50@kristujayanti.com', password: 'Passw0rd-2' } });
  assert.equal((await s.call('GET', '/api/admin/registrations', { token: admin.token })).data.registrations.length, 1);
});

test('faculty accounts are created by the admin only', async (t) => {
  const s = await startApp(); t.after(s.close);
  const stud = await s.login(SANTOSH); const admin = await s.login(ADMIN);
  const body = { name: 'Dr Meera', email: 'meera@kristujayanti.com' };
  assert.equal((await s.call('POST', '/api/admin/faculty', { token: stud.token, body })).status, 403);
  assert.equal((await s.call('POST', '/api/admin/faculty', { token: admin.token, body: { ...body, email: 'meera@gmail.com' } })).status, 400);
  const made = await s.call('POST', '/api/admin/faculty', { token: admin.token, body });
  assert.equal(made.status, 201); assert.ok(made.data.temporaryPassword);
  assert.equal((await s.call('POST', '/api/admin/faculty', { token: admin.token, body })).status, 409);
  const g = await s.login('meera@kristujayanti.com', made.data.temporaryPassword);
  assert.equal(g.status, 200); assert.equal(g.user.role, 'guide');
  assert.equal((await s.call('GET', '/api/admin/users', { token: g.token })).status, 403);
});

test('login is rate limited after 5 wrong passwords', async (t) => {
  const s = await startApp(); t.after(s.close);
  for (let i = 0; i < 5; i++) assert.equal((await s.call('POST', '/api/auth/login', { body: { email: PREM, password: 'wrong-pass-1' } })).status, 401);
  assert.equal((await s.call('POST', '/api/auth/login', { body: { email: PREM, password: s.SEED_PW } })).status, 429);
});

test('team registration: solo or pair, duplicates blocked, admin approval gates the dashboard', async (t) => {
  const s = await startApp(); t.after(s.close);
  const me = await s.login(MINE); const santosh = await s.login(SANTOSH); const admin = await s.login(ADMIN);

  // solo team
  const created = await s.call('POST', '/api/teams', { token: me.token, body: proj({ title: 'Capstone Hub: A Web Platform for Project Teams, Guides and Reviews',
    abstract: 'Role-based portal where students register project teams, admins allocate guides and guides enter review marks.', domain: 'Campus systems' }) });
  assert.equal(created.status, 201); assert.equal(created.data.team.status, 'pending'); assert.equal(created.data.team.members.length, 1);
  assert.equal((await s.call('POST', '/api/teams', { token: me.token, body: proj() })).status, 409);       // one team per student

  // pending project is visible in "registered teams" but NOT on the dashboard
  const reg = await s.call('GET', '/api/teams/registered', { token: santosh.token });
  assert.equal(reg.data.teams.length, 1); assert.equal(reg.data.teams[0].status, 'pending');
  assert.equal((await s.call('GET', '/api/dashboard', { token: santosh.token })).data.teams.length, 0);

  // another student cannot register the same idea
  const check = await s.call('POST', '/api/teams/check', { token: santosh.token, body: { title: 'Project Portal for Teams, Guides and Reviews', abstract: 'Portal for teams guides review marks' } });
  assert.equal(check.data.blocked, true);
  const dupe = await s.call('POST', '/api/teams', { token: santosh.token, body: proj({ title: 'Project Portal for Teams, Guides and Reviews', abstract: 'A portal that registers teams, guides and review marks for project courses.' }) });
  assert.equal(dupe.status, 409); assert.ok(dupe.data.matches.length);

  // a different idea with a partner works
  assert.equal((await s.call('POST', '/api/teams', { token: santosh.token, body: proj({ partnerEmail: 'someone@gmail.com' }) })).status, 400);
  assert.equal((await s.call('POST', '/api/teams', { token: santosh.token, body: proj({ partnerEmail: MINE }) })).status, 409);   // partner already in team
  const pair = await s.call('POST', '/api/teams', { token: santosh.token, body: proj({ partnerEmail: PREM }) });
  assert.equal(pair.status, 201); assert.equal(pair.data.team.members.length, 2);
  const prem = await s.login(PREM);
  assert.equal((await s.call('GET', '/api/teams/mine', { token: prem.token })).data.team.title, 'Smart Attendance System');

  // only the admin can review; approval puts it on the dashboard and mails both members
  assert.equal((await s.call('GET', '/api/admin/teams', { token: santosh.token })).status, 403);
  const pending = await s.call('GET', '/api/admin/teams', { token: admin.token });
  assert.equal(pending.data.teams.length, 2);
  await s.call('POST', `/api/admin/teams/${pair.data.team.id}/approve`, { token: admin.token });
  const dash = await s.call('GET', '/api/dashboard', { token: me.token });
  assert.deepEqual(dash.data.teams.map((x) => x.title), ['Smart Attendance System']);
  assert.deepEqual(dash.data.byDomain, { 'Campus systems': 1 });
  const mails = (await s.repo.listMail()).filter((m) => /project is approved/.test(m.subject));
  assert.deepEqual(mails.map((m) => m.to).sort(), [PREM, SANTOSH].sort());

  // rejection needs a reason, frees the students, and the idea can be re-submitted
  assert.equal((await s.call('POST', `/api/admin/teams/${created.data.team.id}/reject`, { token: admin.token, body: {} })).status, 400);
  await s.call('POST', `/api/admin/teams/${created.data.team.id}/reject`, { token: admin.token, body: { note: 'Too broad, narrow the scope' } });
  assert.equal((await s.call('GET', '/api/teams/mine', { token: me.token })).data.team, null);
  const again = await s.call('POST', '/api/teams', { token: me.token, body: proj({ title: 'Course Feedback and Outcomes Tracker', abstract: 'Feedback forms with CLO-PO mapping and analytics for every course in the programme.' }) });
  assert.equal(again.status, 201);
});

test('only students can register teams; validation errors are reported', async (t) => {
  const s = await startApp(); t.after(s.close);
  const g = await s.login('karthik@kristujayanti.com');
  assert.equal((await s.call('POST', '/api/teams', { token: g.token, body: proj() })).status, 403);
  const me = await s.login(MINE);
  const bad = await s.call('POST', '/api/teams', { token: me.token, body: { title: 'x', abstract: 'y', domain: 'zzz' } });
  assert.equal(bad.status, 400); assert.equal(bad.data.errors.length, 3);
  assert.equal((await s.call('GET', '/api/teams/registered')).status, 401);
});

test('security headers, bad JSON and unknown routes', async (t) => {
  const s = await startApp(); t.after(s.close);
  const res = await fetch(`${s.base}/api/health`);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-powered-by'), null);
  const bad = await fetch(`${s.base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(bad.status, 400);
  assert.equal((await s.call('GET', '/api/nope')).status, 404);
});
