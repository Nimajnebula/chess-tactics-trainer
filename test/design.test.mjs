import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearOfBlocks } from '../js/winbar.js';
import { graphHtml, dotAt } from '../js/game-graph.js';
import { verdict } from '../js/openings.js';
import { sampleGameHtml, sampleAreasHtml, SAMPLE_GAME } from '../js/sample.js';
import { AREAS } from '../js/skills.js';
import { thenText } from '../js/session.js';
import { Chess } from '../js/vendor/chess.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('css/app.css'), app = read('js/app.js');

/* ---------- The edge of the bar and the words ---------- */
test('the edge goes around a whole paragraph, not between its lines', () => {
  const lines = [[100, 116], [124, 140], [148, 164]], blocks = [[100, 164]];
  const by = clearOfBlocks(130, { lines, blocks });
  assert.ok(130 + by < 100 || 130 + by > 164, by);
});
test('an edge that touches nothing stays where it is', () => assert.equal(clearOfBlocks(50, { lines: [[100, 116]], blocks: [[100, 116]] }), 0));
test('with no way around in reach it goes between two lines, never through one', () => {
  const lines = Array.from({ length: 30 }, (_, i) => [i * 24, i * 24 + 16]);
  const at = 305 + clearOfBlocks(305, { lines, blocks: [[0, 712]] }, 60);
  assert.ok(lines.every(([t, b]) => at <= t - 1 || at >= b + 1), at);
});
test('the words beside the board come before the ones in the next column', () => {
  const at = 105 + clearOfBlocks(105, { lines: [[100, 116]], blocks: [[100, 116]], others: [[60, 99], [117, 170]] }, 14);
  assert.ok(at < 100 || at > 116, at);
});
test('the edge never goes above the top bar', () => assert.ok(60 + clearOfBlocks(60, { lines: [[40, 90]], blocks: [[40, 90]] }, 110, 48) >= 90));

/* ---------- Your side of a graph ---------- */
const lineOf = (h) => h.match(/gg-line" d="M0 ([\d.]+)/)[1];
test('you are on top of a game\'s graph, whichever color you had', () => {
  const values = [20, 30, 10]; // Black is winning
  assert.equal(lineOf(graphHtml({ values, color: 'w' })), '80');
  assert.equal(lineOf(graphHtml({ values, color: 'b' })), '20');
});
test('the part above the middle has your color', () => {
  assert.match(graphHtml({ values: [50, 80], color: 'w' }), /^.*?<path class="gg-w"/);
  assert.match(graphHtml({ values: [50, 20], color: 'b' }), /^.*?<path class="gg-b"/);
});
test('the red dot follows the line of your side', () => {
  const values = [30, 30, 80], h = graphHtml({ values, turn: 1, color: 'b' });
  assert.equal(dotAt([70, 70, 20], 1).y, 80);
  assert.match(h, /top:80%/);
});
test('a graph says whose chances it shows', () => {
  assert.match(graphHtml({ values: [50, 60], color: 'b' }), /aria-label="Your winning chances/);
  assert.match(graphHtml({ values: [50, 60] }), /aria-label="White's winning chances/);
});

/* ---------- The sample report ---------- */
test('the sample report is a real position: White has a mate in two', () => {
  const c = new Chess(SAMPLE_GAME.fen);
  assert.equal(c.move('Qb8+').san, 'Qb8+');
  assert.deepEqual(c.moves(), ['Nxb8']);
  c.move('Nxb8');
  c.move('Rd8');
  assert.ok(c.isCheckmate());
});
test('the sample asks for the mate without telling it, and says it is an example', () => {
  const h = sampleGameHtml();
  assert.match(h, /An example: Paul Morphy/);
  assert.doesNotMatch(h, /Qb8/);
});
test('the sample of You has all eight areas, lowest first, and says the numbers are not yours', () => {
  const h = sampleAreasHtml(), n = [...h.matchAll(/<em>(\d+)<\/em>/g)].map((m) => +m[1]);
  assert.equal(n.length, AREAS.length);
  assert.deepEqual(n, [...n].sort((a, b) => a - b));
  assert.match(h, /Example numbers, not yours/);
});

/* ---------- One opening in one sentence ---------- */
const S = (o) => ({ n: 6, wins: 3, n15: 6, ahead15: 0, behind15: 0, games: [], ...o });
test('an opening is summed up in one sentence', () => {
  assert.match(verdict(S({ n: 2 })), /^Only 2 games so far/);
  assert.equal(verdict(S({ wins: 1, behind15: 5 })), 'The trouble starts in the opening itself.');
  assert.equal(verdict(S({ wins: 4, behind15: 5 })), 'You start out worse, but you win anyway.');
  assert.equal(verdict(S({ wins: 5 })), 'This one works for you. Keep playing it.');
  assert.equal(verdict(S({ wins: 1, ahead15: 5 })), 'You get good positions, then let them go.');
  assert.equal(verdict(S({ wins: 3 })), 'You hold your own here.');
});

/* ---------- Today ---------- */
test('the line on Today says what comes after the moves', () => {
  const steps = [{ kind: 'moves' }, { kind: 'threat' }, { kind: 'endgame' }];
  assert.equal(thenText(steps), 'Then a threat and an endgame.');
  assert.equal(thenText([steps[0], { kind: 'threat', over: true }, steps[2]]), 'Then an endgame.');
  assert.equal(thenText([steps[0]]), '');
});
test('nothing on the finished day names the move of a puzzle that got away', () => {
  const done = app.slice(app.indexOf('function nextButton('), app.indexOf('// The threat and the endgame, under the moves.'));
  assert.match(done, /Retry \$\{alone \? 'the puzzle' : 'a puzzle'\} you missed/);
  assert.deepEqual(done.match(/bestSan/g), ['bestSan'], 'only in doneName');
  assert.match(done, /const doneName = \(set, p\) => \(set\.res\[p\.id\] \? moveLabel\(p, p\.bestSan\)/);
  assert.doesNotMatch(read('js/today.js'), /bestSan/);
});

/* ---------- Looks ---------- */
test('a hint has the site\'s own accent, and the last move steps back while it shows', () => {
  assert.match(css, /\.sq\.hint::before \{ background: var\(--signal\);/);
  assert.match(css, /\.board:has\(\.sq\.hint\) \.sq\.last:not\(\.hint\)::before \{ background: none;/);
});
test('in dark mode the white side is dark too', () => {
  const dims = [...css.matchAll(/--dim: #(\w{6})/g)].map((m) => m[1]);
  assert.equal(dims.length, 5);
  for (const d of [...dims, css.match(/--side-w: light-dark\(#ffffff, #(\w{6})\)/)[1]]) assert.ok([0, 2, 4].every((i) => parseInt(d.slice(i, i + 2), 16) < 0x70), d);
});
test('moves in an opening are set in the site\'s own type', () => assert.doesNotMatch(css.match(/^\.line \{.*$/m)[0], /monospace/));
