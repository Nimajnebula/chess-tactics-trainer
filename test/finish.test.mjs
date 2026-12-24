// Unfinished wins: which games and positions are collected, and how a game remembers them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/vendor/chess.js';
import { findLead, trackOf, unfinished, openCount, nextOpen, endedText, cardText, beforeText, afterText, wonText } from '../js/finish.js';
import { analyzeGameFull, uciToMove } from '../js/analyzer.js';
import { practiceRows } from '../js/practice-view.js';
import { area, trainingPlan } from '../js/skills.js';

const FEN = '7k/8/5K2/8/8/8/8/Q7 w - - 0 1';
const game = (id, o = {}) => ({ id, result: 'loss', userColor: 'w', date: 1000, curve: [[10, 50], [20, 90], [21, 30]], ...o });
const lead = { ply: 38, moveNo: 20, fen: FEN, lastMove: 'h7h8', san: 'Qa2', win: 90 };
const puz = (gameId, o = {}) => ({ id: `${gameId}#${o.ply ?? 38}`, gameId, ply: 38, moveNo: 20, fen: FEN, playedSan: 'Kf5', bestWin: 95, lastMove: null, ...o });

const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2';
const chess = new Chess(); chess.loadPgn(pgn);
const moves = chess.history({ verbose: true });

test('the last position where you were winning is kept, not the best one', async () => {
  const track = [{ i: 2, moveNo: 2, win: 99 }, { i: 4, moveNo: 3, win: 85 }, { i: 6, moveNo: 4, win: 40 }];
  assert.deepEqual(await findLead(moves, track, async () => 84.4), { ply: 4, moveNo: 3, fen: moves[4].before, lastMove: 'b8c6', san: 'Bc4', win: 84 });
});
test('a position that a longer look finds not winning is passed over', async () => {
  const track = [{ i: 2, moveNo: 2, win: 90 }, { i: 4, moveNo: 3, win: 85 }];
  const l = await findLead(moves, track, async (fen) => (fen === moves[4].before ? 60 : 88));
  assert.equal(l.ply, 2);
  assert.equal(await findLead(moves, track, async () => 60), null);
});
test('never winning: nothing is searched', async () => {
  let n = 0;
  assert.equal(await findLead(moves, [{ i: 2, moveNo: 2, win: 79 }], async () => { n++; return 90; }), null);
  assert.equal(n, 0);
});
test('at most three positions of one game get the longer look', async () => {
  let n = 0;
  await findLead(moves, [0, 2, 4, 6, 8].map((i) => ({ i, moveNo: i / 2 + 1, win: 90 })), async () => { n++; return 10; });
  assert.equal(n, 3);
});
test('a saved curve finds its moves again, for either color', () => {
  assert.deepEqual(trackOf(moves, [[3, 80], [99, 90]], 'w'), [{ i: 4, moveNo: 3, win: 80 }]);
  assert.deepEqual(trackOf(moves, [[3, 80]], 'b'), [{ i: 5, moveNo: 3, win: 80 }]);
});

