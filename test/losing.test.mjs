// Puzzles whose answer still leaves the solver losing badly are never shown, and a puzzle is
// only kept when a second, longer look agrees with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeEngine } from './node-engine.mjs';
import { analyzeGame, puzzleFor, confirmPuzzle, isPlayable, winPct, uciToMove, DEFAULTS } from '../js/analyzer.js';
import { playable, trainQueue, kindCounts } from '../js/library.js';
import { communityPuzzles } from '../js/survival.js';
import { coreWeaknesses } from '../js/weaknesses.js';
import { cfgFor, LEVELS } from '../js/batch.js';
import { basicPuzzles } from '../js/basics.js';
import { howHtml } from '../js/how.js';
import { Chess } from '../js/vendor/chess.js';

let engine;
test.before(async () => { engine = await nodeEngine(); });
test.after(() => engine.terminate());

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const mk = (o = {}) => ({ id: 'a', gameId: 'g', category: 'blunder', fen: FORK, solution: ['b5c7'], playedSan: 'Kd2', userColor: 'w', moveNo: 20, bestWin: 60, playedWin: 10, ...o });

/* ---------- What is shown ---------- */
test('a puzzle that ends level or a little worse is shown', () => {
  assert.ok(isPlayable(mk({ bestWin: 50 })));
  assert.ok(isPlayable(mk({ bestWin: DEFAULTS.solvedAtLeast })));
});
test('a puzzle that ends badly losing is not', () => {
  assert.ok(!isPlayable(mk({ bestWin: DEFAULTS.solvedAtLeast - 1 })));
  assert.ok(!isPlayable(mk({ bestWin: Math.round(winPct({ cp: -360 })) })), '3.6 pawns down, as in the reported puzzle');
});
test('a forced mate, a master game and a puzzle with no number are shown', () => {
  assert.ok(isPlayable(mk({ bestWin: 0, mate: 2 })));
  assert.ok(isPlayable(mk({ bestWin: 10, category: 'master' })));
  assert.ok(isPlayable(mk({ bestWin: null })));
  assert.ok(isPlayable(mk({ bestWin: undefined })));
});
test('the five basic puzzles are always shown', () => {
  assert.equal(playable(basicPuzzles()).length, 5);
});
test('Train and the tab counts leave them out', () => {
  const list = playable([mk(), mk({ id: 'b', bestWin: 30 }), mk({ id: 'c', bestWin: 12 })]);
  assert.deepEqual(trainQueue(list).map((p) => p.id), ['a']);
  assert.equal(kindCounts(list).all.n, 1);
});
test("other players' losing puzzles are left out too", () => {
  const row = { fen: FORK, solution: ['b5c7'], category: 'blunder', side: 'w', best_win: 60, played_win: 10 };
  assert.equal(communityPuzzles([row]).length, 1);
  assert.equal(communityPuzzles([{ ...row, best_win: 20 }]).length, 0);
});
test('the reports still count the mistake but do not offer it for practice', () => {
  const games = [1, 2, 3, 4, 5, 6].map((i) => ({ id: `g${i}`, color: 'w', result: 'loss', timeClass: 'blitz', found: [], curve: [] }));
  const ps = games.map((g, i) => mk({ id: `${g.id}#1`, gameId: g.id, bestWin: i < 3 ? 60 : 30, playedWin: 2 }));
  const r = coreWeaknesses(games, ps);
  assert.equal(r.mistakes, 6);
  const f = [...r.core, ...r.more].find((x) => x.key === 'missed:knight-fork');
  assert.equal(f.count, 6);
  assert.deepEqual(f.puzzles, ['g1#1', 'g2#1', 'g3#1']);
  assert.deepEqual(r.patterns.find((x) => x.key === 'knight-fork').missedIds, ['g1#1', 'g2#1', 'g3#1']);
});

/* ---------- The second look ---------- */
// The puzzle Ben reported: a light search likes 23...e5 (45%), but 24.Bxe5 refutes it.
const REPORTED = '3r1rk1/1p1q1p1p/p1n1pbpP/2Pp4/PP3B2/2PB1Q2/5PP1/2R1R1K1 b - - 0 23';
const reported = { id: 'r', userColor: 'b', pgn: `[SetUp "1"]\n[FEN "${REPORTED}"]\n\n23... Bh8 *` };

