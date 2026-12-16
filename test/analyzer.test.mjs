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

test('master games: the famous moves and the only winning moves become puzzles', async () => {
  const { CLASSICS, classicPgn } = await import('../js/masters.js');
  const { analyzeMasterGame, MASTER_DEFAULTS } = await import('../js/analyzer.js');
  const g = CLASSICS.find((x) => x.id === 'opera');
  const ps = await analyzeMasterGame({ ...g, id: 'm1', pgn: classicPgn(g), studyColor: 'w' }, engine, { cfg: { ...MASTER_DEFAULTS, depth: 12 } });
  const qb8 = ps.find((p) => p.playedSan === 'Qb8+');
  assert.ok(qb8 && qb8.famous, JSON.stringify(ps.map((p) => p.playedSan)));
  assert.deepEqual(qb8.solution, ['b3b8', 'd7b8', 'd1d8']);
  assert.equal(qb8.category, 'master');
  assert.equal(qb8.player, 'Paul Morphy');
  assert.ok(ps.every((p) => p.userColor === 'w'));
  assert.ok(!ps.some((p) => p.playedSan === 'Rd8#'), 'the final mate is part of the Qb8+ puzzle');
});

test('every classic game loads and its famous moves are found', async () => {
  const { CLASSICS, classicPgn } = await import('../js/masters.js');
  const { Chess } = await import('../js/vendor/chess.js');
  for (const g of CLASSICS) {
    const c = new Chess();
    c.loadPgn(classicPgn(g));
    const labels = c.history({ verbose: true }).map((m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}`);
    for (const k of g.keys) assert.ok(labels.includes(k.at), `${g.id}: ${k.at}`);
  }
});
