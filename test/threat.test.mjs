// Spot the threat: which mistakes had a threat on the board, and what is said about a try.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
import { nodeEngine } from './node-engine.mjs';
import { threatPass, findThreat, threatLook, threatList, toSpot, nextThreat, knownThreat, isThreatToo, holds, threatWords, wrongText, gameText, foeSide, mySide, overWin } from '../js/threat.js';
import { practiceCells } from '../js/practice-view.js';
import { cfgFor } from '../js/batch.js';

const P = (o) => ({ id: 'g#1', gameId: 'g', category: 'blunder', userColor: 'b', ply: 27, moveNo: 14, mate: null, date: 1, ...o });
// From club games: Black missed Qxh7+; Black missed that the rook on c5 hangs.
const queen = P({ category: 'missed_win', fen: 'r1bqr1k1/pppn1ppp/8/3pB3/3P4/P1PB3Q/2P2PPP/R3K2R b KQ - 4 14', playedSan: 'Nxe5', refutationSan: 'Qxh7+', solution: ['d7f8'], bestSan: 'Nf8', bestWin: 77, playedWin: 57 });
const rook = P({ fen: '5k2/p1pb2bp/5np1/2r5/5B2/8/PP3PPP/2R2RK1 b - - 3 21', playedSan: 'Nd5', refutationSan: 'Rxc5', solution: ['c5c1'], bestSan: 'Rxc1', bestWin: 51, playedWin: 14 });
// The mistake allowed something new: nothing was threatened before it.
const calm = P({ userColor: 'w', fen: 'rn1qk2r/pp1b1pbp/2pppnp1/8/B2PP3/2N2N2/PPP2PPP/R1BQ1RK1 w kq - 4 8', playedSan: 'Bg5', refutationSan: 'h6', solution: ['e4e5'], bestSan: 'e5', bestWin: 76, playedWin: 40 });
const T = { uci: 'h3h7', pv: ['h3h7', 'g8f8', 'h7g7', 'f8e7', 'e5g3', 'd7f6'], mate: null, left: 8, also: [] };
const known = { ...queen, threat: T };

let engine;
before(async () => { engine = await nodeEngine(); });
after(() => engine.terminate());

test('a threat that was there before your move is found by Stockfish', async () => {
  const t = await findThreat(queen, threatLook(engine));
  assert.equal(t.uci, 'h3h7');
  assert.ok(t.left < 30, `left ${t.left}`);
  assert.equal((await findThreat(rook, threatLook(engine))).uci, 'c1c5');
});
test('a mistake that only created the problem is not a threat you missed', async () => assert.equal(await findThreat(calm, threatLook(engine)), null));

// A pretend Stockfish: lines by position, side to move first.
const fake = (quick, lines, after = { cp: 600, pv: ['a2a3'] }) => { const asked = []; const look = async (fen, o) => { asked.push(o); return o.nodes === 40000 ? [quick] : o.multipv > 1 ? lines : [after]; }; look.asked = asked; return look; };
const RC5 = { cp: 700, pv: ['c1c5', 'f8e7', 'c5c7', 'e7d8', 'c7c1', 'd8e8'] };
test('a quiet position gets only the short look', async () => {
  const look = fake({ cp: 0, pv: ['g1h1'] }, []);
  assert.equal(await findThreat(rook, look), null);
  assert.equal(look.asked.length, 1);
});
test('when any move is as good for the opponent, there is no threat to spot', async () => {
  assert.equal((await findThreat(rook, fake(RC5, [RC5, { cp: 0, pv: ['g1h1'] }]))).uci, 'c1c5');
  assert.equal(await findThreat(rook, fake(RC5, [RC5, { cp: 690, pv: ['g1h1', 'a7a6', 'h2h3', 'a6a5'] }])), null);
});
test('a threat your move dealt with is not one you missed', async () => {
  // Kg8 leaves the rook, but the opponent had better: it only counts if taking was still about as strong.
  const other = { ...rook, refutationSan: 'Bh6+' };
  assert.equal((await findThreat(other, fake(RC5, [RC5], { cp: -500, pv: ['d5f4'] }))).uci, 'c1c5');
  assert.equal(await findThreat(other, fake(RC5, [RC5], { cp: 300, pv: ['d5f4'] })), null);
  assert.equal(await findThreat({ ...rook, playedSan: 'Rxc1', refutationSan: 'Rxc1' }, fake(RC5, [RC5])), null, 'the rook is gone');
});
test('in check, with a mate of your own, already lost, basic or master: not a threat puzzle', () => {
  assert.ok(threatPass(rook));
  assert.equal(threatPass({ ...rook, fen: '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1' }), null);
  for (const o of [{ mate: 2 }, { bestWin: 20 }, { category: 'basic' }, { category: 'master' }, { playedSan: '' }]) assert.equal(threatPass({ ...rook, ...o }), null, JSON.stringify(o));
});

