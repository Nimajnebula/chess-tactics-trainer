// The analysis board: Stockfish checks every position of one game, then each move gets a
// grade (best, excellent, good, inaccuracy, mistake, blunder...), both players get an
// accuracy score, and the user's missed wins and blunders become puzzles.
// Everything here except reviewGame is pure, so it can be tested without an engine.
import { Chess } from './vendor/chess.js';
import { winPct, uciToMove, puzzleFor, sameMove, DEFAULTS } from './analyzer.js';

// Grades, best first. `mark` is the short sign shown next to a move.
export const GRADES = {
  book: { label: 'Book move', mark: '≡' },
  forced: { label: 'Only legal move', mark: '□' },
  brilliant: { label: 'Brilliant', mark: '!!' },
  great: { label: 'Only good move', mark: '!' },
  best: { label: 'Best move', mark: '★' },
  excellent: { label: 'Excellent', mark: '✓' },
  good: { label: 'Good', mark: '•' },
  inaccuracy: { label: 'Inaccuracy', mark: '?!' },
  mistake: { label: 'Mistake', mark: '?' },
  miss: { label: 'Miss', mark: '✗' },
  blunder: { label: 'Blunder', mark: '??' },
};
export const GRADE_ORDER = Object.keys(GRADES);

// Winning chances lost (0..100, for the player who moved) at which each grade starts.
export const DROPS = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 };

export const DEPTHS = { quick: 10, standard: 12, deep: 16 };

// Pure grade for one move. m: { played, bestUci, bestWin, secondWin, playedWin, legal,
// prevDrop (what the opponent's last move gave away), sacrifice (material given up, in pawns),
// capture (the move takes something) }
// The cutoffs are Chess.com's published expected-points ranges (best 0, excellent up to 0.02,
// good 0.05, inaccuracy 0.10, mistake 0.20, blunder beyond), on a 0..100 scale.
export function gradeMove(m) {
  const drop = Math.max(0, m.bestWin - m.playedWin);
  if (m.legal === 1) return 'forced';
  const top = m.played === m.bestUci || drop < 0.5;
  // A sound sacrifice: the best (or nearly best) move gives up material, the player isn't
  // already completely winning, and the position is still fine afterward.
  if (drop < DROPS.excellent && (m.sacrifice || 0) >= 2 && m.bestWin < 90 && m.playedWin >= 45) return 'brilliant';
  if (top) {
    // The best move, and every other move was clearly worse: the only good move. Captures
    // don't count (taking back a piece is rarely hard to find).
    if (!m.capture && m.secondWin != null && m.bestWin - m.secondWin >= 20 && m.playedWin >= 35) return 'great';
    return 'best';
  }
  if (drop < DROPS.excellent) return 'excellent';
  if (drop < DROPS.good) return 'good';
  // A miss: the opponent's last move gave something away, and this move hands it back
  // (or a winning position let slip).
  if (drop >= DROPS.good && (m.prevDrop || 0) >= MISS.opponentGave) return 'miss';
  if (m.bestWin >= 75 && m.playedWin < 65 && drop >= DROPS.mistake) return 'miss';
  if (drop < DROPS.inaccuracy) return 'inaccuracy';
  if (drop < DROPS.mistake) return 'mistake';
  return 'blunder';
}

// "Miss": the opponent's last move lost at least this much (a mistake or worse).
export const MISS = { opponentGave: 10 };

// Lichess's per-move accuracy (kept for reference and the tests).
export function moveAccuracy(drop) {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

// Game accuracy, calibrated against Chess.com: Chess.com's formula isn't public, so these
// numbers were fitted to the accuracies Chess.com gave 307 real games (average gap about
// 3.5 points, against 11 with the plain Lichess average). Each move scores
// 100 * e^(-rate * winning chances lost), on a flatter winning-chances curve than the board
// uses, and the scores are combined with a power mean that weighs bad moves more.
export const ACCURACY = { curve: 0.0025, rate: 0.1, power: 0.25 };

// A move's score (0..100) from the winning chances (on the accuracy curve) it lost.
export const accuracyOf = (loss, cfg = ACCURACY) => Math.max(1, 100 * Math.exp(-cfg.rate * Math.max(0, loss)));

// Winning chances (0..100, side to move) on the accuracy curve.
export function accuracyWin(ev, cfg = ACCURACY) {
  if (ev.over === 'mate') return 0;
  if (ev.over === 'draw') return 50;
  const l = ev.lines?.[0];
  if (!l) return ev.win ?? 50;
  if (l.mate != null) return l.mate > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-cfg.curve * Math.max(-1000, Math.min(1000, l.cp))));
}

