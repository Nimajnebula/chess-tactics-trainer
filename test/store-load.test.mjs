// The puzzle store reading what an earlier visit saved, when the page starts.
import test from 'node:test';
import assert from 'node:assert/strict';

const P = (id, extra = {}) => ({ id, category: 'blunder', fen: 'x', solution: ['e2e4'], box: 1, due: 0, attempts: 1, solved: 1, ...extra });
// A fresh copy of js/store.js each time (the query string makes it a new module), started on `saved`.
let n = 0;
async function startWith(saved) {
  const mem = new Map([['tactics-trainer.v1', typeof saved === 'string' ? saved : JSON.stringify(saved)]]);
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const store = await import(`../js/store.js?start=${n++}`);
  return { store, mem };
}

test('a saved collection is there when the page starts', async () => {
  const { store } = await startWith({ puzzles: { a: P('a'), b: P('b') }, analysed: { g: 1 }, games: { g: { id: 'g', found: [], sk: { v: 1 } } }, lastImport: 5 });
  assert.deepEqual(store.all().map((p) => p.id), ['a', 'b']);
  assert.ok(store.isAnalysed('g'));
  assert.ok(store.hasGame('g'));
  assert.equal(store.lastImport(), 5);
});
test('one damaged puzzle does not wipe the rest when the page starts', async () => {
  const { store, mem } = await startWith({ puzzles: { a: P('a'), bad: null, m: P('m', { category: 'master' }) }, analysed: null, games: { g: null } });
  assert.deepEqual(store.all().map((p) => p.id), ['a']);
  assert.deepEqual(store.games(), []);
  store.record('a', true);
  assert.deepEqual(Object.keys(JSON.parse(mem.get('tactics-trainer.v1')).puzzles), ['a'], 'the next save keeps the good puzzle');
});
test('unreadable saved data starts an empty collection', async () => {
  for (const raw of ['oops', 'null', '[]', '{"puzzles":null}', '{"puzzles":[1]}']) {
    const { store } = await startWith(raw);
    assert.deepEqual(store.all(), [], raw);
  }
});
