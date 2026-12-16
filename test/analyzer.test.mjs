import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeEngine } from './node-engine.mjs';
import { analyzeGame, classify, winPct, buildSolution, DEFAULTS } from '../js/analyzer.js';

const cfg = { ...DEFAULTS, skipMoves: 1, depth: 12 };
let engine;
test.before(async () => { engine = await nodeEngine(); });
test.after(() => engine.terminate());

test('winPct is symmetric and handles mates', () => {
  assert.equal(Math.round(winPct({ cp: 0 })), 50);
  assert.equal(Math.round(winPct({ cp: 300 }) + winPct({ cp: -300 })), 100);
  assert.equal(winPct({ mate: 3 }), 100);
  assert.equal(winPct({ mate: -2 }), 0);
});

test('classify sorts moments into the three kinds', () => {
  assert.equal(classify({ bestWin: 95, playedWin: 50, bestIsQuiet: false, materialSwing: 5 }), 'missed_win');
  assert.equal(classify({ bestWin: 50, playedWin: 15, bestIsQuiet: false, materialSwing: 3 }), 'blunder');
  assert.equal(classify({ bestWin: 72, secondWin: 55, playedWin: 56, bestIsQuiet: true, materialSwing: 0 }), 'positional');
  assert.equal(classify({ bestWin: 55, secondWin: 53, playedWin: 50, bestIsQuiet: true, materialSwing: 0 }), null);
});

test('missed mate in one becomes a missed-win puzzle', async () => {
  const pgn = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. d3 Nxh5 *';
  const ps = await analyzeGame({ id: 'g1', pgn, userColor: 'w' }, engine, { cfg });
  const p = ps.find((x) => x.moveNo === 4);
  assert.ok(p, JSON.stringify(ps));
  assert.equal(p.category, 'missed_win');
  assert.deepEqual(p.solution, ['h5f7']);
  assert.equal(p.bestSan, 'Qxf7#');
  assert.ok(p.themes.includes('mate in 1'));
});

test("black's losing move is a blunder with the refutation", async () => {
  const pgn = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';
  const ps = await analyzeGame({ id: 'g2', pgn, userColor: 'b' }, engine, { cfg });
  const p = ps.find((x) => x.moveNo === 3);
  assert.ok(p, JSON.stringify(ps));
  assert.equal(p.category, 'blunder');
  assert.equal(p.refutationSan, 'Qxf7#');
  assert.equal(p.solution.length, 1);
});

test('knight fork is found and tagged', async () => {
  // Queenless middlegame: Nc7+ forks king and rook; white plays Bf4 instead.
  const fen = 'r1b1kbnr/ppp2ppp/2n5/1N6/4P3/8/PPP2PPP/R1B1KB1R w KQkq - 0 7';
  const pgn = `[SetUp "1"]\n[FEN "${fen}"]\n\n7. Bf4 *`;
  const ps = await analyzeGame({ id: 'g3', pgn, userColor: 'w' }, engine, { cfg });
  assert.equal(ps.length, 1, JSON.stringify(ps));
  assert.equal(ps[0].bestSan, 'Nxc7+');
  assert.ok(ps[0].themes.includes('fork'), ps[0].themes.join());
});

test('multi-move solutions follow forcing lines', () => {
  // Back-rank mate in 2: Re8+ Rxe8 Rxe8#
  const fen = 'r5k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1';
  const sol = buildSolution(fen, { pv: ['e2e8', 'a8e8', 'e1e8'], mate: 2 }, 'missed_win');
  assert.deepEqual(sol, ['e2e8', 'a8e8', 'e1e8']);
  // A blunder puzzle only asks for the first move.
  assert.deepEqual(buildSolution(fen, { pv: ['e2e8', 'a8e8', 'e1e8'], cp: 900 }, 'blunder'), ['e2e8']);
});

test('game summary has the first moves, a winning-chance curve and move-15 chances', async () => {
  const { analyzeGameFull } = await import('../js/analyzer.js');
  const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 '
    + '11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8 14. Ng3 g6 15. a4 c5 16. d5 *';
  const { puzzles, summary } = await analyzeGameFull({ id: 'g5', pgn, userColor: 'w' }, engine, { cfg: { ...DEFAULTS, depth: 8 } });
  assert.ok(Array.isArray(puzzles));
  assert.equal(summary.line.slice(0, 3).join(' '), 'e4 e5 Nf3');
  assert.ok(summary.at15 > 25 && summary.at15 < 85, String(summary.at15));
  assert.equal(summary.curve[0][0], DEFAULTS.skipMoves);
  const short = await analyzeGameFull({ id: 'g6', pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0', userColor: 'b' }, engine, { cfg: { ...DEFAULTS, depth: 8 } });
  assert.equal(short.summary.at15, null);
});