test('lost and drawn games are collected, won and unfinished ones are not', () => {
  const { list } = unfinished([game('a', { lead }), game('b', { lead, result: 'draw' }), game('c', { lead, result: 'win' }), game('d', { lead, result: null })]);
  assert.deepEqual(list.map((e) => e.id).sort(), ['a', 'b']);
});
test('older games use their latest puzzle where you were winning', () => {
  const { list, missing } = unfinished([game('a')], [puz('a', { ply: 20, moveNo: 11 }), puz('a'), puz('a', { ply: 60, bestWin: 70 })]);
  assert.equal(list[0].ply, 38);
  assert.equal(list[0].san, 'Kf5');
  assert.equal(missing.length, 0);
});
test('a winning game with no known position is listed as missing, once', () => {
  assert.deepEqual(unfinished([game('a')]).missing.map((g) => g.id), ['a']);
  assert.equal(unfinished([game('a', { lead: false })]).missing.length, 0);
  assert.equal(unfinished([game('a', { curve: [[10, 79]] })]).missing.length, 0);
  assert.equal(unfinished([game('a', { curve: undefined })]).missing.length, 0);
});
test('the ones still to win come first, newest first, and the next one is never a won one', () => {
  const { list } = unfinished([game('old', { lead, date: 1 }), game('done', { lead, date: 9, wonOut: 5, wonOutMoves: 7 }), game('new', { lead, date: 5 })]);
  assert.deepEqual(list.map((e) => e.id), ['new', 'old', 'done']);
  assert.equal(openCount(list), 2);
  assert.equal(nextOpen(list, 'new').id, 'old');
  assert.equal(nextOpen(list, 'old').id, 'new');
  assert.equal(nextOpen(list, 'done').id, 'new');
  assert.equal(nextOpen(list.slice(1), 'old'), null);
});
test('the words say how it ended, and the move you played only comes afterwards', () => {
  const e = unfinished([game('a', { lead, how: 'timeout' })]).list[0];
  assert.equal(endedText(e.game), 'lost on time');
  assert.equal(endedText({ result: 'draw' }), 'drew');
  assert.equal(cardText(e), '90% on move 20, but you lost on time');
  assert.ok(!beforeText(e).includes('Qa2'));
  assert.equal(afterText(e), 'In the game you played 20. Qa2 here and lost on time.');
  assert.match(afterText({ ...e, color: 'b' }), /20\.\.\. Qa2/);
  assert.equal(wonText({ moves: 1 }), 'Won in 1 move');
  assert.equal(wonText({ moves: 12 }), 'Won in 12 moves');
});

// A made-up engine: White is winning whenever it is White's turn, until move 5.
const engine = { analyse: async (fen, { multipv = 1 } = {}) => {
  const c = new Chess(fen), white = +fen.split(' ')[5] < 5 ? 600 : -600;
  return { lines: c.moves({ verbose: true }).slice(0, multipv).map((m) => ({ pv: [m.lan], cp: c.turn() === 'w' ? white : -white })) };
} };
const analyzed = (result) => analyzeGameFull({ id: 'x', pgn: `[Result "${result}"]\n\n${pgn} ${result}`, userColor: 'w' }, engine, { cfg: { depth: 1, skipMoves: 2, screen: true, screenNodes: 1, screenDrop: 200, confirmNodes: 1, missedWin: { bestAtLeast: 101, dropAtLeast: 101 }, blunder: { dropAtLeast: 101 }, positional: { dropAtLeast: 101, onlyMoveGap: 10 }, solvedAtLeast: 35 } });
test('an import saves the position with a game you lost, and with none that you won', async () => {
  const { summary } = await analyzed('0-1');
  assert.equal(summary.lead?.win, 90);
  const c = new Chess(summary.lead.fen);
  assert.equal(c.turn(), 'w');
  assert.ok(c.move(summary.lead.san));
  assert.equal(moves[summary.lead.ply].before, summary.lead.fen);
  assert.equal('lead' in (await analyzed('1-0')).summary, false);
});

test('analyzing a game again keeps that its position was won', async () => {
  const mem = {};
  globalThis.localStorage ??= { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => delete mem[k] };
  const store = await import('../js/store.js');
  store.addGame('g1', [], { result: 'loss', lead });
  store.updateGame('g1', { wonOut: 123, wonOutMoves: 9 });
  store.addGame('g1', [], { result: 'loss', lead: { ...lead, win: 95 } });
  assert.deepEqual([store.game('g1').wonOut, store.game('g1').wonOutMoves, store.game('g1').lead.win], [123, 9, 95]);
});

test('Converting sends you to your unfinished wins', () => {
  assert.equal(area('converting').drill.href, '#finish');
  assert.equal(trainingPlan({ key: 'convert', advice: 'x' }).steps.find((s) => s.key === 'drill').action.href, '#finish');
  assert.equal(area('endgame').drill.href, '#endgames');
});
test('Practice says how many are still to win, and shows the next one', () => {
  globalThis.localStorage ??= { getItem: () => null };
  const row = (list) => practiceRows({ unfinished: list }).games.find((c) => c.key === 'finish');
  const e = (won) => ({ won, fen: '8/R7/3B2k1/1p5p/2p1r3/7P/6P1/5K2 w - - 0 39', color: 'w' });
  assert.equal(row([]).href, '#finish');
  assert.equal(row([]).text, 'Games you were winning');
  assert.equal(row([e(false), e(true), e(false)]).text, '2 to win');
  assert.equal(row([e(true)]).text, 'Every one won');
});
