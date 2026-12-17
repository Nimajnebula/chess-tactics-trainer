// Shared puzzles (Move of the day, Other players) carry the players' names, ratings, titles,
// time control and site: what is sent, how each row is checked, and how the card shows them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toShared, fromShared, asTrainPuzzle, sharedPlayers, BASE_COLUMNS } from '../js/daily.js';
import { share, allUrl } from '../js/shared.js';
import { communityPuzzles } from '../js/survival.js';
import { puzzlePlayers, playersHtml } from '../js/players.js';

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mine = { id: 'lichess:abc#40', gameId: 'lichess:abc', category: 'missed_win', fen: FORK, solution: ['b5c7', 'e8d8', 'c7a8'], themes: ['fork'],
  userColor: 'w', moveNo: 20, bestWin: 95, playedWin: 30, mate: null, timeClass: 'blitz', timeControl: '180+2',
  user: 'Ben', userTitle: 'IM', myRating: 1900, opponent: 'Rival', opponentTitle: 'GM', oppRating: 2400,
  site: 'Lichess', gameUrl: 'https://lichess.org/abc', date: 1765900000000 };
const row = (o = {}) => ({ ...toShared(mine), created_at: '2026-12-10T10:00:00Z', ...o });

/* ---------- What is sent ---------- */
test('shared: White and Black are named by the side you played', () => {
  const s = toShared(mine);
  assert.deepEqual([s.white, s.black], ['Ben', 'Rival']);
  const b = toShared({ ...mine, userColor: 'b' });
  assert.deepEqual([b.white, b.black], ['Rival', 'Ben']);
});
test('shared: ratings and titles go with the names', () => {
  const s = toShared(mine);
  assert.deepEqual([s.white_elo, s.black_elo, s.white_title, s.black_title], [1900, 2400, 'IM', 'GM']);
});
test('shared: the time control and the site go too', () => {
  const s = toShared(mine);
  assert.deepEqual([s.time_control, s.site], ['180+2', 'Lichess']);
});
test('shared: the site comes from the game link', () => {
  assert.equal(toShared({ ...mine, site: 'Chess.com' }).site, 'Lichess');
});
test('shared: a PGN game has no site', () => assert.equal(toShared({ ...mine, site: 'PGN', gameUrl: null, gameId: 'pgn:1' }).site, null));
test('shared: no game link, date or puzzle id is sent', () => {
  const text = JSON.stringify(toShared(mine));
  for (const bad of ['lichess.org', 'lichess:abc', '1765900000000']) assert.ok(!text.includes(bad), bad);
});
test('shared: a puzzle without names sends empty name columns', () => {
  const s = toShared({ ...mine, user: undefined, opponent: undefined });
  assert.deepEqual([s.white, s.black, s.white_elo], [null, null, null]);
});
test('shared: an unknown rating or title is left empty', () => {
  const s = toShared({ ...mine, myRating: 0, userTitle: 'BOT' });
  assert.deepEqual([s.white_elo, s.white_title], [null, null]);
});
test('shared: an odd time control is left out', () => assert.equal(toShared({ ...mine, timeControl: '<b>' }).time_control, null));
test('sharedPlayers: null when the puzzle names nobody', () => assert.equal(sharedPlayers({ userColor: 'w' }), null));
test('the old columns are the ones every table has', () => {
  assert.deepEqual(BASE_COLUMNS, ['fen', 'solution', 'category', 'themes', 'move_no', 'side', 'last_move', 'mate', 'best_win', 'played_win', 'time_class']);
});

/* ---------- Reading rows back ---------- */
test('read: names, ratings and titles come back', () => {
  const p = fromShared(row());
  assert.deepEqual(p.players, { w: { name: 'Ben', elo: 1900, title: 'IM' }, b: { name: 'Rival', elo: 2400, title: 'GM' } });
  assert.equal(p.timeControl, '180+2');
  assert.equal(p.from, 'Lichess');
});
test('read: a row shared before names has no players', () => {
  const old = Object.fromEntries(Object.entries(row()).filter(([k]) => BASE_COLUMNS.includes(k) || k === 'created_at'));
  const p = fromShared(old);
  assert.equal(p.players, null);
  assert.equal(p.timeControl, null);
});
test('read: a name with markup is dropped', () => {
  const p = fromShared(row({ white: '<img src=x onerror=alert(1)>' }));
  assert.equal(p.players.w.name, null);
  assert.equal(p.players.b.name, 'Rival');
});
test('read: a name that is too long is dropped', () => assert.equal(fromShared(row({ black: 'x'.repeat(41) })).players.b.name, null));
test('read: names with spaces, dots and accents are kept', () => {
  assert.equal(fromShared(row({ white: 'Carlsen, Magnus' })).players.w.name, 'Carlsen, Magnus');
  assert.equal(fromShared(row({ white: 'José_Raúl' })).players.w.name, 'José_Raúl');
});
test('read: impossible ratings are dropped', () => {
  const p = fromShared(row({ white_elo: 99999, black_elo: -5 }));
  assert.deepEqual([p.players.w.elo, p.players.b.elo], [null, null]);
});
test('read: unknown titles are dropped', () => assert.equal(fromShared(row({ white_title: 'KING' })).players.w.title, ''));
test('read: an unknown site is dropped', () => assert.equal(fromShared(row({ site: 'evil.com' })).from, undefined));
test('read: a bad time control is dropped', () => assert.equal(fromShared(row({ time_control: 'soon' })).timeControl, null));
test('read: a row with only one name still names that player', () => {
  const p = fromShared(row({ white: null }));
  assert.deepEqual([p.players.w.name, p.players.b.name], [null, 'Rival']);
});

