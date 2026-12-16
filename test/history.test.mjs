// Downloading a whole history (Chess.com months in parallel, Lichess streaming) and batched saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chessComGames, lichessGames, lichessGameCount, MAX_GAMES } from '../js/importers.js';

const mem = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => { if (full) throw new Error('QuotaExceededError'); mem.set(k, String(v)); },
  removeItem: (k) => mem.delete(k),
};
const store = await import('../js/store.js');

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; full = false; });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const PGN = '[Event "Live"]\n[White "Me"]\n[Black "You"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';
const cc = (n) => ({ url: `https://www.chess.com/game/live/${n}`, uuid: `u${n}`, pgn: PGN, rules: 'chess', time_class: 'blitz', end_time: 1700000000 + n,
  white: { username: 'Me', result: 'win' }, black: { username: 'You', result: 'checkmated' } });
const months = (n) => Array.from({ length: n }, (_, i) => `https://api.chess.com/pub/player/me/games/m${String(i).padStart(2, '0')}`);

function chessCom(count, { per = 2, limitAt = Infinity, delay = 10 } = {}) {
  const list = months(count);
  let live = 0;
  const stats = { peak: 0, calls: 0, limited: 0 };
  globalThis.fetch = async (url) => {
    url = String(url);
    if (url.endsWith('/archives')) return json({ archives: list });
    stats.calls++;
    live++; stats.peak = Math.max(stats.peak, live);
    await new Promise((r) => setTimeout(r, delay));
    live--;
    if (live + 1 > limitAt && stats.limited < 2) { stats.limited++; return new Response('', { status: 429 }); }
    const i = list.indexOf(url);
    return json({ games: Array.from({ length: per }, (_, k) => cc(i * 100 + k)) });
  };
  return stats;
}

test('chess.com 500 games: downloads every month', async () => {
  chessCom(9);
  const gs = await chessComGames('me', { max: 500 });
  assert.equal(gs.length, 18);
});
test('chess.com 500 games: several months at once', async () => {
  const st = chessCom(9);
  await chessComGames('me', { max: 500 });
  assert.ok(st.peak > 1, `peak ${st.peak}`);
  assert.ok(st.peak <= 4);
});
test('chess.com 500 games: still newest first', async () => {
  chessCom(5);
  const gs = await chessComGames('me', { max: 500 });
  const dates = gs.map((g) => g.date);
  assert.deepEqual(dates, [...dates].sort((a, b) => b - a));
});
test('chess.com: a limited download still goes one month at a time', async () => {
  const st = chessCom(6);
  await chessComGames('me', { max: 5 });
  assert.equal(st.peak, 1);
  assert.equal(st.calls, 3);
});
test('chess.com: each month reaches onGames as it arrives', async () => {
  chessCom(4, { per: 3 });
  const batches = [];
  await chessComGames('me', { max: 500, onGames: (b) => batches.push(b.length) });
  assert.deepEqual(batches, [3, 3, 3, 3]);
});
test('chess.com 500 games: waits and retries when rate-limited', async () => {
  const st = chessCom(4, { limitAt: 2, delay: 5 });
  const gs = await chessComGames('me', { max: 500 });
  assert.ok(st.limited > 0);
  assert.equal(gs.length, 8);
});

const li = (id, over = {}) => ({ id, variant: 'standard', speed: 'blitz', createdAt: 1765900000000, status: 'resign', winner: 'white', pgn: '1. e4 e5 *',
  players: { white: { user: { name: 'Me' } }, black: { user: { name: 'Rival' } } }, ...over });
function streamOf(chunks) {
  return new Response(new ReadableStream({
    start(c) { for (const ch of chunks) c.enqueue(new TextEncoder().encode(ch)); c.close(); },
  }));
}

