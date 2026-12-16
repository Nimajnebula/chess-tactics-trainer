// The per-game summary the opening report is built from, using the real engine in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeEngine } from './node-engine.mjs';
import { analyzeGame, analyzeGameFull, DEFAULTS } from '../js/analyzer.js';

const cfg = { ...DEFAULTS, depth: 8 };
const RUY = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 '
  + '11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8 14. Ng3 g6 15. a4 c5 16. d5 c4 17. Bg5 *';
let engine, white, black;
test.before(async () => {
  engine = await nodeEngine();
  white = await analyzeGameFull({ id: 'r1', pgn: RUY, userColor: 'w' }, engine, { cfg });
  black = await analyzeGameFull({ id: 'r2', pgn: RUY, userColor: 'b' }, engine, { cfg });
});
test.after(() => engine.terminate());

test('summary lists the first 16 moves', () => {
  assert.equal(white.summary.line.length, 16);
  assert.deepEqual(white.summary.line.slice(0, 6), ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
});
test('summary counts every ply', () => assert.equal(white.summary.plies, 33));
test('curve starts at the first analysed move', () => assert.equal(white.summary.curve[0][0], DEFAULTS.skipMoves));
test('curve has one point per user move from move 5', () => {
  assert.equal(white.summary.curve.length, 17 - DEFAULTS.skipMoves + 1);
  assert.equal(black.summary.curve.length, 16 - DEFAULTS.skipMoves + 1);
});
test('curve move numbers go up by one', () => {
  white.summary.curve.forEach(([mv], i) => assert.equal(mv, DEFAULTS.skipMoves + i));
});
test('curve values are whole percentages', () => {
  for (const [, w] of [...white.summary.curve, ...black.summary.curve]) assert.ok(Number.isInteger(w) && w >= 0 && w <= 100);
});
test('a quiet main line is close to level after move 15', () => {
  assert.ok(white.summary.at15 > 25 && white.summary.at15 < 85, String(white.summary.at15));
});
test("white's and black's move-15 chances add up to about 100", () => {
  assert.ok(Math.abs(white.summary.at15 + black.summary.at15 - 100) <= 8, `${white.summary.at15} + ${black.summary.at15}`);
});
test('a game that ends before move 15 has no move-15 figure', async () => {
  const r = await analyzeGameFull({ id: 's', pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0', userColor: 'b' }, engine, { cfg });
  assert.equal(r.summary.at15, null);
  assert.equal(r.summary.plies, 7);
});
test('a game from a set-up position has no move-15 figure', async () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const moves = '3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8 14. Ng3 g6 15. a4 c5 16. d5 c4 17. Bg5';
  const r = await analyzeGameFull({ id: 'f', pgn: `[SetUp "1"]\n[FEN "${fen}"]\n\n${moves} *`, userColor: 'w' }, engine, { cfg });
  assert.equal(r.summary.at15, null);
});
test('a lost position shows low winning chances on the curve', async () => {
  const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. Bxf7+ Ke7 8. Nd5# 1-0';
  const r = await analyzeGameFull({ id: 'l', pgn, userColor: 'b' }, engine, { cfg });
  assert.ok(r.summary.curve.at(-1)[1] <= 5, JSON.stringify(r.summary.curve));
});
test('analyzeGame still returns just the puzzles', async () => {
  const pgn = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. d3 Nxh5 *';
  const c = { ...cfg, skipMoves: 1 };
  const a = await analyzeGame({ id: 'p', pgn, userColor: 'w' }, engine, { cfg: c });
  const b = await analyzeGameFull({ id: 'p', pgn, userColor: 'w' }, engine, { cfg: c });
  assert.ok(Array.isArray(a));
  assert.deepEqual(a.map((p) => p.id), b.puzzles.map((p) => p.id));
});
test('atMove can be changed', async () => {
  const r = await analyzeGameFull({ id: 'a', pgn: RUY, userColor: 'w' }, engine, { cfg, atMove: 10 });
  assert.ok(r.summary.at15 > 20 && r.summary.at15 < 80);
});
