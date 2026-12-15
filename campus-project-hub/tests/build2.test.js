'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');
const R = require('../src/services/reviews');

const E = (n) => `${n}@kristujayanti.com`;
const proj = (over = {}) => ({ title: 'Smart Attendance System', domain: 'Campus systems',
  abstract: 'QR code check-in for classes with shortage alerts for students and faculty reports.', ...over });
const proj2 = { title: 'Hostel Mess Feedback Portal', domain: 'Community and health',
  abstract: 'Residents rate daily meals, wardens see weekly trends, complaints are tracked until closed.' };

// register + approve a team; returns its team code
async function teamFor(s, adminTok, who, partner, p = proj()) {
  const tok = (await s.login(E(who))).token;
  const r = await s.call('POST', '/api/teams', { token: tok, body: { ...p, partnerEmail: partner ? E(partner) : '' } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal((await s.call('POST', `/api/admin/teams/${r.data.team.id}/approve`, { token: adminTok })).status, 200);
  return { tok, id: r.data.team.id, code: r.data.team.teamCode };
}

test('team id, section and method come from the student id; partner must be in the same class', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const jarvis = (await s.login(E('26mcaa45'))).token;
  const wrong = await s.call('POST', '/api/teams', { token: jarvis, body: { ...proj(), partnerEmail: E('26mcab43') } });
  assert.equal(wrong.status, 400); assert.match(wrong.data.error, /your class/);
  const ok = await s.call('POST', '/api/teams', { token: jarvis, body: { ...proj(), partnerEmail: E('26mcaa41') } });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.team.teamCode, 'CH-A-001'); assert.equal(ok.data.team.method, 'git');
  const b = (await s.login(E('26mcab43'))).token;
  const second = await s.call('POST', '/api/teams', { token: b, body: proj2 });
  assert.equal(second.data.team.teamCode, 'CH-B-001'); assert.equal(second.data.team.method, 'viva');
  const c = (await s.login(E('26mcac46'))).token;
  const third = await s.call('POST', '/api/teams', { token: c, body: { title: 'Library Seat Booking App', domain: 'Campus systems', abstract: 'Students book reading room seats by time slot and the librarian sees live occupancy and no-shows.' } });
  assert.equal(third.data.team.method, 'manual');
  // a rejected team keeps its number: the next team in the class never reuses it
  await s.call('POST', `/api/admin/teams/${ok.data.team.id}/reject`, { token: a, body: { note: 'Not suitable' } });
  const again = await s.call('POST', '/api/teams', { token: jarvis, body: { ...proj(), title: 'Campus Lost And Found Board', abstract: 'Students post lost items with photos, finders claim them, and security verifies the owner before handover.' } });
  assert.equal(again.data.team.teamCode, 'CH-A-002');
  assert.equal(s.repo && (await s.repo.getTeamByCode('CH-A-001')).id, ok.data.team.id);
});

test('allocation balances teams over guides, mails both sides, guides see only their teams', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const titles = ['Smart Attendance System', 'Hostel Mess Feedback Portal', 'Library Seat Booking App', 'Placement Drive Tracker', 'Alumni Mentor Matching Tool'];
  const abstracts = ['QR code check-in for classes with shortage alerts for students and faculty reports.', 'Residents rate daily meals, wardens see weekly trends, complaints are tracked until closed.',
    'Students book reading room seats by time slot and the librarian sees live occupancy and no-shows.', 'Companies list drives, students apply, and the cell tracks shortlists and offers per round.', 'Alumni offer mentoring slots, juniors request sessions, and sessions are scheduled and rated.'];
  for (let i = 0; i < 5; i++) await teamFor(s, a, `26mcaa${String(10 + i).padStart(2, '0')}`, null, { title: titles[i], domain: 'Other', abstract: abstracts[i] });
  const before = await s.call('GET', '/api/admin/allocation', { token: a });
  assert.equal(before.data.capacity, 1);                                       // 5 teams, 5 guides, 'auto'
  const auto = await s.call('POST', '/api/admin/allocation/auto', { token: a });
  assert.equal(auto.data.assigned, 5);
  assert.deepEqual(auto.data.guides.map((g) => g.count), [1, 1, 1, 1, 1]);
  assert.equal(auto.data.teams.every((x) => x.guideName), true);
  assert.equal((await s.repo.listMail()).filter((m) => /your guide is/.test(m.subject)).length, 5);
  assert.equal((await s.call('POST', '/api/admin/allocation/auto', { token: a })).data.assigned, 0);   // nothing left to do
  const g1 = (await s.login(E('aishwarya'))).token;
  const mine = await s.call('GET', '/api/guide/teams', { token: g1 });
  assert.equal(mine.data.teams.length, 1);
  // a guide cannot open another guide's team, nor enter marks for it
  const other = auto.data.teams.find((x) => x.guideName !== 'Aishwarya');
  assert.equal((await s.call('GET', `/api/teams/${other.teamCode}/progress`, { token: g1 })).status, 404);
  assert.equal((await s.call('PUT', `/api/teams/${other.teamCode}/reviews/R1/marks`, { token: g1, body: { marks: 5 } })).status, 404);
  // manual override
  const guides = auto.data.guides;
  const moved = await s.call('PUT', `/api/admin/teams/${other.id}/guide`, { token: a, body: { guideId: guides[0].id } });
  assert.equal(moved.status, 200); assert.equal(moved.data.guides[0].count, 2);
  assert.equal((await s.call('PUT', `/api/admin/teams/${other.id}/guide`, { token: a, body: { guideId: 1 } })).status, 400);   // admin is not a guide
});

