'use strict';
// Capstone Hub front end. Plain JavaScript, no framework. Every piece of text is inserted with
// textContent (never innerHTML), so anything a user types cannot inject markup.
const DOMAINS = ['Campus systems', 'Education tools', 'Agile and DevOps tooling', 'Community and health', 'Business and everyday', 'Data and AI', 'Other'];
const METHOD_NAME = { git: 'GitHub commits', viva: 'Viva voce', manual: 'Guide checklist' };
const root = document.getElementById('app');
const S = { token: null, user: null, page: null, data: {} };
try { S.token = sessionStorage.getItem('hub.token'); } catch { /* storage blocked */ }

// ---------- helpers ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const SVGNS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k) el.append(k);
  return el;
}
const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', folder: 'M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', users: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
  check: 'M20 6L9 17l-5-5', mail: 'M3 6h18v12H3zM3 7l9 6 9-6', settings: 'M12 15a3 3 0 100-6 3 3 0 000 6M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  award: 'M12 15a6 6 0 100-12 6 6 0 000 12zM8.2 13.9L7 22l5-3 5 3-1.2-8.1', search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3', logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4', moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8', plus: 'M12 5v14M5 12h14', key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 11-7.8 7.8 5.5 5.5 0 017.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3',
  camera: 'M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2zM12 17a4 4 0 100-8 4 4 0 000 8', flag: 'M4 22V4M4 4h13l-2 4 2 4H4',
};
function icon(name) { return svg('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] || '' })); }
const chip = (text, cls) => h('span', { class: `chip ${cls || text}` }, text);
const msg = (text, kind = 'info') => h('div', { class: `msg ${kind}`, role: kind === 'bad' ? 'alert' : 'status' }, text);
const when = (iso) => (iso ? new Date(iso).toLocaleString() : '');
const num = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
const field = (label, input, hint) => h('div', { class: 'field' }, h('label', { for: input.id }, label), input, hint ? h('div', { class: 'hint' }, hint) : null);
let tid = 0; const uid = (p) => `${p}${++tid}`;
function input(attrs) { return h('input', { id: uid('f'), ...attrs }); }
function toast(text) { const t = h('div', { class: 'toast', role: 'status' }, text); document.body.append(t); setTimeout(() => t.remove(), 3200); }
function passwordField(label, extra = {}) {
  const i = input({ type: 'password', autocomplete: 'current-password', required: true, ...extra });
  const b = h('button', { type: 'button', 'aria-label': 'Show password', onclick: () => { const s = i.type === 'password'; i.type = s ? 'text' : 'password'; b.textContent = s ? 'Hide' : 'Show'; } }, 'Show');
  return { input: i, el: h('div', { class: 'field' }, h('label', { for: i.id }, label), h('div', { class: 'pwwrap' }, i, b)) };
}

async function api(path, { method = 'GET', body, raw } = {}) {
  const res = await fetch(path, {
    method,
    headers: { ...(raw ? { 'Content-Type': raw.type } : { 'Content-Type': 'application/json' }), ...(S.token ? { Authorization: `Bearer ${S.token}` } : {}) },
    body: raw ? raw.data : body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* no body */ }
  if (res.status === 401 && S.token) logout();
  return { ok: res.ok, status: res.status, data };
}
function saveToken(t) { S.token = t; try { t ? sessionStorage.setItem('hub.token', t) : sessionStorage.removeItem('hub.token'); } catch { /* ignore */ } }
function logout() { saveToken(null); S.user = null; S.data = {}; photos.clear(); renderAuth('login'); }

// ---------- theme ----------
function themeMode() { return document.documentElement.getAttribute('data-theme') || 'system'; }
function isDark() { const m = themeMode(); return m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches); }
function toggleTheme() {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('hub.theme', next); } catch { /* ignore */ }
  document.querySelectorAll('[data-themebtn]').forEach(paint);
}
function paint(btn) { clear(btn).append(icon(isDark() ? 'sun' : 'moon')); btn.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode'); }
function themeButton(extra) { const b = h('button', { class: 'iconbtn', type: 'button', 'data-themebtn': '', onclick: toggleTheme, ...extra }); paint(b); return b; }

// ---------- avatars (photos are set by the admin only; everyone else sees initials until one exists) ----------
const photos = new Map();
function photoUrl(id) {
  if (!photos.has(id)) {
    photos.set(id, fetch(`/api/users/${id}/photo`, { headers: { Authorization: `Bearer ${S.token}` } })
      .then((r) => (r.status === 200 ? r.blob() : null)).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => null));
  }
  return photos.get(id);
}
function avatar(person, size = 36) {
  const parts = String(person.name || '?').replace(/\(.*?\)/g, '').trim().split(/\s+/);
  const ini = ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  const el = h('span', { class: `av t${(person.id || 0) % 4 + 1}`, role: 'img', 'aria-label': person.name }, ini);
  el.style.setProperty('--s', `${size}px`);
  if (person.id && S.token && person.hasPhoto !== false) photoUrl(person.id).then((u) => { if (u) el.append(h('img', { src: u, alt: '' })); });
  return el;
}
const people = (list, size = 30) => h('span', { class: 'avs' }, list.map((m) => avatar(m, size)));

// ---------- shell ----------
const NAV = {
  student: [['home', 'Journey', 'home'], ['register', 'My project', 'folder'], ['registered', 'Registered projects', 'list'], ['dashboard', 'Dashboard', 'grid']],
  guide: [['teams', 'My teams', 'users'], ['desk', 'Marks desk', 'award'], ['registered', 'All projects', 'list']],
  admin: [['overview', 'Overview', 'home'], ['requests', 'Requests', 'check'], ['projects', 'Projects', 'folder'], ['allocation', 'Guides', 'users'], ['people', 'People', 'user'], ['marks', 'Marks', 'award'], ['settings', 'Settings', 'settings'], ['outbox', 'Email outbox', 'mail']],
};
const LOGO = () => svg('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' }, svg('rect', { width: 64, height: 64, rx: 16, fill: '#2A44E8' }),
  svg('path', { d: 'M14 44h36M18 44V28m14 16V20m14 24V34', stroke: '#fff', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }), svg('circle', { cx: 46, cy: 22, r: 5, fill: '#F2A900' }));

