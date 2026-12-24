// The Tactics scorecard: each named tactic (forks, pins, mates...) found, missed and allowed,
// how often you spot it, and the ones most worth practicing. Pure, so it is tested in Node.

import { PATTERNS } from './weaknesses.js';

const PAT = new Map(PATTERNS.map((p) => [p.key, p]));

// patterns: coreWeaknesses().patterns; tactics: coreStrengths().tactics ({ key, found }).
export function scorecard(patterns = [], tactics = []) {
  const foundBy = new Map(tactics.map((t) => [t.key, t.found || 0]));
  const rows = patterns.map((p) => {
    const found = foundBy.get(p.key) || 0;
    const missed = p.missed || 0;
    const allowed = p.allowed || 0;
    const seen = found + missed;
    return { key: p.key, name: p.name, has: p.has || PAT.get(p.key)?.has, lets: p.lets || PAT.get(p.key)?.lets, found, missed, allowed,
      missedIds: p.missedIds || [], allowedIds: p.allowedIds || [], rate: seen ? found / seen : null };
  }).filter((r) => r.found || r.missed || r.allowed)
    .sort((a, b) => (b.found + b.missed + b.allowed) - (a.found + a.missed + a.allowed) || a.name.localeCompare(b.name));
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  const totals = { found: sum('found'), missed: sum('missed'), allowed: sum('allowed') };
  totals.rate = totals.found + totals.missed ? totals.found / (totals.found + totals.missed) : null;
  // Work on these first: the tactics that cost you most often, weakest spot rate breaking ties.
  const focus = rows.filter((r) => r.missed + r.allowed > 0)
    .sort((a, b) => (b.missed + b.allowed) - (a.missed + a.allowed) || (a.rate ?? 1) - (b.rate ?? 1) || a.name.localeCompare(b.name))
    .slice(0, 3);
  // Your best tactic: found at least twice, with the highest spot rate, and spotted at least half the time.
  const best = rows.filter((r) => r.found >= 2 && r.rate >= 0.5).sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0) || b.found - a.found)[0] || null;
  return { rows, totals, focus, best };
}

// "3 of 4" and "75%" for a spot rate, or a dash when the tactic never came up for you.
export function rateText(r) {
  return r.rate == null ? '–' : `${Math.round(r.rate * 100)}%`;
}