test('the reported puzzle came from too light a search', async () => {
  const ps = await analyzeGame(reported, engine, { cfg: { ...cfgFor(4), screen: false, confirmNodes: 0 } });
  assert.equal(ps[0]?.bestSan, 'e5', 'without the second look it is made');
  assert.ok(isPlayable(ps[0]), 'and its stored number looks fine, so the number alone cannot catch it');
});
test('no setting makes the reported puzzle any more', async () => {
  for (let l = 0; l < LEVELS.length; l++) {
    const ps = await analyzeGame(reported, engine, { cfg: { ...cfgFor(l), screen: false } });
    assert.deepEqual(playable(ps).map((p) => p.bestSan), [], `level ${l}`);
  }
});
test('a sound puzzle survives the second look', async () => {
  const pgn = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. d3 Nxh5 *';
  const ps = await analyzeGame({ id: 'g1', pgn, userColor: 'w' }, engine, { cfg: { ...cfgFor(6), skipMoves: 1 } });
  assert.deepEqual(ps.find((p) => p.moveNo === 4)?.solution, ['h5f7']);
});

// A scripted engine: scores by position, for the side to move.
const scripted = (scores) => { const asked = []; return { asked, analyse: async (fen, o) => { asked.push(o); return { lines: scores[fen] }; } }; };
const START = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 30';
const moves = (() => { const c = new Chess(START); c.move('h3'); return c.history({ verbose: true }); })();
const game = { id: 's', userColor: 'w', pgn: '' };
const after = (uci) => { const c = new Chess(START); c.move(uciToMove(uci)); return c.fen(); };
const line = (cp, ...pv) => ({ cp, pv, win: winPct({ cp }) });
const first = puzzleFor(game, moves, 0, { win: winPct({ cp: 0 }), lines: [line(0, 'g1f1'), line(-300, 'f2f3')] }, { win: winPct({ cp: 600 }), lines: [line(600, 'g8f8')] });
const confirm = (endCp, over = {}) => scripted({
  [START]: [line(0, 'g1f1'), line(-300, 'f2f3')], [moves[0].after]: [line(600, 'g8f8')], [after('g1f1')]: [line(endCp, 'g8f8')], ...over });

test('a puzzle the longer search agrees with is kept as it was', async () => {
  const e = confirm(0);
  const p = await confirmPuzzle(first, game, moves, e);
  assert.equal(p.bestWin, 50);
  assert.ok(e.asked.every((o) => o.nodes === DEFAULTS.confirmNodes && o.depth === undefined));
});
test('the number after the solution is the one kept when it is lower', async () => {
  const p = await confirmPuzzle(first, game, moves, confirm(80));
  assert.equal(p.bestWin, Math.round(winPct({ cp: -80 })));
});
test('a solution the opponent refutes is dropped', async () => {
  assert.equal(await confirmPuzzle(first, game, moves, confirm(500)), null);
});
test('a move that turns out to be the best one is no puzzle', async () => {
  assert.equal(await confirmPuzzle(first, game, moves, confirm(0, { [START]: [line(0, moves[0].lan), line(-10, 'g1f1')] })), null);
});
test('mistakes in lost positions are kept for the reports without a second look', async () => {
  const lost = { ...first, bestWin: 20 };
  const e = confirm(0);
  assert.equal(await confirmPuzzle(lost, game, moves, e), lost);
  assert.equal(e.asked.length, 0);
});
test('stopping an import stops the second look', async () => {
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(confirmPuzzle(first, game, moves, confirm(0), { signal: ac.signal }), { name: 'AbortError' });
});
test('every import level has a second look', () => {
  for (let l = 0; l < LEVELS.length; l++) assert.ok(cfgFor(l).confirmNodes >= 100000, `level ${l}`);
});
test('How it works states the rule', () => {
  assert.match(howHtml().replace(/<[^>]+>/g, ''), new RegExp(`still leaves you below ${DEFAULTS.solvedAtLeast}% winning chances`));
});