// Combine move scores: a power mean (power 1 is the plain average; lower punishes bad moves more).
export function gameAccuracy(scores, cfg = ACCURACY) {
  if (!scores.length) return null;
  const p = cfg.power;
  const v = p === 0 ? Math.exp(scores.reduce((s, a) => s + Math.log(a), 0) / scores.length)
    : (scores.reduce((s, a) => s + a ** p, 0) / scores.length) ** (1 / p);
  return Math.round(v * 10) / 10;
}

// The accuracy to show for one side. In order: Chess.com's own number or Lichess's own number
// when the game came with one (exact), otherwise Lichess's open formula on our analysis.
// site: { w, b, site } from the game download, or nothing. Returns { value, source, lichess }.
export function shownAccuracy(lichessFormula, site, color) {
  const v = site?.[color];
  if (Number.isFinite(v)) return { value: Math.round(v * 10) / 10, source: site.site === 'Lichess' ? 'lichess' : 'chesscom', lichess: lichessFormula };
  return { value: lichessFormula, source: 'formula', lichess: lichessFormula };
}

/* ---------- Lichess's formulas (lila: AccuracyPercent.scala and AccuracyCP.scala) ---------- */
export const LICHESS_CEILING = 1000;

// White's score in centipawns for each position, capped at ±1000 the way Lichess does, with a
// mate counted as the cap. null where a position isn't checked yet.
export function lichessCps(evals, fens) {
  return fens.map((f, k) => {
    const ev = evals[k];
    if (!ev) return null;
    const turn = f.split(' ')[1];
    let cp;
    if (ev.over === 'mate') cp = -LICHESS_CEILING; // the side to move is mated
    else if (ev.over === 'draw') cp = 0;
    else {
      const l = ev.lines?.[0];
      if (!l) return null;
      cp = l.mate != null ? (l.mate > 0 ? LICHESS_CEILING : -LICHESS_CEILING) : Math.max(-LICHESS_CEILING, Math.min(LICHESS_CEILING, l.cp));
    }
    return turn === 'w' ? cp : -cp;
  });
}

const lichessWin = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);

// Lichess's move accuracy from White-side winning chances before and after (for the mover).
export function lichessMoveAccuracy(before, after) {
  if (after >= before) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411;
  return Math.max(0, Math.min(100, raw + 1)); // + 1: Lichess's bonus for imperfect analysis
}

const std = (a) => {
  const m = a.reduce((s, x) => s + x, 0) / a.length;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length);
};

// Lichess's game accuracy for both sides: the average of a volatility-weighted mean and a
// harmonic mean of the move accuracies. cps: from lichessCps. Returns { w, b } (null if unknown).
export function lichessAccuracy(cps, startColor = 'w') {
  const wp = cps.map((c) => (c == null ? null : lichessWin(c)));
  const n = wp.length;
  if (n < 2) return { w: null, b: null };
  const size = Math.max(2, Math.min(8, Math.floor((n - 1) / 10)));
  const windows = [];
  for (let j = 0; j < Math.min(size, n) - 2; j++) windows.push(wp.slice(0, size));
  if (n <= size) windows.push(wp.slice());
  else for (let j = 0; j + size <= n; j++) windows.push(wp.slice(j, j + size));
  const weights = windows.map((w) => (w.some((x) => x == null) ? null : Math.max(0.5, Math.min(12, std(w)))));
  const per = { w: [], b: [] };
  for (let i = 0; i + 1 < n; i++) {
    const color = (i % 2 === 0) === (startColor === 'w') ? 'w' : 'b';
    const p = wp[i], q = wp[i + 1], wt = weights[i];
    if (p == null || q == null || wt == null) continue;
    per[color].push([color === 'w' ? lichessMoveAccuracy(p, q) : lichessMoveAccuracy(q, p), wt]);
  }
  const game = (list) => {
    if (!list.length) return null;
    const wsum = list.reduce((s, [, w]) => s + w, 0);
    const weighted = list.reduce((s, [a, w]) => s + a * w, 0) / wsum;
    const harmonic = list.length / list.reduce((s, [a]) => s + 1 / Math.max(1, a), 0);
    return Math.round(((weighted + harmonic) / 2) * 10) / 10;
  };
  return { w: game(per.w), b: game(per.b) };
}

// Lichess's average centipawn loss for both sides: the mean of each move's loss in capped
// centipawns (never below 0), rounded. Returns { w, b } (null if unknown).
export function lichessAcpl(cps, startColor = 'w') {
  const out = {};
  for (const color of ['w', 'b']) {
    const first = color === startColor ? 0 : 1;
    const diffs = [];
    for (let i = first; i + 1 < cps.length; i += 2) {
      const a = cps[i], b = cps[i + 1];
      if (a == null || b == null) continue;
      diffs.push(Math.max(0, (b - a) * (color === 'w' ? -1 : 1)));
    }
    out[color] = diffs.length ? Math.round(diffs.reduce((s, x) => s + x, 0) / diffs.length) : null;
  }
  return out;
}

