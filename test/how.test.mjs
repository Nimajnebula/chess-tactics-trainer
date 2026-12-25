import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { howHtml } from '../js/how.js';
import { DEFAULTS, MASTER_DEFAULTS } from '../js/analyzer.js';
import { INTERVALS } from '../js/store.js';
import { MAX_GAMES } from '../js/importers.js';

const html = howHtml();
const text = html.replace(/<[^>]+>/g, '');

test('the page states the missed-win thresholds from the analyzer', () => {
  assert.match(text, new RegExp(`at least ${DEFAULTS.missedWin.bestAtLeast}% winning chances, your move cost at least ${DEFAULTS.missedWin.dropAtLeast} points`));
});

test('the page states the blunder threshold', () => {
  assert.match(text, new RegExp(`cost at least ${DEFAULTS.blunder.dropAtLeast} points of winning chances`));
});

test('the page states the positional thresholds', () => {
  assert.match(text, new RegExp(`cost at least ${DEFAULTS.positional.dropAtLeast} points`));
  assert.match(text, new RegExp(`at least ${DEFAULTS.positional.onlyMoveGap} points worse`));
});

test('the page states where checking starts and the screen', () => {
  assert.match(text, new RegExp(`from move ${DEFAULTS.skipMoves} on`));
  assert.match(text, new RegExp(`fell by ${DEFAULTS.screenDrop} points or more`));
});

test('the numbers follow the settings when they change', () => {
  const cfg = { ...DEFAULTS, skipMoves: 9, missedWin: { bestAtLeast: 81, dropAtLeast: 17 }, blunder: { dropAtLeast: 33 } };
  const t = howHtml(cfg).replace(/<[^>]+>/g, '');
  assert.match(t, /from move 9 on/);
  assert.match(t, /at least 81% winning chances, your move cost at least 17 points/);
  assert.match(t, /at least 33 points of winning chances/);
});

test('the order section says there are no due dates', () => {
  assert.match(text, /There are no due dates/);
  assert.match(text, /new puzzles and ones you missed first/);
  assert.doesNotMatch(text, /due for review|comes back in/i);
});

test('master-game rules come from MASTER_DEFAULTS', () => {
  assert.match(text, new RegExp(`at least ${MASTER_DEFAULTS.atLeast}% winning chances`));
  assert.match(text, new RegExp(`at least ${MASTER_DEFAULTS.onlyMoveGap} points worse, or it starts a mate`));
  assert.match(text, new RegExp(`depth ${MASTER_DEFAULTS.depth}, from move ${MASTER_DEFAULTS.skipMoves}`));
});

test('the import limit is stated', () => assert.match(text, new RegExp(`up to ${MAX_GAMES}`)));

test('the three kinds appear in priority order', () => {
  const a = text.indexOf('1. Missed win'), b = text.indexOf('2. Blunder'), c = text.indexOf('3. Critical positional move');
  assert.ok(a > 0 && a < b && b < c);
});

test('it links to the weaknesses page and has no missing values', () => {
  assert.match(html, /href="#weaknesses"/);
  assert.doesNotMatch(html, /undefined|NaN|\[object/);
});

test('the page is in Settings', () => {
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(readFileSync(new URL('../js/settings-view.js', import.meta.url), 'utf8'), /<a href="#how"><b>How it works<\/b>/);
  assert.match(index, /id="view-how"/);
  assert.match(index, /<a class="back" href="#settings">Settings<\/a>\s*<h1>How puzzles/);
  assert.match(index, /id="how-body"/);
});