test('lichess: games split across stream chunks are read whole', async () => {
  const text = [li('a'), li('b'), li('c')].map((g) => JSON.stringify(g)).join('\n') + '\n';
  globalThis.fetch = async () => streamOf([text.slice(0, 17), text.slice(17, 160), text.slice(160)]);
  const gs = await lichessGames('me', { max: 500 });
  assert.deepEqual(gs.map((g) => g.id), ['lichess:a', 'lichess:b', 'lichess:c']);
});
test('lichess: a last line without a newline is kept', async () => {
  globalThis.fetch = async () => streamOf([JSON.stringify(li('a')) + '\n' + JSON.stringify(li('z'))]);
  assert.equal((await lichessGames('me')).length, 2);
});
test('lichess: games reach onGames while streaming', async () => {
  globalThis.fetch = async () => streamOf([JSON.stringify(li('a')) + '\n', JSON.stringify(li('b')) + '\n']);
  const batches = [];
  await lichessGames('me', { onGames: (b) => batches.push(b.map((g) => g.id)) });
  assert.deepEqual(batches, [['lichess:a'], ['lichess:b']]);
});
test('the most games one import takes is 500', () => assert.equal(MAX_GAMES, 500));
test('lichess: never asks for more than 500 games', async () => {
  let asked = '';
  globalThis.fetch = async (url) => { asked = String(url); return new Response(''); };
  await lichessGames('me', { max: Infinity });
  assert.match(asked, /max=500/);
  assert.match(asked, /evals=true/);
});
test('lichess: asking for 50,000 games still gets 500', async () => {
  let asked = '';
  globalThis.fetch = async (url) => { asked = String(url); return new Response(''); };
  await lichessGames('me', { max: 50000 });
  assert.match(asked, /max=500(&|$)/);
});
test('chess.com: stops at the newest 500 games of a long history', async () => {
  const st = chessCom(40, { per: 30, delay: 1 });
  const gs = await chessComGames('me', { max: Infinity });
  assert.equal(gs.length, 500);
  assert.ok(st.calls < 40, `${st.calls} of 40 months downloaded`);
  const dates = gs.map((g) => g.date);
  assert.deepEqual(dates, [...dates].sort((a, b) => b - a));
});
test('lichess: a limited download asks for that many', async () => {
  let asked = '';
  globalThis.fetch = async (url) => { asked = String(url); return new Response(''); };
  await lichessGames('me', { max: 25 });
  assert.match(asked, /max=25/);
});
test("lichess: the game's own analysis comes along as evals", async () => {
  globalThis.fetch = async () => streamOf([JSON.stringify(li('a', { analysis: [{ eval: 20 }, { eval: 15, best: 'x' }, { mate: 3 }] })) + '\n']);
  const [g] = await lichessGames('me');
  assert.deepEqual(g.evals, [{ eval: 20, mate: undefined }, { eval: 15, mate: undefined }, { eval: undefined, mate: 3 }]);
});
test('lichess: a game without analysis has no evals', async () => {
  globalThis.fetch = async () => streamOf([JSON.stringify(li('a')) + '\n']);
  const [g] = await lichessGames('me');
  assert.equal(g.evals, undefined);
});
test('lichess: game count for the progress estimate', async () => {
  globalThis.fetch = async () => json({ count: { all: 1234 }, perfs: { blitz: { games: 800 } } });
  assert.equal(await lichessGameCount('me'), 1234);
  assert.equal(await lichessGameCount('me', 'blitz'), 800);
});
test('lichess: game count is null when unknown', async () => {
  globalThis.fetch = async () => json({}, 404);
  assert.equal(await lichessGameCount('me'), null);
  globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  assert.equal(await lichessGameCount('me'), null);
});

const P = (id) => ({ id, category: 'blunder', fen: 'x', solution: ['e2e4'] });
const saved = () => JSON.parse(mem.get('tactics-trainer.v1') || '{"puzzles":{}}');
test('store: held saves are not written after each game', () => {
  store.clearAll();
  const h = store.holdSaves();
  store.addGame('g1', [P('a')]);
  assert.equal(Object.keys(saved().puzzles).length, 0);
  h.release();
});
test('store: releasing the hold writes everything', () => {
  store.clearAll();
  const h = store.holdSaves();
  store.addGame('g1', [P('a')]);
  store.addGame('g2', [P('b')]);
  h.release();
  assert.equal(Object.keys(saved().puzzles).length, 2);
});
test('store: flush writes while still holding', () => {
  store.clearAll();
  const h = store.holdSaves();
  store.addGame('g1', [P('a')]);
  h.flush();
  assert.equal(Object.keys(saved().puzzles).length, 1);
  store.addGame('g2', [P('b')]);
  assert.equal(Object.keys(saved().puzzles).length, 1);
  h.release();
  assert.equal(Object.keys(saved().puzzles).length, 2);
});
test('store: releasing twice is harmless', () => {
  store.clearAll();
  const h = store.holdSaves();
  h.release();
  h.release();
  store.addGame('g1', [P('a')]);
  assert.equal(Object.keys(saved().puzzles).length, 1);
});
test('store: puzzles stay readable while saves are held', () => {
  store.clearAll();
  const h = store.holdSaves();
  store.addGame('g1', [P('a')]);
  assert.ok(store.get('a'));
  assert.ok(store.hasGame('g1') === false || store.isAnalysed('g1'));
  h.release();
});
test('store: a full browser storage is reported', () => {
  store.clearAll();
  full = true;
  store.addGame('g1', [P('a')]);
  assert.ok(store.saveError);
  full = false;
  store.addGame('g2', [P('b')]);
  assert.equal(store.saveError, null);
});
