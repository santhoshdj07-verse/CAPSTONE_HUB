'use strict';
/** Blocks a key after `max` failures inside `windowMs` (used for login attempts). */
function createLimiter({ max = 5, windowMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
  const hits = new Map();
  const live = (key) => (hits.get(key) || []).filter((t) => now() - t < windowMs);
  return {
    blocked: (key) => live(key).length >= max,
    fail(key) { hits.set(key, [...live(key), now()]); },
    reset(key) { hits.delete(key); },
  };
}
module.exports = { createLimiter };
