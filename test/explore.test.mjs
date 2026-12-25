// The analysis board after a puzzle: the line of moves you step through and branch from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Line, nowText, knownMates, withKnownMate } from '../js/explore.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
// Black to move, move 12.
const BLACK_TO_MOVE = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 3 12';

test('a line starts at its last move', () => {
  const l = new Line(START, ITALIAN);
  assert.equal(l.length, 5);
  assert.equal(l.ply, 5);
  assert.equal(l.last(), 'f1c4');
});

test('a line can start at any ply', () => {
  const l = new Line(START, ITALIAN, 2);
  assert.equal(l.ply, 2);
  assert.equal(l.last(), 'e7e5');
});

test('a ply past either end is clamped', () => {
  assert.equal(new Line(START, ITALIAN, 99).ply, 5);
  assert.equal(new Line(START, ITALIAN, -3).ply, 0);
});

test('an empty line sits on the start position', () => {
  const l = new Line(START);
  assert.equal(l.length, 0);
  assert.equal(l.fen(), START);
  assert.equal(l.last(), null);
});

test('stepping back and forward moves through the positions', () => {
  const l = new Line(START, ITALIAN);
  l.go('prev');
  assert.equal(l.ply, 4);
  assert.equal(l.last(), 'b8c6');
  l.go('first');
  assert.equal(l.ply, 0);
  assert.equal(l.fen(), START);
  l.go('next');
  assert.equal(l.last(), 'e2e4');
  l.go('last');
  assert.equal(l.ply, 5);
});

test('stepping stops at both ends', () => {
  const l = new Line(START, ITALIAN);
  l.go('next');
  assert.equal(l.ply, 5);
  l.go('first');
  l.go('prev');
  assert.equal(l.ply, 0);
});

test('go takes a ply number', () => {
  const l = new Line(START, ITALIAN);
  assert.equal(l.go(3), 3);
  assert.equal(l.last(), 'g1f3');
  assert.equal(l.go(40), 5);
});

test('each position matches its move', () => {
  const l = new Line(START, ['e2e4']);
  assert.match(l.fen(), /^rnbqkbnr\/pppppppp\/8\/8\/4P3\/8\/PPPP1PPP\/RNBQKBNR b/);
});

test('playing the next move of the line just steps forward', () => {
  const l = new Line(START, ITALIAN, 2);
  const mv = l.play('g1f3');
  assert.equal(mv.san, 'Nf3');
  assert.equal(l.ply, 3);
  assert.equal(l.length, 5, 'the rest of the line is kept');
});

test('a different move starts a new line from there', () => {
  const l = new Line(START, ITALIAN, 2);
  const mv = l.play('f1c4');
  assert.equal(mv.san, 'Bc4');
  assert.equal(l.ply, 3);
  assert.equal(l.length, 3, 'the old continuation is dropped');
  assert.deepEqual(l.moves.map((m) => m.san), ['e4', 'e5', 'Bc4']);
});

test('moves keep extending a new line', () => {
  const l = new Line(START, ITALIAN);
  l.play('g8f6');
  l.play('f3g5');
  assert.equal(l.length, 7);
  assert.deepEqual(l.moves.slice(-2).map((m) => m.san), ['Nf6', 'Ng5']);
  l.go('prev');
  assert.equal(l.last(), 'g8f6');
});

test('an illegal move changes nothing', () => {
  const l = new Line(START, ITALIAN, 2);
  assert.equal(l.play('e1e3'), null);
  assert.equal(l.ply, 2);
  assert.equal(l.length, 5);
});

test('a move from the start position replaces the whole line', () => {
  const l = new Line(START, ITALIAN);
  l.go('first');
  l.play('d2d4');
  assert.deepEqual(l.moves.map((m) => m.san), ['d4']);
});

test('promotion moves work', () => {
  const fen = '8/P7/8/8/8/8/8/k6K w - - 0 1';
  const l = new Line(fen);
  assert.equal(l.play('a7a8q').san, 'a8=Q+');
  assert.equal(l.last(), 'a7a8q');
});

