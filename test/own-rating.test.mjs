// Your rating must be yours: games saved before names were kept (another player's among them)
// are looked up and named, and never lend you their player's rating.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const store = await import('../js/store.js');
const { ownGames, displayName } = await import('../js/accounts.js');
const { latestRatings } = await import('../js/profile.js');
const { findNames, namelessGames, RETRY_AFTER } = await import('../js/names.js');
const { chessComGames, lichessGames } = await import('../js/importers.js');
const { puzzleToPgn } = await import('../js/export.js');

const T = Date.UTC(2026, 11, 15, 12);
const url = (n) => `https://www.chess.com/game/live/${n}`;
const G = (n, o = {}) => ({ id: `chesscom:${n}`, site: 'Chess.com', url: url(n), date: T + n, timeClass: 'blitz', userColor: 'w', opponent: `Opp${n}`, myRating: 1400, ...o });
const rate = (games, accounts, seen) => latestRatings(ownGames(games, accounts, seen)).map((r) => r.rating);
const listed = (n, white, black) => ({ url: url(n), white: { username: white }, black: { username: black } });
// lists: { 'player': [games] }, each served for December 2026; anyone else is a 404.
function site(lists, status = 404) {
  const calls = [];
  const fetchFn = async (u) => {
    calls.push(u);
    const who = u.match(/player\/([^/]+)\/games\/2026\/12$/)?.[1];
    return lists[who] ? { ok: true, status: 200, json: async () => ({ games: lists[who] }) } : { ok: false, status };
  };
  return { calls, fetchFn };
}
async function resolve(games, accounts, fetchFn, o = {}) {
  const out = games.map((g) => ({ ...g }));
  const named = await findNames({ games: out, accounts, fetchFn, now: T, onFound: (id, f) => Object.assign(out.find((g) => g.id === id), f), ...o });
  return { out, named };
}
const quiet = (t) => t.mock.method(console, 'warn', () => {});

test('rating: a streamer\'s old import with no name does not become your rating', () => {
  const games = [G(1, { user: 'Ben' }), G(2, { myRating: 2954 })];
  assert.deepEqual(rate(games, { chesscom: { user: 'Ben' } }), [1400]);
});
test('rating: games with no names at all still show a rating (your own older saves)', () => {
  assert.deepEqual(rate([G(1)], {}), [1400]);
});
test('rating: a nameless Lichess game still counts when only Chess.com games are named', () => {
  const li = { id: 'lichess:a', site: 'Lichess', timeClass: 'rapid', myRating: 1600, date: T };
  assert.deepEqual(rate([G(1, { user: 'Ben' }), li], {}), [1400, 1600]);
});

test('names: your own list names your game, and shows the other one is not yours', async () => {
  const s = site({ ben: [listed(1, 'Ben', 'Opp1')] });
  const { out } = await resolve([G(1), G(2, { myRating: 2954 })], { chesscom: { user: 'Ben' } }, s.fetchFn);
  assert.equal(out[0].user, 'Ben');
  assert.equal(out[1].notBy, 'ben');
  assert.deepEqual(ownGames(out, { chesscom: { user: 'Ben' } }).map((g) => g.id), ['chesscom:1']);
});
test('names: the opponent\'s list names a streamer, whose own list settles the rest', async () => {
  const theirs = [listed(2, 'Streamer', 'Opp2'), listed(3, 'Streamer', 'Opp3'), listed(4, 'Opp4', 'Streamer')];
  const s = site({ ben: [], opp4: [theirs[2]], streamer: theirs });
  const { out, named } = await resolve([G(2), G(3), G(4, { userColor: 'b' })], { chesscom: { user: 'Ben' } }, s.fetchFn);
  assert.deepEqual(out.map((g) => g.user), ['Streamer', 'Streamer', 'Streamer']);
  assert.equal(named, 3);
  assert.equal(s.calls.length, 3); // ben, opp4, streamer: each list once
});
test('names: nothing linked and your first import has no names: it is still yours afterwards', async () => {
  const games = [G(1), G(2, { user: 'Streamer', myRating: 2954 })];
  const seen = (id) => (id === 'chesscom:1' ? 10 : 20);
  const { out } = await resolve(games, {}, site({ opp1: [listed(1, 'Ben', 'Opp1')] }).fetchFn);
  assert.equal(displayName({}, out, seen), 'Ben');
  assert.deepEqual(rate(out, {}, seen), [1400]);
});
test('names: Lichess games are asked for together', async () => {
  const calls = [];
  const li = (id, userColor) => ({ id: `lichess:${id}`, site: 'Lichess', userColor });
  const fetchFn = async (u, o) => { calls.push(o.body); return { ok: true, text: async () => '{"id":"aaaaaaaa","players":{"white":{"user":{"name":"X"}},"black":{"user":{"name":"BenLi"}}}}\n' }; };
  const { out } = await resolve([li('aaaaaaaa', 'b'), li('bbbbbbbb', 'w')], {}, fetchFn);
  assert.deepEqual(calls, ['aaaaaaaa,bbbbbbbb']);
  assert.equal(out[0].user, 'BenLi');
  assert.equal(out[1].namesTried, T);
});
test('names: named games ask nothing of either site', async () => {
  const s = site({});
  await resolve([G(1, { user: 'Ben' })], { chesscom: { user: 'Ben' } }, s.fetchFn);
  assert.equal(s.calls.length, 0);
});
test('names: a refusal from Chess.com stops the visit and marks nothing', async (t) => {
  quiet(t);
  for (const status of [403, 429, 500]) {
    const s = site({}, status);
    const { out } = await resolve([G(1), G(2)], { chesscom: { user: 'Ben' } }, s.fetchFn);
    assert.equal(s.calls.length, 1);
    assert.ok(out.every((g) => !g.namesTried && !g.notBy));
  }
});
test('names: at most the given number of requests in a visit', async (t) => {
  quiet(t);
  const s = site({});
  await resolve(Array.from({ length: 30 }, (_, i) => G(i + 1)), {}, s.fetchFn, { maxRequests: 5 });
  assert.equal(s.calls.length, 5);
});
test('names: a game nobody lists waits 30 days before it is looked for again', () => {
  const g = G(1, { namesTried: T });
  assert.equal(namelessGames([g], T + 1000).length, 0);
  assert.equal(namelessGames([g], T + RETRY_AFTER).length, 1);
});
test('names: at the turn of a month, missing from your list proves nothing', async () => {
  const s = site({ ben: [] });
  const { out } = await resolve([G(1, { date: Date.UTC(2026, 11, 1, 2) })], { chesscom: { user: 'Ben' } }, s.fetchFn);
  assert.equal(out[0].notBy, undefined);
});