function go(page, data) { S.page = page; S.data = data || {}; renderShell(); }
function renderShell() {
  const u = S.user; const items = NAV[u.role];
  if (!PAGES[u.role][S.page]) S.page = items[0][0];
  const nav = h('nav', { class: 'nav', 'aria-label': 'Main' }, items.map(([key, label, ic]) => h('button', { type: 'button', 'aria-current': key === (S.data.parent || S.page) ? 'page' : null, 'data-nav': key, onclick: () => go(key) }, icon(ic), h('span', null, label))));
  const main = h('main', { class: 'main', id: 'main', tabindex: '-1' });
  clear(root).append(
    h('div', { class: 'mobilebar' }, h('span', null, 'Capstone Hub'), h('span', { class: 'row gap-s' }, themeButton(), h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Log out', onclick: logout }, icon('logout')))),
    h('div', { class: 'shell' },
      h('aside', { class: 'side' }, h('div', { class: 'logo' }, LOGO(), 'Capstone Hub'), nav,
        h('div', { class: 'me' }, h('div', { class: 'who' }, avatar(u, 38), h('div', null, h('strong', null, u.name), h('span', { class: 'r' }, u.role === 'student' ? `Class ${u.section}` : u.role === 'guide' ? 'Guide' : 'Admin'))),
          h('div', { class: 'row' }, themeButton(), h('button', { class: 'btn ghost sm grow', type: 'button', onclick: () => accountDialog() }, icon('key'), 'Password'), h('button', { class: 'btn ghost sm', type: 'button', onclick: logout }, icon('logout'), 'Log out')))),
      main));
  if (u.role === 'admin') refreshBadges();
  PAGES[u.role][S.page](main);
  document.title = `${(items.find((i) => i[0] === S.page) || [0, 'Home'])[1]} · Capstone Hub`;
}
async function refreshBadges() {
  const r = await api('/api/admin/registrations'); const p = await api('/api/admin/teams?status=pending');
  const add = (key, n) => { const b = document.querySelector(`[data-nav="${key}"]`); if (b && n) b.append(h('span', { class: 'badge' }, String(n))); };
  if (r.ok) add('requests', r.data.registrations.length); if (p.ok) add('projects', p.data.teams.length);
}
const pageHead = (title, sub, ...actions) => h('div', { class: 'page-head' }, h('div', null, h('h1', null, title), sub ? h('p', null, sub) : null), h('div', { class: 'row' }, actions));
const empty = (title, text, action) => h('div', { class: 'empty' }, h('h3', null, title), h('p', { style: null }, text), action || null);
function table(head, rows, opts = {}) {
  return h('div', { class: 'tablewrap' }, h('table', null, h('thead', null, h('tr', null, head.map((c) => h('th', { class: c.num ? 'num' : null }, c.label || c)))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c, i) => h('td', { class: head[i] && head[i].num ? 'num' : null }, c)))))), opts.caption);
}
function busy(btn, fn) { return async (e) => { e && e.preventDefault && e.preventDefault(); btn.disabled = true; try { await fn(); } finally { btn.disabled = false; } }; }

// ---------- account dialog (change password) ----------
function accountDialog() {
  const main = document.getElementById('main'); const box = h('div', { class: 'panel' });
  const cur = passwordField('Current password'); const nw = passwordField('New password', { autocomplete: 'new-password' });
  const out = h('div'); const btn = h('button', { class: 'btn', type: 'submit' }, 'Change password');
  const f = h('form', { onsubmit: busy(btn, async () => {
    const r = await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: cur.input.value, newPassword: nw.input.value } });
    clear(out).append(msg(r.ok ? 'Password changed.' : r.data.error, r.ok ? 'ok' : 'bad')); if (r.ok) f.reset();
  }) }, cur.el, nw.el, h('p', { class: 'small muted' }, 'At least 8 characters with a letter and a digit.'), out, btn);
  box.append(h('h2', null, 'Change password'), f, h('div', { class: 'row', style: null }, h('button', { class: 'linkbtn', type: 'button', onclick: () => go(S.page) }, 'Close')));
  clear(main).append(pageHead('Your account', `${S.user.name} · ${S.user.email}`), box);
  main.scrollTo && window.scrollTo(0, 0);
}

// ---------- auth screens ----------
function renderAuth(mode, token) {
  document.title = 'Capstone Hub';
  const form = h('div', { class: 'box' });
  const rail = h('ul', { class: 'mini', 'aria-hidden': 'true' }, ['Problem and design', 'Working increments', 'Complete and tested', 'Final demo'].map((t, i) => h('li', null, h('b', null, `Review ${i + 1}`), t)));
  clear(root).append(h('div', { class: 'auth' },
    h('section', { class: 'brandside' }, h('div', { class: 'logo', style: null }, LOGO(), 'Capstone Hub'),
      h('div', null, h('h1', null, 'Every capstone team, one clear path to the final review.'), h('p', null, 'Register your project, meet your guide, and watch each review turn into marks.')), rail),
    h('section', { class: 'formside' }, h('div', { class: 'theme-fab' }, themeButton()), h('main', { id: 'main' }, form))));
  const swap = (m) => () => renderAuth(m);
  if (mode === 'login') loginForm(form, swap); else if (mode === 'register') registerForm(form, swap); else if (mode === 'forgot') forgotForm(form, swap); else if (mode === 'reset') resetForm(form, swap, token);
}
function loginForm(box, swap) {
  const email = input({ type: 'email', autocomplete: 'username', required: true, placeholder: '26mcaa45@kristujayanti.com' }); const pw = passwordField('Password');
  const out = h('div'); const btn = h('button', { class: 'btn block', type: 'submit' }, 'Log in');
  box.append(h('h2', null, 'Welcome back'), h('p', { class: 'muted' }, 'Use your college email.'), h('form', { onsubmit: busy(btn, async () => {
    const r = await api('/api/auth/login', { method: 'POST', body: { email: email.value, password: pw.input.value } });
    if (!r.ok) return clear(out).append(msg(r.data.error, 'bad'));
    saveToken(r.data.token); S.user = r.data.user; afterLogin();
  }) }, field('Email', email), pw.el, out, btn),
  h('div', { class: 'row', style: null }, h('button', { class: 'linkbtn', type: 'button', onclick: swap('forgot') }, 'Forgot password?'), h('span', { class: 'grow' }), h('button', { class: 'linkbtn', type: 'button', onclick: swap('register') }, 'Request access')));
  email.focus();
}
function registerForm(box, swap) {
  const name = input({ autocomplete: 'name', required: true }); const email = input({ type: 'email', required: true, placeholder: '26mcaa45@kristujayanti.com' });
  const pw = passwordField('Choose a password', { autocomplete: 'new-password' }); const out = h('div'); const btn = h('button', { class: 'btn block', type: 'submit' }, 'Send request');
  box.append(h('h2', null, 'Request access'), h('p', { class: 'muted' }, 'Students only. The project admin approves every account and you get an email.'), h('form', { onsubmit: busy(btn, async () => {
    const r = await api('/api/auth/register', { method: 'POST', body: { name: name.value, email: email.value, password: pw.input.value } });
    clear(out).append(msg(r.ok ? r.data.message : r.data.error, r.ok ? 'ok' : 'bad'));
  }) }, field('Full name', name), field('College email', email, 'Format 26mcaa01@kristujayanti.com: section a, b or c, number 01 to 50.'), pw.el, out, btn),
  h('div', { class: 'row', style: null }, h('button', { class: 'linkbtn', type: 'button', onclick: swap('login') }, 'Back to log in')));
}
function forgotForm(box, swap) {
  const email = input({ type: 'email', required: true, autocomplete: 'username' }); const out = h('div'); const btn = h('button', { class: 'btn block', type: 'submit' }, 'Send reset link');
  box.append(h('h2', null, 'Forgot your password?'), h('p', { class: 'muted' }, 'Enter your college email. We send a link that works for 30 minutes. If you do not get it, ask the project admin to reset your password.'),
    h('form', { onsubmit: busy(btn, async () => { const r = await api('/api/auth/forgot', { method: 'POST', body: { email: email.value } }); clear(out).append(msg(r.ok ? r.data.message : r.data.error, r.ok ? 'ok' : 'bad')); }) }, field('Email', email), out, btn),
    h('div', { class: 'row', style: null }, h('button', { class: 'linkbtn', type: 'button', onclick: swap('login') }, 'Back to log in')));
}
function resetForm(box, swap, token) {
  const pw = passwordField('New password', { autocomplete: 'new-password' }); const out = h('div'); const btn = h('button', { class: 'btn block', type: 'submit' }, 'Save new password');
  box.append(h('h2', null, 'Choose a new password'), h('form', { onsubmit: busy(btn, async () => {
    const r = await api('/api/auth/reset', { method: 'POST', body: { token, newPassword: pw.input.value } });
    if (r.ok) { history.replaceState(null, '', '/'); clear(out).append(msg('Password changed. You can log in now.', 'ok')); } else clear(out).append(msg(r.data.error, 'bad'));
  }) }, pw.el, h('p', { class: 'small muted' }, 'At least 8 characters with a letter and a digit.'), out, btn),
  h('div', { class: 'row', style: null }, h('button', { class: 'linkbtn', type: 'button', onclick: () => { history.replaceState(null, '', '/'); swap('login')(); } }, 'Go to log in')));
}
function mustChange() {
  const box = h('div', { class: 'box' }); const cur = passwordField('Temporary password'); const nw = passwordField('New password', { autocomplete: 'new-password' });
  const out = h('div'); const btn = h('button', { class: 'btn block', type: 'submit' }, 'Save and continue');
  box.append(h('h2', null, 'Choose your own password'), h('p', { class: 'muted' }, 'You are using a temporary password. Pick a new one to continue.'), h('form', { onsubmit: busy(btn, async () => {
    const r = await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: cur.input.value, newPassword: nw.input.value } });
    if (!r.ok) return clear(out).append(msg(r.data.error, 'bad'));
    S.user.mustChangePassword = false; afterLogin();
  }) }, cur.el, nw.el, h('p', { class: 'small muted' }, 'At least 8 characters with a letter and a digit.'), out, btn), h('button', { class: 'linkbtn', type: 'button', onclick: logout }, 'Log out'));
  clear(root).append(h('div', { class: 'auth' }, h('section', { class: 'brandside' }, h('div', { class: 'logo' }, LOGO(), 'Capstone Hub'), h('div', null, h('h1', null, 'One quick step before you start.'))), h('section', { class: 'formside' }, h('div', { class: 'theme-fab' }, themeButton()), h('main', { id: 'main' }, box))));
}
function afterLogin() { if (S.user.mustChangePassword) return mustChange(); go(NAV[S.user.role][0][0]); }

