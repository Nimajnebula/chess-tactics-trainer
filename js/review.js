// The analysis board: Stockfish checks every position of one game, then each move gets a
// grade (best, excellent, good, inaccuracy, mistake, blunder...), both players get an
// accuracy score, and the user's missed wins and blunders become puzzles.
// Everything here except reviewGame is pure, so it can be tested without an engine.
import { Chess } from './vendor/chess.js';
import { winPct, uciToMove, puzzleFor, DEFAULTS } from './analyzer.js';

// Grades, best first. `mark` is the short sign shown next to a move.
export const GRADES = {
  forced: { label: 'Only legal move', mark: '□' },
  great: { label: 'Only good move', mark: '!' },
  best: { label: 'Best move', mark: '★' },
  excellent: { label: 'Excellent', mark: '✓' },
  good: { label: 'Good', mark: '•' },
  inaccuracy: { label: 'Inaccuracy', mark: '?!' },
  mistake: { label: 'Mistake', mark: '?' },
  miss: { label: 'Missed win', mark: '✗' },
  blunder: { label: 'Blunder', mark: '??' },
};
export const GRADE_ORDER = Object.keys(GRADES);

// Winning chances lost (0..100, for the player who moved) at which each grade starts.
export const DROPS = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 };

export const DEPTHS = { quick: 10, standard: 12, deep: 16 };

// Pure grade for one move. m: { played, bestUci, bestWin, secondWin, playedWin, legal }
export function gradeMove(m) {
  const drop = Math.max(0, m.bestWin - m.playedWin);
  if (m.legal === 1) return 'forced';
  if (m.played === m.bestUci || drop < 0.5) {
    // The best move, and every other move was clearly worse: the only good move.
    if (m.secondWin != null && m.bestWin - m.secondWin >= 20 && m.playedWin >= 35) return 'great';
    return 'best';
  }
  if (drop < DROPS.excellent) return 'excellent';
  if (drop < DROPS.good) return 'good';
  if (drop < DROPS.inaccuracy) return 'inaccuracy';
  // A winning position let slip: a missed win, not just a mistake.
  if (m.bestWin >= 75 && m.playedWin < 65 && drop >= DROPS.mistake) return 'miss';
  if (drop < DROPS.mistake) return 'mistake';
  return 'blunder';
}

// Lichess's per-move accuracy: 100 for a perfect move, falling as winning chances are lost.
export function moveAccuracy(drop) {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

// Evaluation for a finished position, or null if the engine is needed.
export function finalEval(fen) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { win: 0, lines: [], over: 'mate' };
  if (c.isDraw() || c.isStalemate()) return { win: 50, lines: [], over: 'draw' };
  return null;
}

// Score text from White's side: "+1.4", "-0.3", "M3", "-M2", "1-0", "½-½".
export function scoreText(ev, turn) {
  if (ev.over === 'mate') return turn === 'w' ? '0-1' : '1-0';
  if (ev.over === 'draw') return '½-½';
  const l = ev.lines?.[0];
  if (!l) return '0.0';
  const sign = turn === 'w' ? 1 : -1;
  if (l.mate != null) return `${l.mate * sign > 0 ? '' : '-'}M${Math.abs(l.mate)}`;
  const v = (l.cp * sign) / 100;
  return `${v > 0 ? '+' : v < 0 ? '' : ''}${v.toFixed(1)}`;
}

// White's winning chances (0..100) in a position, from an eval for the side to move.
export const whiteWin = (ev, turn) => (turn === 'w' ? ev.win : 100 - ev.win);

// Moves (verbose, with before/after fens) and the position list of a PGN.
export function gameMoves(pgn) {
  const c = new Chess();
  c.loadPgn(pgn);
  const moves = c.history({ verbose: true });
  const fens = moves.length ? [...moves.map((m) => m.before), moves[moves.length - 1].after] : [c.fen()];
  const headers = c.getHeaders();
  return { moves, fens, headers };
}

// Checks every position (two lines each, so "only good move" and puzzles can be found).
// Returns evals: [{ win, lines }] indexed by position (0 = start, n = final).
export async function reviewGame(fens, engine, { depth = DEPTHS.standard, signal, onEval } = {}) {
  if (engine.newGame) await engine.newGame();
  const evals = [];
  for (let k = 0; k < fens.length; k++) {
    if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
    let ev = finalEval(fens[k]);
    if (!ev) {
      const { lines } = await engine.analyse(fens[k], { depth, multipv: 2 });
      lines.forEach((l) => (l.win = winPct(l)));
      ev = { win: lines[0] ? lines[0].win : 50, lines: lines.map((l) => ({ pv: l.pv.slice(0, 12), cp: l.cp, mate: l.mate, win: l.win })) };
    }
    evals[k] = ev;
    onEval?.(k, ev);
  }
  return evals;
}

const sanOf = (fen, uci) => { try { return new Chess(fen).move(uciToMove(uci)).san; } catch { return null; } };

// The best line from a position as SAN moves (for "Best was ..." and the engine line).
export function lineSan(fen, pv = [], n = 6) {
  const c = new Chess(fen);
  const out = [];
  for (const u of pv.slice(0, n)) {
    try { out.push(c.move(uciToMove(u)).san); } catch { break; }
  }
  return out;
}

