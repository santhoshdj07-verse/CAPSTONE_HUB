'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, svg } = require('../scripts/burndown');

test('burndown: parses rows and draws an SVG with both lines', () => {
  const rows = parse('date,remaining_points\n2026-12-01,20\n2026-12-02,17\n2026-12-03,17\n');
  assert.equal(rows.length, 3);
  const out = svg(rows, '2026-12-08');
  assert.match(out, /^<svg /);
  assert.match(out, /<polyline /);
  assert.match(out, /stroke-dasharray/);
});
test('burndown: rejects bad input with a clear message', () => {
  assert.throws(() => parse('x,y\n2026-12-01,1\n2026-12-02,1'), /First line/);
  assert.throws(() => parse('date,remaining_points\n2026-12-01,5'), /at least 2 rows/);
  assert.throws(() => parse('date,remaining_points\n1 Dec,5\n2026-12-02,3'), /date must look like/);
  assert.throws(() => parse('date,remaining_points\n2026-12-01,-1\n2026-12-02,3'), /0 or more/);
});
