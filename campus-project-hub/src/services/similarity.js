'use strict';
/**
 * Duplicate-project check.
 * Titles and abstracts are reduced to keyword sets (generic words removed, plural
 * "s" stripped). Two projects are compared with the average of the Jaccard score
 * and the overlap coefficient (overlap only counts when 2+ keywords are shared,
 * so one generic word never triggers a match). The best of the title-only score
 * and the title+abstract score is used.
 *   score >= BLOCK_AT  -> registration is refused (same idea already registered)
 *   score >= FLAG_AT   -> allowed, but shown to the student and the admin
 */
const BLOCK_AT = 0.5;
const FLAG_AT = 0.25;

const STOP = new Set(('the and for with from using based via into this that our your are was were been will can '
  + 'web platform system systems application applications app apps online portal management tool tools '
  + 'software website site simple new mini each every all any one two also both their them they its '
  + 'allow allows help helps let lets make makes provide provides support supports').split(' '));

function tokens(text) {
  const out = new Set();
  for (const raw of String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ')) {
    if (raw.length < 3 || STOP.has(raw)) continue;
    out.add(raw.length > 3 && raw.endsWith('s') ? raw.slice(0, -1) : raw);
  }
  return out;
}

function sim(a, b) {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  if (inter === 0) return 0;
  const jac = inter / (a.size + b.size - inter);
  const overlap = inter >= 2 ? inter / Math.min(a.size, b.size) : 0;
  return 0.5 * jac + 0.5 * overlap;
}

function score(a, b) {
  const titleScore = sim(tokens(a.title), tokens(b.title));
  const fullScore = sim(tokens(`${a.title} ${a.abstract}`), tokens(`${b.title} ${b.abstract}`));
  return Math.max(titleScore, fullScore);
}

function findSimilar(candidate, teams) {
  return teams
    .map((t) => ({ teamId: t.id, title: t.title, domain: t.domain, score: Math.round(score(candidate, t) * 100) / 100 }))
    .filter((m) => m.score >= FLAG_AT)
    .map((m) => ({ ...m, level: m.score >= BLOCK_AT ? 'block' : 'flag' }))
    .sort((x, y) => y.score - x.score);
}

module.exports = { BLOCK_AT, FLAG_AT, tokens, score, findSimilar };