// Per-move report. Needs evals for positions k and k+1 to grade move k; moves not yet
// checked come back without a grade.
export function gradeMoves(moves, evals) {
  return moves.map((m, i) => {
    const moveNo = +m.before.split(' ')[5];
    const base = { i, san: m.san, lan: m.lan, color: m.color, moveNo, from: m.from, to: m.to };
    const b = evals[i], a = evals[i + 1];
    if (!b || !a) return base;
    const best = b.lines[0];
    const bestWin = b.win;
    const playedWin = 100 - a.win;
    const drop = Math.max(0, bestWin - playedWin);
    const legal = new Chess(m.before).moves().length;
    const grade = gradeMove({ played: m.lan, bestUci: best?.pv[0], bestWin, secondWin: b.lines[1]?.win, playedWin, legal });
    return {
      ...base, grade, drop, bestWin, playedWin,
      bestUci: best?.pv[0] || null,
      bestSan: best ? sanOf(m.before, best.pv[0]) : null,
      accuracy: moveAccuracy(drop),
    };
  });
}

// Accuracy (0..100) and grade counts for one side. Forced moves don't count toward accuracy.
export function sideSummary(graded, color) {
  const mine = graded.filter((g) => g.color === color && g.grade);
  const scored = mine.filter((g) => g.grade !== 'forced');
  const counts = Object.fromEntries(GRADE_ORDER.map((k) => [k, 0]));
  for (const g of mine) counts[g.grade]++;
  const accuracy = scored.length ? Math.round(scored.reduce((s, g) => s + g.accuracy, 0) / scored.length * 10) / 10 : null;
  return { accuracy, counts, moves: mine.length };
}

// One line explaining a move. who: the mover's name (or "You").
export function explain(g, who) {
  if (!g?.grade) return '';
  const label = `${g.moveNo}${g.color === 'w' ? '.' : '...'} ${g.san}`;
  const chances = `${who === 'You' ? 'Your' : `${who}'s`} winning chances went from ${Math.round(g.bestWin)}% to ${Math.round(g.playedWin)}%.`;
  switch (g.grade) {
    case 'forced': return `${label} was the only legal move.`;
    case 'great': return `${label} is the only good move here. Every other move was clearly worse.`;
    case 'best': return `${label} is the best move.`;
    case 'excellent': return `${label} is excellent, almost as strong as ${g.bestSan}.`;
    case 'good': return `${label} is good. ${g.bestSan} was a little stronger.`;
    case 'miss': return `${label} missed a win. ${g.bestSan} was winning. ${chances}`;
    default: return `${label} is ${g.grade === 'inaccuracy' ? 'an inaccuracy' : `a ${g.grade}`}. The best move was ${g.bestSan}. ${chances}`;
  }
}

// The user's missed wins, blunders and critical positional moves in a reviewed game, as
// puzzles with the same ids (and the same rules) as the import uses.
export function reviewPuzzles(game, moves, evals, cfg = DEFAULTS) {
  const out = [];
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (m.color !== game.userColor || !evals[i] || !evals[i + 1]) continue;
    if (+m.before.split(' ')[5] < cfg.skipMoves) continue;
    const p = puzzleFor(game, moves, i, evals[i], evals[i + 1], cfg);
    if (p) out.push(p);
  }
  return out;
}

// Which side the user played: by username in the headers, else White.
export function userColorOf(headers, names = []) {
  const low = (s) => String(s || '').toLowerCase();
  const set = new Set(names.filter(Boolean).map(low));
  if (set.has(low(headers.Black)) && !set.has(low(headers.White))) return 'b';
  return 'w';
}

// Arrow from one square to another on an 8x8 grid (board units, 0..8), seen from `orientation`.
export function arrowCoords(uci, orientation = 'w') {
  const xy = (sq) => {
    const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1;
    return orientation === 'w' ? [f + 0.5, 7 - r + 0.5] : [7 - f + 0.5, r + 0.5];
  };
  const [x1, y1] = xy(uci.slice(0, 2));
  const [x2, y2] = xy(uci.slice(2, 4));
  return { x1, y1, x2, y2 };
}

// Points for the evaluation graph: White's winning chances after each position.
export function graphPoints(evals, fens, width = 100, height = 40) {
  const n = Math.max(fens.length - 1, 1);
  return fens.map((f, k) => {
    const ev = evals[k];
    if (!ev) return null;
    const w = whiteWin(ev, f.split(' ')[1]);
    return [Math.round((k / n) * width * 100) / 100, Math.round((1 - w / 100) * height * 100) / 100];
  });
}

/* ---------- Saved reviews: the last few games, so reopening one is instant ---------- */
const KEY = 'tactics-trainer.reviews';
export const KEEP_REVIEWS = 12;

export function loadReviews(storage = globalThis.localStorage) {
  try { return JSON.parse(storage.getItem(KEY)) || []; } catch { return []; }
}

// entry: { id, game, depth, evals, at }. Newest first, at most KEEP_REVIEWS.
export function saveReview(entry, storage = globalThis.localStorage) {
  const list = loadReviews(storage).filter((r) => r.id !== entry.id);
  list.unshift(entry);
  list.length = Math.min(list.length, KEEP_REVIEWS);
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* full: the review still shows */ }
  return list;
}

export function findReview(id, depth, storage = globalThis.localStorage) {
  return loadReviews(storage).find((r) => r.id === id && r.depth >= depth) || null;
}

// Pure check of a solver's move in a puzzle: 'right', 'done' (last move found) or 'wrong'.
export function puzzleStep(solution, step, uci) {
  if (uci.slice(0, 4) !== solution[step]?.slice(0, 4)) return 'wrong';
  return step + 1 >= solution.length ? 'done' : 'right';
}
