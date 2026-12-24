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

// "Free (hanging) pieces" -> "Free pieces", "Other forks (queen, bishop, rook, pawn)" -> "Forks".
const plain = (name) => { const s = name.replace(/ \([^)]*\)/, '').replace(/^Other /, ''); return s[0].toUpperCase() + s.slice(1); };
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

// The answer at the top of the page: the tactic that costs you most often, then how many you find.
export function tacticsAnswer({ totals, focus, best }) {
  const top = focus[0], chances = totals.found + totals.missed;
  const title = !top ? 'You found every tactic' : top.missed >= top.allowed ? `You miss ${plain(top.name).toLowerCase()} more than anything else` : `${plain(top.name)} are played on you more than anything else`;
  return { title, text: `${chances ? `You had ${chances} chance${chances === 1 ? '' : 's'} at a tactic and took ${totals.found}.` : ''}${best && best !== top ? ` You are best at ${plain(best.name).toLowerCase()}.` : ''}`.trim() };
}

// "You found 10 of 39. Played on you twice."
export function rowText({ found, missed, allowed }) {
  const seen = found + missed;
  return [seen && `You found ${found} of ${seen}.`, allowed && `Played on you ${times(allowed)}.`].filter(Boolean).join(' ');
}
