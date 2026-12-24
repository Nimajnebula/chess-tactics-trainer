// What a new visitor plays on Train before there are puzzles from their own games (js/starter.js),
// and the pages that show it while they are empty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { OPENER, START_AT, opener, starterTarget, needsStarter, starterQueue } from '../js/starter.js';
import { levelPuzzle, withDetails, BAND } from '../js/level.js';
import { basicPuzzles } from '../js/basics.js';
import { emptyHtml, EMPTY } from '../js/empty.js';

const rows = JSON.parse(readFileSync(new URL('../data/level-puzzles.json', import.meta.url), 'utf8')).puzzles;
const list = (progress = {}) => rows.map((r) => levelPuzzle(r, progress));
const own = (o = {}) => ({ id: 'chesscom:a#1', category: 'blunder', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestWin: 100, playedWin: 40, mate: 1, ...o });

/* ---------- The built-in puzzle ---------- */
test('the built-in puzzle is one of the downloaded ones, unchanged', () => {
  assert.deepEqual(rows.find((r) => r[0] === OPENER[0]), OPENER);
});
test('it is easy, and its answer can be played', () => {
  assert.ok(OPENER[4] < START_AT);
  const c = new Chess(OPENER[1]);
  for (const u of OPENER[3].split(' ')) assert.ok(c.move({ from: u.slice(0, 2), to: u.slice(2, 4) }));
});
test('it is a fork that wins the queen', () => {
  const p = withDetails(opener());
  assert.equal(p.bestSan, 'Nxd5+');
  assert.ok(p.themes.includes('fork'));
});
test('it knows how you did on it', () => {
  assert.equal(opener({ [`lichess:${OPENER[0]}`]: { attempts: 2, solved: 1 } }).attempts, 2);
});

/* ---------- How hard ---------- */
test('easy ones until there is a rating, then near it', () => {
  assert.equal(starterTarget(null), START_AT);
  assert.equal(starterTarget({ r: 1800, rd: 80, vol: 0.06, n: 9 }), 1700);
});

/* ---------- When ---------- */
test('an empty collection needs it', () => assert.equal(needsStarter([]), true));
test('one puzzle from your games is enough', () => {
  assert.equal(needsStarter([own()]), false);
  assert.equal(needsStarter([own({ solved: 1, attempts: 1 })]), false, 'solved ones too: Train says all are solved');
});
test('a puzzle that is never shown does not count', () => {
  assert.equal(needsStarter([own({ bestWin: 20, playedWin: 5, mate: null })]), true);
});
test('the basic ones go first, and it follows once they are solved', () => {
  const five = basicPuzzles();
  assert.equal(needsStarter(five), false);
  assert.equal(needsStarter(five.map((p) => ({ ...p, solved: 1 }))), true);
  assert.equal(needsStarter(five.map((p, i) => ({ ...p, solved: i ? 1 : 0 }))), false);
});
test('a solved move of the day is not a puzzle from your games', () => {
  assert.equal(needsStarter([own({ daily: true, solved: 1 })]), true);
  assert.equal(needsStarter([own({ daily: true })]), false, 'until it is solved it can be played');
});

/* ---------- Which ---------- */
test('before the download there is only the built-in one', () => {
  assert.deepEqual(starterQueue([]).map((p) => p.key), [OPENER[0]]);
  assert.deepEqual(starterQueue([], { progress: { [`lichess:${OPENER[0]}`]: { attempts: 1 } } }), []);
});
test('after it, the built-in one is first and comes once', () => {
  const q = starterQueue(list(), { seed: 7 });
  assert.equal(q[0].key, OPENER[0]);
  assert.equal(q.filter((p) => p.key === OPENER[0]).length, 1);
  assert.equal(q.length, rows.length);
  for (const p of q.slice(1, 8)) assert.ok(Math.abs(p.rating - START_AT) < BAND, String(p.rating));
});
test('with a rating it goes straight to puzzles near it', () => {
  const q = starterQueue(list(), { rating: { r: 1900, rd: 60, vol: 0.06, n: 20 }, seed: 7 });
  assert.ok(Math.abs(q[0].rating - 1800) < BAND);
});
test('solved ones are left out', () => {
  const id = `lichess:${rows[5][0]}`, progress = { [id]: { attempts: 1, solved: 1 } };
  assert.ok(!starterQueue(list(progress), { progress }).some((p) => p.id === id));
});

/* ---------- Empty pages ---------- */
test('Your puzzles shows the board that is waiting on Train', () => {
  const html = emptyHtml('library', { waiting: opener() });
  assert.match(html, /class="ep-board" href="#train"/);
  assert.match(html, /Add my games/);
  assert.equal((html.match(/btn primary/g) || []).length, 1);
  assert.doesNotMatch(html, /Nxd5|fork|1012/, 'nothing about the answer or how hard it is');
});
for (const page of Object.keys(EMPTY).filter((k) => k !== 'library')) test(`the empty ${page} page has something to play now`, () => {
  assert.match(emptyHtml(page), /<a class="txt" href="#(train|lines|endgames)">/);
});
test('Practice shows it too, and still asks for your games first', async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  const { practiceTop, practiceRows } = await import('../js/practice-view.js');
  const top = practiceTop({ puzzles: [], waiting: opener() });
  assert.equal(top.href, '#account/link');
  assert.deepEqual(top.more, ['#train', 'Play this one']);
  assert.equal(top.boards.length, 1);
  assert.match(practiceRows({ puzzles: [], waiting: opener() }).games[0].board, /class="mini/);
  assert.equal(practiceTop({ puzzles: [], waiting: null }).more, undefined);
});