test('store: analyzing a game again keeps when it was first seen', () => {
  store.clearAll();
  store.importJson(JSON.stringify({ puzzles: {}, analysed: { g1: 10, g2: 20 }, games: { g1: { id: 'g1' }, g2: { id: 'g2' } } }));
  store.addGame('g1', [], { user: 'Ben' });
  assert.equal(store.analysedAt('g1'), 10);
  store.addGame('g1', [], { user: 'Ben' });
  assert.equal(store.analysedAt('g1'), 10);
});
test('store: adding a name keeps when the game was first seen, on other devices too', () => {
  store.importJson(JSON.stringify({ puzzles: {}, analysed: { g1: 10 }, games: { g1: { id: 'g1' } } }));
  store.updateGame('g1', { user: 'Ben' });
  const row = { ...store.game('g1') };
  store.resetLocal();
  store.applyRemote('g', [{ id: 'g1', data: row }]);
  assert.equal(store.analysedAt('g1'), 10);
});

test('own games: a pasted PGN does not decide who you are', () => {
  const pgn = { id: 'pgn:1', site: 'Chess.com', user: 'Streamer' };
  assert.equal(displayName({}, [pgn, G(1, { user: 'Ben' })]), 'Ben');
  assert.deepEqual(ownGames([pgn, G(1, { user: 'Ben' })]).map((g) => g.id), ['chesscom:1']);
});
test('import: a Chess.com game with neither side yours is skipped, not saved as Black', async (t) => {
  const g = (n, w, b) => ({ url: url(n), uuid: String(n), pgn: '1. e4 *', rules: 'chess', time_class: 'blitz', end_time: T / 1000, white: { username: w, rating: 1400 }, black: { username: b, rating: 2954 } });
  t.mock.method(globalThis, 'fetch', async (u) => ({ ok: true, status: 200, json: async () => (u.endsWith('/archives') ? { archives: ['https://api.chess.com/pub/player/ben/games/2026/12'] } : { games: [g(1, 'Someone', 'Streamer'), g(2, 'Ben', 'Streamer')] }) }));
  const games = await chessComGames('Ben');
  assert.deepEqual(games.map((x) => [x.user, x.myRating]), [['Ben', 1400]]);
});
test('import: the same for Lichess', async (t) => {
  const g = (id, w, b) => JSON.stringify({ id, variant: 'standard', pgn: '1. e4 *', players: { white: { user: { name: w }, rating: 1 }, black: { user: { name: b }, rating: 2 } } });
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 200, text: async () => `${g('a', 'X', 'Y')}\n${g('b', 'X', 'ben')}` }));
  assert.deepEqual((await lichessGames('Ben')).map((x) => x.id), ['lichess:b']);
});
test('export: a puzzle from another player\'s game carries that player\'s name', () => {
  const p = { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40', solution: ['d1d8'], userColor: 'w', moveNo: 40, category: 'blunder', opponent: 'Opp', user: 'Streamer' };
  assert.match(puzzleToPgn(p, { me: 'Ben' }), /\[White "Streamer"\]/);
  assert.match(puzzleToPgn({ ...p, user: undefined }, { me: 'Ben' }), /\[White "Ben"\]/);
});
