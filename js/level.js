// Puzzles at your level: a few thousand Lichess puzzles that ship with the site, from easy to very
// hard, for anyone whose own games don't have enough puzzles near their strength. Lichess gives
// them away free for any use (CC0), each with a rating earned from the people who tried it.
// They sit beside the puzzles from your own games: nothing here is added to your collection.
// tools/build-level-puzzles.mjs makes the file. Pure functions but for the one download.
import { Chess } from './vendor/chess.js';
import { uciToMove, themesFor } from './analyzer.js';
import { shuffled, isSolved } from './library.js';
import { cleanRating } from './rating.js';

export const LEVEL_FILE = 'data/level-puzzles.json';
export const EASIER = 100; // aim this far under your rating: about two in three are solved
export const BAND = 100; // puzzles this close together count as equally near

// One row of the file: [Lichess id, position, the opponent's last move, answer, rating].
export function levelPuzzle([key, fen, lastMove, answer, rating], progress = {}) {
  const id = `lichess:${key}`;
  const mine = progress[id] || {};
  return {
    id, key, gameId: null, source: 'level', level: true, community: true, category: 'level', site: 'Lichess',
    fen, lastMove, solution: answer.split(' '), userColor: fen.split(' ')[1], moveNo: +fen.split(' ')[5],
    rating, attempts: mine.attempts || 0, solved: mine.solved || 0,
  };
}

// What the page says about a puzzle, worked out only when it is about to be played.
export function withDetails(p) {
  if (!p?.level || p.bestSan) return p;
  const c = new Chess(p.fen);
  let bestSan = '';
  for (const [i, u] of p.solution.entries()) { const mv = c.move(uciToMove(u)); if (!i) bestSan = mv.san; }
  const mate = c.isCheckmate() ? Math.ceil(p.solution.length / 2) : null;
  return Object.assign(p, { bestSan, mate, themes: themesFor(p.fen, { pv: p.solution, mate }) });
}

// The rating to look around for this player's next puzzle.
export const levelTarget = (saved) => Math.round(cleanRating(saved).r) - EASIER;

// Nearest to your level first, in random order among those equally near.
export function nearLevel(list, target, seed = 0) {
  const far = (p) => Math.floor(Math.abs(p.rating - target) / BAND);
  return shuffled(list, seed).sort((a, b) => far(a) - far(b));
}

// The queue on Train: puzzles not solved yet, and ones you missed only after the new ones.
export function levelQueue(list, target, seed = 0) {
  const left = nearLevel(list.filter((p) => !isSolved(p)), target, seed);
  return [...left.filter((p) => !p.attempts), ...left.filter((p) => p.attempts)];
}

// The day's puzzles on Today for a player with none of their own: n new ones near the player's level,
// easiest first. Before the first rated puzzle nobody knows that level, so they climb from easy to
// average, which also finds it soonest. `first`: the row a newcomer starts with (js/starter.js), as on Train. Returns their rows, to be saved with the day.
export function dayRows(all, progress = {}, saved = null, n = 5, seed = 0, first = null) {
  const left = all.filter(([key]) => !progress[`lichess:${key}`]).map((row) => ({ row, rating: row[4] }));
  if (saved) return nearLevel(left, levelTarget(saved), seed).slice(0, n).sort((a, b) => a.rating - b.rating).map((x) => x.row);
  const start = first && !progress[`lichess:${first[0]}`] ? [first] : [];
  if (start.length) left.splice(0, left.length, ...left.filter((x) => x.row[0] !== first[0]));
  const out = [];
  for (let i = start.length; i < n && left.length; i++) {
    const [best] = nearLevel(left, 900 + (n > 1 ? (600 * i) / (n - 1) : 0), seed + i);
    left.splice(left.indexOf(best), 1);
    out.push(best);
  }
  return [...start, ...out.sort((a, b) => a.rating - b.rating).map((x) => x.row)];
}

let rows = null; // the file's rows, or the download under way
export function loadLevelRows(fetchFn = fetch) {
  rows ??= (async () => {
    const r = await fetchFn(LEVEL_FILE);
    if (!r.ok) throw new Error(`Could not load the puzzles (${r.status}).`);
    return (await r.json()).puzzles;
  })().catch((e) => { rows = null; throw e; });
  return rows;
}
export function _resetLevel() { rows = null; } // tests
