// The quick screen that picks which moves get the full check, with the real engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PEER_NODES } from '../js/skill-score.js';
import { nodeEngine } from './node-engine.mjs';
import { analyzeGame, analyzeGameFull, screenGame, needsCheck, DEFAULTS } from '../js/analyzer.js';
import { Chess } from '../js/vendor/chess.js';
import { UciEngine } from '../js/uci.js';

let engine;
test.before(async () => { engine = await nodeEngine(); });
test.after(() => engine.terminate());

const fensOf = (pgn) => {
  const c = new Chess();
  c.loadPgn(pgn);
  const mv = c.history({ verbose: true });
  return { moves: mv, fens: [...mv.map((m) => m.before), mv.at(-1).after] };
};
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const noEngine = { analyse: () => { throw new Error('engine should not be used'); } };

test('needsCheck: a big drop needs the full check', () => {
  assert.equal(needsCheck({ win: [60, 70], best: [] }, 0, 'e2e4', START), true);
});
test('needsCheck: a steady evaluation does not', () => {
  assert.equal(needsCheck({ win: [52, 49], best: ['e2e4'] }, 0, 'd2d4', START), false);
});
test('needsCheck: the engine move played needs nothing', () => {
  assert.equal(needsCheck({ win: [52, 48], best: ['e2e4'] }, 0, 'e2e4', START), false);
});
test('needsCheck: a missing score is checked to be safe', () => {
  assert.equal(needsCheck({ win: [50], best: [] }, 0, 'e2e4', START), true);
});
test('needsCheck: a capture the quick search preferred is checked', () => {
  const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  assert.equal(needsCheck({ win: [52, 49], best: ['e4d5'] }, 0, 'g1f3', fen), true);
});
test('needsCheck: a quiet preference in a lost position is not', () => {
  const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  assert.equal(needsCheck({ win: [20, 81], best: ['e4d5'] }, 0, 'g1f3', fen), false);
});
test('needsCheck: the threshold comes from the settings', () => {
  const s = { win: [60, 45], best: [] }; // a 5 point drop
  assert.equal(needsCheck(s, 0, 'e2e4', START, { ...DEFAULTS, screenDrop: 4 }), true);
  assert.equal(needsCheck(s, 0, 'e2e4', START, { ...DEFAULTS, screenDrop: 8 }), false);
});

test('screenGame scores every position from the start ply', async () => {
  const { fens } = fensOf('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *');
  const s = await screenGame(fens, 2, engine, { nodes: 2000 });
  assert.equal(s.win[0], undefined);
  for (let k = 2; k < fens.length; k++) assert.ok(s.win[k] >= 0 && s.win[k] <= 100, `ply ${k}`);
  assert.ok(s.best[2]);
});
test('screenGame knows checkmate and stalemate without the engine', async () => {
  const { fens } = fensOf('1. f3 e5 2. g4 Qh4# 0-1');
  const s = await screenGame(fens, 4, noEngine);
  assert.equal(s.win[4], 0);
});
test("screenGame uses Lichess's own evaluations when the game has them", async () => {
  const { fens } = fensOf('1. e4 e5 2. Qh5 Nc6 *');
  const evals = [{ eval: 30 }, { eval: 25 }, { eval: -20 }, { eval: 600 }];
  const s = await screenGame(fens, 1, noEngine, { evals });
  // After 1. e4 it is Black to move and White is +0.30: Black's chances are under 50.
  assert.ok(s.win[1] < 50);
  // After 2...Nc6 White to move at +6: White is winning.
  assert.ok(s.win[4] > 90);
});
test('screenGame turns Lichess mate scores into wins and losses', async () => {
  const { fens } = fensOf('1. e4 e5 *');
  const s = await screenGame(fens, 1, noEngine, { evals: [{ mate: 3 }, { mate: -2 }] });
  assert.equal(s.win[1], 0); // Black to move, White mates
  assert.equal(s.win[2], 0); // White to move, Black mates
});
test('screenGame stops when cancelled', async () => {
  const { fens } = fensOf('1. e4 e5 2. Nf3 Nc6 *');
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(screenGame(fens, 0, engine, { signal: ac.signal }), { name: 'AbortError' });
});

