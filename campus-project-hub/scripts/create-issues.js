'use strict';
// Creates one GitHub issue per backlog story using the GitHub CLI (gh).
// Usage:  node scripts/create-issues.js --dry-run     (only prints what it would do)
//         node scripts/create-issues.js               (run inside your cloned repo after `gh auth login`)
const { spawnSync } = require('node:child_process');
const stories = require('../docs/phase1/backlog.json');
const dry = process.argv.includes('--dry-run');

const run = (args) => {
  if (dry) return console.log('gh', args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' '));
  const r = spawnSync('gh', args, { stdio: 'inherit' });
  if (r.status !== 0) { console.error('gh failed. Is the GitHub CLI installed and are you logged in (gh auth login)?'); process.exit(1); }
};
for (const l of ['must', 'should', 'could', 'sprint-1', 'sprint-2', 'sprint-3', 'story', 'bug']) run(['label', 'create', l, '--force']);
for (const s of stories) {
  const body = [`**${s.story}**`, '', `Priority: ${s.moscow}  |  Points: ${s.pts}  |  Sprint: ${s.sprint}  |  Depends on: ${s.dependsOn || 'none'}`,
    '', '## Acceptance criteria', ...s.ac.map((a) => `- ${a}`)].join('\n');
  run(['issue', 'create', '--title', `${s.id}: ${s.title}`, '--body', body, '--label', `story,${s.moscow.toLowerCase()},sprint-${s.sprint}`]);
}
