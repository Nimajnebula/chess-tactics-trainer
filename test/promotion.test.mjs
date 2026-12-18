// Promotion choice: a puzzle that needs a rook, bishop or knight is solved only with that piece.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sameMove } from '../js/analyzer.js';
import { sameMove as studySameMove } from '../js/study.js';
import { puzzleStep } from '../js/review.js';

test('the same move with no promotion matches', () => assert.equal(sameMove('e2e4', 'e2e4'), true));
test('a different move does not match', () => assert.equal(sameMove('e2e4', 'd2d4'), false));
test('a knight promotion matches only a knight promotion', () => {
  assert.equal(sameMove('e7e8n', 'e7e8n'), true);
  assert.equal(sameMove('e7e8q', 'e7e8n'), false);
  assert.equal(sameMove('e7e8r', 'e7e8n'), false);
  assert.equal(sameMove('e7e8b', 'e7e8n'), false);
});
test('a promotion written without a piece is a queen', () => {
  assert.equal(sameMove('e7e8', 'e7e8q'), true);
  assert.equal(sameMove('e7e8n', 'e7e8'), false);
});
test('a missing move never matches', () => {
  assert.equal(sameMove('e2e4', undefined), false);
  assert.equal(sameMove(undefined, 'e2e4'), false);
});
test('the Masters page uses the same check', () => assert.equal(studySameMove, sameMove));
test('an analysis puzzle that needs a knight is wrong with a queen', () => {
  assert.equal(puzzleStep(['e7e8n'], 0, 'e7e8q'), 'wrong');
  assert.equal(puzzleStep(['e7e8n'], 0, 'e7e8n'), 'done');
  assert.equal(puzzleStep(['a7a8r', 'h1h2', 'a8a1'], 0, 'a7a8r'), 'right');
});
test('Train and Survival check moves with the promotion piece', () => {
  for (const f of ['../js/app.js', '../js/survival-view.js']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.match(src, /sameMove\(uci, expected\)/, f);
    assert.doesNotMatch(src, /uci\.slice\(0, 4\) === expected\.slice\(0, 4\)/, f);
  }
});
test('the board no longer makes a queen without asking', () => {
  const src = readFileSync(new URL('../js/board.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\? 'q' : ''/);
  assert.match(src, /PROMOS = \['q', 'n', 'r', 'b'\]/);
});
