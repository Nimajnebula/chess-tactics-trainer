// Puzzles from other players, and Puzzle survival: pure functions, so they can be tested in
// Node without a browser.
//
// Other players' puzzles come from the shared table (the one the puzzle of the week picks
// from). Survival draws from every puzzle the site knows: other players' puzzles, your own,
// the famous combinations and the Lichess puzzles behind "My level" (js/level.js). Those bring
// their rating with them; the others get an estimate (js/difficulty.js). Each one you solve brings
// a harder one. Three mistakes and the run is over.
import { Chess } from './vendor/chess.js';
import { uciToMove, themesFor, isPlayable } from './analyzer.js';
import { fromShared, hash } from './daily.js';
import { difficulty, MIN_RATING, MAX_RATING } from './difficulty.js';
import { CLASSICS, classicPgn } from './masters.js';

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

// The famous combinations that ship with the site, as puzzles (no engine needed: the
// solution follows the game). Same ids as the Masters page.
export function classicPuzzles(classics = CLASSICS) {
  const out = [];
  for (const g of classics) {
    const c = new Chess();
    c.loadPgn(classicPgn(g));
    const moves = c.history({ verbose: true });
    for (const k of g.keys || []) {
      const i = moves.findIndex((m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}` === k.at);
      if (i < 0) continue;
      const m = moves[i];
      const solution = moves.slice(i, i + 2 * (k.moves || 1) - 1).map((x) => x.lan);
      const end = new Chess(moves[i + solution.length - 1].after);
      const mate = end.isCheckmate() ? Math.ceil(solution.length / 2) : null;
      out.push({
        id: `classic:${g.id}#${i}`, gameId: `classic:${g.id}`, source: 'master', category: 'master',
        event: g.event, year: g.year, white: g.white, black: g.black,
        player: m.color === 'w' ? g.white : g.black, userColor: m.color, moveNo: +m.before.split(' ')[5],
        fen: m.before, lastMove: moves[i - 1]?.lan || null, themes: themesFor(m.before, { pv: [m.lan], mate }),
        solution, famous: true, bestSan: m.san, mate,
      });
    }
  }
  return out;
}

// Every puzzle for a run, once each: other players', your own (not master games), and the
// famous combinations. Each carries its rating and where it came from.
export function survivalPool({ community = [], own = [], classics = [], level = [] } = {}) {
  const out = [];
  const seen = new Set();
  const add = (p, from) => {
    if (!p?.fen || !Array.isArray(p.solution) || !p.solution.length || seen.has(p.fen)) return;
    seen.add(p.fen);
    out.push({ ...p, from, rating: p.rating ?? difficulty(p) });
  };
  own.filter((p) => p.category !== 'master' && p.category !== 'basic').forEach((p) => add(p, 'yours'));
  community.forEach((p) => add(p, 'community'));
  classics.forEach((p) => add(p, 'classic'));
  level.forEach((p) => add(p, 'level'));
  return out;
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

// A line on the card: where a puzzle in the run came from.
export function fromLabel(p) {
  if (p.from === 'yours') return 'From your games';
  if (p.from === 'classic') return p.white && p.black ? `${p.white} vs ${p.black}${p.year ? `, ${p.year}` : ''}` : 'Famous game';
  return p.from === 'level' ? 'Lichess puzzle' : 'Shared by a player';
}
