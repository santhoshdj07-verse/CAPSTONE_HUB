'use strict';
// Rules for the three reviews: checklists, "is the team ready?", windows, grades, GitHub commits.

const REVIEWS = Object.freeze([
  { id: 'R1', name: 'Review 1', title: 'Problem and design', max: 10 },
  { id: 'R2', name: 'Review 2', title: 'Working increments', max: 10 },
  { id: 'R3', name: 'Review 3', title: 'Complete and tested', max: 10 },
  { id: 'R4', name: 'Review 4', title: 'Final: report, demo and viva', max: 20 },
]);
const TOTAL_MAX = REVIEWS.reduce((a, r) => a + r.max, 0);   // 50 (admin can change each maximum in Settings)

/** Marking rubric of every review. Weights add up to 1; the guide enters marks per criterion and the total is their sum. */
const RUBRICS = Object.freeze({
  R1: [['problem', 'Problem statement and objectives', 0.2], ['requirements', 'Requirements and user stories', 0.3], ['design', 'Design diagrams (DFD, ER, UML)', 0.3], ['wireframes', 'Wireframes or prototype', 0.2]],
  R2: [['sprints', 'Sprint increments shown', 0.3], ['tests', 'Automated tests and CI', 0.3], ['quality', 'Code quality and version control', 0.2], ['mvp', 'MVP works', 0.2]],
  R3: [['features', 'Features complete', 0.3], ['testing', 'Testing and defect log', 0.3], ['process', 'Agile process and teamwork', 0.2], ['readiness', 'Deployment readiness', 0.2]],
  R4: [['deployed', 'Deployed product', 0.25], ['report', 'Final report', 0.25], ['demo', 'Live demo', 0.25], ['viva', 'Viva answers', 0.15], ['ethics', 'Ethics and contribution', 0.1]],
});
/** Reviews with the maximums the admin has set (falls back to the defaults). */
function reviewsWith(maxMarks) {
  return REVIEWS.map((r) => { const v = maxMarks && Number(maxMarks[r.id]); return { ...r, max: Number.isFinite(v) && v > 0 && v <= 100 && Math.round(v * 2) === v * 2 ? v : r.max }; });
}
/** Criteria with their own maximum (rounded to 0.5; the last one takes the remainder so they always add up). */
function rubricFor(review) {
  const list = RUBRICS[review.id] || [];
  let left = review.max;
  return list.map(([key, label, w], i) => {
    const max = i === list.length - 1 ? left : Math.min(left, Math.round(review.max * w * 2) / 2);
    left = Math.round((left - max) * 2) / 2;
    return { key, label, max };
  });
}
const METHODS = Object.freeze(['git', 'viva', 'manual']);
const DEFAULT_SETTINGS = Object.freeze({
  sectionMethods: { A: 'git', B: 'viva', C: 'manual' },
  maxTeamsPerGuide: 'auto',            // 'auto' = spread evenly, or a number
  windows: {},                          // { R1: '2026-12-14', ... } start date; each review lasts 7 days
  maxMarks: {},                         // { R1: 10, R2: 10, R3: 10, R4: 20 } (empty = defaults)
});
const WINDOW_DAYS = 7;
const VIVA_PASS = 3;

const CHECKLISTS = Object.freeze({
  R1: [['problem', 'Problem statement and objectives are clear'], ['requirements', 'Requirements and user stories are documented'],
    ['design', 'Design diagrams are ready (DFD, ER, UML)'], ['wireframes', 'Wireframes or a prototype are shown']],
  R2: [['sprints', 'Three sprint increments are shown'], ['tests', 'Automated tests pass'],
    ['quality', 'Code quality and version control are good'], ['mvp', 'The MVP works']],
  R3: [['features', 'All planned features are built'], ['testing', 'Test plan, cases and defect log are shown'],
    ['process', 'Sprint reviews and retrospectives are shown'], ['readiness', 'The app runs in Docker']],
  R4: [['deployed', 'The app is deployed and running'], ['report', 'The final report is submitted'],
    ['demo', 'A live demo is given'], ['ethics', 'Contribution statements and ethics reflection are submitted']],
});

const reviewById = (id) => REVIEWS.find((r) => r.id === id) || null;

/** 26mcaa45@... -> 'A'. Returns null if the email does not follow the pattern. */
function sectionOfEmail(email) {
  const m = /^\d{2}mca([a-z])\d+@/.exec(String(email || '').toLowerCase());
  return m ? m[1].toUpperCase() : null;
}