test('a bad move in the given moves ends the line there', () => {
  const l = new Line(START, ['e2e4', 'e2e4', 'e7e5']);
  assert.equal(l.length, 1);
});

test('numbered moves start from the position\'s move number', () => {
  const l = new Line(START, ITALIAN);
  assert.deepEqual(l.numbered().map((m) => `${m.num}${m.san}`), ['1.e4', 'e5', '2.Nf3', 'Nc6', '3.Bc4']);
});

test('numbered moves with Black to move start with "12..."', () => {
  const l = new Line(BLACK_TO_MOVE, ['g8f6', 'f1c4', 'f8c5']);
  assert.deepEqual(l.numbered().map((m) => `${m.num}${m.san}`), ['12...Nf6', '13.Bc4', 'Bc5']);
});

test('numbered moves give each move its ply', () => {
  const l = new Line(START, ITALIAN);
  assert.deepEqual(l.numbered().map((m) => m.k), [1, 2, 3, 4, 5]);
});

import { standing, lineRows, clampLines, MAX_LINES } from '../js/explore.js';

test('up to five engine lines', () => {
  assert.equal(MAX_LINES, 5);
  assert.equal(clampLines(3), 3);
  assert.equal(clampLines(9), 5);
  assert.equal(clampLines(0), 1);
  assert.equal(clampLines('4'), 4);
  assert.equal(clampLines('junk'), 1);
});

test('engine lines become rows with a score, the moves and the first move', () => {
  const rows = lineRows(START, [
    { multipv: 1, cp: 35, pv: ['e2e4', 'e7e5', 'g1f3'] },
    { multipv: 2, cp: 20, pv: ['d2d4', 'd7d5'] },
  ]);
  assert.deepEqual(rows, [
    { score: '+0.3', sans: ['e4', 'e5', 'Nf3'], first: 'e2e4' },
    { score: '+0.2', sans: ['d4', 'd5'], first: 'd2d4' },
  ]);
});

test('scores are from White\'s side when Black is to move', () => {
  const [row] = lineRows(BLACK_TO_MOVE, [{ multipv: 1, cp: 150, pv: ['g8f6'] }]);
  assert.equal(row.score, '-1.5');
  assert.deepEqual(row.sans, ['Nf6']);
});

test('a score in words names the side that is better', () => {
  assert.equal(standing({ cp: 30 }, 'w'), 'about equal');
  assert.equal(standing({ cp: 0 }, 'b'), 'about equal');
  assert.equal(standing({ cp: 80 }, 'w'), 'White is a little better');
  assert.equal(standing({ cp: 80 }, 'b'), 'Black is a little better');
  assert.equal(standing({ cp: -250 }, 'w'), 'Black is much better');
  assert.equal(standing({ cp: -600 }, 'b'), 'White is winning');
  assert.equal(standing({ mate: 3 }, 'b'), 'Black mates in 3');
  assert.equal(standing({ mate: -2 }, 'b'), 'White mates in 2');
});

test('a mate line shows as M and a number', () => {
  const [row] = lineRows(START, [{ multipv: 1, mate: 3, pv: ['e2e4'] }]);
  assert.equal(row.score, 'M3');
});

test('rows are cut to the given number of moves', () => {
  const [row] = lineRows(START, [{ multipv: 1, cp: 0, pv: ITALIAN }], 2);
  assert.deepEqual(row.sans, ['e4', 'e5']);
});

test('lines without moves are left out', () => {
  assert.deepEqual(lineRows(START, [{ multipv: 1, cp: 0, pv: [] }, null]), []);
  assert.deepEqual(lineRows(START), []);
});

// The position from a Move of the day where the bar (M6, after Kd7) and the text (mate in 4,
// for Be6) looked like they disagreed.
const MATE4 = '1k6/8/1pKN4/pPpB4/P1P5/8/8/8 w - - 0 61';
const mate = (n) => ({ win: n > 0 ? 100 : 0, lines: [{ mate: n, pv: ['a1a2'] }] });