// ---------- team workspace: the review rail, evidence and marks (one component for student, guide and admin) ----------
function ring(value, max) {
  const c = 2 * Math.PI * 30; const f = max ? Math.min(1, value / max) : 0;
  return svg('svg', { class: 'ring', viewBox: '0 0 78 78', role: 'img', 'aria-label': `${num(value)} out of ${num(max)}` }, svg('circle', { class: 't', cx: 39, cy: 39, r: 30 }), svg('circle', { class: 'v', cx: 39, cy: 39, r: 30, 'stroke-dasharray': `${f * c} ${c}` }));
}
async function teamWorkspace(host, key, role, sel) {
  clear(host).append(h('p', { class: 'muted' }, 'Loading team...'));
  const r = await api(`/api/teams/${encodeURIComponent(key)}/progress`);
  if (!r.ok) return clear(host).append(msg(r.data.error || 'Could not load the team', 'bad'));
  drawWorkspace(host, r.data, role, sel);
}
function currentReview(p, sel) {
  if (sel && p.reviews.some((x) => x.id === sel)) return sel;
  const open = p.reviews.find((x) => !x.marks && x.window.open);
  return (open || p.reviews.find((x) => !x.marks) || p.reviews[p.reviews.length - 1]).id;
}
function drawWorkspace(host, p, role, sel) {
  sel = currentReview(p, sel); const t = p.team;
  const again = (np, s) => drawWorkspace(host, np || p, role, s || sel);
  const done = p.reviews.filter((x) => x.marks).length; const firstOpen = p.reviews.find((x) => !x.marks);
  const hero = h('section', { class: 'hero' },
    h('div', { class: 'row' }, h('span', { class: 'plate lg' }, t.teamCode), chip(METHOD_NAME[t.method], 'brand'), h('span', { class: 'grow' }),
      h('div', { class: 'total' }, ring(p.total, p.totalMax), h('div', null, h('span', { class: 'big' }, num(p.total)), h('small', null, `of ${num(p.totalMax)}${p.grade ? ` · grade ${p.grade}` : ''}`)))),
    h('h1', null, t.title),
    h('p', null, t.abstract.length > 190 ? `${t.abstract.slice(0, 187)}...` : t.abstract),
    h('div', { class: 'meta' }, h('span', { class: 'row gap-s' }, people(t.members, 30), t.members.map((m) => m.name).join(' and ')),
      h('span', { class: 'row gap-s' }, t.guide ? [avatar(t.guide, 30), `Guide: ${t.guide.name}`] : 'Guide not allocated yet'), h('span', null, t.domain)));
  const rail = h('ol', { class: 'rail', 'aria-label': 'Reviews' }, p.reviews.map((x, i) => h('li', { class: `${x.marks ? 'done' : x === firstOpen ? 'now' : ''} ${x.id === sel ? 'sel' : ''}` },
    h('button', { type: 'button', 'aria-pressed': x.id === sel ? 'true' : 'false', onclick: () => again(null, x.id) }, h('span', { class: 'dot' }, x.marks ? '✓' : String(i + 1)),
      h('strong', null, x.name), h('small', null, x.title), h('div', { class: 'sc' }, x.marks ? num(x.marks.marks) : '–', h('small', null, ` / ${num(x.max)}`)),
      h('small', null, x.window.start ? `${x.window.start} to ${x.window.end}` : 'Dates not set')))));
  const rv = p.reviews.find((x) => x.id === sel);
  host.replaceChildren(...[hero, h('div', { class: 'block' }, rail), role === 'student' && t.method === 'git' ? gitSetup(p, () => teamWorkspace(host, t.teamCode, role, sel)) : null, reviewPanel(p, rv, role, (np) => again(np, sel))].filter(Boolean));
  if (done === p.reviews.length) host.insertBefore(msg('All four reviews are marked.', 'ok'), host.children[1]);
}
function gitSetup(p, reload) {
  const me = p.team.members.find((m) => m.id === S.user.id) || {};
  const u = input({ value: me.githubUsername || '', placeholder: 'your-github-name', autocomplete: 'off' }); const rp = input({ value: p.team.repoUrl || '', placeholder: 'https://github.com/owner/repository', inputmode: 'url' });
  const out = h('div'); const btn = h('button', { class: 'btn', type: 'submit' }, 'Save Git details');
  return h('section', { class: 'panel block' }, h('h2', null, 'Your Git details'), h('p', { class: 'muted' }, 'Your class is checked with GitHub commits. Every member needs a username and at least one commit in the review period.'),
    h('form', { onsubmit: busy(btn, async () => {
      const a = await api('/api/me/github', { method: 'PUT', body: { username: u.value } });
      if (!a.ok) return clear(out).append(msg(a.data.error, 'bad'));
      const b = await api('/api/teams/mine/repo', { method: 'PUT', body: { repoUrl: rp.value } });
      if (!b.ok) return clear(out).append(msg(b.data.error, 'bad'));
      toast('Git details saved'); reload();
    }) }, h('div', { class: 'grid2' }, field('Your GitHub username', u), field('Team repository link', rp, 'One repository for the team. It must be public.')), out, btn),
    h('p', { class: 'small muted', style: null }, `Members: ${p.team.members.map((m) => `${m.name} (${m.githubUsername || 'no username yet'})`).join(', ')}`));
}
function reviewPanel(p, rv, role, redo) {
  const t = p.team; const guideEdit = role === 'guide'; const verified = rv.status === 'verified';
  const win = rv.window; const winText = win.status === 'unscheduled' ? 'Dates not set' : win.status === 'upcoming' ? `Opens ${win.start}` : win.status === 'closed' ? `Closed ${win.end}` : `Open until ${win.end}`;
  const head = h('div', { class: 'sec-title' }, h('div', null, h('h2', null, `${rv.name}: ${rv.title}`), h('span', { class: 'muted small' }, `Checked by ${METHOD_NAME[t.method].toLowerCase()} · out of ${num(rv.max)}`)),
    h('div', { class: 'row gap-s' }, chip(winText, win.status), chip(verified ? 'verified' : rv.status === 'draft' ? 'in progress' : 'not started', verified ? 'verified' : 'draft')));
  const out = h('div');
  const fail = (r) => { clear(out).append(msg(r.data.error, 'bad'), r.data.missing && r.data.missing.length ? h('ul', null, r.data.missing.map((m) => h('li', null, m))) : null); };
  const ok = (r, text) => { toast(text); redo(r.data); };
  const act = async (path, method, body, text) => { const r = await api(`/api/teams/${t.teamCode}/reviews/${rv.id}/${path}`, { method, body }); r.ok ? ok(r, text) : fail(r); };

  // ----- evidence
  const ev = h('div', { class: 'block' }); const data = rv.data || {};
  let collect = () => ({});
  if (t.method === 'git') {
    ev.append(h('h3', null, 'Commits in this period'), table(['Member', 'GitHub username', { label: 'Commits', num: true }],
      t.members.map((m) => [h('span', { class: 'row gap-s' }, avatar(m, 26), m.name), m.githubUsername || h('span', { class: 'muted' }, 'not set'), data.commits ? String((data.commits[(m.githubUsername || '').toLowerCase()]) || 0) : '–'])),
      h('p', { class: 'small muted' }, data.fetchedAt ? `Fetched ${when(data.fetchedAt)}${data.unmapped ? ` · ${data.unmapped} commits by other accounts are credited to nobody` : ''}` : 'Commits have not been fetched yet.'),
      t.repoUrl ? h('p', { class: 'small' }, 'Repository: ', h('a', { href: t.repoUrl, target: '_blank', rel: 'noopener noreferrer' }, t.repoUrl)) : h('p', { class: 'small muted' }, 'The team has not added its repository link yet.'));
    collect = null;
  } else if (t.method === 'viva') {
    const rows = t.members.map((m) => { const v = (data.members || {})[m.id] || {};
      const att = h('input', { type: 'checkbox', checked: !!v.attended, disabled: !guideEdit || verified, 'aria-label': `${m.name} attended` });
      const rt = h('select', { disabled: !guideEdit || verified, 'aria-label': `${m.name} rating` }, [h('option', { value: '' }, '–'), ...[1, 2, 3, 4, 5].map((n) => h('option', { value: n, selected: v.rating === n }, String(n)))]);
      const rm = h('input', { value: v.remarks || '', maxLength: 200, disabled: !guideEdit || verified, 'aria-label': `${m.name} remarks`, placeholder: 'Remarks' });
      return { m, att, rt, rm }; });
    ev.append(h('h3', null, 'Viva record'), h('p', { class: 'small muted' }, 'Every member must attend and score 3 or more out of 5.'),
      table(['Member', 'Attended', 'Rating (1 to 5)', 'Remarks'], rows.map((x) => [h('span', { class: 'row gap-s' }, avatar(x.m, 26), x.m.name), x.att, x.rt, x.rm])));
    collect = () => ({ members: Object.fromEntries(rows.map((x) => [x.m.id, { attended: x.att.checked, rating: x.rt.value ? Number(x.rt.value) : null, remarks: x.rm.value }])) });
  } else {
    const done = new Set(data.checked || []);
    const boxes = (rv.checklist || []).map((c) => ({ c, el: h('input', { type: 'checkbox', checked: done.has(c.key), disabled: !guideEdit || verified }) }));
    ev.append(h('h3', null, 'Guide checklist'), boxes.map((x) => h('label', { class: 'check' }, x.el, x.c.label)));
    collect = () => ({ checked: boxes.filter((x) => x.el.checked).map((x) => x.c.key) });
  }
  if (rv.missing.length && !verified) ev.append(msg('Still needed before verifying:', 'warn'), h('ul', { class: 'small' }, rv.missing.map((m) => h('li', null, m))));
  if (guideEdit && !verified) {
    const row = h('div', { class: 'row' });
    if (t.method === 'git') row.append(h('button', { class: 'btn', type: 'button', onclick: () => act('evidence', 'POST', {}, 'Commits refreshed') }, 'Refresh from GitHub'));
    else row.append(h('button', { class: 'btn ghost', type: 'button', onclick: () => act('evidence', 'POST', collect(), 'Saved') }, t.method === 'viva' ? 'Save viva record' : 'Save checklist'));
    row.append(h('button', { class: 'btn', type: 'button', disabled: !rv.ready, onclick: () => act('verify', 'POST', undefined, 'Verified and locked') }, 'Verify and lock'));
    ev.append(row);
  }
  if (verified) ev.append(msg(`Verified ${when(rv.verifiedAt)}. The evidence is locked.`, 'ok'));

  // ----- marks (rubric)
  const mk = h('div', { class: 'block' }); mk.append(h('h3', null, 'Marks'));
  const bd = (rv.marks && rv.marks.breakdown) || {};
  if (guideEdit && verified && win.open) {
    const boxes = rv.rubric.map((c) => ({ c, el: h('input', { type: 'number', min: 0, max: c.max, step: 0.5, value: bd[c.key] != null ? bd[c.key] : '', 'aria-label': `${c.label}, out of ${c.max}`, inputmode: 'decimal' }) }));
    const sum = h('b', null, '0'); const remarks = h('textarea', { maxLength: 500, placeholder: 'Remarks for the team (optional)' }, (rv.marks && rv.marks.remarks) || '');
    const upd = () => { sum.textContent = num(boxes.reduce((a, x) => a + (Number(x.el.value) || 0), 0)); }; boxes.forEach((x) => x.el.addEventListener('input', upd)); upd();
    mk.append(h('p', { class: 'small muted' }, 'Enter marks for each criterion in steps of 0.5. The total is added up for you.'),
      h('div', { class: 'rubric' }, boxes.map((x) => h('div', { class: 'rr' }, h('div', null, x.c.label, h('div', { class: 'small muted' }, `Maximum ${num(x.c.max)}`)), x.el))),
      h('div', { class: 'sumline' }, h('span', null, `Total out of ${num(rv.max)}`), sum), field('Remarks', remarks),
      h('button', { class: 'btn', type: 'button', onclick: () => act('marks', 'PUT', { breakdown: Object.fromEntries(boxes.map((x) => [x.c.key, x.el.value])), remarks: remarks.value }, 'Marks saved') }, rv.marks ? 'Update marks' : 'Publish marks'));
  } else if (rv.marks) {
    mk.append(h('div', { class: 'rubric' }, rv.rubric.map((c) => h('div', { class: 'rr' }, h('div', null, c.label, h('div', { class: 'bar' }, h('i', { style: null }))), h('strong', { class: 'right' }, bd[c.key] != null ? `${num(bd[c.key])} / ${num(c.max)}` : '–')))),
      h('div', { class: 'sumline' }, h('span', null, `Total out of ${num(rv.max)}`), h('b', null, num(rv.marks.marks))), rv.marks.remarks ? h('p', { class: 'muted' }, `Remarks: ${rv.marks.remarks}`) : null);
    mk.querySelectorAll('.bar i').forEach((i, n) => { const c = rv.rubric[n]; i.style.width = `${c.max ? Math.round(((bd[c.key] || 0) / c.max) * 100) : 0}%`; });
    if (guideEdit && verified && !win.open) mk.append(msg(`${rv.name} is not open, so the marks cannot be changed. Ask the admin to change its dates.`, 'warn'));
  } else {
    mk.append(h('p', { class: 'muted' }, guideEdit ? (verified ? `${rv.name} is not open for marks right now (${winText.toLowerCase()}). Ask the admin to change its dates.` : 'Marks open after you verify the evidence.') : 'Marks appear here once the guide has verified your progress and entered them.'));
  }
  return h('section', { class: 'panel block' }, head, ev, mk, out);
}