const BLUNDER = '1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5 0-1';
test('the screen finds the same missed win as the full check', async () => {
  const cfg = { ...DEFAULTS, depth: 10 };
  const full = await analyzeGame({ id: 'x', pgn: BLUNDER, userColor: 'w' }, engine, { cfg: { ...cfg, screen: false } });
  const fast = await analyzeGame({ id: 'x', pgn: BLUNDER, userColor: 'w' }, engine, { cfg: { ...cfg, screenNodes: 4000 } });
  const key = (ps) => ps.filter((p) => p.category === 'missed_win').map((p) => `${p.ply}:${p.bestSan}`);
  assert.ok(key(full).length >= 1);
  assert.deepEqual(key(fast), key(full));
});
test('the screen keeps the move-15 figure and the curve', async () => {
  const RUY = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 '
    + '11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8 14. Ng3 g6 15. a4 c5 16. d5 c4 17. Bg5 *';
  const r = await analyzeGameFull({ id: 'r', pgn: RUY, userColor: 'w' }, engine, { cfg: { ...DEFAULTS, depth: 8, screenNodes: 3000 } });
  assert.ok(r.summary.at15 > 20 && r.summary.at15 < 85, String(r.summary.at15));
  assert.equal(r.summary.curve.length, 17 - DEFAULTS.skipMoves + 1);
});
test('the screen checks fewer moves deeply than the full method', async () => {
  let deep = 0;
  const counting = { newGame: () => engine.newGame(), analyse: (fen, o) => { if (o.depth && !o.nodes) deep++; return engine.analyse(fen, o); } };
  await analyzeGame({ id: 'c', pgn: BLUNDER, userColor: 'w' }, counting, { cfg: { ...DEFAULTS, depth: 8, screenNodes: 3000 } });
  const screened = deep;
  deep = 0;
  await analyzeGame({ id: 'c', pgn: BLUNDER, userColor: 'w' }, counting, { cfg: { ...DEFAULTS, depth: 8, screen: false } });
  assert.ok(screened < deep, `${screened} deep searches with the screen vs ${deep} without`);
});
test('a game with Lichess evaluations is screened without extra searches', async () => {
  let quick = 0, skill = 0;
  const counting = { newGame: () => engine.newGame(), analyse: (fen, o) => { if (o.nodes === DEFAULTS.screenNodes) quick++; else if (o.nodes === PEER_NODES) skill++; return engine.analyse(fen, o); } };
  const { fens } = fensOf(BLUNDER);
  const evals = [];
  const s = await screenGame(fens, 1, engine, { nodes: 3000 });
  for (let k = 1; k < fens.length; k++) {
    const turnWhite = fens[k].split(' ')[1] === 'w';
    const w = s.win[k];
    // back to centipawns from White's side, roughly: only the sign and size matter here
    const white = turnWhite ? w : 100 - w;
    evals.push(white >= 99.9 ? { mate: 1 } : white <= 0.1 ? { mate: -1 } : { eval: Math.round(Math.log(white / (100 - white)) / 0.00368208) });
  }
  await analyzeGame({ id: 'e', pgn: BLUNDER, userColor: 'w', evals }, counting, { cfg: { ...DEFAULTS, depth: 8 } });
  assert.equal(quick, 0);
  // The skill ratings still take one light look at each position from move 5 on.
  assert.ok(skill > 0 && skill <= fens.length - 8, String(skill));
});

test('uci: a nodes limit is sent as go nodes', async () => {
  const sent = [];
  const eng = new UciEngine((c) => {
    sent.push(c);
    if (c.startsWith('go')) setTimeout(() => { eng.receive('info depth 5 multipv 1 score cp 20 pv e2e4'); eng.receive('bestmove e2e4'); });
  });
  const { lines } = await eng.analyse(START, { nodes: 5000 });
  assert.ok(sent.includes('go nodes 5000'), sent.join('|'));
  assert.equal(lines[0].pv[0], 'e2e4');
});
test('uci: depth is still the default limit', async () => {
  const sent = [];
  const eng = new UciEngine((c) => {
    sent.push(c);
    if (c.startsWith('go')) setTimeout(() => eng.receive('bestmove e2e4'));
  });
  await eng.analyse(START, { depth: 9 });
  assert.ok(sent.includes('go depth 9'));
});