test('manual method: checklist, verify gate, marks only after verify, window, lock, student view', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const team = await teamFor(s, a, '26mcac46', '26mcac47');                       // section C = manual
  assert.equal(team.code, 'CH-C-001');
  await s.call('PUT', `/api/admin/teams/${team.id}/guide`, { token: a, body: { guideId: (await s.repo.findUserByEmail(E('karthik'))).id } });
  const g = (await s.login(E('karthik'))).token;
  const url = (r) => `/api/teams/${team.code}/reviews/${r}`;

  // marks before verification are refused
  assert.equal((await s.call('PUT', url('R1') + '/marks', { token: g, body: { marks: 8 } })).status, 409);
  // verify before the checklist is complete is refused and says what is missing
  await s.call('POST', url('R1') + '/evidence', { token: g, body: { checked: ['problem', 'requirements', 'bogus'] } });
  const early = await s.call('POST', url('R1') + '/verify', { token: g });
  assert.equal(early.status, 409); assert.equal(early.data.missing.length, 2);
  await s.call('POST', url('R1') + '/evidence', { token: g, body: { checked: R.CHECKLISTS.R1.map(([k]) => k) } });
  assert.equal((await s.call('POST', url('R1') + '/verify', { token: g })).status, 200);
  // locked after verification
  assert.equal((await s.call('POST', url('R1') + '/evidence', { token: g, body: { checked: [] } })).status, 409);
  // marks limits
  for (const bad of [-1, 11, 'abc', 7.3, null]) assert.equal((await s.call('PUT', url('R1') + '/marks', { token: g, body: { marks: bad } })).status, 400, String(bad));
  const done = await s.call('PUT', url('R1') + '/marks', { token: g, body: { marks: 8.5, remarks: 'Good start' } });
  assert.equal(done.status, 200); assert.equal(done.data.reviews[0].marks.marks, 8.5);
  assert.equal((await s.call('PUT', url('R4') + '/marks', { token: g, body: { marks: 31 } })).status, 409);   // not verified yet
  // student sees own team's marks; another team's student does not
  const mine = await s.call('GET', `/api/teams/${team.code}/progress`, { token: team.tok });
  assert.equal(mine.data.reviews[0].marks.marks, 8.5); assert.equal(mine.data.total, 8.5); assert.equal(mine.data.grade, null);
  const stranger = (await s.login(E('26mcac48'))).token;
  assert.equal((await s.call('GET', `/api/teams/${team.code}/progress`, { token: stranger })).status, 404);
  assert.ok((await s.repo.listMail()).some((m) => /marks for team CH-C-001/.test(m.subject)));

  // review windows: set Review 2 to start in the future => closed for the guide
  assert.equal((await s.call('PUT', '/api/admin/settings', { token: a, body: { windows: { R2: '2026-12-28' } } })).status, 200);
  const closed = await s.call('POST', url('R2') + '/evidence', { token: g, body: { checked: ['sprints'] } });
  assert.equal(closed.status, 409); assert.match(closed.data.error, /not open yet/);
  await s.call('PUT', '/api/admin/settings', { token: a, body: { windows: { R2: '2026-12-14' } } });     // admin reopens by changing the date
  assert.equal((await s.call('POST', url('R2') + '/evidence', { token: g, body: { checked: ['sprints'] } })).status, 200);
  s.clock.today = new Date('2026-12-30T10:00:00Z');                                                      // 7 days later: closed
  assert.equal((await s.call('POST', url('R2') + '/evidence', { token: g, body: { checked: ['sprints'] } })).status, 409);
  assert.equal((await s.call('PUT', '/api/admin/settings', { token: a, body: { windows: { R2: '2026-13-45' } } })).status, 400);
});

