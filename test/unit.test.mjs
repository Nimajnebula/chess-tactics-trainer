// Pure analysis helpers: no engine needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { winPct, classify, buildSolution, materialSwing, themesFor, uciToMove, DEFAULTS, VALUES } from '../js/analyzer.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/* winPct */
for (const [cp, lo, hi] of [[0, 49.9, 50.1], [100, 58, 60], [-100, 40, 42], [300, 74, 76], [-300, 24, 26], [1000, 97, 98.5], [-1000, 1.5, 3]]) {
  test(`winPct(${cp}cp) is between ${lo} and ${hi}`, () => {
    const w = winPct({ cp });
    assert.ok(w >= lo && w <= hi, String(w));
  });
}
test('winPct clamps huge scores', () => assert.equal(winPct({ cp: 99999 }), winPct({ cp: 1500 })));
test('winPct clamps huge negative scores', () => assert.equal(winPct({ cp: -99999 }), winPct({ cp: -1500 })));
test('winPct rises with the score', () => {
  let prev = -1;
  for (let cp = -1500; cp <= 1500; cp += 50) { const w = winPct({ cp }); assert.ok(w > prev); prev = w; }
});
test('winPct mate for the side to move is 100', () => assert.equal(winPct({ mate: 1 }), 100));
test('winPct being mated is 0', () => assert.equal(winPct({ mate: -1 }), 0));
test('winPct ignores cp when mate is given', () => assert.equal(winPct({ mate: 4, cp: -500 }), 100));
test('winPct stays within 0..100', () => {
  for (let cp = -3000; cp <= 3000; cp += 137) { const w = winPct({ cp }); assert.ok(w >= 0 && w <= 100); }
});

/* classify */
const C = (o) => classify({ bestIsQuiet: false, materialSwing: 0, ...o });
test('classify: winning move missed is a missed win', () => assert.equal(C({ bestWin: 90, playedWin: 50 }), 'missed_win'));
test('classify: missed win needs best at least 75%', () => assert.notEqual(C({ bestWin: 74, playedWin: 50 }), 'missed_win'));
test('classify: still winning after the move is not a missed win', () => assert.notEqual(C({ bestWin: 99, playedWin: 75 }), 'missed_win'));
test('classify: a drop of exactly 20 from a win counts', () => assert.equal(C({ bestWin: 80, playedWin: 60 }), 'missed_win'));
test('classify: equal position thrown away is a blunder', () => assert.equal(C({ bestWin: 50, playedWin: 20 }), 'blunder'));
test('classify: a drop of exactly 25 is a blunder', () => assert.equal(C({ bestWin: 55, playedWin: 30 }), 'blunder'));
test('classify: a drop of 24 is not a blunder', () => assert.equal(C({ bestWin: 54, playedWin: 30 }), null));
test('classify: small drops are nothing', () => assert.equal(C({ bestWin: 52, playedWin: 48 }), null));
test('classify: no drop is nothing', () => assert.equal(C({ bestWin: 60, playedWin: 60 }), null));
test('classify: quiet only-move is positional', () =>
  assert.equal(C({ bestWin: 60, secondWin: 45, playedWin: 46, bestIsQuiet: true }), 'positional'));
test('classify: quiet move that changes the result band is positional', () =>
  assert.equal(C({ bestWin: 72, secondWin: 70, playedWin: 58, bestIsQuiet: true }), 'positional'));
test('classify: a forcing best move is never positional', () =>
  assert.equal(C({ bestWin: 60, secondWin: 45, playedWin: 46, bestIsQuiet: false }), null));
test('classify: big material swing is not positional', () =>
  assert.equal(C({ bestWin: 60, secondWin: 45, playedWin: 46, bestIsQuiet: true, materialSwing: 3 }), null));
test('classify: quiet move with many good alternatives in the same band is nothing', () =>
  assert.equal(C({ bestWin: 55, secondWin: 54, playedWin: 42, bestIsQuiet: true }), null));
test('classify: custom thresholds are respected', () =>
  assert.equal(classify({ bestWin: 50, playedWin: 40, bestIsQuiet: false, materialSwing: 0 }, { ...DEFAULTS, blunder: { dropAtLeast: 10 } }), 'blunder'));

