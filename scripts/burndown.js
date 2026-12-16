'use strict';
// Draws a sprint burndown chart (SVG) from a CSV that the team fills in every day.
//   CSV:  date,remaining_points   (first row = sprint start with ALL committed points; one row per day after that)
//   Use:  npm run burndown -- docs/sprints/sprint-1-burndown.csv [sprint-end-date YYYY-MM-DD]
// The grey line is the ideal line (points fall evenly to 0 by the end date), the blue line is what really happened.
const fs = require('node:fs');
const path = require('node:path');

function parse(text) {
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (rows.shift().toLowerCase().replace(/\s/g, '') !== 'date,remaining_points') throw new Error('First line must be: date,remaining_points');
  if (rows.length < 2) throw new Error('Need at least 2 rows: the sprint start and one later day');
  return rows.map((r, i) => {
    const [d, p] = r.split(',').map((x) => x.trim());
    const t = Date.parse(`${d}T00:00:00Z`);
    const pts = Number(p);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(t)) throw new Error(`Row ${i + 2}: date must look like 2026-12-21`);
    if (!Number.isFinite(pts) || pts < 0) throw new Error(`Row ${i + 2}: remaining_points must be a number, 0 or more`);
    return { d, t, pts };
  });
}

function svg(rows, endDate) {
  const W = 720, H = 360, L = 56, R = 20, T = 24, B = 48;
  const t0 = rows[0].t;
  const t1 = endDate ? Date.parse(`${endDate}T00:00:00Z`) : rows[rows.length - 1].t;
  if (!(t1 > t0)) throw new Error('The end date must be after the first date');
  const max = Math.max(...rows.map((r) => r.pts)) || 1;
  const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const y = (p) => T + (1 - p / max) * (H - T - B);
  const actual = rows.map((r) => `${x(r.t).toFixed(1)},${y(r.pts).toFixed(1)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const days = Math.round((t1 - t0) / 86400000);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sprint burndown chart: ${rows[0].d} to ${new Date(t1).toISOString().slice(0, 10)}" font-family="sans-serif" font-size="12">
<rect width="${W}" height="${H}" fill="#ffffff"/>
${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e6ee"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" fill="#444">${v}</text>`).join('\n')}
<line x1="${x(t0)}" y1="${y(max)}" x2="${x(t1)}" y2="${y(0)}" stroke="#8a90a2" stroke-dasharray="6 4" stroke-width="2"/>
<polyline points="${actual}" fill="none" stroke="#2a44e8" stroke-width="3"/>
${rows.map((r) => `<circle cx="${x(r.t).toFixed(1)}" cy="${y(r.pts).toFixed(1)}" r="4" fill="#2a44e8"/>`).join('\n')}
<text x="${L}" y="${H - 14}" fill="#444">${rows[0].d}</text>
<text x="${W - R}" y="${H - 14}" text-anchor="end" fill="#444">${new Date(t1).toISOString().slice(0, 10)} (${days} days)</text>
<text x="${L}" y="14" fill="#444">Story points remaining</text>
<text x="${W - R}" y="14" text-anchor="end" fill="#2a44e8">actual</text>
<text x="${W - R - 52}" y="14" text-anchor="end" fill="#6b7186">ideal</text>
</svg>
`;
}

if (require.main === module) {
  const [file, end] = process.argv.slice(2);
  if (!file) { console.error('Usage: npm run burndown -- docs/sprints/sprint-1-burndown.csv [sprint-end-date]'); process.exit(1); }
  try {
    const out = file.replace(/\.csv$/i, '') + '.svg';
    fs.writeFileSync(out, svg(parse(fs.readFileSync(file, 'utf8')), end));
    console.log(`Wrote ${path.relative(process.cwd(), out)}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { parse, svg };