// ---------- student pages ----------
const PAGES = { student: {}, guide: {}, admin: {} };
PAGES.student.home = async (main) => {
  main.append(pageHead(`Hello, ${S.user.name.split(' ')[0]}`, 'Your project, your guide and your four reviews in one place.'));
  const r = await api('/api/teams/mine'); const t = r.data.team;
  if (!t) return main.append(empty('You have no project yet', 'Register your idea alone or with one partner from your class.', h('button', { class: 'btn', type: 'button', onclick: () => go('register') }, 'Register a project')));
  if (t.status === 'pending') return main.append(h('section', { class: 'panel' }, h('div', { class: 'row' }, h('span', { class: 'plate lg' }, t.teamCode), chip('Waiting for the admin', 'pending')), h('h2', null, t.title), h('p', { class: 'muted' }, 'The admin checks every project before it appears on the dashboard. Your guide is allocated after approval. You will get an email.'), t.reviewNote ? msg(`Note: ${t.reviewNote}`, 'info') : null));
  const host = h('div'); main.append(host); teamWorkspace(host, t.teamCode, 'student');
};
PAGES.student.register = async (main) => {
  main.append(pageHead('My project', 'One idea per team. A team is one student or two from the same class.'));
  const r = await api('/api/teams/mine');
  if (r.data.team) return main.append(h('section', { class: 'panel' }, h('div', { class: 'row' }, h('span', { class: 'plate lg' }, r.data.team.teamCode), chip(r.data.team.status)), h('h2', null, r.data.team.title), h('p', { class: 'muted' }, r.data.team.abstract), h('p', null, `Team: ${r.data.team.members.join(' and ')}`), h('button', { class: 'btn', type: 'button', onclick: () => go('home') }, 'Open my journey')));
  const title = input({ minLength: 5, maxLength: 120, required: true }); const abs = h('textarea', { id: uid('f'), minLength: 30, maxLength: 1000, required: true });
  const dom = h('select', { id: uid('f') }, DOMAINS.map((d) => h('option', { value: d }, d))); const partner = input({ type: 'email', placeholder: `26mca${S.user.section.toLowerCase()}02@kristujayanti.com (optional)` });
  const live = h('div', { 'aria-live': 'polite' }); const out = h('div'); const btn = h('button', { class: 'btn', type: 'submit' }, 'Register project');
  let timer; const check = () => { clearTimeout(timer); timer = setTimeout(async () => {
    if (title.value.trim().length < 5) return clear(live);
    const c = await api('/api/teams/check', { method: 'POST', body: { title: title.value, abstract: abs.value } }); clear(live);
    if (c.ok && c.data.matches.length) live.append(msg(c.data.blocked ? 'A very similar project is already registered. Please choose a different idea.' : 'Similar projects exist. Make sure yours is different.', c.data.blocked ? 'bad' : 'warn'), h('ul', { class: 'small' }, c.data.matches.map((m) => h('li', null, `${m.title} (${Math.round(m.score * 100)}% similar)`))));
  }, 450); }; title.addEventListener('input', check); abs.addEventListener('input', check);
  main.append(h('section', { class: 'panel' }, h('form', { onsubmit: busy(btn, async () => {
    const x = await api('/api/teams', { method: 'POST', body: { title: title.value, abstract: abs.value, domain: dom.value, partnerEmail: partner.value } });
    if (!x.ok) return clear(out).append(msg(x.data.error, 'bad'));
    toast(`Registered as ${x.data.team.teamCode}`); go('home');
  }) }, field('Project title', title), field('What will it do, and for whom?', abs, '30 to 1000 characters.'), live, h('div', { class: 'grid2' }, field('Domain', dom), field('Partner email', partner, `Optional. Must be an approved student of class ${S.user.section}.`)), out, btn)));
};
function projectList(teams, withStatus) {
  const q = input({ type: 'search', placeholder: 'Search title, member or team id', 'aria-label': 'Search projects' }); const list = h('div');
  const draw = () => { const s = q.value.trim().toLowerCase(); const rows = teams.filter((t) => !s || `${t.title} ${t.members.join(' ')} ${t.teamCode} ${t.domain}`.toLowerCase().includes(s));
    clear(list).append(rows.length ? table(['Team', 'Project', 'Members', 'Domain', 'Class'].concat(withStatus ? ['Status'] : []), rows.map((t) => [h('span', { class: 'plate' }, t.teamCode), h('div', null, h('strong', null, t.title), t.mine ? h('span', null, ' ', chip('yours', 'brand')) : null), t.members.join(' and '), t.domain, t.section].concat(withStatus ? [chip(t.status)] : [])))
      : empty('No projects match', 'Try a different search.')); };
  q.addEventListener('input', draw); draw(); return h('div', null, h('div', { class: 'field' }, q), list);
}
PAGES.student.registered = PAGES.guide.registered = async (main) => {
  main.append(pageHead('Registered projects', 'Everything taken so far, so no idea is repeated. Pending ones are still waiting for the admin.'));
  const r = await api('/api/teams/registered'); main.append(projectList(r.data.teams, true));
};
PAGES.student.dashboard = async (main) => {
  main.append(pageHead('Dashboard', 'Approved projects only.'));
  const r = await api('/api/dashboard'); const by = Object.entries(r.data.byDomain);
  main.append(h('div', { class: 'grid3 block' }, h('div', { class: 'tile' }, h('b', null, String(r.data.teams.length)), h('span', null, 'approved projects')), by.map(([d, n]) => h('div', { class: 'tile' }, h('b', null, String(n)), h('span', null, d)))), r.data.teams.length ? projectList(r.data.teams, false) : empty('Nothing approved yet', 'Projects appear here after the admin approves them.'));
};

