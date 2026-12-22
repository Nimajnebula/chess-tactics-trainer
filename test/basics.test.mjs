// The five basic puzzles, and clearing the collection to start over with them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/vendor/chess.js';
import { nodeEngine } from './node-engine.mjs';
import { fakeSupabase } from './fake-supabase.mjs';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const store = await import('../js/store.js');
const { basicPuzzles, isBasic, isOwn } = await import('../js/basics.js');
const { uciToMove, winPct } = await import('../js/analyzer.js');
const { trainQueue, sortPuzzles, filterPuzzles } = await import('../js/library.js');
const { toShare } = await import('../js/daily.js');
const { survivalPool } = await import('../js/survival.js');
const { headline } = await import('../js/profile.js');
const { puzzlePlayers } = await import('../js/players.js');
const { titleFor } = await import('../js/lounge.js');
const { puzzleToPgn, selectPuzzles } = await import('../js/export.js');
const { sinceFor } = await import('../js/accounts.js');
const { allUrl, SHARED_SINCE } = await import('../js/shared.js');

const own = (id) => ({ id, gameId: 'g1', category: 'missed_win', fen: 'x', solution: ['e2e4'], solved: 1 });
test.beforeEach(() => { store.resetLocal(); });

test('there are five, with different ids and positions, some for each side', () => {
  const ps = basicPuzzles();
  assert.equal(ps.length, 5);
  assert.equal(new Set(ps.map((p) => p.id)).size, 5);
  assert.equal(new Set(ps.map((p) => p.fen)).size, 5);
  assert.deepEqual([...new Set(ps.map((p) => p.userColor))].sort(), ['b', 'w']);
});
for (const p of basicPuzzles()) {
  test(`${p.name}: the solution is legal and does what the title says`, () => {
    const c = new Chess(p.fen);
    const mvs = p.solution.map((u) => c.move(uciToMove(u)));
    assert.equal(p.solution.length % 2, 1, 'ends on the solver\'s move');
    if (p.mate) { assert.ok(c.isCheckmate()); assert.equal(Math.ceil(mvs.length / 2), p.mate); } else assert.equal(mvs.at(-1).captured, 'q');
  });
}
test('Stockfish agrees: each first move is best, and every other move is much worse', async () => {
  const eng = await nodeEngine();
  for (const p of basicPuzzles()) {
    const { lines } = await eng.analyse(p.fen, { depth: 14, multipv: 2 });
    assert.equal(lines[0].pv[0], p.solution[0], p.name);
    assert.ok(winPct(lines[0]) - winPct(lines[1]) >= 30, p.name);
  }
  eng.terminate();
});
test('they show in the collection and in Train', () => {
  for (const p of basicPuzzles()) store.addPuzzle(p);
  assert.equal(trainQueue(store.all()).length, 5);
  assert.equal(filterPuzzles(store.all(), { q: 'skewer' }).length, 1);
  assert.equal(sortPuzzles([basicPuzzles()[0], own('a')])[0].id, 'a', 'your own puzzles come first');
});
test('adding them twice keeps five and their progress', () => {
  for (const p of basicPuzzles()) store.addPuzzle(p);
  store.record('basic:skewer', true);
  for (const p of basicPuzzles()) store.addPuzzle(p);
  assert.equal(store.all().length, 5);
  assert.equal(store.get('basic:skewer').solved, 1);
});
test('they are not yours: never shared, in Survival or in your export', () => {
  const ps = basicPuzzles().map((p) => ({ ...p, solved: 1 }));
  assert.ok(ps.every((p) => isBasic(p) && !isOwn(p)));
  assert.ok(isOwn(own('a')));
  assert.deepEqual(toShare(ps, new Set(), 5, 0), []);
  assert.deepEqual(survivalPool({ own: ps }), []);
  assert.equal(headline([], [...ps, own('a')]).solved, 6, 'but solving them counts as solved');
  assert.equal(selectPuzzles(ps, 'mine').length, 0);
  assert.equal(selectPuzzles(ps, 'all').length, 5);
});
test('they name no players, and their titles and PGN read well', () => {
  for (const p of basicPuzzles()) {
    assert.deepEqual(puzzlePlayers(p, { me: 'Ben' }), []);
    assert.match(titleFor(p), /^(White|Black) to play and (mate in \d|win the queen)$/);
    const pgn = puzzleToPgn(p, { me: 'Ben' });
    assert.doesNotMatch(pgn, /undefined|NaN|null|Ben|You /);
    new Chess().loadPgn(pgn);
  }
});

