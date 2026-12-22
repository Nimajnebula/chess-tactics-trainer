// Saved puzzles and the review schedule, with an in-memory localStorage.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const store = await import('../js/store.js');
const DAY = 86400000;
const P = (id, extra = {}) => ({ id, category: 'blunder', fen: 'x', solution: ['e2e4'], ...extra });
test.beforeEach(() => store.clearAll());

test('starts empty', () => assert.deepEqual(store.all(), []));
test('addGame saves its puzzles', () => {
  store.addGame('g1', [P('a'), P('b')]);
  assert.equal(store.all().length, 2);
});
test('addGame marks the game analysed', () => {
  store.addGame('g1', []);
  assert.ok(store.isAnalysed('g1'));
  assert.ok(!store.isAnalysed('g2'));
});
test('new puzzles are due now and start in box 0', () => {
  store.addGame('g1', [P('a')]);
  const p = store.get('a');
  assert.equal(p.box, 0);
  assert.ok(p.due <= Date.now());
  assert.equal(p.attempts, 0);
});
test('re-adding a puzzle keeps its progress', () => {
  store.addGame('g1', [P('a')]);
  store.record('a', true);
  store.addGame('g1', [P('a')]);
  assert.equal(store.get('a').attempts, 1);
});
test('a solve moves it up a box and schedules it later', () => {
  store.addGame('g1', [P('a')]);
  store.record('a', true);
  const p = store.get('a');
  assert.equal(p.box, 1);
  assert.equal(p.solved, 1);
  assert.ok(p.due > Date.now() + DAY - 1000);
});
test('each box waits longer', () => {
  store.addGame('g1', [P('a')]);
  let last = 0;
  for (let i = 1; i < store.INTERVALS.length; i++) {
    store.record('a', true);
    const wait = store.get('a').due - Date.now();
    assert.ok(wait > last);
    last = wait;
  }
});
test('the top box is the limit', () => {
  store.addGame('g1', [P('a')]);
  for (let i = 0; i < 20; i++) store.record('a', true);
  assert.equal(store.get('a').box, store.INTERVALS.length - 1);
});
test('a miss sends it back to box 0, due within minutes', () => {
  store.addGame('g1', [P('a')]);
  store.record('a', true); store.record('a', true);
  store.record('a', false);
  const p = store.get('a');
  assert.equal(p.box, 0);
  assert.ok(p.due - Date.now() <= 10 * 60000);
  assert.equal(p.attempts, 3);
  assert.equal(p.solved, 2);
});
test('recording an unknown puzzle does nothing', () => assert.doesNotThrow(() => store.record('nope', true)));
test('remove deletes one puzzle', () => {
  store.addGame('g1', [P('a'), P('b')]);
  store.remove('a');
  assert.deepEqual(store.all().map((p) => p.id), ['b']);
});
test('clearAll keeps the last import settings', () => {
  store.setLastImport({ site: 'lichess', user: 'Me' });
  store.addGame('g1', [P('a')]);
  store.clearAll();
  assert.deepEqual(store.all(), []);
  assert.equal(store.lastImport().user, 'Me');
});
test('everything is written to localStorage', () => {
  store.addGame('g1', [P('a')]);
  assert.ok(JSON.parse(mem.get('tactics-trainer.v1')).puzzles.a);
});
test('a backup restores the same puzzles', () => {
  store.addGame('g1', [P('a'), P('b')]);
  const backup = store.exportJson();
  store.clearAll();
  store.importJson(backup);
  assert.deepEqual(store.all().map((p) => p.id).sort(), ['a', 'b']);
  assert.ok(store.isAnalysed('g1'));
});
test('an old backup drops master-game puzzles, which now live on the Masters page', () => {
  store.importJson(JSON.stringify({ puzzles: { a: P('a'), m: P('m', { category: 'master' }) }, analysed: {} }));
  assert.deepEqual(store.all().map((p) => p.id), ['a']);
});
test('a bad backup is refused', () => assert.throws(() => store.importJson('{"x":1}'), /not a puzzle backup/));
test('broken JSON is refused', () => assert.throws(() => store.importJson('{oops')));
test('master puzzles keep their extra fields', () => {
  store.addGame('classic:opera', [P('m', { category: 'master', player: 'Paul Morphy', famous: true })]);
  assert.equal(store.get('m').player, 'Paul Morphy');
  assert.equal(store.get('m').famous, true);
});

