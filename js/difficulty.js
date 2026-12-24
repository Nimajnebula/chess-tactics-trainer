// How hard a puzzle is, on Lichess's puzzle rating scale, for puzzles nobody has rated: the ones
// from players' own games. Two things go into it:
//
//  1. The position and its answer. WEIGHTS were fitted to about 5,100 Lichess puzzles whose ratings
//     were earned from real solvers (tools/calibrate-difficulty.mjs). On puzzles it had not seen, the
//     estimate is off by about 300 points on average: good for sorting easy from hard, not exact.
//  2. Who missed it. A move that got past a 2100 player is harder than it looks, so the puzzle is
//     treated as having won one game against that player. Missed by a beginner, it says little.
//
// Pure functions, so they can be tested in Node.
import { Chess } from './vendor/chess.js';
import { VALUES, uciToMove } from './analyzer.js';
import { isSacrifice } from './daily.js';
import { glicko2Period } from './rating.js';

export const MIN_RATING = 400;
export const MAX_RATING = 2800;
export const ESTIMATE_RD = 350; // how unsure an estimate is; js/rating.js lets it count for less
// These four have no solver data behind them, so they are judgments, kept modest on purpose.
const GAME_GAP = 400; // nobody says "find the move" in a game, so players miss much easier ones there
const MISS_RD = 250; // how far one miss may move the estimate
const POSITIONAL = 150; // Lichess has few strategic puzzles
const LOOSE = 45; // and leaves out simply taking a piece nobody guards: easier, for each pawn it is worth
const UNKNOWN = 1200; // for a damaged puzzle

const WEIGHTS = {
  one: 1306, mate1: -340, mate2: -256, mate3: -177, mate4: 98, more: 126, more2: -207,
  quiet: 53, check: -207, sac: 120, sacLater: 86, quietLater: 85, free: -25, taken: 17, retake: -40, best: -33,
  king: 116, pawn: 54, knight: -26, queen: 12, rook: 50, back: 69, far: -11,
  options: 19, few: -113, captures: 16, checks: 64, men: 18, inCheck: 56, loose: 6,
  gain: -23, unseen: -73, behind: 8, men1: -35,
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const balance = (c, color) => {
  let s = 0;
  for (const row of c.board()) for (const p of row) if (p) s += (p.color === color ? 1 : -1) * VALUES[p.type];
  return s;
};

// What makes a puzzle easy or hard, as numbers: how the answer looks (a check, a capture, a quiet
// move, a sacrifice), how long it is, what it wins, and how much else there is to look at.
export function features(p) {
  const sol = Array.isArray(p?.solution) ? p.solution : [];
  if (!sol.length || !p.fen) return null;
  let c, legal, mv; // the position, every move in it, and the answer
  try {
    c = new Chess(p.fen);
    legal = c.moves({ verbose: true });
    mv = legal.find((m) => m.lan === sol[0]) || new Chess(p.fen).move(uciToMove(sol[0]));
  } catch { return null; }
  const us = c.turn(), them = us === 'w' ? 'b' : 'w';
  const start = balance(c, us);
  let men = 0, loose = 0; // pieces on the board, and yours that are attacked and unguarded
  for (const row of c.board()) for (const x of row) {
    if (!x) continue;
    if (x.type !== 'k' && x.type !== 'p') men++;
    if (x.color === us && x.type !== 'k' && x.type !== 'p' && c.attackers(x.square, them).length && !c.attackers(x.square, us).length) loose++;
  }
  const guarded = c.attackers(mv.to, them).length > 0;
  const captures = legal.filter((m) => m.captured);
  const checks = legal.filter((m) => /[+#]/.test(m.san));
  const inCheck = c.inCheck();
  const line = new Chess(p.fen);
  const own = [];
  for (const [i, u] of sol.entries()) {
    const before = line.fen();
    let m;
    try { m = line.move(uciToMove(u)); } catch { break; }
    if (i % 2 === 0) own.push({ m, sac: isSacrifice(before, u) });
  }
  const mate = p.mate > 0 ? p.mate : line.isCheckmate() ? own.length : 0;
  const quiet = (m) => !m.captured && !m.promotion && !/[+#]/.test(m.san);
  const gain = clamp(balance(line, us) - start, -5, 9);
  const dy = (mv.to.charCodeAt(1) - mv.from.charCodeAt(1)) * (us === 'w' ? 1 : -1);
  const dist = Math.max(Math.abs(dy), Math.abs(mv.to.charCodeAt(0) - mv.from.charCodeAt(0)));
  const more = own.length - 1;
  const last = p.lastMove;
  const taken = mv.captured ? VALUES[mv.captured] : 0;
  return {
    one: 1,
    mate1: +(mate === 1), mate2: +(mate === 2), mate3: +(mate === 3), mate4: +(mate >= 4),
    more: mate ? 0 : more, more2: mate ? 0 : +(more > 0),
    quiet: +quiet(mv), check: +(/[+#]/.test(mv.san) && mate !== 1),
    sac: +own[0].sac, sacLater: +own.slice(1).some((x) => x.sac), quietLater: +own.slice(1).some((x) => quiet(x.m)),
    free: +(!!mv.captured && !guarded), taken: mate === 1 ? 0 : taken, retake: +(!!mv.captured && last?.slice(2, 4) === mv.to),
    best: +(!!mv.captured && captures.every((m) => VALUES[m.captured] <= taken)),
    king: +(mv.piece === 'k'), pawn: +(mv.piece === 'p'), knight: +(mv.piece === 'n'), queen: +(mv.piece === 'q'), rook: +(mv.piece === 'r'),
    back: +(dy < 0), far: dist,
    options: clamp(legal.length, 0, 60) / 10, few: +(legal.length <= 5), captures: Math.min(captures.length, 10), checks: Math.min(checks.length, 8),
    men, inCheck: +inCheck, loose: Math.min(loose, 2),
    gain: mate ? 0 : gain, unseen: +(!mate && gain <= 0), behind: clamp(-start, -9, 9),
    men1: mate === 1 ? men : 0,
  };
}

// The rating of a puzzle before anyone's result with it.
export function estimate(p) {
  const x = features(p);
  if (!x) return null;
  const fitted = Object.entries(WEIGHTS).reduce((sum, [k, w]) => sum + w * x[k], 0);
  const plain = p.solution.length === 1 && x.free && !x.mate1 && !x.sac ? LOOSE * x.taken : 0;
  return fitted + (p.category === 'positional' ? POSITIONAL : 0) - plain;
}

// The rating of the player who missed the move in the game, when it is known.
export function missedBy(p) {
  if (!['missed_win', 'blunder', 'positional'].includes(p?.category)) return null;
  const elo = +(p.players ? p.players[p.userColor]?.elo : p.myRating);
  return elo > 0 ? elo : null;
}

const cache = new Map();
export function difficulty(p) {
  const who = p && missedBy(p);
  const key = `${p?.fen}|${p?.solution}|${p?.mate}|${p?.category}|${p?.lastMove}|${who}`;
  if (!cache.has(key)) {
    let r = p ? estimate(p) : null;
    if (r == null) return UNKNOWN;
    if (who) r = glicko2Period({ r, rd: MISS_RD, vol: 0.06 }, [{ r: who - GAME_GAP, rd: MISS_RD, score: 1 }]).r;
    cache.set(key, clamp(Math.round(r / 25) * 25, MIN_RATING, MAX_RATING));
  }
  return cache.get(key);
}
