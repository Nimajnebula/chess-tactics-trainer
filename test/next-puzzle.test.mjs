import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { upNext, noteShown, loadShown, saveShown, SHOWN_KEY, BACK_AFTER, NEW_BETWEEN, GAME_REST } from '../js/next-puzzle.js';
import { pickToday } from '../js/today.js';

const puzzle = (i, more = {}) => ({ id: `g${i}#1`, gameId: `g${i}`, fen: `place${i} w - - 0 1`, attempts: 0, solved: 0, ...more });
const many = (n, more) => Array.from({ length: n }, (_, i) => puzzle(i, more));
// Plays `turns` puzzles the way Train does. on(p, i): what happens to each ('miss', 'solve' or 'skip').
function run(list, turns, on, opts = {}) {
  let shown = [], now = null;
  const seen = [];
  for (let i = 0; i < turns; i++) {
    const p = upNext(list.filter((x) => !x.solved), shown, { now, ...opts });
    if (!p) break;
    seen.push(p.id);
    const how = on(p, i);
    if (how !== 'skip') p.attempts++;
    if (how === 'solve') p.solved++;
    shown = noteShown(shown, p);
    now = p.id;
  }
  return seen;
}
const gaps = (seen) => seen.flatMap((id, i) => { const j = seen.lastIndexOf(id, i - 1); return i && j >= 0 ? [i - j] : []; });

test('skipping never brings the same two back and forth: every puzzle is shown once first', () => {
  const seen = run(many(30), 30, () => 'skip');
  assert.equal(new Set(seen).size, 30);
});

test('a missed puzzle comes back, but only after at least ten others', () => {
  const seen = run(many(60), 40, (p, i) => (i === 0 ? 'miss' : 'solve'));
  assert.equal(seen.lastIndexOf(seen[0]), BACK_AFTER + 1);
  assert.equal(seen.filter((id) => id === seen[0]).length, 2);
});

test('missing everything still brings new puzzles between the ones that return', () => {
  const seen = run(many(200), 60, () => 'miss');
  assert.ok(Math.min(...gaps(seen)) > BACK_AFTER);
  const again = seen.map((id, i) => seen.indexOf(id) < i);
  again.forEach((x, i) => { if (x) assert.ok(!again.slice(Math.max(0, i - NEW_BETWEEN), i).some(Boolean), `two returns close together at ${i}`); });
  assert.ok(again.some(Boolean));
});

test('with only a few left they go round in turn, and one alone stays', () => {
  const seen = run(many(4), 12, () => 'miss');
  assert.deepEqual([...new Set(gaps(seen))], [4]);
  assert.equal(upNext([puzzle(1)], noteShown([], puzzle(1)), { now: 'g1#1' }).id, 'g1#1');
  assert.equal(upNext([], []), null);
});

test('puzzles at your level: a missed one waits until the new ones are done', () => {
  const seen = run(many(30), 30, () => 'miss', { back: false });
  assert.equal(new Set(seen).size, 30);
});

test('another move from the same game waits a few puzzles, unless there is nothing else', () => {
  const list = [puzzle(1), puzzle(1, { id: 'g1#3', fen: 'next w - - 0 2' }), ...many(12).slice(2)];
  const seen = run(list, 8, () => 'solve');
  assert.ok(seen.indexOf('g1#3') - seen.indexOf('g1#1') > GAME_REST);
  const one = [puzzle(1), puzzle(1, { id: 'g1#3', fen: 'next w - - 0 2' })];
  assert.deepEqual(run(one, 2, () => 'solve'), ['g1#1', 'g1#3']);
});

test('the same position from two games is not asked twice in a row, and still gets its turn', () => {
  const twin = puzzle(99, { fen: 'place0 w - - 5 20' });
  const list = [puzzle(0), twin, ...many(6).slice(1)];
  const seen = run(list, 7, () => 'solve');
  assert.equal(seen[0], 'g0#1');
  assert.equal(seen.at(-1), twin.id);
});

test('what was shown is kept for the next visit, and a damaged list is ignored', () => {
  const kept = {};
  const storage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  let shown = [];
  for (const p of many(250)) shown = noteShown(shown, p);
  assert.equal(shown.length, 200);
  assert.equal(noteShown(shown, puzzle(249)), shown); // tried, then left: once
  saveShown(shown, storage);
  assert.deepEqual(loadShown(storage), shown);
  kept[SHOWN_KEY] = '{broken';
  assert.deepEqual(loadShown(storage), []);
  kept[SHOWN_KEY] = '[null, 3, ["a", "b", null]]';
  assert.deepEqual(loadShown(storage), [['a', 'b', null]]);
  assert.doesNotThrow(() => saveShown(shown, { setItem() { throw new Error('full'); } }));
});

test('today\'s moves: two from one game are not in a row, and one position is there once', () => {
  const own = (g, ply, date, fen) => ({ id: `${g}#${ply}`, gameId: g, category: 'blunder', fen: fen || `${g}${ply} w - - 0 1`, date, attempts: 0, solved: 0 });
  const list = [own('a', 1, 9), own('a', 3, 9), own('b', 1, 8), own('b', 3, 8), own('c', 1, 7), own('d', 1, 6)];
  assert.deepEqual(pickToday(list, { n: 5 }), ['a#1', 'b#1', 'a#3', 'b#3', 'c#1']);
  const same = [own('a', 1, 9, 'x w - - 0 1'), own('b', 1, 8, 'x w - - 3 9'), own('c', 1, 7), own('d', 1, 6)];
  assert.deepEqual(pickToday(same, { n: 3 }), ['a#1', 'c#1', 'd#1']);
  assert.equal(pickToday(same, { n: 4 }).length, 4);
});

test('Train picks with it, and forgets what was shown when the puzzles are cleared', () => {
  const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(src, /upNext\(list, lately, \{ now: cur\?\.p\.id/);
  assert.match(src, /\[SHARED_IDS, NAMED_IDS, SHOWN_KEY\]/);
});