// How many plies are "book": from Chess.com's opening link (its last move is the end of the
// book line) or Lichess's opening ply count. Returns 0 when unknown.
export function bookPlies(headers = {}, sans = [], lichessPly = null) {
  if (Number.isFinite(lichessPly) && lichessPly > 0) return Math.min(lichessPly, sans.length);
  const url = headers.ECOUrl || '';
  const tail = decodeURIComponent(url.split('/').pop() || '');
  const parts = tail.split('-');
  const clean = (x) => String(x || '').replace(/[+#]/g, '');
  let ply = -1;
  for (let j = 0; j < parts.length; j++) {
    const num = parts[j].match(/^(\d+)(\.\.\.|\.)(.+)$/);
    if (num) ply = 2 * (+num[1] - 1) + (num[2] === '...' ? 1 : 0);
    else if (ply >= 0) ply++;
    else continue;
    let san = num ? num[3] : parts[j];
    // Castling is split by the dashes: put O-O (or O-O-O) back together, as the game has it.
    if (san === 'O') {
      const want = clean(sans[ply]).startsWith('O-O-O') ? 3 : 2;
      san = parts.slice(j, j + want).map((x, n) => (n === 0 && num ? num[3] : x)).join('-');
      j += want - 1;
    }
    if (clean(sans[ply]) !== clean(san)) return 0; // the link doesn't match this game
  }
  return ply + 1;
}

// Material (in pawns) the mover gives up along the engine's line after their move, compared
// with before it: positive when the move is a sacrifice. Looks at the first `plies` replies.
export function sacrificed(fenBefore, uci, replyPv = [], plies = 4) {
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const c = new Chess(fenBefore);
  const me = c.turn();
  const mat = () => {
    let s = 0;
    for (const row of c.board()) for (const p of row) if (p) s += (p.color === me ? 1 : -1) * val[p.type];
    return s;
  };
  const start = mat();
  let worst = 0;
  try { c.move(uciToMove(uci)); } catch { return 0; }
  const moved = c.history({ verbose: true })[0];
  if (moved.piece === 'p') return 0; // pawn moves aren't counted as sacrifices
  worst = Math.min(worst, mat() - start);
  for (const u of replyPv.slice(0, plies)) {
    try { c.move(uciToMove(u)); } catch { break; }
    worst = Math.min(worst, mat() - start);
  }
  // Only the material still missing at the end of the line counts (a trade isn't a sacrifice).
  return Math.max(0, -(mat() - start) >= 2 ? -worst : 0);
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
  const v = ((l.cp * sign) / 100).toFixed(1);
  return +v > 0 ? `+${v}` : +v === 0 ? '0.0' : v;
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
// checked come back without a grade. `book`: how many plies at the start are book moves.
export function gradeMoves(moves, evals, { book = 0 } = {}) {
  const out = [];
  moves.forEach((m, i) => {
    const moveNo = +m.before.split(' ')[5];
    const base = { i, san: m.san, lan: m.lan, color: m.color, moveNo, from: m.from, to: m.to };
    const b = evals[i], a = evals[i + 1];
    if (!b || !a) { out.push(base); return; }
    const best = b.lines[0];
    const bestWin = b.win;
    const playedWin = 100 - a.win;
    const drop = Math.max(0, bestWin - playedWin);
    const legal = new Chess(m.before).moves().length;
    const prevDrop = out[i - 1]?.drop ?? 0;
    const sacrifice = drop < DROPS.excellent ? sacrificed(m.before, m.lan, a.lines[0]?.pv) : 0;
    const grade = i < book ? 'book' : gradeMove({ played: m.lan, bestUci: best?.pv[0], bestWin, secondWin: b.lines[1]?.win, playedWin, legal, prevDrop, sacrifice, capture: !!m.captured });
    const accLoss = Math.max(0, accuracyWin(b) - (100 - accuracyWin(a)));
    out.push({
      ...base, grade, drop, bestWin, playedWin, prevDrop,
      bestUci: best?.pv[0] || null,
      bestSan: best ? sanOf(m.before, best.pv[0]) : null,
      accuracy: accuracyOf(accLoss),
    });
  });
  return out;
}

// Accuracy (0..100) and grade counts for one side. Forced moves don't count toward accuracy.
export function sideSummary(graded, color) {
  const mine = graded.filter((g) => g.color === color && g.grade);
  const scored = mine.filter((g) => g.grade !== 'forced');
  const counts = Object.fromEntries(GRADE_ORDER.map((k) => [k, 0]));
  for (const g of mine) counts[g.grade]++;
  return { accuracy: gameAccuracy(scored.map((g) => g.accuracy)), counts, moves: mine.length };
}

// One line explaining a move. who: the mover's name (or "You").
export function explain(g, who) {
  if (!g?.grade) return '';
  const label = `${g.moveNo}${g.color === 'w' ? '.' : '...'} ${g.san}`;
  const chances = `${who === 'You' ? 'Your' : `${who}'s`} winning chances went from ${Math.round(g.bestWin)}% to ${Math.round(g.playedWin)}%.`;
  switch (g.grade) {
    case 'book': return `${label} is a book move: a standard opening move.`;
    case 'forced': return `${label} was the only legal move.`;
    case 'brilliant': return `${label} is brilliant: a sound sacrifice, and one of the best moves here.`;
    case 'great': return `${label} is the only good move here. Every other move was clearly worse.`;
    case 'best': return `${label} is the best move.`;
    case 'excellent': return `${label} is excellent, almost as strong as ${g.bestSan}.`;
    case 'good': return `${label} is good. ${g.bestSan} was a little stronger.`;
    case 'miss': return (g.prevDrop || 0) >= MISS.opponentGave
      ? `${label} is a miss: it gave back what the opponent's last move handed over. The best move was ${g.bestSan}. ${chances}`
      : `${label} missed a win. ${g.bestSan} was winning. ${chances}`;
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

// A whole game as one shape: your winning chance after every move, 0 to 100 from the bottom, as
// the outline of the white side in a box of W by H. '' until at least two positions are known.
export function curveArea(evals, fens, color = 'w', W = 100, H = 100) {
  const pts = graphPoints(evals, fens, W, H).filter(Boolean).map(([x, y]) => [x, color === 'b' ? Math.round((H - y) * 100) / 100 : y]);
  if (pts.length < 2) return '';
  return `M0 ${H} L0 ${pts[0][1]} ${pts.map(([x, y]) => `L${x} ${y}`).join(' ')} L${pts.at(-1)[0]} ${H} Z`;
}

/* ---------- Saved reviews: the last few games, so reopening one is instant ---------- */
const KEY = 'tactics-trainer.reviews';
export const KEEP_REVIEWS = 12;

export function loadReviews(storage = globalThis.localStorage) {
  let list;
  try { list = JSON.parse(storage.getItem(KEY)); } catch { return []; }
  // A damaged saved list must not break the Analysis page: keep only entries that look like reviews.
  return Array.isArray(list) ? list.filter((r) => r && typeof r === 'object' && r.id && r.game && typeof r.game === 'object') : [];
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
  if (!sameMove(uci, solution[step])) return 'wrong';
  return step + 1 >= solution.length ? 'done' : 'right';
}

// Lichess's performance rating for one game (the one its arenas average over a tournament):
// the opponent's rating, plus 500 for a win, minus 500 for a loss, the same for a draw.
// `score`: 1, 0.5 or 0. Null without the opponent's rating or a result.
export function lichessPerformance(oppRating, score) {
  if (!Number.isFinite(+oppRating) || +oppRating <= 0 || ![0, 0.5, 1].includes(score)) return null;
  return Math.round(+oppRating) + (score === 1 ? 500 : score === 0 ? -500 : 0);
}

// Both players' ratings and scores for one game, from the PGN tags (WhiteElo, BlackElo,
// Result), filled in from what the import saved (myRating, oppRating, result).
export function gameRatingsAndScores(headers = {}, game = {}) {
  const elo = (v) => (Number.isFinite(+v) && +v > 0 ? +v : null);
  const mine = game.userColor;
  const rating = {
    w: elo(headers.WhiteElo) ?? (mine === 'w' ? elo(game.myRating) : mine === 'b' ? elo(game.oppRating) : null),
    b: elo(headers.BlackElo) ?? (mine === 'b' ? elo(game.myRating) : mine === 'w' ? elo(game.oppRating) : null),
  };
  let w = { '1-0': 1, '0-1': 0, '1/2-1/2': 0.5 }[headers.Result];
  if (w == null && mine && ['win', 'loss', 'draw'].includes(game.result)) {
    const s = { win: 1, loss: 0, draw: 0.5 }[game.result];
    w = mine === 'w' ? s : 1 - s;
  }
  return { rating, score: w == null ? { w: null, b: null } : { w, b: 1 - w } };
}

// Each player's Lichess performance rating in this game: { w, b }, null where unknown.
export function gamePerformance(headers, game) {
  const { rating, score } = gameRatingsAndScores(headers, game);
  return { w: lichessPerformance(rating.b, score.w), b: lichessPerformance(rating.w, score.b) };
}