test('the list: still to spot first, newest first, and older puzzles to look at', () => {
  const ps = [{ ...known, id: 'a', date: 1 }, { ...known, id: 'b', date: 3, spotted: 5 }, { ...known, id: 'c', date: 2 }, { ...rook, id: 'd' }, { ...rook, id: 'e' }, { ...rook, id: 'f', threat: false }, { ...rook, id: 'g', category: 'basic' }];
  const { list, unchecked } = threatList(ps, new Set(['e']));
  assert.deepEqual(list.map((p) => p.id), ['c', 'a', 'b']);
  assert.deepEqual(unchecked.map((p) => p.id), ['d']);
  assert.equal(toSpot(list), 2);
  assert.equal(nextThreat(list, 'c').id, 'a');
  assert.equal(nextThreat(list, 'a').id, 'c');
  assert.equal(nextThreat([list[0]], 'c'), null);
});
test('a try is right when it hurts as much as the threat', () => {
  assert.equal(knownThreat({ ...known, threat: { ...T, also: [{ uci: 'e1g1', pv: ['e1g1'], mate: null }] } }, 'e1g1').uci, 'e1g1');
  assert.equal(knownThreat(known, 'a1b1'), null);
  assert.ok(isThreatToo(known, 13) && !isThreatToo(known, 14));
});
test('an answer is right when it is about as good as the best move', () => {
  assert.ok(holds(rook, 46) && !holds(rook, 45));
  assert.ok(!holds({ ...queen, bestWin: 77 }, 74), 'a missed win has to stay winning');
});
test('the threat in words, with where the damage comes', () => {
  const w = threatWords(known);
  assert.equal(w.san, 'Qxh7+');
  assert.match(w.text, /^Qxh7\+ wins the pawn on h7\. It goes on Kf8 Qxg7\+ Ke7/);
  assert.deepEqual(w.arrows, [['h3', 'h7']]);
  assert.match(threatWords({ ...rook, threat: { ...T, uci: 'c1c5', pv: RC5.pv } }).text, /takes the undefended rook on c5/);
});
test('a wrong answer says when the threat is still there, and never the right move', () => {
  assert.equal(wrongText(known, 'Nxe5', 'h3h7'), 'That is what you played in the game, and Qxh7+ was still there. Try again.');
  assert.equal(wrongText(known, 'a6', 'h3h7'), "a6 doesn't stop Qxh7+. Try again.");
  assert.equal(wrongText(known, 'g6', 'e5g3'), 'There is something stronger. Try again.');
  for (const san of ['Nxe5', 'a6', 'g6']) assert.doesNotMatch(wrongText(known, san, 'h3h7'), /Nf8|%/);
});
test('the game, the sides and finished games', () => {
  assert.equal(gameText(known), 'In the game you played 14... Nxe5, and Qxh7+ was still there.');
  assert.deepEqual([foeSide(known), mySide(known)], ['White', 'Black']);
  assert.equal(overWin('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1'), 100);
  assert.equal(overWin('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 50);
  assert.equal(overWin(rook.fen), null);
});
test('Practice has a square for it, with the next one on its board', () => {
  const cell = (threats) => practiceCells({ threats }).find((c) => c.key === 'threats');
  assert.equal(cell({}).href, '#threats');
  assert.equal(cell({ left: 3, next: known }).href, '#threats/g%231');
  assert.match(cell({ left: 3, next: known }).text, /3 from your games/);
  assert.match(cell({ left: 0, next: known }).text, /spotted every one/);
});
test('only the lightest imports leave the threats for the page', () => {
  assert.ok([0, 1, 2, 3].every((l) => cfgFor(l).confirmNodes >= 150000) && cfgFor(6).confirmNodes < 150000);
});