/* ---------- Move of the day ---------- */
test('move of the day: plays under the players\' names', () => {
  const p = asTrainPuzzle(fromShared(row()), Date.parse('2026-12-17T15:00:00Z'));
  assert.deepEqual([p.white, p.black, p.player], ['Ben', 'Rival', 'Ben']);
  assert.equal(p.timeControl, '180+2');
});
test('move of the day: without names it says White and Black', () => {
  const p = asTrainPuzzle(fromShared(row({ white: null, black: null })), Date.parse('2026-12-17T15:00:00Z'));
  assert.deepEqual([p.white, p.black, p.players], ['White', 'Black', null]);
});
test('move of the day: an older share of your own position takes the names from your puzzle', () => {
  const p = asTrainPuzzle(fromShared(row({ white: null, black: null, time_control: null })), Date.parse('2026-12-17T15:00:00Z'), mine);
  assert.deepEqual([p.white, p.black, p.timeControl], ['Ben', 'Rival', '180+2']);
});
test('move of the day: names on the card, ratings only once it is over', () => {
  const p = asTrainPuzzle(fromShared(row()), Date.parse('2026-12-17T15:00:00Z'));
  const before = playersHtml(p, { esc });
  assert.match(before, /Ben/);
  assert.match(before, /Rival/);
  assert.doesNotMatch(before, /1900|2400/);
  const after = playersHtml(p, { esc, done: true });
  assert.match(after, /1900/);
  assert.match(after, /2400/);
  assert.match(after, /3\+2/);
});
test('move of the day: neither player is marked as you', () => {
  const list = puzzlePlayers(asTrainPuzzle(fromShared(row()), Date.parse('2026-12-17T15:00:00Z')));
  assert.equal(list.length, 2);
  assert.ok(list.every((x) => !x.you));
});
test('move of the day: titles show as badges', () => {
  const html = playersHtml(asTrainPuzzle(fromShared(row()), Date.parse('2026-12-17T15:00:00Z')), { esc });
  assert.match(html, /ttl-im/);
  assert.match(html, /ttl-gm/);
});

/* ---------- Other players ---------- */
test('other players: their puzzles carry the names', () => {
  const [p] = communityPuzzles([row()]);
  const list = puzzlePlayers(p);
  assert.deepEqual(list.map((x) => x.name), ['Ben', 'Rival']);
});
test('other players: a puzzle shared without names shows no players line', () => {
  const [p] = communityPuzzles([row({ white: null, black: null })]);
  assert.equal(playersHtml(p, { esc }), '');
});
test('other players: ratings show only once the puzzle is over', () => {
  const [p] = communityPuzzles([row()]);
  assert.doesNotMatch(playersHtml(p, { esc }), /1900/);
  assert.match(playersHtml(p, { esc, done: true }), /1900/);
});
test('other players: a name is escaped on the card', () => {
  const [p] = communityPuzzles([row({ white: "O'Brien" })]);
  assert.match(playersHtml(p, { esc }), /O&#39;Brien/);
});

/* ---------- The database ---------- */
const cfg = { url: 'https://demo.supabase.co', key: 'sb_publishable_x' };
test('database: reads every column, so new ones come back when they exist', () => {
  assert.equal(new URL(allUrl(cfg)).searchParams.get('select'), '*');
});
test('database: shares with the names', async () => {
  const bodies = [];
  await share(cfg, [mine], async (u, o) => { bodies.push(JSON.parse(o.body)); return { ok: true }; });
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0][0].white, 'Ben');
});
test('database: a table without the name columns gets the puzzle without them', async () => {
  const bodies = [];
  const n = await share(cfg, [mine], async (u, o) => { bodies.push(JSON.parse(o.body)); return bodies.length === 1 ? { ok: false, status: 400 } : { ok: true }; });
  assert.equal(n, 1);
  assert.equal(bodies.length, 2);
  assert.deepEqual(Object.keys(bodies[1][0]).sort(), [...BASE_COLUMNS].sort());
});
test('database: a server error is not retried', async () => {
  let calls = 0;
  await assert.rejects(share(cfg, [mine], async () => { calls++; return { ok: false, status: 500 }; }), /500/);
  assert.equal(calls, 1);
});