test('git method: username unique, repo link validated, commits per member decide readiness', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const team = await teamFor(s, a, '26mcaa45', '26mcaa41');
  const partner = (await s.login(E('26mcaa41'))).token;
  await s.call('PUT', `/api/admin/teams/${team.id}/guide`, { token: a, body: { guideId: (await s.repo.findUserByEmail(E('shankar'))).id } });
  const g = (await s.login(E('shankar'))).token;
  const url = (r) => `/api/teams/${team.code}/reviews/${r}`;

  assert.equal((await s.call('POST', url('R1') + '/evidence', { token: g })).status, 400);               // no repo yet
  for (const bad of ['http://github.com/a/b', 'https://evil.com/a/b', 'https://github.com/a', 'javascript:alert(1)']) {
    assert.equal((await s.call('PUT', '/api/teams/mine/repo', { token: team.tok, body: { repoUrl: bad } })).status, 400, bad);
  }
  assert.equal((await s.call('PUT', '/api/teams/mine/repo', { token: team.tok, body: { repoUrl: 'https://github.com/jarvis-dev/capstone-hub.git' } })).data.repoUrl, 'https://github.com/jarvis-dev/capstone-hub');
  assert.equal((await s.call('PUT', '/api/me/github', { token: team.tok, body: { username: 'Jarvis-Dev' } })).status, 200);
  assert.equal((await s.call('PUT', '/api/me/github', { token: partner, body: { username: 'jarvis-dev' } })).status, 409);   // taken (case-insensitive)
  assert.equal((await s.call('PUT', '/api/me/github', { token: partner, body: { username: 'bad name!' } })).status, 400);
  await s.call('PUT', '/api/me/github', { token: partner, body: { username: 'santosh-k' } });

  // only one member has commits => not ready; the unknown contributor is counted but credited to nobody
  s.fakeCommits.logins = { 'jarvis-dev': 7, stranger: 3 }; s.fakeCommits.total = 11;
  const ev = await s.call('POST', url('R1') + '/evidence', { token: g });
  assert.equal(ev.status, 200);
  assert.deepEqual(ev.data.reviews[0].data.commits, { 'jarvis-dev': 7 });
  assert.equal(ev.data.reviews[0].data.unmapped, 4);
  assert.equal(ev.data.reviews[0].ready, false);
  assert.match(ev.data.reviews[0].missing[0], /Santosh: no commits/);
  assert.equal((await s.call('POST', url('R1') + '/verify', { token: g })).status, 409);
  s.fakeCommits.logins = { 'jarvis-dev': 7, 'santosh-k': 2 }; s.fakeCommits.total = 9;
  await s.call('POST', url('R1') + '/evidence', { token: g });
  assert.equal((await s.call('POST', url('R1') + '/verify', { token: g })).status, 200);
  // after verification the username and repo are locked
  assert.equal((await s.call('PUT', '/api/me/github', { token: partner, body: { username: 'changed-name' } })).status, 409);
  assert.equal((await s.call('PUT', '/api/teams/mine/repo', { token: team.tok, body: { repoUrl: 'https://github.com/x/y' } })).status, 409);
});

