// The page behind the board as an evaluation bar: what it shows, and when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { between, swingWin, clampWin, winFor, puzzleWin, sayFor, setWin, waitWin, showWinBar, edgeText, clearOf, clearOfBoth } from '../js/winbar.js';
import { importSources } from '../js/accounts.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('css/app.css').slice(read('css/app.css').lastIndexOf('Winning Side (Ben'));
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

test('the big line says whose move it is', () => {
  assert.equal(sayFor(P), 'White to move');
  assert.equal(sayFor({ ...P, userColor: 'b' }), 'Black to move');
  assert.equal(sayFor({ category: 'master' }), 'White to move');
});

test('the big line follows your tries', () => {
  assert.equal(sayFor(P, { cls: 'no' }), 'Not that one');
  assert.equal(sayFor(P, { cls: 'no', tried: 'Ba6' }), 'Ba6 isn\'t it');
  assert.equal(sayFor(P, { cls: 'ok', step: 1, moves: 2 }), 'That\'s it. One more');
  assert.equal(sayFor(P, { cls: 'ok', step: 1, moves: 3 }), 'That\'s it. Keep going');
  assert.equal(sayFor(P, { cls: 'ok', step: 3, moves: 3 }), 'That\'s it. One more');
});

test('a solved puzzle names its move and what kind it was', () => {
  const p = { ...P, bestSan: 'Ne4' };
  assert.equal(sayFor(p, { done: true, cls: 'ok' }), 'Ne4 wins');
  assert.equal(sayFor({ ...p, category: 'positional' }, { done: true, cls: 'ok' }), 'Ne4, the quiet one');
  assert.equal(sayFor({ ...p, category: 'blunder' }, { done: true, cls: 'ok' }), 'Ne4 it is');
  assert.equal(sayFor({ ...p, bestSan: 'Qh7#' }, { done: true, cls: 'ok', mate: true }), 'Qh7 is checkmate');
  assert.equal(sayFor(P, { done: true, cls: 'ok' }), 'You found it');
  assert.equal(sayFor(P, { done: true, cls: 'ok', mate: true }), 'Checkmate');
});

test('before you play the headline is the job: beat the move you played', () => {
  assert.equal(sayFor(P, { beat: 'Kf1' }), 'Beat Kf1');
  assert.equal(sayFor(P, { beat: 'Kf1', cls: 'no', tried: 'Kg1' }), "Kg1 isn't it");
  assert.match(sayFor(P), / to move$/);
});

test('another good move is the one that is named', () => {
  assert.equal(sayFor({ ...P, bestSan: 'Ne4' }, { done: true, cls: 'ok', alt: 'Rd8' }), 'Rd8 wins');
});

test('a move you were shown is told plainly', () => {
  assert.equal(sayFor({ ...P, bestSan: 'Ne4' }, { done: true, cls: 'no' }), 'It was Ne4');
  assert.equal(sayFor({ ...P, bestSan: 'Qh7#' }, { done: true, cls: 'no', mate: true }), 'It was Qh7#');
  assert.equal(sayFor(P, { done: true, cls: 'no', mate: true }), 'Here is the solution');
});



test('the bar sits behind the page, is hidden from screen readers and respects reduced motion', () => {
  assert.match(read('index.html'), /<div class="winbar" aria-hidden="true"><i><\/i><\/div>/);
  assert.match(css, /\[data-winbar\] \.winbar \{[^}]*position: absolute; inset: 0; z-index: -1;/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.winbar i, \.win-now \{ transition: none !important; \}/);
});

test('your color rises from the bottom of the page as high as your chance', () => {
  assert.match(css, /--edge: max\(calc\(\(100 - var\(--mine\)\) \* 1vh\), 96px\);/);
  assert.match(css, /\.winbar i \{[^}]*translateY\(var\(--edge\)\)/);
  assert.match(css, /\[data-side=w\] \.winbar i \{ background: var\(--side-w\); \}/);
  assert.match(css, /\[data-side=b\] \.winbar i \{ background: var\(--side-b\); \}/);
});

// The parts of the page the bar writes to.
function page(run) {
  const vars = {}, dataset = {};
  const label = { hidden: true, parts: { b: {}, span: {}, small: {} }, querySelector: (k) => label.parts[k], getBoundingClientRect: () => ({}) };
  const text = () => ['b', 'span', 'small'].map((k) => label.parts[k].textContent);
  globalThis.document = { documentElement: { dataset, style: { setProperty: (k, v) => { vars[k] = v; } } }, querySelector: () => label };
  try { run({ vars, dataset, label, text }); } finally { showWinBar(null); delete globalThis.document; }
}

test('the page takes your color and your chance, and the edge says whose it is', () => page(({ vars, dataset, text }) => {
  showWinBar('train');
  setWin('train', 34, { color: 'b' });
  assert.deepEqual([vars['--mine'], dataset.side, dataset.winbar], [34, 'b', 'train']);
  assert.deepEqual(text(), ['34%', 'chance for Black', '']);
  setWin('train', 34, { color: 'b', score: '+1.8' });
  assert.deepEqual(text(), ['34%', 'chance for Black', '+1.8']);
  setWin('train', 81, { color: 'w' });
  assert.deepEqual([vars['--mine'], dataset.side, ...text()], [81, 'w', '81%', 'chance for White', '']);
}));

test('while Stockfish looks at a new position the edge stays put, and the score is on its way', () => page(({ vars, text }) => {
  showWinBar('train');
  setWin('train', 34, { color: 'b', score: '+1.8' });
  waitWin('train');
  assert.equal(vars['--mine'], 34);
  assert.deepEqual(text(), ['34%', 'chance for Black', '…']);
}));

test('a page keeps its bar while another one is open', () => page(({ vars, dataset }) => {
  showWinBar('train');
  setWin('train', 70, { color: 'w' });
  setWin('analysis', 20, { color: 'b' });
  assert.equal(vars['--mine'], 70);
  showWinBar('analysis');
  assert.deepEqual([vars['--mine'], dataset.side], [20, 'b']);
  showWinBar('train');
  assert.deepEqual([vars['--mine'], dataset.side], [70, 'w']);
}));

test('an unknown chance is the middle, without words', () => page(({ vars, label }) => {
  showWinBar('train');
  setWin('train', null, { color: 'b' });
  assert.equal(vars['--mine'], 50);
  assert.equal(label.hidden, true);
}));

test('while a puzzle is being solved the bar rests in the middle and gives nothing away', () => page(({ vars, dataset, label, text }) => {
  showWinBar('train');
  setWin('train', 98, { color: 'b', hidden: true });
  assert.deepEqual([vars['--mine'], dataset.winbar], [50, 'train']);
  assert.deepEqual([label.hidden, ...text()], [true, '', '', '']);
  setWin('train', 98, { color: 'b' });
  assert.deepEqual([vars['--mine'], label.hidden, text()[0]], [98, false, '98%']);
}));

test('on Today it rests there without words', () => page(({ vars, label }) => {
  showWinBar('home');
  setWin('home', 98, { color: 'w', hidden: true });
  assert.deepEqual([vars['--mine'], label.hidden], [50, true]);
}));

test('the number runs from the old chance to the new one', () => {
  assert.equal(between(98, 15, 0), 98);
  assert.equal(between(98, 15, 1), 15);
  const half = between(98, 15, 0.5);
  assert.ok(half < 98 && half > 15);
  assert.equal(between(23, 88, 2), 88);
});

test('a move swings the bar from what it was worth to what is left', () => page(({ vars, text }) => {
  const frames = [];
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  try {
    showWinBar('train');
    swingWin('train', 98, 15, { color: 'w' });
    assert.equal(vars['--mine'], 15);
    assert.ok(parseInt(text()[0], 10) > 90, text()[0]); // the number starts where it was
    setWin('train', 15, { color: 'w', hidden: true }); // the piece goes back
    assert.equal(text()[0], '');
  } finally { delete globalThis.requestAnimationFrame; }
}));

test('without a chance to start from, or with reduced motion, it goes there at once', () => page(({ vars, text }) => {
  showWinBar('train');
  swingWin('train', null, 15, { color: 'w' });
  assert.deepEqual([vars['--mine'], text()[0]], [15, '15%']);
  swingWin('train', 98, 40, { color: 'w' }); // no animation frames here
  assert.deepEqual([vars['--mine'], text()[0]], [40, '40%']);
}));

test('pages without a board of their own have no bar', () => page(({ dataset }) => {
  showWinBar('train');
  setWin('train', 80, { color: 'b' });
  showWinBar(null);
  assert.equal(dataset.winbar, undefined);
}));

test('no words follow the bar: only the bar itself is placed by the edge', () => {
  const css = read('css/app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const users = [...css.matchAll(/([^{}]+)\{[^{}]*var\(--edge\)/g)].map((m) => m[1].trim());
  assert.deepEqual(users, ['.winbar i']);
  assert.doesNotMatch(css, /data-high/);
});

test('the words on the edge', () => {
  assert.deepEqual(edgeText(66, 'w'), ['66%', 'chance for White', '']);
  assert.deepEqual(edgeText(66, 'b', 'M3'), ['66%', 'chance for Black', 'M3']);
  assert.deepEqual(edgeText(100, 'w', '1-0'), ['100%', 'Checkmate', '']);
  assert.deepEqual(edgeText(0, 'w', '0-1'), ['0%', 'Checkmate', '']);
  assert.deepEqual(edgeText(50, 'w', '½-½'), ['50%', 'Draw', '']);
  assert.deepEqual(edgeText(null, 'w'), ['', '', '']);
  assert.deepEqual(edgeText(null, 'w', '…'), ['', 'Calculating…', '']);
});

test('the chance is there as text on every page where a move is played', () => {
  for (const p of ['train', 'analysis', 'survival', 'threats', 'endgames', 'finish', 'lines', 'masters', 'game']) assert.match(read('index.html'), new RegExp(`<p class="win-now" data-win="${p}" hidden><b></b> <span></span> <small></small></p>`));
});

test('Today has the bar of its next move', () => {
  const app = read('js/app.js');
  assert.match(app, /setWin\('home', /);
  assert.doesNotMatch(app, /HOME_PIECES|ht-kinds/);
});

test('an import takes games from the accounts you linked, and the switch narrows it to one', () => {
  const both = { chesscom: { user: 'Ann' }, lichess: { user: 'ann_li' } };
  assert.deepEqual(importSources(both, 'all'), [{ site: 'chesscom', user: 'Ann' }, { site: 'lichess', user: 'ann_li' }]);
  assert.deepEqual(importSources(both, 'lichess'), [{ site: 'lichess', user: 'ann_li' }]);
  assert.deepEqual(importSources({ chesscom: { user: 'Ann' } }), [{ site: 'chesscom', user: 'Ann' }]);
  assert.deepEqual(importSources({ chesscom: { user: '' } }), []);
  assert.deepEqual(importSources(undefined), []);
});

test('the edge of the bar moves to the nearest gap between lines, never through one', () => {
  const lines = [[100, 120], [126, 146], [152, 172]];
  assert.equal(clearOf(123, lines), 0); // already between two lines
  assert.equal(clearOf(130, lines), -5); // up, above the second line
  assert.equal(clearOf(142, lines), 5); // down, below it
  assert.equal(clearOf(90, lines), 0);
  assert.equal(clearOf(110, [[100, 118], [112, 140]], 40), -11); // lines that touch count as one
  assert.equal(clearOf(300, [[200, 400]]), 0); // nothing close by: it stays
  assert.equal(clearOf(50, []), 0);
});
test('between two columns the edge clears both when it can, and the words before the rest', () => {
  assert.equal(clearOfBoth(100, [], []), 0);
  assert.equal(clearOfBoth(130, [[126, 146]], []), -5); // like clearOf
  assert.equal(clearOfBoth(130, [[126, 146]], [[115, 128]]), -16); // the gap above is taken on the other side, so further up
  assert.equal(clearOfBoth(130, [[126, 146]], [[90, 200]]), -5); // no way round the other column: the words count
  assert.equal(clearOfBoth(300, [[200, 400]], []), 0); // nothing close by: it stays
});
