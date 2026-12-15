'use strict';
const express = require('express');
const path = require('node:path');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./auth');
const V = require('./services/validators');
const { findSimilar, BLOCK_AT } = require('./services/similarity');
const R = require('./services/reviews');
const crypto = require('node:crypto');

const PENDING_MSG = 'Your registration is waiting for admin approval. You will get an email once it is approved.';
const DUMMY_HASH = hashPassword('not-a-real-password-for-timing');

function createApp({ repo, config, mailer, limiter, now = () => new Date(), fetchCommits = R.fetchCommitsFromGitHub }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);     // real client address behind the host's HTTPS proxy (rate limit)
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' blob: data:; frame-ancestors 'none'",
    });
    if (config.trustProxy) res.set('Strict-Transport-Security', 'max-age=15552000');   // only when HTTPS is in front

    next();
  });
  app.use(express.json({ limit: '20kb' }));
  const photoBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '200kb' });
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, mustChangePassword: u.mustChangePassword,
    section: u.role === 'student' ? R.sectionOfEmail(u.email) : null, githubUsername: u.githubUsername || null });

  // ---- authentication middleware: valid token + account still active + right role
  const auth = (roles = [], { allowMustChange = false } = {}) => wrap(async (req, res, next) => {
    const h = req.headers.authorization || '';
    const p = verifyToken(h.startsWith('Bearer ') ? h.slice(7) : '', config.tokenSecret);
    const u = p && (await repo.findUserById(p.uid));
    if (!u || u.status !== 'active') return res.status(401).json({ error: 'Please log in' });
    if (u.mustChangePassword && !allowMustChange) return res.status(403).json({ error: 'Change your password first', code: 'MUST_CHANGE_PASSWORD' });
    if (roles.length && !roles.includes(u.role)) return res.status(403).json({ error: 'Not allowed for your role' });
    req.user = u;
    next();
  });
  const student = auth(['student']);
  const admin = auth(['admin']);
  const anyUser = auth();

  // ================= login / registration =================
  app.post('/api/auth/login', wrap(async (req, res) => {
    const email = V.normEmail(req.body && req.body.email);
    const password = req.body && typeof req.body.password === 'string' ? req.body.password : '';
    const key = `${req.ip}|${email}`;
    if (limiter.blocked(key)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    const u = await repo.findUserByEmail(email);
    const ok = verifyPassword(password, u ? u.passwordHash : DUMMY_HASH) && !!u;   // same work for unknown emails
    if (!ok) { limiter.fail(key); return res.status(401).json({ error: 'Invalid email or password' }); }
    if (u.status === 'pending') return res.status(403).json({ error: PENDING_MSG });
    if (u.status !== 'active') return res.status(403).json({ error: 'This account is not active. Contact the project admin.' });
    limiter.reset(key);
    res.json({ token: signToken({ uid: u.id, role: u.role }, config.tokenSecret), user: publicUser(u) });
  }));

  // Request access: college email only, always lands as "pending" until the admin approves.
  app.post('/api/auth/register', wrap(async (req, res) => {
    const v = V.validateRegistration(req.body, config.emailDomain);
    if (!v.ok) return res.status(400).json({ error: v.errors.join('. '), errors: v.errors });
    const { name, email, password } = v.value;
    const existing = await repo.findUserByEmail(email);
    if (!existing) {
      await repo.addUser({ name, email, role: 'student', passwordHash: hashPassword(password), status: 'pending' });
    } else if (existing.status === 'rejected') {          // allow a fresh request after a rejection
      await repo.updateUser(existing.id, { name, passwordHash: hashPassword(password), status: 'pending' });
    }                                                       // otherwise do nothing (no account enumeration)
    res.status(202).json({ message: 'Request sent to the project admin. You will get an email once it is approved.' });
  }));

  app.get('/api/me', auth([], { allowMustChange: true }), (req, res) => res.json({ user: publicUser(req.user) }));

  app.post('/api/auth/change-password', auth([], { allowMustChange: true }), wrap(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!verifyPassword(String(currentPassword || ''), req.user.passwordHash)) return res.status(400).json({ error: 'Current password is wrong' });
    const problems = V.passwordProblems(newPassword);
    if (problems.length) return res.status(400).json({ error: problems.join('. ') });
    if (newPassword === currentPassword) return res.status(400).json({ error: 'Choose a different password' });
    await repo.updateUser(req.user.id, { passwordHash: hashPassword(newPassword), mustChangePassword: false });
    res.json({ ok: true });
  }));

  // ================= admin: registrations, faculty, users, mail =================
  app.get('/api/admin/registrations', admin, wrap(async (req, res) => {
    const users = await repo.listUsers({ role: 'student', status: 'pending' });
    res.json({ registrations: users.map(publicUser).map((u, i) => ({ ...u, requestedAt: users[i].createdAt })) });
  }));

  async function decideRegistration(req, res, approve) {
    const target = await repo.findUserById(Number(req.params.id));
    if (!target || target.role !== 'student' || target.status !== 'pending') return res.status(404).json({ error: 'No pending request with that id' });
    await repo.updateUser(target.id, { status: approve ? 'active' : 'rejected', approvedBy: req.user.id, approvedAt: new Date().toISOString() });
    await mailer.send(target.email,
      approve ? 'Capstone Hub: your account is approved' : 'Capstone Hub: your registration was not approved',
      approve
        ? `Hello ${target.name},\n\nThe project admin has approved your registration. You can now log in at ${config.appUrl} with your college email and the password you chose.\n\nCapstone Hub`
        : `Hello ${target.name},\n\nThe project admin could not approve your registration. Please contact the project admin if you think this is a mistake.\n\nCapstone Hub`);
    res.json({ ok: true });
  }
  app.post('/api/admin/registrations/:id/approve', admin, wrap((req, res) => decideRegistration(req, res, true)));
  app.post('/api/admin/registrations/:id/reject', admin, wrap((req, res) => decideRegistration(req, res, false)));

  // Faculty (guides) never self-register: only the admin creates their login.
  app.post('/api/admin/faculty', admin, wrap(async (req, res) => {
    const v = V.validateFaculty(req.body, config.emailDomain);
    if (!v.ok) return res.status(400).json({ error: v.errors.join('. '), errors: v.errors });
    const temporaryPassword = v.value.password || V.generatePassword();
    try {
      const u = await repo.addUser({ name: v.value.name, email: v.value.email, role: 'guide', passwordHash: hashPassword(temporaryPassword),
        status: 'active', mustChangePassword: true });
      await repo.updateUser(u.id, { approvedBy: req.user.id, approvedAt: new Date().toISOString() });
      res.status(201).json({ user: publicUser(u), temporaryPassword });   // shown once to the admin
    } catch (e) {
      if (e.code === 'DUP') return res.status(409).json({ error: 'That email already has an account' });
      throw e;
    }
  }));

  app.get('/api/admin/users', admin, wrap(async (req, res) => {
    res.json({ users: (await repo.listUsers()).map(publicUser) });
  }));
  app.get('/api/admin/outbox', admin, wrap(async (req, res) => res.json({ mail: await repo.listMail(100) })));

  // ================= teams / projects =================
  const teamView = (t, viewerId) => ({
    id: t.id, teamCode: t.teamCode, section: t.section, method: t.method, title: t.title, abstract: t.abstract, domain: t.domain, status: t.status,
    members: t.members.map((m) => m.name), memberList: t.members.map((m) => ({ id: m.id, name: m.name })), mine: t.members.some((m) => m.id === viewerId), createdAt: t.createdAt,
  });
  const liveTeams = async () => (await repo.listTeams()).filter((t) => t.status !== 'rejected');

  // Live "is my idea already taken?" check used while typing the proposal.
  app.post('/api/teams/check', student, wrap(async (req, res) => {
    const title = V.clean(req.body && req.body.title);
    const abstract = V.clean(req.body && req.body.abstract);
    const matches = findSimilar({ title, abstract }, await liveTeams());
    res.json({ matches, blockAt: BLOCK_AT, blocked: matches.some((m) => m.level === 'block') });
  }));

  // Everyone can see registered teams (to avoid repeats). Pending ones are labelled.
  app.get('/api/teams/registered', anyUser, wrap(async (req, res) => {
    res.json({ teams: (await liveTeams()).map((t) => teamView(t, req.user.id)) });
  }));

  app.get('/api/teams/mine', student, wrap(async (req, res) => {
    const t = await repo.teamOfStudent(req.user.id);
    res.json({ team: t ? { ...teamView(t, req.user.id), reviewNote: t.reviewNote } : null });
  }));

  // One student may register alone, or add one partner (who must have an approved account).
  app.post('/api/teams', student, wrap(async (req, res) => {
    const v = V.validateProject(req.body);
    if (!v.ok) return res.status(400).json({ error: v.errors.join('. '), errors: v.errors });
    const { title, abstract, domain, partnerEmail } = v.value;
    if (await repo.teamOfStudent(req.user.id)) return res.status(409).json({ error: 'You already have a registered team' });

    const section = R.sectionOfEmail(req.user.email);
    if (!section) return res.status(400).json({ error: 'Your student id has no section letter, so a team cannot be created. Contact the admin.' });
    const memberIds = [req.user.id];
    if (partnerEmail) {
      const partner = await repo.findUserByEmail(partnerEmail);
      if (!partner || partner.role !== 'student' || partner.status !== 'active') return res.status(400).json({ error: 'Partner must be an approved student of the portal' });
      if (partner.id === req.user.id) return res.status(400).json({ error: 'You cannot add yourself as partner' });
      if (await repo.teamOfStudent(partner.id)) return res.status(409).json({ error: 'Your partner is already in a team' });
      if (R.sectionOfEmail(partner.email) !== section) return res.status(400).json({ error: `Your partner must be from your class (section ${section}), because each class is checked in its own way` });
      memberIds.push(partner.id);
    }

    const matches = findSimilar({ title, abstract }, await liveTeams());
    if (matches.some((m) => m.level === 'block')) {
      return res.status(409).json({ error: 'A very similar project is already registered. Please choose a different idea.', matches });
    }
    const similarityNote = matches.length ? matches.map((m) => `#${m.teamId} "${m.title}" (${Math.round(m.score * 100)}%)`).join('; ').slice(0, 500) : null;
    try {
      const method = (await settingsOf()).sectionMethods[section];
      const team = await repo.createTeam({ title, abstract, domain, createdBy: req.user.id, memberIds, similarityNote, section, method });
      res.status(201).json({ team: teamView(team, req.user.id), matches });
    } catch (e) {
      if (e.code === 'DUP') return res.status(409).json({ error: 'A member is already in a team' });
      throw e;
    }
  }));

  // Only admin-approved projects appear on the dashboard.
  app.get('/api/dashboard', anyUser, wrap(async (req, res) => {
    const approved = (await repo.listTeams({ status: 'approved' })).map((t) => teamView(t, req.user.id));
    const byDomain = {};
    for (const t of approved) byDomain[t.domain] = (byDomain[t.domain] || 0) + 1;
    res.json({ teams: approved, byDomain });
  }));

  // ---- admin reviews project proposals
  app.get('/api/admin/teams', admin, wrap(async (req, res) => {
    const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
    const all = await liveTeams();
    const teams = (await repo.listTeams({ status })).map((t) => ({
      ...teamView(t, req.user.id), similarityNote: t.similarityNote, reviewNote: t.reviewNote,
      memberEmails: t.members.map((m) => m.email),
      similar: findSimilar(t, all.filter((o) => o.id !== t.id)),
    }));
    res.json({ teams });
  }));

  async function decideTeam(req, res, approve) {
    const t = await repo.getTeam(Number(req.params.id));
    if (!t || t.status !== 'pending') return res.status(404).json({ error: 'No pending project with that id' });
    const note = V.clean(req.body && req.body.note).slice(0, 500);
    if (!approve && !note) return res.status(400).json({ error: 'Add a short reason when rejecting' });
    await repo.updateTeam(t.id, { status: approve ? 'approved' : 'rejected', reviewNote: note || null, reviewedBy: req.user.id });
    if (!approve) await repo.removeMembers(t.id);          // students may submit a new idea
    for (const m of t.members) {
      await mailer.send(m.email,
        approve ? 'Capstone Hub: your project is approved' : 'Capstone Hub: your project was not approved',
        approve
          ? `Hello ${m.name},\n\nYour project "${t.title}" (team id ${t.teamCode}) has been approved and now appears on the dashboard.\n\nCapstone Hub`
          : `Hello ${m.name},\n\nYour project "${t.title}" was not approved.\nReason: ${note}\n\nYou can register a new project idea at ${config.appUrl}.\n\nCapstone Hub`);
    }
    res.json({ ok: true });
  }
  app.post('/api/admin/teams/:id/approve', admin, wrap((req, res) => decideTeam(req, res, true)));
  app.post('/api/admin/teams/:id/reject', admin, wrap((req, res) => decideTeam(req, res, false)));

  // ================= Build 2: settings, guide allocation, review progress, marks =================
  const settingsOf = async () => ({ ...R.DEFAULT_SETTINGS, ...(await repo.getSettings()) });
  const reviewsOf = (st) => R.reviewsWith(st.maxMarks);
  const totalMaxOf = (st) => reviewsOf(st).reduce((a, r) => a + r.max, 0);
  const today = () => now().toISOString().slice(0, 10);
  const guide = auth(['guide']);
  const validDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;

  const settingsView = async () => {
    const st = await settingsOf();
    return { settings: st, reviews: reviewsOf(st).map((r) => ({ ...r, window: R.windowState(st.windows, r.id, today()), rubric: R.rubricFor(r) })), methods: R.METHODS, windowDays: R.WINDOW_DAYS, totalMax: totalMaxOf(st) };
  };
  app.get('/api/admin/settings', admin, wrap(async (req, res) => res.json(await settingsView())));
  app.put('/api/admin/settings', admin, wrap(async (req, res) => {
    const b = req.body || {}; const cur = await settingsOf();
    if (b.sectionMethods !== undefined) {
      const m = b.sectionMethods;
      if (!m || !['A', 'B', 'C'].every((k) => R.METHODS.includes(m[k]))) return res.status(400).json({ error: 'Choose git, viva or manual for sections A, B and C' });
    }
    if (b.maxTeamsPerGuide !== undefined) {
      const v = b.maxTeamsPerGuide;
      if (v !== 'auto' && !(Number.isInteger(v) && v >= 1 && v <= 100)) return res.status(400).json({ error: 'Teams per guide must be "auto" or a number from 1 to 100' });
    }
    if (b.maxMarks !== undefined) {
      for (const r of R.REVIEWS) {
        const v = (b.maxMarks || {})[r.id];
        if (v === undefined) continue;
        if (!(typeof v === 'number' && v >= 1 && v <= 100 && Math.round(v * 2) === v * 2)) return res.status(400).json({ error: `${r.name}: maximum marks must be 1 to 100 (steps of 0.5)` });
      }
      if ((await repo.listMarks()).length > 0) return res.status(409).json({ error: 'Marks have already been entered, so the maximums are locked' });
    }
    const w = { ...cur.windows };
    if (b.windows !== undefined) {
      for (const r of R.REVIEWS) {
        const v = (b.windows || {})[r.id];
        if (v === undefined) continue;
        if (v === '' || v === null) delete w[r.id];
        else if (typeof v === 'string' && validDate(v)) w[r.id] = v;
        else return res.status(400).json({ error: `${r.name}: use a date like 2026-12-21` });
      }
    }
    if (b.sectionMethods !== undefined) await repo.setSetting('sectionMethods', { A: b.sectionMethods.A, B: b.sectionMethods.B, C: b.sectionMethods.C });
    if (b.maxTeamsPerGuide !== undefined) await repo.setSetting('maxTeamsPerGuide', b.maxTeamsPerGuide);
    if (b.windows !== undefined) await repo.setSetting('windows', w);
    if (b.maxMarks !== undefined) await repo.setSetting('maxMarks', Object.fromEntries(R.REVIEWS.filter((r) => b.maxMarks[r.id] !== undefined).map((r) => [r.id, b.maxMarks[r.id]])));
    res.json(await settingsView());
  }));

  const guidesWithCount = async () => {
    const guides = await repo.listUsers({ role: 'guide', status: 'active' });
    const teams = await repo.listTeams({ status: 'approved' });
    return { teams, guides: guides.map((g) => ({ id: g.id, name: g.name, email: g.email, count: teams.filter((t) => t.guideId === g.id).length })) };
  };
  const capacityOf = (st, teamCount, guideCount) => (st.maxTeamsPerGuide === 'auto' ? Math.ceil(teamCount / Math.max(1, guideCount)) : st.maxTeamsPerGuide);
  async function announceGuide(team, g) {
    const names = team.members.map((m) => m.name).join(', ');
    for (const m of team.members) {
      await mailer.send(m.email, `Capstone Hub: your guide is ${g.name}`,
        `Hello ${m.name},\n\nYour project "${team.title}" (team id ${team.teamCode}) has been allocated to guide ${g.name}.\n\nCapstone Hub`);
    }
    await mailer.send(g.email, `Capstone Hub: new team ${team.teamCode}`,
      `Hello ${g.name},\n\nTeam ${team.teamCode} ("${team.title}", ${names}) has been allocated to you. Open Capstone Hub to check its progress.\n\nCapstone Hub`);
  }
  const allocationView = async () => {
    const { teams, guides } = await guidesWithCount();
    const st = await settingsOf();
    return {
      capacity: capacityOf(st, teams.length, guides.length), setting: st.maxTeamsPerGuide, guides,
      teams: teams.map((t) => ({ ...teamView(t, 0), guideId: t.guideId, guideName: (guides.find((g) => g.id === t.guideId) || {}).name || null })),
    };
  };
  app.get('/api/admin/allocation', admin, wrap(async (req, res) => res.json(await allocationView())));
  // Auto-balance: each unallocated team goes to the guide with the fewest teams (never above the limit). Same data, same result.
  app.post('/api/admin/allocation/auto', admin, wrap(async (req, res) => {
    const { teams, guides } = await guidesWithCount();
    if (!guides.length) return res.status(409).json({ error: 'There are no faculty accounts yet' });
    const cap = capacityOf(await settingsOf(), teams.length, guides.length);
    let assigned = 0;
    for (const t of teams.filter((x) => !x.guideId).sort((a, b) => a.id - b.id)) {
      const g = guides.filter((x) => x.count < cap).sort((a, b) => a.count - b.count || a.id - b.id)[0];
      if (!g) break;
      await repo.updateTeam(t.id, { guideId: g.id });
      g.count++; assigned++;
      await announceGuide(t, g);
    }
    res.json({ assigned, ...(await allocationView()) });
  }));
  app.put('/api/admin/teams/:id/guide', admin, wrap(async (req, res) => {
    const t = await repo.getTeam(Number(req.params.id));
    if (!t || t.status !== 'approved') return res.status(404).json({ error: 'Only approved teams can be given a guide' });
    const g = await repo.findUserById(Number(req.body && req.body.guideId));
    if (!g || g.role !== 'guide' || g.status !== 'active') return res.status(400).json({ error: 'Choose an active faculty member' });
    if (t.guideId !== g.id) { await repo.updateTeam(t.id, { guideId: g.id }); await announceGuide(t, g); }
    res.json(await allocationView());
  }));

  // ---- progress of one team. Visible to its members, its guide and the admin only.
  async function loadTeam(param) {
    const raw = String(param || '');
    return /^\d+$/.test(raw) ? repo.getTeam(Number(raw)) : repo.getTeamByCode(raw.toUpperCase());
  }
  const canSee = (u, t) => u.role === 'admin' || t.guideId === u.id || t.members.some((m) => m.id === u.id);
  async function progressOf(t) {
    const st = await settingsOf();
    const g = t.guideId ? await repo.findUserById(t.guideId) : null;
    const reviews = [];
    let total = 0; let entered = 0;
    const revs = reviewsOf(st);
    for (const r of revs) {
      const ev = await repo.getEvidence(t.id, r.id);
      const mk = await repo.getMarks(t.id, r.id);
      const check = R.evaluate(t.method, r.id, ev && ev.data, t.members);
      if (mk) { total += mk.marks; entered++; }
      reviews.push({ id: r.id, name: r.name, title: r.title, max: r.max, rubric: R.rubricFor(r), window: R.windowState(st.windows, r.id, today()),
        status: ev ? ev.status : 'not started', data: ev ? ev.data : {}, ready: check.ready, missing: check.missing,
        verifiedAt: ev ? ev.verifiedAt : null,
        marks: mk ? { marks: mk.marks, remarks: mk.remarks, breakdown: mk.breakdown || null } : null,
        checklist: t.method === 'manual' ? R.CHECKLISTS[r.id].map(([key, label]) => ({ key, label })) : null });
    }
    return { team: { ...teamView(t, 0), repoUrl: t.repoUrl, guide: g ? { id: g.id, name: g.name } : null,
      members: t.members.map((m) => ({ id: m.id, name: m.name, email: m.email, githubUsername: m.githubUsername })) },
    reviews, total, totalMax: totalMaxOf(st), grade: entered === revs.length ? R.gradeOf(total, totalMaxOf(st)) : null };
  }
  app.get('/api/teams/:id/progress', anyUser, wrap(async (req, res) => {
    const t = await loadTeam(req.params.id);
    if (!t || t.status !== 'approved' || !canSee(req.user, t)) return res.status(404).json({ error: 'No such team' });
    res.json(await progressOf(t));
  }));
  app.get('/api/guide/teams', guide, wrap(async (req, res) => {
    const teams = (await repo.listTeams({ status: 'approved', guideId: req.user.id })).sort((a, b) => String(a.teamCode).localeCompare(String(b.teamCode)));
    const out = [];
    for (const t of teams) { const p = await progressOf(t); out.push({ ...p.team, reviews: p.reviews.map((r) => ({ id: r.id, status: r.status, ready: r.ready, marks: r.marks && r.marks.marks })), total: p.total, grade: p.grade }); }
    res.json({ teams: out });
  }));

  // ---- guide: evidence, verify, marks
  async function guideContext(req, res) {
    const t = await loadTeam(req.params.id);
    const stNow = await settingsOf();
    const review = reviewsOf(stNow).find((r) => r.id === req.params.review);
    if (!t || t.status !== 'approved' || t.guideId !== req.user.id) { res.status(404).json({ error: 'No such team among your teams' }); return null; }
    if (!review) { res.status(404).json({ error: 'No such review' }); return null; }
    const win = R.windowState(stNow.windows, review.id, today());
    if (!win.open) { res.status(409).json({ error: `${review.name} is ${win.status === 'upcoming' ? `not open yet (opens ${win.start})` : `closed (it ended ${win.end})`}. Ask the admin to change its dates.` }); return null; }
    return { t, review, ev: await repo.getEvidence(t.id, review.id) };
  }
  const locked = (res) => res.status(409).json({ error: 'This evidence is verified and locked' });
  app.post('/api/teams/:id/reviews/:review/evidence', guide, wrap(async (req, res) => {
    const c = await guideContext(req, res); if (!c) return;
    const { t, review, ev } = c;
    if (ev && ev.status === 'verified') return locked(res);
    const b = req.body || {}; let data;
    if (t.method === 'git') {
      const repoInfo = R.parseRepoUrl(t.repoUrl);
      if (!repoInfo) return res.status(400).json({ error: 'The team has not added its GitHub repository link yet' });
      try {
        const raw = await fetchCommits({ ...repoInfo, ...R.commitPeriod((await settingsOf()).windows, review.id), token: config.githubToken });
        data = R.commitEvidence(raw, t.members);
      } catch (e) { return res.status(502).json({ error: `Could not read GitHub: ${e.message}` }); }
    } else if (t.method === 'viva') {
      data = { members: {} };
      for (const m of t.members) {
        const v = b.members && b.members[m.id]; if (!v) continue;
        const attended = v.attended === true;
        const rating = Number(v.rating);
        if (attended && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return res.status(400).json({ error: `${m.name}: rating must be 1 to 5` });
        data.members[m.id] = { attended, rating: attended ? rating : null, remarks: V.clean(v.remarks).slice(0, 200) };
      }
    } else {
      const valid = new Set(R.CHECKLISTS[review.id].map(([k]) => k));
      data = { checked: [...new Set((Array.isArray(b.checked) ? b.checked : []).filter((k) => valid.has(k)))] };
    }
    await repo.saveEvidence({ teamId: t.id, reviewId: review.id, data });
    res.json(await progressOf(t));
  }));
  app.post('/api/teams/:id/reviews/:review/verify', guide, wrap(async (req, res) => {
    const c = await guideContext(req, res); if (!c) return;
    const { t, review, ev } = c;
    if (ev && ev.status === 'verified') return locked(res);
    const check = R.evaluate(t.method, review.id, ev && ev.data, t.members);
    if (!ev || !check.ready) return res.status(409).json({ error: 'The team is not ready to be verified', missing: check.missing });
    await repo.saveEvidence({ teamId: t.id, reviewId: review.id, data: ev.data, status: 'verified', verifiedBy: req.user.id, verifiedAt: now().toISOString() });
    res.json(await progressOf(t));
  }));
  app.put('/api/teams/:id/reviews/:review/marks', guide, wrap(async (req, res) => {
    const c = await guideContext(req, res); if (!c) return;
    const { t, review, ev } = c;
    if (!ev || ev.status !== 'verified') return res.status(409).json({ error: 'Verify the progress evidence first. Marks cannot be entered before that.' });
    const half = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN);
    let marks; let breakdown = null;
    if (req.body && req.body.breakdown && typeof req.body.breakdown === 'object') {      // marks per rubric criterion (the guide's marks desk)
      breakdown = {}; marks = 0;
      for (const c of R.rubricFor(review)) {
        const v = half(req.body.breakdown[c.key]);
        if (!Number.isFinite(v) || v < 0 || v > c.max || Math.round(v * 2) !== v * 2) return res.status(400).json({ error: `${c.label}: enter 0 to ${c.max} (steps of 0.5)` });
        breakdown[c.key] = v; marks += v;
      }
    } else {
      marks = half(req.body && req.body.marks);
      if (!Number.isFinite(marks) || marks < 0 || marks > review.max || Math.round(marks * 2) !== marks * 2) {
        return res.status(400).json({ error: `Marks must be between 0 and ${review.max} (steps of 0.5)` });
      }
    }
    const remarks = V.clean(req.body && req.body.remarks).slice(0, 500);
    await repo.saveMarks({ teamId: t.id, reviewId: review.id, marks, breakdown, remarks, enteredBy: req.user.id });
    for (const m of t.members) {
      await mailer.send(m.email, `Capstone Hub: ${review.name} marks for team ${t.teamCode}`,
        `Hello ${m.name},\n\nYour ${review.name} marks are published: ${marks} out of ${review.max}.${remarks ? `\nRemarks: ${remarks}` : ''}\n\nCapstone Hub`);
    }
    res.json(await progressOf(t));
  }));

  // ---- students: GitHub username and team repository (only needed by classes checked with Git)
  const anyVerified = async (t) => { for (const r of R.REVIEWS) { const ev = await repo.getEvidence(t.id, r.id); if (ev && ev.status === 'verified') return true; } return false; };
  app.put('/api/me/github', student, wrap(async (req, res) => {
    const name = V.clean(req.body && req.body.username);
    if (!R.GH_USER_RE.test(name)) return res.status(400).json({ error: 'That is not a valid GitHub username' });
    const t = await repo.teamOfStudent(req.user.id);
    if (t && (await anyVerified(t))) return res.status(409).json({ error: 'Your progress is already verified, so the username is locked' });
    const other = await repo.findUserByGithub(name);
    if (other && other.id !== req.user.id) return res.status(409).json({ error: 'That GitHub username belongs to another student' });
    try { await repo.updateUser(req.user.id, { githubUsername: name.toLowerCase() }); } catch (e) { if (e.code === 'DUP') return res.status(409).json({ error: 'That GitHub username belongs to another student' }); throw e; }
    res.json({ ok: true, githubUsername: name.toLowerCase() });
  }));
  app.put('/api/teams/mine/repo', student, wrap(async (req, res) => {
    const t = await repo.teamOfStudent(req.user.id);
    if (!t || t.status === 'rejected') return res.status(404).json({ error: 'You have no team' });
    if (t.method !== 'git') return res.status(400).json({ error: 'Your class is not checked with GitHub' });
    const info = R.parseRepoUrl(req.body && req.body.repoUrl);
    if (!info) return res.status(400).json({ error: 'Use a link like https://github.com/owner/repository' });
    if (await anyVerified(t)) return res.status(409).json({ error: 'Your progress is already verified, so the repository is locked' });
    await repo.updateTeam(t.id, { repoUrl: info.url });
    res.json({ ok: true, repoUrl: info.url });
  }));

  // ---- marks report (admin): every approved team, with total out of 50 and grade
  async function reportRows() {
    const teams = (await repo.listTeams({ status: 'approved' })).sort((a, b) => String(a.teamCode).localeCompare(String(b.teamCode)));
    const marks = await repo.listMarks(); const guides = await repo.listUsers({ role: 'guide' });
    const st = await settingsOf(); const revs = reviewsOf(st);
    return teams.map((t) => {
      const m = Object.fromEntries(revs.map((r) => { const x = marks.find((k) => k.teamId === t.id && k.reviewId === r.id); return [r.id, x ? x.marks : null]; }));
      const got = Object.values(m).filter((v) => v !== null);
      const total = got.reduce((a, b) => a + b, 0);
      return { teamCode: t.teamCode, title: t.title, section: t.section, method: t.method, members: t.members.map((x) => x.name).join(' and '),
        guide: (guides.find((g) => g.id === t.guideId) || {}).name || '', R1: m.R1, R2: m.R2, R3: m.R3, R4: m.R4, total,
        grade: got.length === revs.length ? R.gradeOf(total, totalMaxOf(st)) : 'Pending' };
    });
  }
  app.get('/api/admin/report', admin, wrap(async (req, res) => { const st = await settingsOf(); res.json({ rows: await reportRows(), totalMax: totalMaxOf(st), reviews: reviewsOf(st).map((r) => ({ id: r.id, name: r.name, max: r.max })) }); }));
  app.get('/api/admin/report.csv', admin, wrap(async (req, res) => {
    const st = await settingsOf(); const revs = reviewsOf(st);
    const head = ['Team id', 'Project', 'Section', 'Method', 'Members', 'Guide', ...revs.map((r) => `${r.name} (${r.max})`), `Total (${totalMaxOf(st)})`, 'Grade'];
    const lines = [head.map(R.csvCell).join(',')];
    for (const r of await reportRows()) lines.push([r.teamCode, r.title, r.section, r.method, r.members, r.guide, r.R1, r.R2, r.R3, r.R4, r.total, r.grade].map(R.csvCell).join(','));
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="capstone-hub-marks.csv"' }).send(lines.join('\r\n') + '\r\n');
  }));


  // ================= Build 4: forgot password, admin tools, photos =================
  const RESET_MINUTES = 30;
  const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
  // Always answers the same, so nobody can find out which emails have accounts. The link is mailed (and shown to the admin in the outbox).
  app.post('/api/auth/forgot', wrap(async (req, res) => {
    const email = V.normEmail(req.body && req.body.email);
    const key = `forgot|${req.ip}`;
    const generic = { message: 'If that email has an active account, a reset link has been sent. It works for 30 minutes.' };
    if (limiter.blocked(key)) return res.status(429).json({ error: 'Too many requests. Try again in a few minutes.' });
    limiter.fail(key);
    const u = V.isCollegeEmail(email, config.emailDomain) ? await repo.findUserByEmail(email) : null;
    if (u && u.status === 'active') {
      const token = crypto.randomBytes(32).toString('hex');
      await repo.addReset({ userId: u.id, tokenHash: sha(token), expiresAt: new Date(now().getTime() + RESET_MINUTES * 60000).toISOString() });
      await mailer.send(u.email, 'Capstone Hub: reset your password',
        `Hello ${u.name},\n\nUse this link within ${RESET_MINUTES} minutes to choose a new password:\n${config.appUrl}/#/reset/${token}\n\nIf you did not ask for this, ignore this email. Your password stays the same.\n\nCapstone Hub`);
    }
    res.status(202).json(generic);
  }));
  app.post('/api/auth/reset', wrap(async (req, res) => {
    const { token, newPassword } = req.body || {};
    const row = typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? await repo.findReset(sha(token)) : null;
    if (!row || new Date(row.expiresAt) < now()) return res.status(400).json({ error: 'This reset link is not valid or has expired. Ask for a new one.' });
    const problems = V.passwordProblems(newPassword);
    if (problems.length) return res.status(400).json({ error: problems.join('. ') });
    const u = await repo.findUserById(row.userId);
    if (!u || u.status !== 'active') return res.status(400).json({ error: 'This reset link is not valid or has expired. Ask for a new one.' });
    await repo.updateUser(u.id, { passwordHash: hashPassword(newPassword), mustChangePassword: false });
    await repo.deleteResets(u.id);                     // the link works only once
    res.json({ ok: true });
  }));

  // admin: people directory (with photo flag), disable/enable, reset a password, create students in bulk
  app.get('/api/admin/people', admin, wrap(async (req, res) => {
    const has = new Set(await repo.photoIds());
    const teams = await repo.listTeams();
    const codeOf = (id) => { const m = teams.find((t) => t.status !== 'rejected' && t.members.some((x) => x.id === id)); return m ? m.teamCode : null; };
    res.json({ people: (await repo.listUsers()).filter((u) => u.status !== 'rejected').map((u) => ({ ...publicUser(u), hasPhoto: has.has(u.id), teamCode: u.role === 'student' ? codeOf(u.id) : null })) });
  }));
  app.put('/api/admin/users/:id/status', admin, wrap(async (req, res) => {
    const u = await repo.findUserById(Number(req.params.id)); const st = req.body && req.body.status;
    if (!u || u.role === 'admin' || !['active', 'disabled'].includes(st) || u.status === 'pending') return res.status(400).json({ error: 'Only active or disabled student and faculty accounts can be changed' });
    await repo.updateUser(u.id, { status: st });
    res.json({ ok: true, status: st });
  }));
  app.post('/api/admin/users/:id/reset-password', admin, wrap(async (req, res) => {
    const u = await repo.findUserById(Number(req.params.id));
    if (!u || u.role === 'admin' || u.status !== 'active') return res.status(404).json({ error: 'No active student or faculty account with that id' });
    const temporaryPassword = V.generatePassword();
    await repo.updateUser(u.id, { passwordHash: hashPassword(temporaryPassword), mustChangePassword: true });
    await repo.deleteResets(u.id);
    await mailer.send(u.email, 'Capstone Hub: your password was reset',
      `Hello ${u.name},\n\nThe project admin has set a temporary password: ${temporaryPassword}\nLog in at ${config.appUrl}. You will be asked to choose your own password.\n\nCapstone Hub`);
    res.json({ ok: true, temporaryPassword });             // shown once to the admin
  }));
  app.post('/api/admin/students', admin, wrap(async (req, res) => {
    const list = Array.isArray(req.body && req.body.students) ? req.body.students : [];
    if (!list.length || list.length > 60) return res.status(400).json({ error: 'Send 1 to 60 students at a time' });
    const created = []; const skipped = [];
    for (const row of list) {
      const name = V.clean(row && row.name); const email = V.normEmail(row && row.email);
      if (name.length < 2 || name.length > 80) { skipped.push({ email, reason: 'Name must be 2-80 characters' }); continue; }
      if (!V.isCollegeEmail(email, config.emailDomain) || !V.isStudentEmail(email)) { skipped.push({ email, reason: `Use an id like 26mcaa01@${config.emailDomain} (section a, b or c, 01 to 50)` }); continue; }
      const password = V.generatePassword();
      try {
        const u = await repo.addUser({ name, email, role: 'student', passwordHash: hashPassword(password), status: 'active', mustChangePassword: true });
        await repo.updateUser(u.id, { approvedBy: req.user.id, approvedAt: new Date().toISOString() });
        created.push({ id: u.id, name, email, temporaryPassword: password });
      } catch (e) { if (e.code === 'DUP') skipped.push({ email, reason: 'That id already has an account' }); else throw e; }
    }
    res.status(created.length ? 201 : 400).json({ created, skipped });
  }));

  // photos: only the admin uploads; any signed-in person can see them
  const sniff = (b) => (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
    : b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'image/png'
      : b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : null);
  app.put('/api/admin/users/:id/photo', admin, photoBody, wrap(async (req, res) => {
    const u = await repo.findUserById(Number(req.params.id));
    if (!u || u.status === 'rejected') return res.status(404).json({ error: 'No such person' });
    const buf = Buffer.isBuffer(req.body) ? req.body : null;
    const mime = buf && sniff(buf);
    if (!mime) return res.status(415).json({ error: 'Upload a JPEG, PNG or WebP picture of at most 200 KB' });
    await repo.setPhoto(u.id, mime, buf);
    res.json({ ok: true });
  }));
  app.delete('/api/admin/users/:id/photo', admin, wrap(async (req, res) => { await repo.deletePhoto(Number(req.params.id)); res.json({ ok: true }); }));
  app.get('/api/users/:id/photo', anyUser, wrap(async (req, res) => {
    const p = await repo.getPhoto(Number(req.params.id));
    if (!p) return res.status(204).end();                 // no photo yet: quiet answer (no console errors)
    res.set({ 'Content-Type': p.mime, 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' }).send(p.data);
  }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });
  return app;
}
module.exports = { createApp };