// ---------- guide pages ----------
PAGES.guide.teams = async (main) => {
  main.append(pageHead('My teams', 'Open a team to check evidence and enter marks.'));
  const r = await api('/api/guide/teams'); const teams = r.data.teams || [];
  if (!teams.length) return main.append(empty('No teams allocated yet', 'The admin allocates teams to guides. They will appear here.'));
  main.append(table(['Team', 'Project', 'Members', 'Method', 'Reviews', { label: 'Total', num: true }, ''], teams.map((t) => [h('span', { class: 'plate' }, t.teamCode), h('strong', null, t.title), people(t.members, 28), METHOD_NAME[t.method],
    h('span', { class: 'row gap-s' }, t.reviews.map((x) => chip(x.marks != null ? num(x.marks) : x.status === 'verified' ? 'verified' : x.ready ? 'ready' : '–', x.marks != null ? 'ok' : x.status))), num(t.total), h('button', { class: 'btn sm', type: 'button', onclick: () => go('team', { key: t.teamCode, parent: 'teams' }) }, 'Open')])));
};
PAGES.guide.team = (main) => teamPage(main, 'guide', 'teams');
function teamPage(main, role, parent) {
  main.append(h('button', { class: 'linkbtn', type: 'button', onclick: () => go(S.data.back || parent) }, 'Back'));
  const host = h('div'); main.append(host); teamWorkspace(host, S.data.key, role);
}
PAGES.guide.desk = (main) => {
  main.append(pageHead('Marks desk', 'Type a team id to open its reviews. Each review has its own marking rubric.'));
  const id = input({ placeholder: 'CH-A-001', 'aria-label': 'Team id', autocomplete: 'off', maxLength: 12 }); const host = h('div', { class: 'block' }); const btn = h('button', { class: 'btn', type: 'submit' }, icon('search'), 'Open team');
  main.append(h('form', { class: 'lookup', onsubmit: (e) => { e.preventDefault(); if (id.value.trim()) teamWorkspace(clear(host), id.value.trim(), 'guide'); } }, id, btn), host);
  id.focus();
};

