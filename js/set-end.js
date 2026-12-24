// What the end of today's set says besides the score: how your puzzle rating moved, your days in a
// row, and the pattern that gets away from you most. Pure, so it can be tested in Node.
import { dayKey, streak } from './lounge.js';
import { lineMotifs } from './motifs.js';
import { lower } from './today.js';

// Motif -> [one group key, what to call several of them]. Left out: things every line has.
const GROUPS = {
  'knight fork': ['fork', 'Forks'], fork: ['fork', 'Forks'], pin: ['pin', 'Pins'], skewer: ['skewer', 'Skewers'],
  'discovered attack': ['discovered', 'Discovered attacks'], 'discovered check': ['discovered', 'Discovered attacks'], 'double check': ['discovered', 'Discovered attacks'],
  'hanging piece': ['hanging', 'Undefended pieces'], promotion: ['promotion', 'Promotions'], mate: ['mate', 'Checkmates'],
};
const cache = new Map();
function groupsOf(p) {
  const key = `${p.fen}|${(p.solution || []).join()}`;
  if (!cache.has(key)) {
    let found = [];
    try { found = lineMotifs(p.fen, p.solution || []); } catch { /* a damaged puzzle has no pattern */ }
    cache.set(key, new Map(found.filter((m) => GROUPS[m]).map((m) => GROUPS[m])));
  }
  return cache.get(key);
}

// The pattern in most of the puzzles you missed and haven't found since, or null when no pattern
// comes up twice. { name, missed, ids }: ids are all the unsolved puzzles with it, to practice.
export function missedPattern(puzzles) {
  const missed = puzzles.filter((p) => p.attempts > 0 && !p.box);
  const count = new Map();
  for (const p of missed) for (const [key, name] of groupsOf(p)) count.set(key, { key, name, missed: (count.get(key)?.missed || 0) + 1 });
  const top = [...count.values()].sort((a, b) => b.missed - a.missed)[0];
  if (!top || top.missed < 2) return null;
  return { ...top, ids: puzzles.filter((p) => !p.box && groupsOf(p).has(top.key)).map((p) => p.id) };
}

export const patternText = (t) => `${t.name} get away from you most: ${lower(t.missed)} of the moves you still have to find.`;

// The last seven days, oldest first: { day, letter, on }.
export function week(days, now = Date.now()) {
  const set = new Set(days);
  const noon = new Date(now); noon.setHours(12, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(noon); d.setDate(d.getDate() - 6 + i);
    return { day: dayKey(d.getTime()), letter: 'SMTWTFS'[d.getDay()], on: set.has(dayKey(d.getTime())) };
  });
}
export { streak };

// How far the set moved your puzzle rating, or null when none of it was rated.
export function setGain(set) {
  const all = Object.values(set.gain || {});
  return all.length ? all.reduce((a, b) => a + b, 0) : null;
}
