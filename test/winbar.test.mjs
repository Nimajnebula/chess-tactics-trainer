// The page behind the board as an evaluation bar: what it shows, and when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clampWin, winFor, puzzleWin, sayFor, setWin, waitWin, showWinBar, edgeScore, edgeWords } from '../js/winbar.js';
import { winPct } from '../js/analyzer.js';
import { curveArea } from '../js/review.js';
import { importSources } from '../js/accounts.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('css/app.css').slice(read('css/app.css').lastIndexOf('Winning side (Ben'));
const P = { category: 'missed_win', userColor: 'w', bestWin: 92, playedWin: 31 };

test('a chance is a whole number from 0 to 100, or unknown', () => {
  assert.deepEqual([-5, 0, 41.6, 100, 140].map(clampWin), [0, 0, 42, 100, 100]);
  for (const v of [null, undefined, '', NaN, 'x']) assert.equal(clampWin(v), null);
});

test('a chance turns into the other side\'s, both ways', () => {
  assert.equal(winFor('w', 70), 70);
  assert.equal(winFor('b', 70), 30);
  assert.equal(winFor('b', 0), 100);
  assert.equal(winFor('b', null), null);
});

test('the bar matches the position on the board: the chance its best move gives', () => {
  assert.equal(puzzleWin(P), 92);
  assert.notEqual(puzzleWin(P), P.playedWin);
  assert.equal(puzzleWin({ category: 'blunder', bestWin: 48, playedWin: 9 }), 48);
});

test('a master game and a basic puzzle have a number too', () => {
  assert.equal(puzzleWin({ category: 'master', bestWin: 81 }), 81);
  assert.equal(puzzleWin({ category: 'basic', bestWin: 100, mate: 2 }), 100);
});

test('a forced mate is 100, and a puzzle without a number is unknown', () => {
  assert.equal(puzzleWin({ ...P, mate: 3 }), 100);
  assert.equal(puzzleWin(P, { mate: true }), 100);
  assert.equal(puzzleWin({ category: 'master' }), null);
  assert.equal(puzzleWin(null), null);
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
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.winbar i, #edge \{ transition: none; \}/);
  assert.match(css, /\.winbar i \{[^}]*scaleX/);
  assert.doesNotMatch(css, /scaleY/); // the same scale on a phone
});

test('the white side of the bar is White\'s chance, like Stockfish, whichever color you play', () => {
  const vars = {}, dataset = {};
  const edge = { parts: { b: {}, span: {} }, querySelector: (k) => edge.parts[k], parentElement: { classList: { toggle() {} } } };
  const text = { hidden: true, parts: { b: {}, span: {} }, querySelector: (k) => text.parts[k] };
  globalThis.document = { documentElement: { dataset, style: { setProperty: (k, v) => { vars[k] = v; } } }, querySelector: () => text, getElementById: () => edge };
  try {
    showWinBar('train');
    setWin('train', 34, { color: 'b' }); // Black to play at +1.8
    assert.equal(vars['--win-share'], 66);
    assert.equal(text.parts.b.textContent, '34%');
    assert.deepEqual([edge.className, edge.parts.span.textContent, edge.parts.b.textContent], ['white', 'White is better', '+1.8']);
    waitWin('train'); // a new position: the old score goes, the bar stays
    assert.deepEqual([vars['--win-share'], edge.parts.span.textContent, edge.parts.b.textContent], [66, 'Calculating…', '']);
    setWin('train', 34, { color: 'b', score: '+1.7' });
    assert.equal(edge.parts.b.textContent, '+1.7');
    setWin('train', 34, { color: 'w' });
    assert.equal(edge.className, 'black');
    assert.equal(vars['--win-share'], 34);
    setWin('train', 100, { color: 'b' });
    assert.equal(vars['--win-share'], 0);
    setWin('train', null, { color: 'b' });
    assert.equal(vars['--win-share'], 50);
    showWinBar(null);
    assert.equal(dataset.winbar, undefined);
  } finally { delete globalThis.document; }
});

test('the score on the edge is worked out from the chance until Stockfish gives its own', () => {
  for (const cp of [-600, -180, -60, 0, 60, 180, 600]) {
    const v = +edgeScore(winPct({ cp }));
    assert.ok(Math.abs(v - cp / 100) <= 0.2, `${cp}: ${v}`);
  }
  assert.equal(edgeScore(50), '0.0');
  assert.equal(edgeScore(66, 'M3'), 'M3');
  for (const w of [0, 2, 99, 100, null]) assert.equal(edgeScore(w), '');
});

test('the words next to the score say who is better', () => {
  assert.equal(edgeWords(50), 'Even');
  assert.equal(edgeWords(66), 'White is better');
  assert.equal(edgeWords(30), 'Black is better');
  assert.equal(edgeWords(90), 'White is winning');
  assert.equal(edgeWords(0), 'Black is winning');
  assert.equal(edgeWords(100, '1-0'), 'Checkmate');
  assert.equal(edgeWords(50, '½-½'), 'Draw');
  assert.equal(edgeWords(null), 'Calculating…');
});

test('the chance is also there as text on both pages', () => {
  for (const p of ['train', 'analysis']) assert.match(read('index.html'), new RegExp(`<p class="win-now(?: sr)?" data-win="${p}" hidden><b></b><span></span></p>`));
});

test('Today has the bar of its next puzzle, and six squares with a piece each', () => {
  const app = read('js/app.js');
  assert.match(app, /data-win="home"/);
  assert.match(app, /setWin\('home', next \? puzzleWin\(next\) : 50, \{ color: next\?\.userColor \}\)/);
  const pieces = app.match(/HOME_PIECES = \{([^}]*)\}/)[1].match(/'[KQRBNP]'/g);
  assert.equal(new Set(pieces).size, 6);
});

test('an import takes games from the accounts you linked, and the switch narrows it to one', () => {
  const both = { chesscom: { user: 'Ann' }, lichess: { user: 'ann_li' } };
  assert.deepEqual(importSources(both, 'all'), [{ site: 'chesscom', user: 'Ann' }, { site: 'lichess', user: 'ann_li' }]);
  assert.deepEqual(importSources(both, 'lichess'), [{ site: 'lichess', user: 'ann_li' }]);
  assert.deepEqual(importSources({ chesscom: { user: 'Ann' } }), [{ site: 'chesscom', user: 'Ann' }]);
  assert.deepEqual(importSources({ chesscom: { user: '' } }), []);
  assert.deepEqual(importSources(undefined), []);
});