/* uciToMove */
test('uciToMove reads a plain move', () => assert.deepEqual(uciToMove('e2e4'), { from: 'e2', to: 'e4', promotion: undefined }));
test('uciToMove reads a promotion', () => assert.deepEqual(uciToMove('a7a8q'), { from: 'a7', to: 'a8', promotion: 'q' }));
test('uciToMove reads an underpromotion', () => assert.equal(uciToMove('h2h1n').promotion, 'n'));

/* VALUES */
test('piece values are standard', () => assert.deepEqual(VALUES, { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }));

/* materialSwing */
test('materialSwing is 0 for quiet moves', () => assert.equal(materialSwing(START, ['e2e4', 'e7e5', 'g1f3'], 'w'), 0));
test('materialSwing counts a won queen', () => {
  const fen = '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1';
  assert.equal(materialSwing(fen, ['d1d5'], 'w'), 9);
});
test('materialSwing stops at an illegal move', () => assert.equal(materialSwing(START, ['e2e5', 'e7e5'], 'w'), 0));
test('materialSwing only looks at the first plies', () => {
  const fen = '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1';
  assert.equal(materialSwing(fen, ['e1e2', 'e8e7', 'd1d5'], 'w', 2), 0);
});

/* buildSolution */
const BACKRANK = 'r5k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1';
test('buildSolution: blunder puzzles ask for one move', () =>
  assert.deepEqual(buildSolution(BACKRANK, { pv: ['e2e8', 'a8e8', 'e1e8'], cp: 900 }, 'blunder'), ['e2e8']));
test('buildSolution: positional puzzles ask for one move', () =>
  assert.deepEqual(buildSolution(BACKRANK, { pv: ['e2e8', 'a8e8', 'e1e8'], cp: 900 }, 'positional'), ['e2e8']));
test('buildSolution: a mate line is followed to the end', () =>
  assert.deepEqual(buildSolution(BACKRANK, { pv: ['e2e8', 'a8e8', 'e1e8'], mate: 2 }, 'missed_win'), ['e2e8', 'a8e8', 'e1e8']));
test('buildSolution: stops when the follow-up is quiet', () =>
  assert.deepEqual(buildSolution(START, { pv: ['e2e4', 'e7e5', 'g1f3'], cp: 30 }, 'missed_win'), ['e2e4']));
test('buildSolution: stops at the end of the line', () =>
  assert.deepEqual(buildSolution(BACKRANK, { pv: ['e2e8'], cp: 900 }, 'missed_win'), ['e2e8']));
test('buildSolution: a mate in one is one move', () => {
  const fen = '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1';
  assert.deepEqual(buildSolution(fen, { pv: ['e1e8'], mate: 1 }, 'missed_win'), ['e1e8']);
});
test('buildSolution: user moves sit at even indexes', () => {
  const sol = buildSolution(BACKRANK, { pv: ['e2e8', 'a8e8', 'e1e8'], mate: 2 }, 'missed_win');
  assert.equal(sol.filter((_, i) => i % 2 === 0).length, 2);
});

/* themesFor */
test('themesFor tags a mate', () => assert.ok(themesFor('6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1', { pv: ['e1e8'], mate: 1 }).includes('mate in 1')));
test('themesFor tags a check', () => assert.ok(themesFor('6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1', { pv: ['e1e8'], mate: 1 }).includes('check')));
test('themesFor tags a capture', () => assert.ok(themesFor('4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', { pv: ['d1d5'], cp: 900 }).includes('capture')));
test('themesFor tags a promotion', () => assert.ok(themesFor('8/P6k/8/8/8/8/8/K7 w - - 0 1', { pv: ['a7a8q'], cp: 900 }).includes('promotion')));
test('themesFor tags a quiet move', () => assert.deepEqual(themesFor(START, { pv: ['e2e4'], cp: 30 }), ['quiet move']));
test('themesFor tags a knight fork', () => {
  const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
  assert.ok(themesFor(fen, { pv: ['b5c7'], cp: 500 }).includes('fork'));
});
test('themesFor does not call a king move a fork', () => {
  const fen = '8/8/8/2r1r3/8/3K4/8/7k w - - 0 1';
  assert.ok(!themesFor(fen, { pv: ['d3d4'], cp: 0 }).includes('fork'));
});
test('themesFor never calls a checkmate a quiet move', () =>
  assert.ok(!themesFor('6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1', { pv: ['e1e8'], mate: 1 }).includes('quiet move')));
