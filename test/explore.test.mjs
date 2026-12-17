// The analysis board after a puzzle: the line of moves you step through and branch from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Line } from '../js/explore.js';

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

import { lineRows, clampLines, MAX_LINES } from '../js/explore.js';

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