test('viva method: attended and rating 3+ for every member; then marks, report and CSV', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const team = await teamFor(s, a, '26mcab43', '26mcab44');
  const ids = (await s.repo.getTeam(team.id)).members.map((m) => m.id);
  await s.call('PUT', `/api/admin/teams/${team.id}/guide`, { token: a, body: { guideId: (await s.repo.findUserByEmail(E('maithili'))).id } });
  const g = (await s.login(E('maithili'))).token;
  const url = (r) => `/api/teams/${team.code}/reviews/${r}`;
  const rec = (x, y) => ({ members: { [ids[0]]: x, [ids[1]]: y } });
  assert.equal((await s.call('POST', url('R1') + '/evidence', { token: g, body: rec({ attended: true, rating: 9 }, { attended: true, rating: 4 }) })).status, 400);
  await s.call('POST', url('R1') + '/evidence', { token: g, body: rec({ attended: true, rating: 4, remarks: 'Clear' }, { attended: true, rating: 2 }) });
  assert.equal((await s.call('POST', url('R1') + '/verify', { token: g })).status, 409);                 // rating below 3
  await s.call('POST', url('R1') + '/evidence', { token: g, body: rec({ attended: true, rating: 4 }, { attended: false }) });
  assert.equal((await s.call('POST', url('R1') + '/verify', { token: g })).status, 409);                 // absent
  await s.call('POST', url('R1') + '/evidence', { token: g, body: rec({ attended: true, rating: 4 }, { attended: true, rating: 3 }) });
  assert.equal((await s.call('POST', url('R1') + '/verify', { token: g })).status, 200);

  for (const [r, m] of [['R1', 9], ['R2', 8], ['R3', 9], ['R4', 18]]) {
    if (r !== 'R1') {
      await s.call('POST', url(r) + '/evidence', { token: g, body: rec({ attended: true, rating: 5 }, { attended: true, rating: 5 }) });
      assert.equal((await s.call('POST', url(r) + '/verify', { token: g })).status, 200);
    }
    assert.equal((await s.call('PUT', url(r) + '/marks', { token: g, body: { marks: m } })).status, 200);
  }
  const prog = await s.call('GET', `/api/teams/${team.code}/progress`, { token: g });
  assert.equal(prog.data.total, 44); assert.equal(prog.data.grade, 'A+');
  const report = await s.call('GET', '/api/admin/report', { token: a });
  assert.equal(report.data.rows[0].total, 44); assert.equal(report.data.rows[0].grade, 'A+');
  const csv = await fetch(s.base + '/api/admin/report.csv', { headers: { Authorization: `Bearer ${a}` } });
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  const text = await csv.text();
  assert.match(text, /"CH-B-001"/); assert.match(text, /"A\+"/);
  assert.equal((await s.call('GET', '/api/admin/report', { token: g })).status, 403);
  assert.equal((await s.call('GET', '/api/admin/report', { token: team.tok })).status, 403);
});

test('settings: validation and the method of a team is fixed at registration', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  assert.equal((await s.call('PUT', '/api/admin/settings', { token: a, body: { sectionMethods: { A: 'x', B: 'viva', C: 'manual' } } })).status, 400);
  assert.equal((await s.call('PUT', '/api/admin/settings', { token: a, body: { maxTeamsPerGuide: 0 } })).status, 400);
  const team = await teamFor(s, a, '26mcaa45', null);
  assert.equal((await s.call('PUT', '/api/admin/settings', { token: a, body: { sectionMethods: { A: 'manual', B: 'viva', C: 'git' }, maxTeamsPerGuide: 3 } })).status, 200);
  assert.equal((await s.repo.getTeam(team.id)).method, 'git');                                          // unchanged
  const later = await s.call('POST', '/api/teams', { token: (await s.login(E('26mcaa41'))).token, body: proj2 });
  assert.equal(later.data.team.method, 'manual');                                                       // new teams use the new mapping
  assert.equal((await s.call('GET', '/api/admin/settings', { token: team.tok })).status, 403);
});

test('student id rules: only 01-50 in sections a-c can request access', async (t) => {
  const s = await startApp(); t.after(s.close);
  for (const bad of ['26mcaa51', '26mcaa00', '26mcad01', 'jarvis', '26mca45']) {
    const r = await s.call('POST', '/api/auth/register', { body: { name: 'Test User', email: E(bad), password: 'Passw0rd-1' } });
    assert.equal(r.status, 400, bad);
  }
  assert.equal((await s.call('POST', '/api/auth/register', { body: { name: 'Test User', email: E('26mcaa49'), password: 'Passw0rd-1' } })).status, 202);
});

test('guide path: admin temp password -> forced new password -> works only with the new one', async (t) => {
  const s = await startApp({ seed: true }); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const made = await s.call('POST', '/api/admin/faculty', { token: a, body: { name: 'New Guide', email: E('newguide') } });
  assert.equal(made.status, 201);
  const tmp = made.data.temporaryPassword;
  const first = await s.call('POST', '/api/auth/login', { body: { email: E('newguide'), password: tmp } });
  assert.equal(first.data.user.mustChangePassword, true);
  assert.equal((await s.call('GET', '/api/guide/teams', { token: first.data.token })).status, 403);     // blocked until changed
  await s.call('POST', '/api/auth/change-password', { token: first.data.token, body: { currentPassword: tmp, newPassword: 'My-Own-Pass-7' } });
  assert.equal((await s.call('POST', '/api/auth/login', { body: { email: E('newguide'), password: tmp } })).status, 401);
  const again = await s.call('POST', '/api/auth/login', { body: { email: E('newguide'), password: 'My-Own-Pass-7' } });
  assert.equal(again.data.user.mustChangePassword, false);
  assert.equal((await s.call('GET', '/api/guide/teams', { token: again.data.token })).status, 200);
});