/** Is this team ready for the guide to verify? Returns { ready, missing[] }. */
function evaluate(method, reviewId, data, members) {
  const missing = [];
  data = data || {};
  if (method === 'git') {
    if (!data.fetchedAt) missing.push('Commits have not been fetched from GitHub yet');
    else for (const m of members) {
      if (!m.githubUsername) missing.push(`${m.name}: GitHub username is not set`);
      else if (!((data.commits || {})[m.githubUsername.toLowerCase()] > 0)) missing.push(`${m.name}: no commits in this period`);
    }
  } else if (method === 'viva') {
    for (const m of members) {
      const v = (data.members || {})[m.id];
      if (!v) missing.push(`${m.name}: viva not recorded`);
      else if (!v.attended) missing.push(`${m.name}: did not attend`);
      else if (!(v.rating >= VIVA_PASS)) missing.push(`${m.name}: rating below ${VIVA_PASS}`);
    }
  } else {
    const done = new Set(data.checked || []);
    for (const [k, label] of CHECKLISTS[reviewId] || []) if (!done.has(k)) missing.push(label);
  }
  return { ready: missing.length === 0, missing };
}

const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** Window of one review. today is 'YYYY-MM-DD'. Not scheduled = open (admin has not set dates yet). */
function windowState(windows, reviewId, today) {
  const start = windows && windows[reviewId];
  if (!start) return { status: 'unscheduled', open: true, start: null, end: null };
  const end = addDays(start, WINDOW_DAYS - 1);
  if (today < start) return { status: 'upcoming', open: false, start, end };
  if (today > end) return { status: 'closed', open: false, start, end };
  return { status: 'open', open: true, start, end };
}

/** Period whose commits count for a review: from the day after the previous window ends, to the end of this one. */
function commitPeriod(windows, reviewId) {
  const i = REVIEWS.findIndex((r) => r.id === reviewId);
  const start = windows && windows[reviewId];
  const prev = i > 0 ? windows && windows[REVIEWS[i - 1].id] : null;
  return {
    since: prev ? `${addDays(prev, WINDOW_DAYS)}T00:00:00Z` : null,
    until: start ? `${addDays(start, WINDOW_DAYS)}T00:00:00Z` : null,
  };
}

function gradeOf(total, totalMax = TOTAL_MAX) {
  const pct = (total / totalMax) * 100;
  for (const [min, g] of [[90, 'O'], [80, 'A+'], [70, 'A'], [60, 'B+'], [50, 'B'], [40, 'C']]) if (pct >= min) return g;
  return 'F';
}

const REPO_RE = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/;
const GH_USER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
function parseRepoUrl(url) {
  const m = REPO_RE.exec(String(url || '').trim());
  return m ? { owner: m[1], repo: m[2], url: `https://github.com/${m[1]}/${m[2]}` } : null;
}

/** Real GitHub call (public repos; GITHUB_TOKEN optional). Tests inject a fake instead. */
async function fetchCommitsFromGitHub({ owner, repo, since, until, token }) {
  const logins = {}; let total = 0;
  for (let page = 1; page <= 10; page++) {
    const qs = new URLSearchParams({ per_page: '100', page: String(page) });
    if (since) qs.set('since', since);
    if (until) qs.set('until', until);
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits?${qs}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'capstone-hub', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (res.status === 404) throw new Error('Repository not found or not public');
    if (res.status === 409) break;                                  // empty repository
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const rows = await res.json();
    for (const c of rows) { total++; const l = c.author && c.author.login ? c.author.login.toLowerCase() : null; if (l) logins[l] = (logins[l] || 0) + 1; }
    if (rows.length < 100) break;
  }
  return { logins, total };
}

/** Turn raw GitHub counts into per-member evidence. Commits by unknown people are counted but credited to nobody. */
function commitEvidence(raw, members) {
  const known = new Set(members.filter((m) => m.githubUsername).map((m) => m.githubUsername.toLowerCase()));
  const commits = {}; let unmapped = 0;
  for (const [login, n] of Object.entries(raw.logins)) { if (known.has(login)) commits[login] = n; else unmapped += n; }
  unmapped += raw.total - Object.values(raw.logins).reduce((a, b) => a + b, 0);
  return { commits, unmapped, fetchedAt: new Date().toISOString() };
}

/** CSV cell: quote it, and stop spreadsheets from running text that starts with = + - @ as a formula. */
function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

module.exports = {
  RUBRICS, reviewsWith, rubricFor, REVIEWS, TOTAL_MAX, METHODS, DEFAULT_SETTINGS, WINDOW_DAYS, VIVA_PASS, CHECKLISTS, reviewById, sectionOfEmail,
  evaluate, windowState, commitPeriod, gradeOf, parseRepoUrl, GH_USER_RE, fetchCommitsFromGitHub, commitEvidence, csvCell, addDays };