// ---------- admin pages ----------
PAGES.admin.overview = async (main) => {
  main.append(pageHead('Overview', 'What needs you today.'));
  const [reg, pend, app_, alloc, rep, ppl] = await Promise.all([api('/api/admin/registrations'), api('/api/admin/teams?status=pending'), api('/api/admin/teams?status=approved'), api('/api/admin/allocation'), api('/api/admin/report'), api('/api/admin/people')]);
  const unalloc = (alloc.data.teams || []).filter((t) => !t.guideId).length; const marked = (rep.data.rows || []).filter((x) => x.grade !== 'Pending').length;
  const tile = (n, label, page, hot) => h('button', { class: `tile${hot && n ? ' hot' : ''}`, type: 'button', onclick: () => go(page) }, h('b', null, String(n)), h('span', null, label));
  main.append(h('div', { class: 'grid3' }, tile(reg.data.registrations.length, 'access requests waiting', 'requests', true), tile(pend.data.teams.length, 'projects waiting for approval', 'projects', true), tile(unalloc, 'teams without a guide', 'allocation', true),
    tile(app_.data.teams.length, 'approved projects', 'projects'), tile(marked, 'teams fully marked', 'marks'), tile((ppl.data.people || []).filter((p) => p.role === 'student').length, 'students', 'people')));
  main.append(h('section', { class: 'panel block' }, h('h2', null, 'How a review runs'), h('ol', null, h('li', null, 'Students register a project. You approve it and the team gets an id such as CH-A-001.'), h('li', null, 'Allocate guides. Everyone is told by email.'),
    h('li', null, 'Set each review week in Settings. Guides check evidence, verify it, then enter marks by team id.'), h('li', null, 'Read the Marks page or download the CSV.'))));
};
PAGES.admin.requests = async (main) => {
  main.append(pageHead('Access requests', 'Students who asked for an account. Approve only people you recognise.'));
  const r = await api('/api/admin/registrations'); const list = r.data.registrations;
  if (!list.length) return main.append(empty('No requests waiting', 'New requests show up here and in the badge on the left.'));
  main.append(table(['Student', 'Email', 'Class', 'Requested', ''], list.map((u) => [h('span', { class: 'row gap-s' }, avatar(u, 28), u.name), u.email, u.section || '', when(u.requestedAt),
    h('span', { class: 'row gap-s' }, h('button', { class: 'btn sm', type: 'button', onclick: async () => { await api(`/api/admin/registrations/${u.id}/approve`, { method: 'POST' }); toast('Approved'); go('requests'); } }, 'Approve'),
      h('button', { class: 'btn sm danger', type: 'button', onclick: async () => { await api(`/api/admin/registrations/${u.id}/reject`, { method: 'POST' }); toast('Rejected'); go('requests'); } }, 'Reject'))])));
};
PAGES.admin.projects = async (main) => {
  main.append(pageHead('Projects', 'Approve a project before it shows on the dashboard.'));
  const status = S.data.status || 'pending';
  main.append(h('div', { class: 'tabs', role: 'tablist' }, ['pending', 'approved', 'rejected'].map((s) => h('button', { type: 'button', role: 'tab', 'aria-selected': s === status ? 'true' : 'false', onclick: () => go('projects', { status: s }) }, s[0].toUpperCase() + s.slice(1)))));
  const r = await api(`/api/admin/teams?status=${status}`); const teams = r.data.teams;
  if (!teams.length) return main.append(empty(`No ${status} projects`, status === 'pending' ? 'Nothing is waiting for you.' : 'Nothing here yet.'));
  main.append(h('div', { class: 'stack' }, teams.map((t) => {
    const note = h('input', { placeholder: 'Reason (needed to reject)', 'aria-label': `Reason for ${t.teamCode}` }); const out = h('div');
    return h('section', { class: 'panel' }, h('div', { class: 'row' }, h('span', { class: 'plate' }, t.teamCode), chip(t.domain, 'brand'), chip(`Class ${t.section}`), h('span', { class: 'grow' }), chip(t.status)), h('h3', { class: 'block' }, t.title), h('p', { class: 'muted' }, t.abstract),
      h('p', { class: 'small' }, `${t.members.join(' and ')} · ${t.memberEmails.join(', ')}`),
      t.similar.length ? msg(`Similar to: ${t.similar.map((m) => `${m.title} (${Math.round(m.score * 100)}%)`).join('; ')}`, 'warn') : null, t.reviewNote ? msg(`Note: ${t.reviewNote}`, 'info') : null,
      status === 'pending' ? h('div', null, out, h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async () => { const x = await api(`/api/admin/teams/${t.id}/approve`, { method: 'POST', body: { note: note.value } }); if (x.ok) { toast('Approved'); go('projects'); } else clear(out).append(msg(x.data.error, 'bad')); } }, 'Approve'),
        note, h('button', { class: 'btn danger', type: 'button', onclick: async () => { const x = await api(`/api/admin/teams/${t.id}/reject`, { method: 'POST', body: { note: note.value } }); if (x.ok) { toast('Rejected'); go('projects'); } else clear(out).append(msg(x.data.error, 'bad')); } }, 'Reject'))) : null);
  })));
};
PAGES.admin.allocation = async (main) => {
  main.append(pageHead('Guide allocation', 'Spread teams evenly, or choose a guide by hand.'));
  const r = await api('/api/admin/allocation'); const d = r.data;
  const reload = () => go('allocation');
  main.append(h('div', { class: 'row block' }, h('button', { class: 'btn', type: 'button', onclick: async () => { const x = await api('/api/admin/allocation/auto', { method: 'POST' }); x.ok ? toast(`${x.data.assigned} teams allocated`) : toast(x.data.error); reload(); } }, 'Auto-balance guides'),
    h('span', { class: 'muted' }, `${d.teams.length} approved teams · ${d.guides.length} guides · up to ${d.capacity} teams each`)));
  main.append(h('div', { class: 'grid3 block' }, d.guides.map((g) => h('div', { class: 'tile' }, h('span', { class: 'row gap-s' }, avatar(g, 30), g.name), h('b', null, String(g.count)), h('span', null, 'teams')))));
  if (!d.teams.length) return main.append(empty('No approved teams yet', 'Approve projects first.'));
  main.append(table(['Team', 'Project', 'Members', 'Guide'], d.teams.map((t) => { const sel = h('select', { 'aria-label': `Guide for ${t.teamCode}`, onchange: async () => { const x = await api(`/api/admin/teams/${t.id}/guide`, { method: 'PUT', body: { guideId: Number(sel.value) } }); toast(x.ok ? 'Guide updated' : x.data.error); reload(); } },
    [h('option', { value: '' }, 'Not allocated'), ...d.guides.map((g) => h('option', { value: g.id, selected: g.id === t.guideId }, g.name))]);
  return [h('span', { class: 'plate' }, t.teamCode), h('strong', null, t.title), t.members.join(' and '), sel]; })));
};