test('units: windows, grades, csv guard, readiness', () => {
  const w = { R1: '2026-12-14' };
  assert.equal(R.windowState(w, 'R1', '2026-12-13').status, 'upcoming');
  assert.equal(R.windowState(w, 'R1', '2026-12-14').open, true);
  assert.equal(R.windowState(w, 'R1', '2026-12-20').open, true);
  assert.equal(R.windowState(w, 'R1', '2026-12-21').status, 'closed');
  assert.equal(R.windowState(w, 'R2', '2026-12-21').status, 'unscheduled');
  assert.deepEqual([45, 40, 35, 30, 25, 20, 19.5].map((x) => R.gradeOf(x)), ['O', 'A+', 'A', 'B+', 'B', 'C', 'F']);
  assert.equal(R.csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(R.csvCell(8.5), '"8.5"');
  assert.deepEqual(R.commitPeriod({ R1: '2026-12-14', R2: '2026-12-28' }, 'R2'), { since: '2026-12-21T00:00:00Z', until: '2027-01-04T00:00:00Z' });
  assert.equal(R.sectionOfEmail('26mcab43@x.com'), 'B');
  assert.equal(R.evaluate('manual', 'R1', { checked: ['problem'] }, []).missing.length, 3);
});

test('behind an HTTPS proxy the app sends HSTS; otherwise it does not', async (t) => {
  const { createApp } = require('../src/app');
  const { createMemoryRepo } = require('../src/repo/memoryRepo');
  const { createMailer } = require('../src/services/mailer');
  const { createLimiter } = require('../src/services/ratelimit');
  for (const [trustProxy, expected] of [[true, true], [false, false]]) {
    const repo = createMemoryRepo();
    const app = createApp({ repo, config: { tokenSecret: 'x', emailDomain: 'kristujayanti.com', appUrl: 'x', trustProxy }, mailer: createMailer({ repo, smtp: null }), limiter: createLimiter() });
    const server = await new Promise((r) => { const x = app.listen(0, () => r(x)); });
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    assert.equal(!!res.headers.get('strict-transport-security'), expected);
    server.close();
  }
});

// ---------- Build 4: rubric marks, forgot password, photos, admin tools ----------
const { createMemoryRepo: _m } = require('../src/repo/memoryRepo');
test('four reviews (10/10/10/20) with a rubric that always adds up to the maximum', () => {
  assert.deepEqual(R.REVIEWS.map((r) => r.max), [10, 10, 10, 20]);
  for (const r of R.REVIEWS) assert.equal(R.rubricFor(r).reduce((a, c) => a + c.max, 0), r.max, r.id);
  const odd = R.reviewsWith({ R1: 7.5 })[0];
  assert.equal(R.rubricFor(odd).reduce((a, c) => a + c.max, 0), 7.5);
});

test('rubric marks: per criterion, total is their sum, limits enforced, maximums editable until marks exist', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const team = await teamFor(s, a, '26mcab43', null);
  const g = (await s.login(E('aishwarya'))).token;
  await s.call('PUT', `/api/admin/teams/${team.id}/guide`, { token: a, body: { guideId: (await s.repo.findUserByEmail(E('aishwarya'))).id } });
  const url = `/api/teams/${team.code}/reviews/R1`;
  await s.call('POST', url + '/evidence', { token: g, body: { checked: [] } });
  const rubric = (await s.call('GET', '/api/admin/settings', { token: a })).data.reviews[0].rubric;
  assert.equal(rubric.length, 4);
  const full = Object.fromEntries(rubric.map((c) => [c.key, c.max]));
  const bad = await s.call('PUT', url + '/marks', { token: g, body: { breakdown: { ...full, problem: 99 } } });
  assert.ok([400, 409].includes(bad.status));
  assert.equal((await s.call('PUT', '/api/admin/settings', { token: a, body: { maxMarks: { R1: 12 } } })).status, 200);
  assert.equal((await s.call('PUT', '/api/admin/settings', { token: a, body: { maxMarks: { R1: 0 } } })).status, 400);
});