test('counts: empty store', () => assert.deepEqual(store.counts(), { all: 0, due: 0 }));
test('counts: new puzzles are all due', () => {
  store.addGame('g1', [P('a'), P('b')]);
  assert.deepEqual(store.counts(), { all: 2, due: 2 });
});
test('counts: a solved puzzle is no longer due', () => {
  store.addGame('g1', [P('a'), P('b')]);
  store.record('a', true);
  assert.deepEqual(store.counts(), { all: 2, due: 1 });
});
test('counts: it is due again once its review date passes', () => {
  store.addGame('g1', [P('a')]);
  store.record('a', true);
  assert.equal(store.counts(Date.now() + 40 * DAY).due, 1);
});
test('review days: a review logs today once', () => {
  store.addGame('g1', [P('a'), P('b')]);
  store.record('a', true);
  store.record('b', false);
  assert.equal(store.reviewDays().length, 1);
  const d = new Date();
  assert.equal(store.reviewDays()[0], `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
});
test('review days: empty before any review', () => { store.resetLocal(); assert.deepEqual(store.reviewDays(), []); });
test('review days survive a backup and restore', () => {
  store.addGame('g1', [P('a')]);
  store.record('a', true);
  const text = store.exportJson();
  store.clearAll();
  store.importJson(text);
  assert.equal(store.reviewDays().length, 1);
});

test('a game counts as done only once its strengths data and skill record are saved', () => {
  store.addGame('old', [], { result: 'win', curve: [] });
  store.addGame('before', [], { result: 'win', curve: [], found: [], chancesMissed: 0 });
  store.addGame('new', [], { result: 'win', curve: [], found: [], chancesMissed: 0, sk: { v: 1 } });
  assert.equal(store.hasGame('old'), false);
  assert.equal(store.hasGame('before'), false, 'no skill record yet: checked once more');
  assert.equal(store.hasGame('new'), true);
  assert.equal(store.hasGame('none'), false);
});

test('updateGame adds details to a saved game only', () => {
  store.addGame('g1', [], { result: 'win', found: [] });
  assert.equal(store.updateGame('g1', { myRating: 1500, oppRating: 1600 }), true);
  assert.equal(store.games().find((g) => g.id === 'g1').oppRating, 1600);
  assert.equal(store.updateGame('g1', { myRating: 1500, oppRating: 1600 }), false);
  assert.equal(store.updateGame('g1', { myRating: undefined }), false);
  assert.equal(store.updateGame('nope', { myRating: 1 }), false);
});

/* ---------- Damaged saved data ---------- */
test('one damaged puzzle is dropped without losing the rest of the collection', () => {
  const s = store.cleanState({ puzzles: { a: P('a'), bad: null, num: 5, arr: [1], m: P('m', { category: 'master' }) }, analysed: { g1: 1 }, games: { g1: { id: 'g1' }, g2: null }, lastImport: 7 });
  assert.deepEqual(Object.keys(s.puzzles), ['a']);
  assert.deepEqual(Object.keys(s.games), ['g1']);
  assert.deepEqual(s.analysed, { g1: 1 });
  assert.equal(s.lastImport, 7, 'other saved fields are kept');
});
test('damaged sections of a saved state become empty ones', () => {
  const s = store.cleanState({ puzzles: { a: P('a') }, analysed: null, games: 'x' });
  assert.deepEqual([Object.keys(s.puzzles), s.analysed, s.games], [['a'], {}, {}]);
});
test('a backup with a damaged puzzle restores the good ones', () => {
  store.importJson(JSON.stringify({ puzzles: { a: P('a'), bad: null }, analysed: null, games: null }));
  assert.deepEqual(store.all().map((p) => p.id), ['a']);
  assert.deepEqual(store.games(), []);
});
test('a backup whose puzzles are not a list of puzzles is refused clearly', () => {
  for (const text of ['{"puzzles":null}', '{"puzzles":[1,2]}', 'null', '[]', '"text"']) assert.throws(() => store.importJson(text), /not a puzzle backup/, text);
});