// ----- people: directory, photos, temporary passwords, new students and guides
async function squarePhoto(file) {
  const bmp = await createImageBitmap(file); const s = Math.min(bmp.width, bmp.height); const c = document.createElement('canvas'); c.width = c.height = 256;
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 256, 256);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
}
function secretBox(title, rows) {
  return h('div', { class: 'msg ok' }, h('strong', null, title), h('p', { class: 'small' }, 'Shown only now. Copy it and hand it over safely.'), rows.map((r) => h('div', null, r.label ? `${r.label}: ` : '', h('span', { class: 'secret' }, r.value))));
}
PAGES.admin.people = async (main) => {
  main.append(pageHead('People', 'Photos are added by you only. Anyone signed in can see them.'));
  const filter = S.data.filter || 'student'; const notice = h('div');
  main.append(h('div', { class: 'tabs', role: 'tablist' }, [['student', 'Students'], ['guide', 'Guides'], ['add', 'Add people']].map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': k === filter ? 'true' : 'false', onclick: () => go('people', { filter: k }) }, l))), notice);
  if (filter === 'add') return addPeople(main, notice);
  const r = await api('/api/admin/people'); const all = r.data.people.filter((p) => p.role === filter);
  const q = input({ type: 'search', placeholder: 'Search name, email or team id', 'aria-label': 'Search people' }); const list = h('div');
  let limit = 30;
  const draw = () => { const s = q.value.trim().toLowerCase(); const found = all.filter((p) => !s || `${p.name} ${p.email} ${p.teamCode || ''}`.toLowerCase().includes(s)); const rows = found.slice(0, limit);
    clear(list).append(table(['Person', 'Email', filter === 'student' ? 'Class and team' : 'Role', 'Status', 'Photo and actions'], rows.map((p) => {
      const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'vh', 'aria-label': `Photo for ${p.name}`, onchange: async () => {
        if (!file.files[0]) return; try { const blob = await squarePhoto(file.files[0]); const x = await api(`/api/admin/users/${p.id}/photo`, { method: 'PUT', raw: { type: 'image/jpeg', data: blob } });
          if (x.ok) { photos.delete(p.id); toast('Photo saved'); go('people', { filter }); } else toast(x.data.error); } catch { toast('That file could not be read as a picture'); } } });
      return [h('span', { class: 'row gap-s' }, avatar(p, 34), h('strong', null, p.name)), p.email, filter === 'student' ? `${p.section}${p.teamCode ? ` · ${p.teamCode}` : ''}` : 'Guide', chip(p.status),
        h('span', { class: 'row gap-s' }, file, h('button', { class: 'btn ghost sm', type: 'button', onclick: () => file.click() }, icon('camera'), p.hasPhoto ? 'Change' : 'Add photo'),
          p.hasPhoto ? h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { await api(`/api/admin/users/${p.id}/photo`, { method: 'DELETE' }); photos.delete(p.id); go('people', { filter }); } }, 'Remove') : null,
          h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { const x = await api(`/api/admin/users/${p.id}/reset-password`, { method: 'POST' }); clear(notice).append(x.ok ? secretBox(`Temporary password for ${p.name}`, [{ value: x.data.temporaryPassword }]) : msg(x.data.error, 'bad')); window.scrollTo(0, 0); } }, 'Reset password'),
          h('button', { class: `btn sm ${p.status === 'active' ? 'danger' : 'ghost'}`, type: 'button', onclick: async () => { await api(`/api/admin/users/${p.id}/status`, { method: 'PUT', body: { status: p.status === 'active' ? 'disabled' : 'active' } }); go('people', { filter }); } }, p.status === 'active' ? 'Disable' : 'Enable'))]; })));
    if (found.length > limit) list.append(h('div', { class: 'row', style: null }, h('span', { class: 'muted small' }, `Showing ${limit} of ${found.length}`), h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { limit += 30; draw(); } }, 'Show more')));
  };
  q.addEventListener('input', () => { limit = 30; draw(); }); draw(); main.append(h('div', { class: 'field' }, q), list);
};
function addPeople(main, notice) {
  const g = { name: input({ autocomplete: 'off' }), email: input({ type: 'email', placeholder: 'name@kristujayanti.com' }) }; const gbtn = h('button', { class: 'btn', type: 'submit' }, 'Create guide');
  const lines = h('textarea', { id: uid('f'), placeholder: 'Asha Rao, 26mcaa01@kristujayanti.com\nBen Thomas, 26mcab02@kristujayanti.com', rows: 6 }); const sbtn = h('button', { class: 'btn', type: 'submit' }, 'Create students');
  main.append(h('div', { class: 'grid2' },
    h('section', { class: 'panel' }, h('h2', null, 'Add a guide'), h('p', { class: 'muted' }, 'Guides never sign up themselves. You create the login and share the temporary password. They must change it at first login.'),
      h('form', { onsubmit: busy(gbtn, async () => { const x = await api('/api/admin/faculty', { method: 'POST', body: { name: g.name.value, email: g.email.value } });
        clear(notice).append(x.ok ? secretBox(`Guide ${x.data.user.name} created`, [{ label: x.data.user.email, value: x.data.temporaryPassword }]) : msg(x.data.error, 'bad')); }) }, field('Name', g.name), field('College email', g.email), gbtn)),
    h('section', { class: 'panel' }, h('h2', null, 'Add students'), h('p', { class: 'muted' }, 'One per line: name, then student id email (section a, b or c, number 01 to 50). Up to 60 at a time. Each gets a temporary password.'),
      h('form', { onsubmit: busy(sbtn, async () => {
        const students = lines.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.lastIndexOf(','); return { name: l.slice(0, i).trim(), email: l.slice(i + 1).trim() }; });
        const x = await api('/api/admin/students', { method: 'POST', body: { students } }); clear(notice);
        if (x.data.created && x.data.created.length) notice.append(secretBox(`${x.data.created.length} students created`, x.data.created.map((c) => ({ label: c.email, value: c.temporaryPassword }))));
        if (x.data.skipped && x.data.skipped.length) notice.append(msg('Skipped:', 'warn'), h('ul', { class: 'small' }, x.data.skipped.map((s) => h('li', null, `${s.email || '(empty)'}: ${s.reason}`)))); if (!x.ok && x.data.error) notice.append(msg(x.data.error, 'bad'));
      }) }, field('Students', lines), sbtn))));
}