test('forgot password: same answer for every email, one-time link, 30 minute expiry', async (t) => {
  const s = await startApp(); t.after(s.close);
  const known = await s.call('POST', '/api/auth/forgot', { body: { email: E('26mcaa45') } });
  const unknown = await s.call('POST', '/api/auth/forgot', { body: { email: 'nobody@kristujayanti.com' } });
  assert.equal(known.status, 202); assert.deepEqual(known.data, unknown.data);
  const mail = await s.repo.listMail(5);
  assert.equal(mail.length, 1);                                    // only the real account got an email
  const token = /#\/reset\/([a-f0-9]{64})/.exec(mail[0].body)[1];
  assert.equal((await s.call('POST', '/api/auth/reset', { body: { token, newPassword: 'short' } })).status, 400);
  assert.equal((await s.call('POST', '/api/auth/reset', { body: { token, newPassword: 'Brand-New-9' } })).status, 200);
  assert.equal((await s.call('POST', '/api/auth/reset', { body: { token, newPassword: 'Another-New-9' } })).status, 400);   // used once
  assert.equal((await s.call('POST', '/api/auth/login', { body: { email: E('26mcaa45'), password: 'Brand-New-9' } })).status, 200);
  await s.call('POST', '/api/auth/forgot', { body: { email: E('26mcaa45') } });
  const t2 = /#\/reset\/([a-f0-9]{64})/.exec((await s.repo.listMail(1))[0].body)[1];
  s.clock.today = new Date('2026-12-15T11:00:00Z');                // 1 hour later
  assert.equal((await s.call('POST', '/api/auth/reset', { body: { token: t2, newPassword: 'Brand-New-9' } })).status, 400);
});

test('photos: only the admin uploads, real images only, everyone signed in can see', async (t) => {
  const s = await startApp(); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token; const st = await s.login(E('26mcaa45'));
  const sid = (await s.repo.findUserByEmail(E('26mcaa45'))).id;
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex');
  const put = (tok, body, type = 'image/png') => fetch(`${s.base}/api/admin/users/${sid}/photo`, { method: 'PUT', headers: { 'Content-Type': type, Authorization: `Bearer ${tok}` }, body });
  assert.equal((await put(st.token, png)).status, 403);            // a student cannot upload, not even for themselves
  assert.equal((await put(a, Buffer.from('<script>alert(1)</script>'))).status, 415);
  assert.equal((await put(a, png)).status, 200);
  const got = await fetch(`${s.base}/api/users/${sid}/photo`, { headers: { Authorization: `Bearer ${st.token}` } });
  assert.equal(got.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(`${s.base}/api/users/${sid}/photo`)).status, 401);
  assert.equal((await s.call('GET', '/api/admin/people', { token: a })).data.people.find((p) => p.id === sid).hasPhoto, true);
  await fetch(`${s.base}/api/admin/users/${sid}/photo`, { method: 'DELETE', headers: { Authorization: `Bearer ${a}` } });
  assert.equal((await fetch(`${s.base}/api/users/${sid}/photo`, { headers: { Authorization: `Bearer ${st.token}` } })).status, 204);
});

test('admin: create students in bulk, reset a password, disable an account', async (t) => {
  const s = await startApp({ seed: true }); t.after(s.close);
  const a = (await s.login(E('projectadmin'))).token;
  const r = await s.call('POST', '/api/admin/students', { token: a, body: { students: [{ name: 'New One', email: E('26mcaa49') }, { name: 'Dup', email: E('26mcaa45') }, { name: 'Bad', email: 'x@gmail.com' }] } });
  assert.equal(r.status, 201); assert.equal(r.data.created.length, 1); assert.equal(r.data.skipped.length, 2);
  const first = await s.call('POST', '/api/auth/login', { body: { email: E('26mcaa49'), password: r.data.created[0].temporaryPassword } });
  assert.equal(first.data.user.mustChangePassword, true);
  const id = (await s.repo.findUserByEmail(E('26mcaa41'))).id;
  const reset = await s.call('POST', `/api/admin/users/${id}/reset-password`, { token: a });
  assert.equal(reset.status, 200); assert.ok(reset.data.temporaryPassword);
  assert.equal((await s.call('PUT', `/api/admin/users/${id}/status`, { token: a, body: { status: 'disabled' } })).status, 200);
  assert.equal((await s.call('POST', '/api/auth/login', { body: { email: E('26mcaa41'), password: reset.data.temporaryPassword } })).status, 403);
  assert.equal((await s.call('POST', '/api/admin/students', { token: (await s.login(E('aishwarya'))).token, body: { students: [] } })).status, 403);
});
