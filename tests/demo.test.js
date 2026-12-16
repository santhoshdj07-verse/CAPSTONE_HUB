'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, DOMAIN } = require('./helpers');
const { seedDemoProjects } = require('../src/services/demoProjects');
const { findSimilar } = require('../src/services/similarity');

test('built-in demo projects: 12 per class, approved, allocated, distinct, named students stay free', async (t) => {
  const ctx = await startApp();
  t.after(() => ctx.close && ctx.close());
  const repo = ctx.repo;
  assert.equal(await seedDemoProjects(repo, { domain: DOMAIN, perClass: 48 }), 36);
  assert.equal(await seedDemoProjects(repo, { domain: DOMAIN, perClass: 48 }), 0, 'second call adds nothing');
  const teams = await repo.listTeams({});
  for (const s of ['A', 'B', 'C']) {
    const mine = teams.filter((x) => x.section === s);
    assert.equal(mine.length, 12);
    assert.deepEqual(mine.map((x) => x.teamCode).sort(), Array.from({ length: 12 }, (_, i) => `CH-${s}-${String(i + 1).padStart(3, '0')}`));
    assert.ok(mine.every((x) => x.status === 'approved' && x.guideId));
    assert.equal(mine.filter((x) => x.members.length === 2).length, 2);
    assert.ok(mine.every((x) => x.members.every((m) => m.email.startsWith(`26mca${s.toLowerCase()}`))), 'pairs stay inside the class');
  }
  assert.deepEqual([...new Set(teams.map((x) => x.method))].sort(), ['git', 'manual', 'viva']);
  const perGuide = {};
  teams.forEach((x) => { perGuide[x.guideId] = (perGuide[x.guideId] || 0) + 1; });
  assert.ok(Math.max(...Object.values(perGuide)) - Math.min(...Object.values(perGuide)) <= 1, 'guides share the teams evenly');
  // no two demo projects look alike to the duplicate check
  for (const a of teams) {
    const hits = findSimilar({ title: a.title, abstract: a.abstract }, teams.filter((b) => b.id !== a.id));
    assert.deepEqual(hits, [], `${a.title} resembles another demo project`);
  }
  assert.equal(new Set(teams.map((x) => x.title)).size, 36);
  assert.equal(await repo.teamOfStudent((await repo.findUserByEmail(`26mcaa45@${DOMAIN}`)).id), null, 'Jarvis is still free');
});
