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
  await share(cfg, [mine], async (u, o) => { bodies.push(JSON.parse(o.body)); return { ok: true }; }, null, { names: true });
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

/* ---------- Names for a table made before the name columns ---------- */
import { playerTags, withPlayerTags, sharedOfDay, NAMED_BONUS, interest } from '../js/daily.js';
import { addNames } from '../js/shared.js';
import { ownGames } from '../js/accounts.js';
import { bySite, sitesIn, siteKey, siteSwitchHtml } from '../js/sites.js';

test('tags: the players ride in the themes column as tags', () => {
  assert.deepEqual(playerTags(toShared(mine)), ['@w|Ben|1900|IM', '@b|Rival|2400|GM', '@tc|180+2', '@site|Lichess']);
});
test('tags: the old columns only, with the tags in themes', () => {
  const r = withPlayerTags(toShared(mine));
  assert.deepEqual(Object.keys(r).sort(), [...BASE_COLUMNS].sort());
  assert.ok(r.themes.length <= 8);
  assert.ok(r.themes.includes('@w|Ben|1900|IM'));
});
test('tags: many themes make room for the tags (at most 8 in all)', () => {
  const r = withPlayerTags(toShared({ ...mine, themes: Array.from({ length: 8 }, (_, i) => `t${i}`) }));
  assert.equal(r.themes.length, 8);
  assert.equal(r.themes.filter((t) => t.startsWith('@')).length, 4);
});
test('tags: read back as the players, time control and site', () => {
  const p = fromShared({ ...withPlayerTags(toShared(mine)), created_at: '2026-12-10T10:00:00Z' });
  assert.deepEqual(p.players, { w: { name: 'Ben', elo: 1900, title: 'IM' }, b: { name: 'Rival', elo: 2400, title: 'GM' } });
  assert.equal(p.timeControl, '180+2');
  assert.equal(p.from, 'Lichess');
});
test('tags: never shown as themes', () => {
  const p = fromShared({ ...withPlayerTags(toShared(mine)), created_at: '2026-12-10T10:00:00Z' });
  assert.ok(p.themes.every((t) => !t.startsWith('@')));
});
test('tags: a bad name in a tag is dropped', () => {
  const p = fromShared({ ...row(), white: null, black: null, themes: ['@w|<script>|1900|'] });
  assert.equal(p.players, null);
});
test('tags: the name columns win over tags', () => {
  const p = fromShared(row({ themes: ['@w|Other|1500|'] }));
  assert.equal(p.players.w.name, 'Ben');
});
test('tags: a table without the name columns gets the names as tags', async () => {
  const bodies = [];
  await share(cfg, [mine], async (u, o) => { bodies.push(JSON.parse(o.body)); return bodies.length === 1 ? { ok: false, status: 400 } : { ok: true }; }, null, { names: true });
  assert.ok(bodies[1][0].themes.includes('@b|Rival|2400|GM'));
  assert.equal(bodies[1][0].white, undefined);
});

/* ---------- Names added to puzzles shared before ---------- */
test('add names: only rows with no names, only the name columns', async () => {
  const calls = [];
  const n = await addNames(cfg, [mine], async (u, o) => { calls.push({ u, o }); return { ok: true }; });
  assert.equal(n, 1);
  const u = new URL(calls[0].u);
  assert.equal(calls[0].o.method, 'PATCH');
  assert.equal(u.searchParams.get('fen'), `eq.${FORK}`);
  assert.equal(u.searchParams.get('white'), 'is.null');
  assert.equal(u.searchParams.get('black'), 'is.null');
  assert.deepEqual(Object.keys(JSON.parse(calls[0].o.body)).sort(), ['black', 'black_elo', 'black_title', 'site', 'time_control', 'white', 'white_elo', 'white_title']);
});
test('add names: a table that does not allow it yet stops after one try', async () => {
  let calls = 0;
  const n = await addNames(cfg, [mine, { ...mine, fen: '8/8/8/8/8/8/8/K6k w - - 0 1' }], async () => { calls++; return { ok: false, status: 401 }; });
  assert.deepEqual([n, calls], [0, 1]);
});
test('add names: puzzles with no names are skipped', async () => {
  let calls = 0;
  await addNames(cfg, [{ ...mine, user: undefined, opponent: undefined }], async () => { calls++; return { ok: true }; });
  assert.equal(calls, 0);
});

