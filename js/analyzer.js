// Finds puzzle-worthy moments in a game: missed wins, blunders and critical positional moves.
import { Chess } from './vendor/chess.js';
import { pgnElos } from './players.js';
import { moveMotifs, pieceMaterial, ENDGAME_MATERIAL } from './motifs.js';
import { gameSkills, pgnClocks, SKILL_RULES } from './skill-stats.js';
import { userResult, lostOnTime } from './openings.js';
import { PEER_NODES } from './skill-score.js';
import { findLead } from './finish.js';
import { clockRecord } from './clock.js';
import { findBrilliant } from './brilliant.js';
import { findThreat, threatLook } from './threat.js';

export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// Lichess's win-chance curve: centipawns -> 0..100 for the side to move.
export function winPct(score) {
  if (score.mate != null) return score.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, score.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export const DEFAULTS = {
  depth: 12,
  skipMoves: 5, // ignore the opening: user moves before this move number
  // Fast screen: one small search per position finds the moves worth a full check, so only
  // those get the deep two-line analysis. Set `screen: false` to check every move deeply.
  screen: true,
  screenNodes: 20000,
  screenDrop: 6, // winning chances lost (by the quick search) that earn a full check
  missedWin: { bestAtLeast: 75, dropAtLeast: 20 },
  blunder: { dropAtLeast: 25 },
  positional: { dropAtLeast: 12, onlyMoveGap: 10 },
  // The solver must come out with at least this much (winning chances %), or the puzzle is not
  // shown: finding the best move in a lost position teaches little. 35% is about 1.7 pawns down.
  solvedAtLeast: 35,
  // Every puzzle found gets a second, longer look (positions searched, per check), because the
  // first check can miss the opponent's answer to the "best" move.
  confirmNodes: 200000,
};

// Is this a puzzle worth showing? Not when the best move still leaves the solver losing badly.
// Such mistakes stay saved, because the reports on your play count them.
export function isPlayable(p, cfg = DEFAULTS) {
  return p.category === 'master' || p.mate > 0 || p.bestWin == null || p.bestWin >= cfg.solvedAtLeast;
}

const band = (w) => (w >= 70 ? 'win' : w <= 30 ? 'loss' : 'draw');

// Pure decision: which kind of puzzle (if any) this moment is.
export function classify(m, cfg = DEFAULTS) {
  const drop = m.bestWin - m.playedWin;
  if (m.bestWin >= cfg.missedWin.bestAtLeast && drop >= cfg.missedWin.dropAtLeast && m.playedWin < 70) {
    return 'missed_win';
  }
  if (drop >= cfg.blunder.dropAtLeast) return 'blunder';
  if (drop >= cfg.positional.dropAtLeast && m.bestIsQuiet && m.materialSwing < 2) {
    const changesResult = band(m.bestWin) !== band(m.playedWin);
    const onlyMove = m.secondWin == null || m.bestWin - m.secondWin >= cfg.positional.onlyMoveGap;
    if (changesResult || onlyMove) return 'positional';
  }
  return null;
}

export const uciToMove = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
// Two moves in UCI are the same move, promotion piece included (a promotion written without one is a queen).
export const sameMove = (a, b) => !!a && !!b && a.slice(0, 4) === b.slice(0, 4) && (a[4] || 'q') === (b[4] || 'q');

function material(chess, color) {
  let s = 0;
  for (const row of chess.board()) for (const p of row) if (p) s += (p.color === color ? 1 : -1) * VALUES[p.type];
  return s;
}

// Largest material change (in pawns, for `color`) over the first plies of a line.
export function materialSwing(fen, pv, color, plies = 6) {
  const c = new Chess(fen);
  const start = material(c, color);
  let max = 0;
  for (const u of pv.slice(0, plies)) {
    try { c.move(uciToMove(u)); } catch { break; }
    max = Math.max(max, Math.abs(material(c, color) - start));
  }
  return max;
}

const isForcing = (mv) => mv.san.includes('+') || mv.san.includes('#') || !!mv.captured || !!mv.promotion;

// The moves a solver must find (user moves at even indexes, replies at odd ones).
export function buildSolution(fen, line, category) {
  const pv = line.pv;
  const mateLine = line.mate != null && line.mate > 0 && line.mate <= 5;
  const maxUser = mateLine ? line.mate : category === 'missed_win' ? 3 : 1;
  const c = new Chess(fen);
  const sol = [];
  for (let k = 0; 2 * k < pv.length && k < maxUser; k++) {
    let mv;
    try { mv = c.move(uciToMove(pv[2 * k])); } catch { break; }
    sol.push(pv[2 * k]);
    if (c.isGameOver() || k + 1 >= maxUser) break;
    const reply = pv[2 * k + 1];
    const next = pv[2 * k + 2];
    if (!reply || !next) break;
    // Only keep going while the follow-up stays forcing (or it is a forced mate).
    const probe = new Chess(c.fen());
    try {
      probe.move(uciToMove(reply));
      const nextMv = probe.move(uciToMove(next));
      if (!mateLine && !isForcing(nextMv)) break;
    } catch { break; }
    c.move(uciToMove(reply));
    sol.push(reply);
  }
  return sol;
}

export function themesFor(fen, line) {
  const c = new Chess(fen);
  const mv = c.move(uciToMove(line.pv[0]));
  const themes = [];
  if (line.mate != null && line.mate > 0) themes.push(`mate in ${line.mate}`);
  if (mv.promotion) themes.push('promotion');
  if (mv.captured) themes.push('capture');
  if (/[+#]/.test(mv.san)) themes.push('check');
  // Fork: the moved piece now attacks two or more of the opponent's valuable pieces.
  const them = mv.color === 'w' ? 'b' : 'w';
  let targets = 0;
  for (const row of c.board()) {
    for (const p of row) {
      if (!p || p.color !== them) continue;
      if ((p.type === 'k' || VALUES[p.type] > VALUES[mv.piece] || p.type === 'r' || p.type === 'q') &&
          c.attackers(p.square, mv.color).includes(mv.to)) targets++;
    }
  }
  if (targets >= 2 && mv.piece !== 'k') themes.push('fork');
  if (!mv.captured && !mv.promotion && !/[+#]/.test(mv.san)) themes.push('quiet move');
  return themes;
}

// Evaluate a position for the side to move, handling finished positions without the engine.
async function evaluate(engine, fen, multipv, depth, cache, nodes) {
  const key = `${fen}|${multipv}`;
  if (cache.has(key)) return cache.get(key);
  const c = new Chess(fen);
  let res;
  if (c.isCheckmate()) res = { win: 0, lines: [] };
  else if (c.isDraw() || c.isStalemate()) res = { win: 50, lines: [] };
  else {
    const { lines } = await engine.analyse(fen, nodes ? { nodes, multipv } : { depth, multipv });
    lines.forEach((l) => (l.win = winPct(l)));
    res = { win: lines[0] ? lines[0].win : 50, lines };
  }
  cache.set(key, res);
  return res;
}

// game: { id, pgn, userColor: 'w'|'b', ... }  Returns puzzle objects.
export async function analyzeGame(game, engine, opts) {
  return (await analyzeGameFull(game, engine, opts)).puzzles;
}

// Same as analyzeGame, plus { summary } for the opening report: the first moves, the user's
// winning chances before each of their moves, and their winning chances after move `atMove`.
// Winning chances for the side to move in every position from ply `from` to the end, with the
// quick search's best move. Uses evaluations that came with the game (Lichess) when present.
// Returns { win: [], best: [], pv: [] } indexed by ply (position before that ply; index n = final).
export async function screenGame(fens, from, engine, { nodes = DEFAULTS.screenNodes, evals, signal } = {}) {
  const win = [];
  const best = [];
  const pv = []; // the first moves of the line, to see a sacrifice in it
  for (let k = Math.max(0, from); k < fens.length; k++) {
    if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
    const c = new Chess(fens[k]);
    if (c.isCheckmate()) { win[k] = 0; continue; }
    if (c.isDraw() || c.isStalemate()) { win[k] = 50; continue; }
    const given = k > 0 ? evals?.[k - 1] : null;
    if (given && (given.eval != null || given.mate != null)) {
      // Lichess gives scores from White's side; turn them to the side to move.
      const white = winPct(given.mate != null ? { mate: given.mate } : { cp: given.eval });
      win[k] = c.turn() === 'w' ? white : 100 - white;
      continue;
    }
    const { lines } = await engine.analyse(fens[k], { nodes, multipv: 1 });
    win[k] = lines[0] ? winPct(lines[0]) : 50;
    best[k] = lines[0]?.pv[0];
    pv[k] = lines[0]?.pv.slice(0, 4);
  }
  return { win, best, pv };
}

// Pure decision for the screen: does the user's move at ply i need the full check?
export function needsCheck(screen, i, played, before, cfg = DEFAULTS) {
  const b = screen.win[i];
  const a = screen.win[i + 1];
  if (b == null || a == null) return true;
  const drop = b - (100 - a);
  if (drop >= cfg.screenDrop) return true;
  // The quick search wanted a check, capture or promotion instead: maybe a tactic it cut short.
  const bm = screen.best[i];
  if (bm && bm !== played) {
    try {
      const mv = new Chess(before).move(uciToMove(bm));
      if (isForcing(mv) && b >= 40) return true;
    } catch {}
  }
  return false;
}

// Same as analyzeGame, plus { summary } for the opening report: the first moves, the user's
// winning chances before each of their moves, and their winning chances after move `atMove`.
export async function analyzeGameFull(game, engine, { cfg = DEFAULTS, onProgress, signal, atMove = 15 } = {}) {
  const chess = new Chess();
  chess.loadPgn(game.pgn);
  const moves = chess.history({ verbose: true });
  const cache = new Map();
  const puzzles = [];
  const userPlies = moves.filter((m) => m.color === game.userColor).length;
  let done = 0;
  const curve = [];
  const track = []; // { i, moveNo, win } for each of the user's moves checked
  if (engine.newGame) await engine.newGame();
  const fens = moves.map((m) => m.before);
  if (moves.length) fens.push(moves[moves.length - 1].after);
  const ply15 = 2 * atMove;
  const standardStart = moves.length > 0 && moves[0].before.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w');

  const from = SKILL_RULES.from;
  let screen = null;
  if (cfg.screen !== false && moves.length) {
    screen = await screenGame(fens, from, engine, { nodes: cfg.screenNodes, evals: game.evals, signal });
    onProgress?.(0.4);
  }
  const progress = (f) => onProgress?.(screen ? 0.4 + 0.6 * f : f);

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (m.color !== game.userColor) continue;
    if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
    done++;
    progress(done / userPlies);
    const moveNo = +m.before.split(' ')[5];
    if (moveNo < cfg.skipMoves) continue;

    if (screen && !needsCheck(screen, i, m.lan, m.before, cfg)) {
      curve.push([moveNo, Math.round(screen.win[i])]);
      track.push({ i, moveNo, win: screen.win[i] });
      continue;
    }
    const before = await evaluate(engine, m.before, 2, cfg.depth, cache);
    const best = before.lines[0];
    curve.push([moveNo, Math.round(before.win)]);
    track.push({ i, moveNo, win: before.win });
    if (!best) continue;
    const played = m.lan;
    if (best.pv[0] === played) continue;

    const after = await evaluate(engine, m.after, 1, cfg.depth, cache);
    let puzzle = puzzleFor(game, moves, i, before, after, cfg);
    if (puzzle) puzzle = await confirmPuzzle(puzzle, game, moves, engine, { cfg, signal });
    if (!puzzle) continue;
    // Was the opponent threatening something you didn't see (js/threat.js)? A quick import leaves
    // it to the Spot the threat page.
    if (cfg.confirmNodes >= THREAT_NODES) puzzle.threat = await findThreat(puzzle, (fen, o) => {
      if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
      return threatLook(engine)(fen, o);
    }) || false;
    puzzles.push(puzzle);
  }
  // Winning chances once both sides have played `atMove` moves (white to move).
  let at15 = null;
  if (moves.length >= ply15 && standardStart) {
    let w = screen?.win[ply15];
    if (w == null) w = (await evaluate(engine, fens[ply15], game.userColor === 'w' ? 2 : 1, cfg.depth, cache)).win;
    at15 = Math.round(game.userColor === 'w' ? w : 100 - w);
  }
  // The skill ratings need every position's winning chances from this engine, measured the way the
  // peers were. A Deep import (which skips the screen) and a game that came with Lichess's own
  // evaluations (a much deeper search, so its numbers don't compare) get a quick pass for them.
  const own = screen && !game.evals;
  const nodes = own ? cfg.screenNodes : SKILL_NODES;
  const all = own ? screen : moves.length ? await screenGame(fens, from, engine, { nodes, signal }) : null;
  const sk = all && gameSkills({
    win: all.win, material: fens.map(pieceMaterial), clocks: isDaily(game) ? null : pgnClocks(game.pgn),
    color: game.userColor, first: moves[0].color, result: userResult(game), onTime: lostOnTime(game.how), nodes,
  });
  // A game you were winning and didn't win keeps the last position where the win was there (js/finish.js).
  const look = longLook(engine, { cfg, signal });
  const lead = ['loss', 'draw'].includes(userResult(game)) ? await findLead(moves, track, async (fen) => (await look(fen)).win) : null;
  // Your brilliant moves, for your friends to find (js/brilliant.js). false: looked for, none there.
  const brilliant = all ? await findBrilliant(moves, game.userColor, all, look, { headers: chess.getHeaders(), openingPly: game.opening?.ply }) : [];
  onProgress?.(1);
  const summary = { plies: moves.length, line: moves.slice(0, 16).map((m) => m.san), at15, curve, endgameAt: endgameStart(fens), ...chancesTaken(moves, track, puzzles), ...(sk ? { sk } : {}), ...(lead ? { lead } : {}), brilliant: brilliant.length ? brilliant : false, tm: clockRecord(game, moves, curve) };
  return { puzzles, summary };
}

// A longer search of one position, for what is kept with a game: look(fen, lines) -> { win, lines }.
export const longLook = (engine, { cfg = DEFAULTS, signal } = {}) => async (fen, multipv = 1) => {
  if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
  return evaluate(engine, fen, multipv, cfg.depth, new Map(), cfg.confirmNodes);
};

// The brilliant moves of a game imported before they were kept.
export async function brilliantIn(game, engine, { cfg = DEFAULTS, signal } = {}) {
  const chess = new Chess();
  chess.loadPgn(game.pgn);
  const moves = chess.history({ verbose: true });
  if (!moves.length) return [];
  const fens = [...moves.map((m) => m.before), moves[moves.length - 1].after];
  const screen = await screenGame(fens, SKILL_RULES.from, engine, { nodes: cfg.screenNodes, signal });
  return findBrilliant(moves, game.userColor, screen, longLook(engine, { cfg, signal }), { headers: chess.getHeaders(), openingPly: game.opening?.ply });
}

// The puzzle (if any) for the user's move at ply i, given the evaluations before it (two lines)
// and after it, as { win, lines } for the side to move. Shared by the import and the analysis board.
export function puzzleFor(game, moves, i, before, after, cfg = DEFAULTS) {
  const m = moves[i];
  const best = before.lines[0];
  if (!best || best.pv[0] === m.lan) return null;
  const moveNo = +m.before.split(' ')[5];
  const playedWin = 100 - after.win;
  const bestWin = best.win;
  const second = before.lines[1];
  // If the move played was the engine's second choice and nearly as good, nothing to learn.
  if (second && second.pv[0] === m.lan && bestWin - second.win < 8) return null;

  const bestMove = new Chess(m.before).move(uciToMove(best.pv[0]));
  const bestIsQuiet = !isForcing(bestMove);
  const swing = materialSwing(m.before, best.pv, m.color);
  const category = classify({ bestWin, secondWin: second?.win, playedWin, bestIsQuiet, materialSwing: swing }, cfg);
  if (!category) return null;

  const prev = moves[i - 1];
  const refutation = after.lines[0]?.pv[0];
  let refutationSan = null;
  if (refutation) {
    try { refutationSan = new Chess(m.after).move(uciToMove(refutation)).san; } catch {}
  }
  return {
    id: `${game.id}#${i}`,
    gameId: game.id,
    site: game.site,
    gameUrl: game.url,
    date: game.date,
    ...(game.user ? { user: game.user } : {}),
    opponent: game.opponent,
    ...(game.opponentTitle ? { opponentTitle: game.opponentTitle } : {}),
    ...(game.userTitle ? { userTitle: game.userTitle } : {}),
    ...ratingsOf(game),
    timeClass: game.timeClass,
    ...(game.timeControl ? { timeControl: game.timeControl } : {}),
    userColor: game.userColor,
    ply: i,
    moveNo,
    fen: m.before,
    lastMove: prev ? prev.lan : null,
    category,
    themes: themesFor(m.before, best),
    solution: buildSolution(m.before, best, category),
    bestSan: bestMove.san,
    playedSan: m.san,
    refutationSan,
    bestWin: Math.round(bestWin),
    playedWin: Math.round(playedWin),
    mate: best.mate ?? null,
  };
}

// A second, longer look at a puzzle before it is kept. The position before the move and the one
// after the move played are searched again, and so is the position the solution ends in, from
// the opponent's side. Returns the puzzle with the better numbers (its solution may change), or
// null when it does not hold up. Already-lost positions are never shown, so they are left as is.
export async function confirmPuzzle(puzzle, game, moves, engine, { cfg = DEFAULTS, signal } = {}) {
  if (!cfg.confirmNodes || !isPlayable(puzzle, cfg)) return puzzle;
  const look = (fen, multipv) => {
    if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
    return evaluate(engine, fen, multipv, null, new Map(), cfg.confirmNodes);
  };
  const m = moves[puzzle.ply];
  const before = await look(m.before, 2);
  if (!before.lines[0] || before.lines[0].pv[0] === m.lan) return null;
  const after = await look(m.after, 1);
  const sure = puzzleFor(game, moves, puzzle.ply, before, after, cfg);
  if (!sure || !isPlayable(sure, cfg)) return sure;

  const end = new Chess(sure.fen);
  for (const u of sure.solution) end.move(uciToMove(u));
  const endWin = 100 - (await look(end.fen(), 1)).win;
  if (endWin >= before.win) return sure;
  // The solution is worth less than it looked: it must still be the same kind of puzzle.
  const kind = classify({
    bestWin: endWin, secondWin: before.lines[1]?.win, playedWin: 100 - after.win,
    bestIsQuiet: sure.themes.includes('quiet move'), materialSwing: 0,
  }, cfg);
  return kind === sure.category ? { ...sure, bestWin: Math.round(endWin) } : null;
}

// The move number where the game reached an endgame (few pieces left), or null if it never did.
export function endgameStart(fens) {
  const k = fens.findIndex((f) => pieceMaterial(f) <= ENDGAME_MATERIAL);
  return k < 0 ? null : +fens[k].split(' ')[5];
}

const SKILL_NODES = PEER_NODES;
const THREAT_NODES = 150000;
// Days per move: the clock says nothing about time management.
export const isDaily = (g) => /^(daily|correspondence)$/.test(g.timeClass || '') || /\//.test(g.timeControl || '');

export const CHANCE = { atLeast: 70, jump: 20, kept: 15 };

// The players' ratings at the time of the game, for showing once a puzzle is over:
// { myRating, oppRating } with the known ones, from the site's data or the PGN's Elo tags.
export function ratingsOf(game) {
  const ok = (v) => Number.isFinite(+v) && +v > 0;
  const elos = pgnElos(game?.pgn);
  const [mine, theirs] = game?.userColor === 'b' ? [elos.blackElo, elos.whiteElo] : [elos.whiteElo, elos.blackElo];
  const out = {};
  const my = ok(game?.myRating) ? +game.myRating : mine;
  const opp = ok(game?.oppRating) ? +game.oppRating : theirs;
  if (my) out.myRating = my;
  if (opp) out.oppRating = opp;
  return out;
}

// A master game's time control, from the game or its PGN's TimeControl tag, when it is a simple one.
function timeControlOf(game) {
  const tc = game?.timeControl || (String(game?.pgn || '').match(/\[TimeControl "([^"]*)"\]/) || [])[1] || '';
  return /^\d+(\+\d+)?$/.test(tc) ? { timeControl: tc } : {};
}

// Titles from a master game's WhiteTitle and BlackTitle tags.
function titlesOf(pgn) {
  const tag = (k) => (String(pgn || '').match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';
  const out = {};
  if (tag('WhiteTitle')) out.whiteTitle = tag('WhiteTitle');
  if (tag('BlackTitle')) out.blackTitle = tag('BlackTitle');
  return out;
}

// The opponent's mistakes and what you did with them. A chance is a move of yours where your
// winning chances jumped (because of the opponent's last move) to a winning level. You took it
// if your move kept the advantage (no missed win or blunder there). Returns
// { found: [{ ply, moveNo, san, motifs, win }], chancesMissed } for the strengths report.
export function chancesTaken(moves, track, puzzles = [], cfg = CHANCE) {
  const found = [];
  let chancesMissed = 0;
  const bad = new Set(puzzles.filter((p) => p.category === 'missed_win' || p.category === 'blunder').map((p) => p.ply));
  for (let k = 1; k < track.length; k++) {
    const t = track[k], prev = track[k - 1];
    if (t.i !== prev.i + 2 || t.win < cfg.atLeast || t.win - prev.win < cfg.jump) continue;
    const next = track[k + 1];
    const ended = !next && t.i >= moves.length - 2;
    if (!ended && (!next || next.i !== t.i + 2)) continue; // can't tell
    if (bad.has(t.i) || (next && next.win < t.win - cfg.kept)) { chancesMissed++; continue; }
    const m = moves[t.i];
    found.push({ ply: t.i, moveNo: t.moveNo, san: m.san, motifs: moveMotifs(m.before, m.lan), win: Math.round(t.win) });
  }
  return { found, chancesMissed };
}

/* ---------- Master games ---------- */

export const MASTER_DEFAULTS = {
  depth: 14,
  skipMoves: 6,
  atLeast: 65, // the move must leave its side clearly better (winning chances %)
  onlyMoveGap: 20, // ...and the next-best move must be this much worse
};

// Finds the moments where a strong player found the one move that wins (or keeps a win):
// they played the engine's choice and every other move was clearly worse.
// game: { id, pgn, white, black, studyColor: 'w'|'b'|'both', ... }
export async function analyzeMasterGame(game, engine, { cfg = MASTER_DEFAULTS, onProgress, signal } = {}) {
  const chess = new Chess();
  chess.loadPgn(game.pgn);
  const moves = chess.history({ verbose: true });
  const studied = (m) => game.studyColor === 'both' || m.color === game.studyColor;
  const total = moves.filter(studied).length;
  const cache = new Map();
  const puzzles = [];
  const coveredUntil = { w: -1, b: -1 }; // plies already inside an earlier puzzle's line
  const keys = new Map();
  for (const k of game.keys || []) {
    const i = moves.findIndex((m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}` === k.at);
    if (i >= 0) keys.set(i, k.moves || 1);
  }
  let done = 0;
  if (engine.newGame) await engine.newGame();

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const key = keys.get(i);
    if (!studied(m) && !key) continue;
    if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
    if (studied(m)) onProgress?.(++done / total);
    const moveNo = +m.before.split(' ')[5];
    if (!key && (moveNo < cfg.skipMoves || i <= coveredUntil[m.color])) continue;

    const pos = new Chess(m.before);
    const prev = moves[i - 1];
    if (!key) {
      if (pos.inCheck() && pos.moves().length <= 2) continue; // forced, nothing to find
      if (prev?.captured && m.captured && prev.to === m.to && !m.san.includes('#')) continue; // plain recapture
    }

    const before = await evaluate(engine, m.before, 2, cfg.depth, cache);
    const [best, second] = before.lines;
    if (!best || (!second && !key)) continue;

    let line, playedWin, alt;
    if (best.pv[0] === m.lan) {
      line = best;
      playedWin = best.win;
      alt = second || best;
    } else {
      // A different but possibly equal move: score it, and compare against the engine's choice.
      const after = await evaluate(engine, m.after, 1, cfg.depth, cache);
      playedWin = 100 - after.win;
      const reply = after.lines[0];
      line = { pv: [m.lan, ...(reply?.pv || [])], mate: reply?.mate < 0 ? 1 - reply.mate : null };
      alt = best;
    }

    let solution;
    if (key) {
      // A celebrated move: the puzzle follows the game itself.
      solution = moves.slice(i, i + 2 * key - 1).map((x) => x.lan);
    } else {
      const fastMate = line.mate != null && line.mate > 0 && line.mate <= 5 && alt.mate == null;
      if (!fastMate && (playedWin < cfg.atLeast || playedWin - alt.win < cfg.onlyMoveGap)) continue;
      solution = buildSolution(m.before, line, 'missed_win');
      // The run-up to a celebrated move belongs to that move's puzzle.
      if ([...keys.keys()].some((k) => k > i && k < i + solution.length)) continue;
      // A mate in one right after another puzzle is just the end of that combination.
      if (line.mate === 1 && coveredUntil[m.color] >= i - 6) continue;
    }
    // Later moves of the same combination are part of this puzzle, not new ones.
    coveredUntil[m.color] = i + Math.max(solution.length, key ? 0 : 2 * (line.mate ?? 0)) - 1;

    let altSan = null;
    if (alt.pv[0] !== m.lan) try { altSan = new Chess(m.before).move(uciToMove(alt.pv[0])).san; } catch {}
    const player = m.color === 'w' ? game.white : game.black;
    puzzles.push({
      id: `${game.id}#${i}`,
      gameId: game.id,
      source: 'master',
      category: 'master',
      site: game.site,
      gameUrl: game.url,
      date: game.date,
      event: game.event,
      year: game.year,
      white: game.white,
      black: game.black,
      ...pgnElos(game.pgn),
      ...titlesOf(game.pgn),
      player,
      opponent: m.color === 'w' ? game.black : game.white,
      timeClass: game.timeClass,
      ...timeControlOf(game),
      userColor: m.color,
      ply: i,
      moveNo,
      fen: m.before,
      lastMove: prev ? prev.lan : null,
      themes: themesFor(m.before, line),
      solution,
      famous: !!key,
      bestSan: m.san,
      playedSan: m.san,
      altSan,
      altWin: altSan ? Math.round(alt.win) : null,
      bestWin: Math.round(playedWin),
      playedWin: Math.round(playedWin),
      mate: line.mate ?? null,
    });
  }
  onProgress?.(1);
  return puzzles;
}
