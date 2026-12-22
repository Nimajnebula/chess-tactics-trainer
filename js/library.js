// Puzzles page: which puzzles the list shows, and one page of them at a time.
import { isPlayable } from './analyzer.js';

export const PAGE_SIZE = 15; // three rows of five board cards
export const KINDS = ['missed_win', 'blunder', 'positional'];

const text = (p) => [p.opponent, p.white, p.black, p.player, p.event, p.site, p.name, p.playedSan, p.bestSan, ...(p.themes || [])]
  .filter(Boolean).join(' ').toLowerCase();

// A puzzle you have solved at least once. It moves to the Solved tab and leaves Train.
export const isSolved = (p) => (p.solved || 0) > 0;

// The puzzles to show: ones whose answer still leaves you losing badly are kept out of every
// list and count (they stay saved for the reports).
export const playable = (list) => list.filter((p) => isPlayable(p));

// cat: 'all' (still to solve), a puzzle kind (still to solve) or 'solved'; q: words to look for.
export function filterPuzzles(list, { cat = 'all', q = '' } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((p) => (cat === 'solved' ? isSolved(p) : !isSolved(p) && (cat === 'all' || p.category === cat))
    && (!words.length || words.every((w) => text(p).includes(w))));
}

// A shuffle that stays put for one visit: the same seed gives the same order, so the
// puzzle after this one doesn't jump around each time the list is drawn.
function rank(id, seed) {
  let h = 0x811c9dc5 ^ seed;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return h >>> 0;
}
export function shuffled(list, seed) {
  return list.map((p) => [rank(String(p.id), seed), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
}

// The Train queue in random order. Solved puzzles are left out. A practice set (ids) keeps
// its solved puzzles at the end, so a set you have finished can still be played again.
export function trainQueue(list, { cat = 'all', ids = null, seed = 0 } = {}) {
  if (ids) {
    const set = list.filter((p) => ids.has(p.id));
    return [...shuffled(set.filter((p) => !isSolved(p)), seed), ...shuffled(set.filter(isSolved), seed)];
  }
  return shuffled(list.filter((p) => !isSolved(p) && (cat === 'all' || p.category === cat || (cat === 'mine' && p.category !== 'master' && p.category !== 'basic'))), seed);
}

// Puzzles to look at first: the kinds Ben cares most about, then the newest games.
const ORDER = { missed_win: 0, blunder: 1, positional: 2, master: 3, basic: 4 };
export function sortPuzzles(list) {
  return [...list].sort((a, b) => (ORDER[a.category] ?? 9) - (ORDER[b.category] ?? 9) || (b.date || 0) - (a.date || 0));
}

// One page of a list. `page` is clamped, so a page past the end shows the last one.
export function pageOf(list, page = 0, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(0, page | 0), pages - 1);
  return { items: list.slice(p * size, p * size + size), page: p, pages, from: list.length ? p * size + 1 : 0, to: Math.min(list.length, p * size + size), total: list.length };
}

// Counts for the tabs: puzzles still to solve (all and by kind), and solved ones.
export function kindCounts(list) {
  const out = { all: { n: 0 }, solved: { n: 0 } };
  for (const k of KINDS) out[k] = { n: 0 };
  for (const p of list) {
    if (isSolved(p)) { out.solved.n++; continue; }
    out.all.n++;
    if (out[p.category]) out[p.category].n++;
  }
  return out;
}

// Numbers for the stat cards at the top of the Puzzles page.
// "New" means never tried. "Solved" counts puzzles solved at least once.
// "Learned" means solved cleanly enough times to reach box 4.
export const LEARNED_BOX = 4;
export function libraryStats(list) {
  return {
    total: list.length,
    fresh: list.filter((p) => !p.attempts).length,
    learned: list.filter((p) => (p.box || 0) >= LEARNED_BOX).length,
    solved: list.filter((p) => (p.solved || 0) > 0).length, // puzzles solved at least once
  };
}

// How you've done on a puzzle: "New", or "Solved 2 of 3".
export function playLabel(p) {
  if (!p.attempts) return 'New';
  return `Solved ${p.solved || 0} of ${p.attempts}`;
}