/* ---------- The pick favors named positions ---------- */
const FORK_B = 'q3kb1r/8/8/1N6/8/8/P7/1RB1K2R w - - 0 20';
const T = Date.UTC(2026, 11, 17, 15);
const rowAt = (p, o = {}) => ({ ...toShared(p), created_at: '2026-12-16T15:00:00Z', ...o }); // in the running from today only
const strong = { ...mine, user: undefined, opponent: undefined };
const weaker = { ...mine, fen: FORK_B, bestWin: 80, playedWin: 40 };
test('pick: the bonus is smaller than a big gap in interest', () => assert.ok(NAMED_BONUS > 0 && NAMED_BONUS < 40));
test('pick: without names the more interesting move wins', () => {
  const a = fromShared(rowAt(strong)), b = fromShared(rowAt({ ...weaker, user: undefined, opponent: undefined }));
  assert.ok(interest(a).score > interest(b).score);
  assert.equal(sharedOfDay([rowAt(strong), rowAt({ ...weaker, user: undefined, opponent: undefined })], T).fen, FORK);
});
test('pick: a named move of about the same interest wins over an unnamed one', () => {
  assert.equal(sharedOfDay([rowAt(strong), rowAt(weaker)], T).fen, FORK_B);
});

/* ---------- Your play counts only your own games ---------- */
const gm = (id, site, user) => ({ id, site, user });
const seen = (m) => (id) => m[id] || 0;
test('own games: a brother\'s games are left out when your account is linked', () => {
  const games = [gm('chesscom:1', 'Chess.com', 'Ben'), gm('chesscom:2', 'Chess.com', 'Brother'), gm('chesscom:3', 'Chess.com', 'ben')];
  assert.deepEqual(ownGames(games, { chesscom: { user: 'Ben' } }).map((g) => g.id), ['chesscom:1', 'chesscom:3']);
});
test('own games: imported last, a brother\'s games still don\'t become yours', () => {
  const games = [gm('chesscom:1', 'Chess.com', 'Ben'), gm('chesscom:2', 'Chess.com', 'Brother')];
  assert.deepEqual(ownGames(games, {}, seen({ 'chesscom:1': 10, 'chesscom:2': 20 })).map((g) => g.id), ['chesscom:1']);
});
test('own games: each site has its own account', () => {
  const games = [gm('chesscom:1', 'Chess.com', 'BenCC'), gm('lichess:a', 'Lichess', 'BenLi'), gm('lichess:b', 'Lichess', 'Brother')];
  assert.deepEqual(ownGames(games, { chesscom: { user: 'BenCC' }, lichess: { user: 'BenLi' } }).map((g) => g.id), ['chesscom:1', 'lichess:a']);
});
test('own games: Lichess games count when only Chess.com is linked (first imported player)', () => {
  const games = [gm('chesscom:1', 'Chess.com', 'BenCC'), gm('lichess:a', 'Lichess', 'BenLi')];
  assert.equal(ownGames(games, { chesscom: { user: 'BenCC' } }).length, 2);
});
test('own games: games that don\'t say who played are kept', () => {
  assert.equal(ownGames([gm('chesscom:1', 'Chess.com', ''), gm('pgn:1', 'PGN', 'Someone')], { chesscom: { user: 'Ben' } }).length, 2);
});
test('own games: Masters page games never count', () => {
  assert.equal(ownGames([gm('master:chesscom:1', 'Chess.com', 'Hikaru')]).length, 0);
});

/* ---------- The Chess.com / Lichess switch ---------- */
const saved = [gm('chesscom:1', 'Chess.com', 'Ben'), gm('lichess:a', 'Lichess', 'Ben'), gm('chesscom:2', 'Chess.com', 'Ben')];
test('switch: saved games ("Chess.com", "Lichess") are sorted into their accounts', () => {
  assert.deepEqual(bySite(saved, 'chesscom').map((g) => g.id), ['chesscom:1', 'chesscom:2']);
  assert.deepEqual(bySite(saved, 'lichess').map((g) => g.id), ['lichess:a']);
});
test('switch: shows when your games come from both sites', () => {
  assert.deepEqual(sitesIn(saved), ['chesscom', 'lichess']);
  assert.match(siteSwitchHtml(saved), /Chess\.com <small>2<\/small>/);
  assert.match(siteSwitchHtml(saved), /Lichess <small>1<\/small>/);
});
test('switch: siteKey reads both spellings', () => {
  assert.deepEqual([siteKey({ site: 'Chess.com' }), siteKey({ site: 'chesscom' }), siteKey({ site: 'Lichess' }), siteKey({ site: 'PGN' })], ['chesscom', 'chesscom', 'lichess', 'pgn']);
});
test('switch: a brother\'s Lichess games alone don\'t make a switch', () => {
  const games = ownGames([gm('chesscom:1', 'Chess.com', 'Ben'), gm('lichess:a', 'Lichess', 'Brother')], { chesscom: { user: 'Ben' }, lichess: { user: 'BenLi' } });
  assert.equal(siteSwitchHtml(games), '');
});

/* ---------- Move of the day without names ---------- */
test('move of the day: shared without names, the card still has a White and Black line', () => {
  const p = asTrainPuzzle(fromShared(row({ white: null, black: null })), T);
  assert.deepEqual(puzzlePlayers(p).map((x) => x.name), ['White', 'Black']);
});