// ----- marks and settings
PAGES.admin.marks = async (main) => {
  main.append(pageHead('Marks', 'Every team across the four reviews.', h('a', { class: 'btn ghost', href: '#', onclick: async (e) => { e.preventDefault(); const res = await fetch('/api/admin/report.csv', { headers: { Authorization: `Bearer ${S.token}` } }); const u = URL.createObjectURL(await res.blob()); const a = h('a', { href: u, download: 'capstone-hub-marks.csv' }); document.body.append(a); a.click(); a.remove(); } }, 'Download CSV')));
  const id = input({ placeholder: 'CH-A-001', 'aria-label': 'Team id', maxLength: 12 });
  main.append(h('form', { class: 'lookup', onsubmit: (e) => { e.preventDefault(); if (id.value.trim()) go('team', { key: id.value.trim(), parent: 'marks', back: 'marks' }); } }, id, h('button', { class: 'btn', type: 'submit' }, icon('search'), 'See a team')));
  const r = await api('/api/admin/report'); const rows = r.data.rows; const revs = r.data.reviews;
  if (!rows.length) return main.append(h('div', { class: 'block' }, empty('No approved teams yet', 'Marks appear here once guides publish them.')));
  main.append(h('div', { class: 'block' }, table(['Team', 'Project', 'Class', 'Guide'].concat(revs.map((x) => ({ label: `${x.name} (${num(x.max)})`, num: true })), [{ label: `Total (${num(r.data.totalMax)})`, num: true }, 'Grade']),
    rows.map((x) => [h('button', { class: 'plate', type: 'button', onclick: () => go('team', { key: x.teamCode, parent: 'marks', back: 'marks' }) }, x.teamCode), x.title, x.section, x.guide || '–'].concat(revs.map((rv) => (x[rv.id] != null ? num(x[rv.id]) : '–')), [h('strong', null, num(x.total)), chip(x.grade, x.grade === 'Pending' ? 'pending' : x.grade === 'F' ? 'rejected' : 'ok')])))));
};
PAGES.admin.team = (main) => teamPage(main, 'admin', 'marks');
PAGES.admin.settings = async (main) => {
  main.append(pageHead('Settings', 'These rules apply to teams registered after you change them, except review dates and maximum marks.'));
  const r = await api('/api/admin/settings'); const d = r.data; const st = d.settings;
  const mSel = Object.fromEntries(['A', 'B', 'C'].map((k) => [k, h('select', { id: uid('f') }, d.methods.map((m) => h('option', { value: m, selected: st.sectionMethods[k] === m }, METHOD_NAME[m])))]));
  const cap = input({ value: st.maxTeamsPerGuide, placeholder: 'auto' }); const out = h('div'); const btn = h('button', { class: 'btn', type: 'submit' }, 'Save settings');
  const dates = Object.fromEntries(d.reviews.map((rv) => [rv.id, input({ type: 'date', value: (st.windows || {})[rv.id] || '' })]));
  const maxes = Object.fromEntries(d.reviews.map((rv) => [rv.id, input({ type: 'number', min: 1, max: 100, step: 0.5, value: rv.max })]));
  main.append(h('form', { onsubmit: busy(btn, async () => {
    const v = cap.value.trim().toLowerCase();
    const body = { sectionMethods: Object.fromEntries(Object.entries(mSel).map(([k, e]) => [k, e.value])), maxTeamsPerGuide: v === '' || v === 'auto' ? 'auto' : Number(v), windows: Object.fromEntries(Object.entries(dates).map(([k, e]) => [k, e.value])),
      maxMarks: Object.fromEntries(Object.entries(maxes).map(([k, e]) => [k, Number(e.value)])) };
    let x = await api('/api/admin/settings', { method: 'PUT', body });
    if (!x.ok && x.status === 409) { delete body.maxMarks; x = await api('/api/admin/settings', { method: 'PUT', body }); if (x.ok) { clear(out).append(msg('Saved. Maximum marks stay locked because marks already exist.', 'warn')); return; } }
    clear(out).append(msg(x.ok ? 'Settings saved.' : x.data.error, x.ok ? 'ok' : 'bad')); if (x.ok) toast('Settings saved');
  }) },
  h('section', { class: 'panel' }, h('h2', null, 'How each class is checked'), h('div', { class: 'grid3' }, ['A', 'B', 'C'].map((k) => field(`Class ${k}`, mSel[k]))), h('p', { class: 'small muted' }, 'A team keeps the method of its class from the day it registers.')),
  h('section', { class: 'panel' }, h('h2', null, 'Guide workload'), field('Teams per guide', cap, 'Type auto to spread evenly, or a number.')),
  h('section', { class: 'panel' }, h('h2', null, 'Review weeks and marks'), h('p', { class: 'muted' }, `Each review stays open for ${d.windowDays} days from its start date. Guides can only record evidence and marks while it is open.`),
    table(['Review', 'Starts on', { label: 'Maximum marks', num: true }, 'Marking criteria'], d.reviews.map((rv) => [h('div', null, h('strong', null, rv.name), h('div', { class: 'small muted' }, rv.title)), dates[rv.id], maxes[rv.id], h('span', { class: 'small' }, rv.rubric.map((c) => `${c.label} ${num(c.max)}`).join(' · '))])),
    h('p', { class: 'small muted' }, `Total of all reviews: ${num(d.totalMax)}. Maximums lock after the first marks are entered.`)), out, btn));
};
PAGES.admin.outbox = async (main) => {
  main.append(pageHead('Email outbox', 'Every email the system sends is kept here. Password reset links appear here too.'));
  const r = await api('/api/admin/outbox'); const mail = r.data.mail;
  if (!mail.length) return main.append(empty('No emails yet', 'Approvals, allocations and marks create emails.'));
  main.append(table(['When', 'To', 'Subject', 'Sent'], mail.map((m) => [when(m.createdAt), m.to, h('details', null, h('summary', null, m.subject), h('pre', { class: 'small' }, m.body)), chip(m.sent ? 'sent' : m.error ? 'failed' : 'saved only', m.sent ? 'ok' : m.error ? 'rejected' : 'pending')])));
};

// ---------- start ----------
(async function boot() {
  const m = /^#\/reset\/([a-f0-9]{64})$/.exec(location.hash);
  if (m) return renderAuth('reset', m[1]);
  if (S.token) { const r = await api('/api/me'); if (r.ok) { S.user = r.data.user; return afterLogin(); } if (r.data.code === 'MUST_CHANGE_PASSWORD') { const me = await api('/api/me'); void me; } }
  renderAuth('login');
})();