test('the bar caption names the move played and counts the mate from there', () => {
  assert.equal(nowText(new Line(MATE4, ['c6d7']), mate(-6)), 'After 61. Kd7: White mates in 6 more moves.');
  assert.equal(nowText(new Line(MATE4, ['d5e6']), mate(-3)), 'After 61. Be6: White mates in 3 more moves.');
});

test('the bar caption on the start position counts every move of the mate', () => {
  assert.equal(nowText(new Line(MATE4), mate(4)), 'Start position: White mates in 4 moves.');
});

test('the bar caption follows the cursor and numbers Black\'s moves', () => {
  const l = new Line(MATE4, ['d5e6', 'b8a7', 'c6c7']);
  l.go('prev');
  assert.equal(nowText(l, mate(3)), 'After 61... Ka7: White mates in 3 more moves.');
});

test('the bar caption says which side mates, and one move is singular', () => {
  const l = new Line(BLACK_TO_MOVE, ['g8f6']);
  assert.equal(nowText(l, mate(-1)), 'After 12... Nf6: Black mates in 1 more move.');
  assert.equal(nowText(l, mate(2)), 'After 12... Nf6: White mates in 2 more moves.');
});

test('the bar caption without a mate: the score, a finished game, or still checking', () => {
  const l = new Line(START, ['e2e4']);
  assert.equal(nowText(l, { win: 45, lines: [{ cp: -30, pv: ['e7e5'] }] }), 'After 1. e4: about equal.');
  assert.equal(nowText(l, { win: 0, lines: [], over: 'mate' }), 'After 1. e4: checkmate.');
  assert.equal(nowText(l, { win: 50, lines: [], over: 'draw' }), 'After 1. e4: draw.');
  assert.equal(nowText(l, null), 'After 1. e4: checking…');
});

const BE6 = ['d5e6', 'b8a8', 'c6c7', 'a8a7', 'd6c8', 'a7a8', 'e6d5'];

test('a puzzle\'s mate is known at every step of its line', () => {
  const l = new Line(MATE4, BE6);
  const known = knownMates(MATE4, BE6, 4);
  assert.deepEqual(l.fens.slice(0, 7).map((f) => known.get(f).mate), [4, -3, 3, -2, 2, -1, 1]);
  assert.deepEqual(known.get(l.fens[5]).pv, ['a7a8', 'e6d5']);
  assert.equal(known.has(l.fens[7]), false);
});

test('nothing is known without the whole mate', () => {
  assert.equal(knownMates(MATE4, BE6.slice(0, 5), 4).size, 0);
  assert.equal(knownMates(MATE4, BE6.slice(0, 5), 3).size, 0);
  assert.equal(knownMates(MATE4, BE6, null).size, 0);
  assert.equal(knownMates(MATE4).size, 0);
});

test('the puzzle\'s mate replaces a slower one from the quick search', () => {
  const known = { mate: 4, pv: BE6 };
  const slow = { mate: 5, pv: ['d5e4'] };
  assert.deepEqual(withKnownMate([slow], known), [known]);
  assert.deepEqual(withKnownMate([slow, { mate: 5, pv: ['d5e6'] }], known), [known, slow]);
  assert.deepEqual(withKnownMate([{ cp: 900, pv: ['c6d7'] }], known), [known]);
  assert.deepEqual(withKnownMate([{ mate: -5, pv: ['b8a8'] }], { mate: -3, pv: ['b8a8'] }), [{ mate: -3, pv: ['b8a8'] }]);
});

test('a mate as fast or faster from the search is kept', () => {
  const lines = [{ mate: 4, pv: ['d5f7'] }];
  assert.equal(withKnownMate(lines, { mate: 4, pv: BE6 }), lines);
  assert.equal(withKnownMate(lines, undefined), lines);
});