/* ---------- Clearing ---------- */
test('clearing resets the rating, and keeps the streak and linked accounts', () => {
  store.setAccount('lichess', { user: 'me', checkedAt: Date.now() });
  store.addGame('g1', [own('a')], { found: [] });
  store.record('a', true);
  store.setPuzzleRating({ r: 1612, rd: 90, vol: 0.06, n: 4, wins: 3, hist: [], mt: 1 });
  store.clearAll();
  assert.equal(store.all().length + store.games().length, 0);
  assert.equal(store.reviewDays().length, 1);
  assert.equal(store.puzzleRating(), null);
  assert.equal(store.accounts().lichess.user, 'me');
});
test('after clearing, the automatic check leaves the last day\'s games alone', () => {
  const checkedAt = Date.now() - 1000;
  assert.ok(sinceFor({ checkedAt }) < checkedAt - 3600000);
  store.setAccount('chesscom', { user: 'me', checkedAt });
  const t = Date.now();
  store.clearAll();
  store.markChecked('chesscom');
  assert.ok(sinceFor(store.accounts().chesscom) >= t);
  assert.equal(sinceFor({ user: 'new' }), null, 'an account never checked still gets its first games');
  assert.ok(sinceFor({ checkedAt: t + 9 * 86400000, from: t }) > t, 'later checks move on as before');
});
test('importing the same game again after clearing makes its puzzles again', () => {
  store.addGame('g1', [own('a')], { found: [] });
  store.clearAll();
  assert.equal(store.hasGame('g1'), false);
  store.addGame('g1', [own('a')], { found: [] });
  assert.equal(store.all().length, 1);
});

const RATED = (n, mt = 1) => ({ r: 1612, rd: 90, vol: 0.06, n, wins: 3, hist: [], mt });
test('a collection cleared by the first version gets its rating reset, once', () => {
  store.importJson(JSON.stringify({ puzzles: Object.fromEntries(basicPuzzles().map((p) => [p.id, { ...p, attempts: 1, solved: 1 }])), rating: RATED(15) }));
  assert.equal(store.fixOldClear(), true);
  assert.equal(store.puzzleRating(), null);
  store.setPuzzleRating(RATED(2));
  assert.equal(store.fixOldClear(), false);
  assert.equal(store.puzzleRating().n, 2);
});
test('the same without the basic puzzles, from the mark on a linked account', () => {
  store.importJson(JSON.stringify({ puzzles: {}, accounts: { lichess: { user: 'me', checkedAt: 5, from: 5 } }, rating: RATED(15) }));
  assert.equal(store.fixOldClear(), true);
});
test('a rating that was never cleared is left alone', () => {
  const tried = { a: { ...own('a'), attempts: 1 }, b: { ...own('b'), attempts: 2 } };
  store.importJson(JSON.stringify({ puzzles: tried, rating: RATED(15) }));
  assert.equal(store.fixOldClear(), false, 'puzzles deleted one by one');
  store.importJson(JSON.stringify({ puzzles: { ...tried, 'basic:skewer': basicPuzzles()[3] }, rating: RATED(2) }));
  assert.equal(store.fixOldClear(), false, 'basics added by a new player, every rated puzzle still here');
  assert.equal(store.puzzleRating().n, 2);
});

