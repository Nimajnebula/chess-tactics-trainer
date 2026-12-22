// The page behind the board as an evaluation bar: what it shows, and when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clampWin, winFor, startWin, foundWin, sayFor } from '../js/winbar.js';
import { curveArea } from '../js/review.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('css/app.css').slice(read('css/app.css').lastIndexOf('Winning side (Ben'));
const P = { category: 'missed_win', userColor: 'w', bestWin: 92, playedWin: 31 };

test('a chance is a whole number from 0 to 100, or unknown', () => {
  assert.deepEqual([-5, 0, 41.6, 100, 140].map(clampWin), [0, 0, 42, 100, 100]);
  for (const v of [null, undefined, '', NaN, 'x']) assert.equal(clampWin(v), null);
});

test('your side is always the white one, also when you play Black', () => {
  assert.equal(winFor('w', 70), 70);
  assert.equal(winFor('b', 70), 30);
  assert.equal(winFor('b', 0), 100);
  assert.equal(winFor('b', null), null);
});

test('before you play, the bar shows what your move in the game left you, never the best move', () => {
  assert.equal(startWin(P), 31);
  assert.notEqual(startWin(P), P.bestWin);
  assert.equal(startWin({ ...P, playedWin: undefined }), null);
});

test('a master game or a basic puzzle starts unmarked: its number would be the answer', () => {
  assert.equal(startWin({ category: 'master', playedWin: 95 }), null);
  assert.equal(startWin({ category: 'basic', playedWin: 95 }), null);
  assert.equal(startWin(null), null);
});

test('once found, the bar goes to the best move, and to 100 for a mate', () => {
  assert.equal(foundWin(P), 92);
  assert.equal(foundWin({ ...P, mate: 3 }), 100);
  assert.equal(foundWin(P, { mate: true }), 100);
  assert.equal(foundWin({ category: 'master' }), null);
});

test('the big line says what to do for each kind of puzzle', () => {
  assert.equal(sayFor(P), 'Find the win you missed');
  assert.equal(sayFor({ ...P, community: true }), 'Find the win they missed');
  assert.equal(sayFor({ category: 'blunder' }), 'Find a better move');
  assert.equal(sayFor({ category: 'master' }), 'Find the master\'s move');
  assert.equal(sayFor({ category: 'something new' }), 'Find the best move');
});

test('the big line follows your tries', () => {
  assert.equal(sayFor(P, { cls: 'no' }), 'Not that one');
  assert.equal(sayFor(P, { cls: 'ok', step: 1, moves: 2 }), 'That\'s it. One more');
  assert.equal(sayFor(P, { cls: 'ok', step: 1, moves: 3 }), 'That\'s it. Keep going');
  assert.equal(sayFor(P, { cls: 'ok', step: 3, moves: 3 }), 'That\'s it. One more');
  assert.equal(sayFor(P, { done: true, cls: 'ok' }), 'You found it');
  assert.equal(sayFor(P, { done: true, cls: 'ok', clean: false }), 'That\'s the move');
  assert.equal(sayFor(P, { done: true, cls: 'ok', mate: true }), 'Checkmate');
  assert.equal(sayFor(P, { done: true, cls: 'no', mate: true }), 'Here is the solution');
});

test('a game as a curve: from your side, and only with positions to draw', () => {
  const fens = ['a w', 'a b', 'a w'];
  const evals = [{ win: 50 }, { win: 20 }, { win: 90 }]; // White: 50, 80, 90
  assert.equal(curveArea(evals, fens, 'w'), 'M0 100 L0 50 L0 50 L50 20 L100 10 L100 100 Z');
  assert.equal(curveArea(evals, fens, 'b'), 'M0 100 L0 50 L0 50 L50 80 L100 90 L100 100 Z');
  assert.equal(curveArea([], fens), '');
  assert.equal(curveArea([{ win: 50 }], fens), '');
});

test('the bar sits behind the page, is hidden from screen readers and respects reduced motion', () => {
  assert.match(read('index.html'), /<div class="winbar" aria-hidden="true"><i><\/i><\/div>/);
  assert.match(css, /\[data-winbar\] \.winbar \{[^}]*position: fixed; inset: 0; z-index: -1;/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.winbar i \{ transition: none; \}/);
  assert.match(css, /max-width: 860px\) \{ \.winbar i \{[^}]*scaleY/);
});

test('the chance is also there as text on both pages', () => {
  for (const p of ['train', 'analysis']) assert.match(read('index.html'), new RegExp(`<p class="win-now" data-win="${p}" hidden><b></b><span></span></p>`));
});
