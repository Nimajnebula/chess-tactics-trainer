// Puzzles from other players, and Puzzle survival: pure functions, so they can be tested in
// Node without a browser.
//
// Other players' puzzles come from the shared table (the one the puzzle of the week picks
// from). Survival plays only the Lichess puzzles that ship with the site (js/level.js): each has
// a rating earned from the people who tried it, so every step up really is harder. Three mistakes
// and the run is over.
import { isPlayable } from './analyzer.js';
import { fromShared, hash } from './daily.js';
import { difficulty, MIN_RATING, MAX_RATING } from './difficulty.js';

export { difficulty, MIN_RATING, MAX_RATING };
export const LIVES = 3;
export const START_RATING = 800; // the first puzzle of a run
export const OPENER = 'r1b1k1nr/p2p1ppp/n2B4/1p1NPN1P/6P1/3P1Q2/P1P1K3/q5b1 w kq - 0 22'; // on the board before a run: Anderssen's Immortal Game
export const STEP = 60; // how much harder each solved puzzle makes the next one
// The id a shared puzzle is known by here: the same position always gets the same id.
export const communityId = (fen) => `community:${hash(fen).toString(36)}`;

// Other players' puzzles, ready for the Train page. Rows are checked (fromShared), positions
// you have yourself are left out (they are probably the ones you shared), and so are ones
// whose answer still leaves you losing badly. Each position appears once.
export function communityPuzzles(rows, ownFens = new Set(), progress = {}) {
  const out = [];
  const seen = new Set();
  for (const row of rows || []) {
    const p = fromShared(row);
    if (!p || !isPlayable(p) || seen.has(p.fen) || ownFens.has(p.fen)) continue;
    seen.add(p.fen);
    const id = communityId(p.fen);
    const mine = progress[id] || {};
    out.push({
      ...p, id, gameId: null, source: 'community', community: true, site: 'Shared by a player',
      rating: difficulty(p), attempts: mine.attempts || 0, solved: mine.solved || 0,
    });
  }
  return out;
}

// Progress on other players' puzzles is kept in this browser: { [id]: { attempts, solved } }.
export function recordCommunity(progress, id, correct) {
  const prev = progress[id] || { attempts: 0, solved: 0 };
  return { ...progress, [id]: { attempts: prev.attempts + 1, solved: prev.solved + (correct ? 1 : 0) } };
}

/* ---------- Survival ---------- */

// Every puzzle for a run, once each: the Lichess puzzles, each with its Lichess rating.
export function survivalPool(list = []) {
  const seen = new Set();
  return list.filter((p) => p?.level && p.fen && p.solution?.length && Number.isFinite(p.rating) && !seen.has(p.fen) && seen.add(p.fen));
}

// The words under Start a run.
export function poolText(pool) {
  const rs = pool.map((p) => p.rating);
  return `${pool.length} Lichess puzzles, rated ${Math.min(...rs)} to ${Math.max(...rs)}.`;
}

// The rating the next puzzle aims for, after `solved` puzzles in this run.
export const targetRating = (solved) => Math.min(MAX_RATING, START_RATING + STEP * solved);

// The next puzzle: one not played in this run, close to the target rating. A few of the
// closest are picked from at random, so two runs are never the same.
// rand: a function returning [0, 1), as Math.random.
export function pickNext(pool, used, solved, rand = Math.random) {
  const left = pool.filter((p) => !used.has(p.fen));
  if (!left.length) return null;
  const target = targetRating(solved);
  // Prefer puzzles at or a little above the target, so a run keeps getting harder.
  const dist = (p) => Math.abs(p.rating - target) + (p.rating < target - 150 ? 150 : 0);
  const sorted = left.map((p) => ({ p, d: dist(p) })).sort((a, b) => a.d - b.d);
  // Where puzzles are plentiful, everything within 50 points is as good as the closest.
  const near = sorted.filter((x, i) => x.d <= sorted[0].d + (i < 5 ? 150 : 50));
  return near[Math.floor(rand() * near.length) % near.length].p;
}

// A run: { solved, lives, used: Set of positions, history: [{ fen, rating, ok, miss }] }.
export const newRun = () => ({ solved: 0, lives: LIVES, used: new Set(), history: [], over: false });

// After a puzzle: solved or a life lost. Returns a new run.
// miss: for a mistake, what was played and what was right, to look back at when the run is over.
export function scoreRun(run, p, ok, miss = null) {
  const used = new Set(run.used);
  used.add(p.fen);
  const lives = ok ? run.lives : run.lives - 1;
  return {
    solved: run.solved + (ok ? 1 : 0), lives, used,
    history: [...run.history, { fen: p.fen, rating: p.rating, ok, ...(miss ? { miss } : {}) }],
    over: lives <= 0,
  };
}

// The highest rating solved in a run (0 when none).
export const topRating = (run) => run.history.reduce((m, h) => (h.ok && h.rating > m ? h.rating : m), 0);

// What a mistake leaves you with.
export const livesLeft = (n) => (n > 1 ? `${n === 2 ? 'Two' : n} lives left.` : n === 1 ? 'One life left.' : 'That was your last life.');

// Best scores, kept in this browser: { score, rating, at }.
export function better(best, run, now = Date.now()) {
  const score = run.solved;
  if (best && best.score >= score) return best;
  return { score, rating: topRating(run), at: now };
}