/* ---------- Two tabs ---------- */
test('a tab takes over a clear made in another tab, and does not save its old puzzles back', () => {
  store.addGame('g1', [own('a')], { found: [] });
  let told = 0;
  store.onOtherTab(() => told++);
  assert.equal(store.takeOver(JSON.stringify({ puzzles: {}, games: {}, clearedAt: Date.now() })), true);
  assert.equal(told, 1);
  store.setAutoCheck(true); // any change saves everything
  assert.deepEqual(JSON.parse(mem.get('tactics-trainer.v1')).puzzles, {});
  store.onOtherTab(null);
});
test('damaged text from another tab is ignored', () => {
  store.addGame('g1', [own('a')], { found: [] });
  for (const t of ['', 'x', 'null', '{}', '{"puzzles":[]}']) assert.equal(store.takeOver(t), false);
  assert.equal(store.all().length, 1);
});
test('during an import, another tab\'s small changes wait, but a clear counts', () => {
  const saves = store.holdSaves();
  store.addGame('g1', [own('a')], { found: [] });
  assert.equal(store.takeOver(JSON.stringify({ puzzles: {}, games: {} })), false);
  assert.equal(store.all().length, 1);
  assert.equal(store.takeOver(JSON.stringify({ puzzles: {}, games: {}, clearedAt: Date.now() + 1 })), true);
  assert.equal(store.all().length, 0);
  saves.release();
});

/* ---------- With an account ---------- */
const { Cloud, syncOnce } = await import('../js/cloud.js');
const sb = fakeSupabase();
const cloud = new Cloud({ cfg: { url: 'https://demo.supabase.co', key: 'k' }, storage: localStorage, fetchFn: sb.fetch });
let n = 0;
async function signedIn() {
  cloud.session = null;
  await cloud.signUp(`p${n++}@example.com`, 'secret1');
  store.addGame('g1', [own('a'), own('b')], { found: [] });
  await syncOnce(cloud, store);
}
// Opening the site somewhere else: nothing saved there, everything comes from the account.
async function elsewhere() { store.resetLocal(); await syncOnce(cloud, store); return store.all().map((p) => p.id).sort(); }

test('cleared puzzles do not come back from the account; the basics are all there is', async () => {
  await signedIn();
  store.clearAll();
  for (const p of basicPuzzles()) store.addPuzzle(p);
  await syncOnce(cloud, store); await syncOnce(cloud, store);
  assert.equal(store.all().length, 5);
  assert.deepEqual(await elsewhere(), basicPuzzles().map((p) => p.id).sort());
  assert.equal(store.games().length, 0);
});
test('a backup restored after clearing sticks, here and in the account', async () => {
  await signedIn();
  const backup = store.exportJson();
  store.clearAll();
  await syncOnce(cloud, store);
  store.importJson(backup);
  await syncOnce(cloud, store); await syncOnce(cloud, store);
  assert.equal(store.all().length, 2);
  assert.deepEqual(await elsewhere(), ['a', 'b']);
  assert.equal(store.games().length, 1);
});
test('a game imported again after clearing reaches the account', async () => {
  await signedIn();
  store.clearAll();
  await syncOnce(cloud, store);
  store.addGame('g1', [own('a')], { found: [] });
  await syncOnce(cloud, store);
  assert.deepEqual(await elsewhere(), ['a']);
});

test('a reset rating stays reset in the account, and undoing the clear brings it back', async () => {
  await signedIn();
  store.setPuzzleRating(RATED(15, Date.now()));
  await syncOnce(cloud, store);
  const backup = store.exportJson();
  store.clearAll();
  await syncOnce(cloud, store); await syncOnce(cloud, store);
  assert.equal(store.puzzleRating(), null);
  await elsewhere();
  assert.equal(store.puzzleRating(), null);
  await new Promise((r) => setTimeout(r, 3));
  store.importJson(backup);
  await syncOnce(cloud, store);
  await elsewhere();
  assert.equal(store.puzzleRating().n, 15);
});

/* ---------- Shared puzzles ---------- */
test('only puzzles shared since the clear-out are asked for', () => {
  assert.equal(new URL(allUrl({ url: 'https://x.co', key: 'k' })).searchParams.get('created_at'), `gte.${new Date(SHARED_SINCE).toISOString()}`);
});
