// Player names and ratings on puzzles: names always, ratings only once the puzzle is over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pgnElos, puzzlePlayers, playersHtml, formatTimeControl, timeControlLabel, needsDetails } from '../js/players.js';
import { ratingsOf } from '../js/analyzer.js';
import { chessComGames, lichessGames, pgnGames, lichessClock, lookupGameDetails } from '../js/importers.js';
import { gameRecord } from '../js/openings-view.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const json = (body) => new Response(JSON.stringify(body));
const mine = { category: 'missed_win', userColor: 'w', user: 'Ben', opponent: 'Rival', myRating: 1500, oppRating: 1620, site: 'Lichess' };
const master = { category: 'master', userColor: 'b', white: 'Carlsen, Magnus', black: 'Nakamura, Hikaru', whiteElo: 2830, blackElo: 2790, whiteTitle: 'GM', blackTitle: 'GM' };

test('pgnElos: reads WhiteElo and BlackElo', () => {
  assert.deepEqual(pgnElos('[White "a"]\n[WhiteElo "2750"]\n[BlackElo "2701"]\n\n1. e4 *'), { whiteElo: 2750, blackElo: 2701 });
});
test('pgnElos: missing, "?" and zero ratings are left out', () => {
  assert.deepEqual(pgnElos('[WhiteElo "?"]\n[BlackElo "0"]\n\n1. e4 *'), {});
  assert.deepEqual(pgnElos(''), {});
  assert.deepEqual(pgnElos(undefined), {});
});
test('puzzlePlayers: your own game, White first', () => {
  const [w, b] = puzzlePlayers(mine);
  assert.deepEqual([w.name, w.elo, w.you, w.color], ['Ben', 1500, true, 'w']);
  assert.deepEqual([b.name, b.elo, b.you, b.color], ['Rival', 1620, false, 'b']);
});
test('puzzlePlayers: playing Black puts the opponent first', () => {
  const [w, b] = puzzlePlayers({ ...mine, userColor: 'b' });
  assert.equal(w.name, 'Rival');
  assert.equal(b.name, 'Ben');
  assert.equal(b.elo, 1500);
});
test('puzzlePlayers: older puzzles take name and ratings from the saved game, else the import name', () => {
  const old = { category: 'blunder', userColor: 'w', opponent: 'Rival', gameId: 'g1' };
  const [w, b] = puzzlePlayers(old, { game: { user: 'BenOnLichess', myRating: 1400, oppRating: 1450 }, me: 'typed' });
  assert.deepEqual([w.name, w.elo, b.elo], ['BenOnLichess', 1400, 1450]);
  assert.equal(puzzlePlayers(old, { me: 'typed' })[0].name, 'typed');
  assert.equal(puzzlePlayers(old)[0].name, 'You');
  assert.equal(puzzlePlayers(old)[0].elo, null);
});
test('puzzlePlayers: master games show both masters with their titles', () => {
  const [w, b] = puzzlePlayers(master);
  assert.deepEqual([w.name, w.elo, w.title], ['Carlsen, Magnus', 2830, 'GM']);
  assert.deepEqual([b.name, b.elo], ['Nakamura, Hikaru', 2790]);
});
test('puzzlePlayers: the opponent title from the game is kept', () => {
  assert.equal(puzzlePlayers({ ...mine, opponentTitle: 'im' })[1].title, 'IM');
});
test('puzzlePlayers: an old puzzle of the week still shows no names', () => {
  assert.deepEqual(puzzlePlayers({ ...master, weekly: '2026-W50' }), []);
});
test('puzzlePlayers: a move of the day shared without names says White and Black, never the master game\'s names', () => {
  assert.deepEqual(puzzlePlayers({ ...master, daily: true }).map((x) => x.name), ['White', 'Black']);
  const html = playersHtml({ ...master, daily: true }, { esc, done: true });
  assert.doesNotMatch(html, /Carlsen|Nakamura|2830/);
});
test('playersHtml: names before the puzzle is over, no ratings', () => {
  const html = playersHtml(mine, { esc, done: false });
  assert.match(html, /Ben/);
  assert.match(html, /Rival/);
  assert.doesNotMatch(html, /1500|1620/);
  assert.doesNotMatch(html, /class="elo"/);
});
test('playersHtml: ratings once solved or shown', () => {
  const html = playersHtml(mine, { esc, done: true });
  assert.match(html, /Ben<\/span> <b class="elo"[^>]*>1500<\/b>/);
  assert.match(html, /Rival<\/span> <b class="elo"[^>]*>1620<\/b>/);
  assert.ok(html.indexOf('Ben') < html.indexOf('Rival'), 'White is first');
});
test('playersHtml: an unknown rating is just left out', () => {
  const html = playersHtml({ ...mine, oppRating: undefined }, { esc, done: true });
  assert.equal((html.match(/class="elo"/g) || []).length, 1);
});
test('playersHtml: names are escaped and titles get a badge', () => {
  const html = playersHtml({ ...mine, opponent: '<x>', opponentTitle: 'FM' }, { esc, done: true });
  assert.doesNotMatch(html, /<x>/);
  assert.match(html, /abbr class="ttl ttl-fm"/);
});
test('ratingsOf: the site ratings win, the PGN tags fill in', () => {
  const pgn = '[WhiteElo "2000"]\n[BlackElo "2100"]\n\n1. e4 *';
  assert.deepEqual(ratingsOf({ userColor: 'w', myRating: 1500, oppRating: 1600, pgn }), { myRating: 1500, oppRating: 1600 });
  assert.deepEqual(ratingsOf({ userColor: 'b', pgn }), { myRating: 2100, oppRating: 2000 });
  assert.deepEqual(ratingsOf({ userColor: 'w', pgn: '1. e4 *' }), {});
});
test('pgnGames: your name and both ratings from the tags', () => {
  const [g] = pgnGames('[Event "x"]\n[White "Rival"]\n[Black "Ben"]\n[WhiteElo "1810"]\n[BlackElo "1790"]\n\n1. e4 e5 *', 'ben');
  assert.deepEqual([g.user, g.userColor, g.myRating, g.oppRating], ['Ben', 'b', 1790, 1810]);
});
test('chess.com games carry your username as the site spells it', async () => {
  globalThis.fetch = async (url) => (String(url).endsWith('/archives')
    ? json({ archives: ['https://api.chess.com/pub/player/me/games/2026/12'] })
    : json({ games: [{ url: 'https://www.chess.com/game/live/1', uuid: 'u1', rules: 'chess', time_class: 'blitz', end_time: 1765900000, pgn: '[White "MeMe"]\n\n1. e4 *',
      white: { username: 'MeMe', result: 'win', rating: 1234 }, black: { username: 'Rival', result: 'resigned', rating: 1300 } }] }));
  const [g] = await chessComGames('meme');
  assert.deepEqual([g.user, g.myRating, g.oppRating], ['MeMe', 1234, 1300]);
  assert.equal(gameRecord(g, {}).user, 'MeMe');
});
test('lichess games carry your username as the site spells it', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'a', variant: 'standard', speed: 'blitz', createdAt: 1, status: 'resign', winner: 'white', pgn: '1. e4 *',
    players: { white: { user: { name: 'Rival' }, rating: 2001 }, black: { user: { name: 'BeN' }, rating: 1999 } } }) + '\n');
  const [g] = await lichessGames('ben');
  assert.deepEqual([g.user, g.userColor, g.myRating, g.oppRating], ['BeN', 'b', 1999, 2001]);
});

test('formatTimeControl: written the way players say it', () => {
  assert.equal(formatTimeControl('180+2'), '3+2');
  assert.equal(formatTimeControl('600'), '10+0');
  assert.equal(formatTimeControl('30+0'), '½+0');
  assert.equal(formatTimeControl('15'), '¼+0');
  assert.equal(formatTimeControl('5400+30'), '90+30');
  assert.equal(formatTimeControl('1/86400'), '1 day per move');
  assert.equal(formatTimeControl('1/259200'), '3 days per move');
  assert.equal(formatTimeControl('-'), '');
  assert.equal(formatTimeControl(undefined), '');
});
test('timeControlLabel: speed and clock, from the puzzle or its game', () => {
  assert.equal(timeControlLabel({ timeClass: 'blitz', timeControl: '180+2' }), 'Blitz · 3+2');
  assert.equal(timeControlLabel({ timeClass: 'rapid' }), 'Rapid');
  assert.equal(timeControlLabel({}, { timeClass: 'bullet', timeControl: '60' }), 'Bullet · 1+0');
  assert.equal(timeControlLabel({}), '');
});
test('playersHtml: the time control shows only once the puzzle is over', () => {
  const p = { ...mine, timeClass: 'blitz', timeControl: '300+0' };
  assert.doesNotMatch(playersHtml(p, { esc, done: false }), /Blitz|5\+0/);
  assert.match(playersHtml(p, { esc, done: true }), /class="tc"[^>]*>Blitz · 5\+0</);
});
test('lichessClock: initial and increment, or days per move', () => {
  assert.deepEqual(lichessClock({ clock: { initial: 180, increment: 2 } }), { timeControl: '180+2' });
  assert.deepEqual(lichessClock({ daysPerTurn: 2 }), { timeControl: '1/172800' });
  assert.deepEqual(lichessClock({}), {});
});
test('needsDetails: only your own site games that miss a rating or the clock', () => {
  assert.equal(needsDetails({ ...mine, site: 'Chess.com', timeControl: '600' }), false);
  assert.equal(needsDetails({ ...mine, site: 'Chess.com', myRating: undefined, timeControl: '600' }), true);
  assert.equal(needsDetails({ ...mine, site: 'Lichess' }), true, 'no time control');
  assert.equal(needsDetails({ ...mine, site: 'Lichess' }, { timeControl: '60+0' }), false, 'the game has it');
  assert.equal(needsDetails({ ...mine, site: 'PGN' }), false);
  assert.equal(needsDetails(master), false);
  assert.equal(needsDetails({ ...mine, weekly: true }), false);
});
test('lookupGameDetails: a Lichess game is fetched again by its id', async () => {
  const asked = [];
  const fetchFn = async (url) => { asked.push(url); return json({ speed: 'rapid', clock: { initial: 600, increment: 5 }, players: { white: { rating: 1700 }, black: { rating: 1650 } } }); };
  const d = await lookupGameDetails({ gameId: 'lichess:abcdefgh', userColor: 'b' }, { fetchFn });
  assert.match(asked[0], /lichess\.org\/game\/export\/abcdefgh/);
  assert.deepEqual(d, { myRating: 1650, oppRating: 1700, timeControl: '600+5', timeClass: 'rapid' });
});
test('lookupGameDetails: a Chess.com game is found in the month it ended', async () => {
  const asked = [];
  const url = 'https://www.chess.com/game/live/42';
  const fetchFn = async (u) => { asked.push(u); return json({ games: u.endsWith('/2026/12') ? [{ url, time_control: '180+2', time_class: 'blitz', white: { rating: 1400 }, black: { rating: 1500 } }] : [] }); };
  const d = await lookupGameDetails({ gameUrl: url, userColor: 'w', date: Date.UTC(2026, 10, 30, 23) }, { user: 'Me', fetchFn });
  assert.deepEqual(asked.map((u) => u.split('/games/')[1]), ['2026/11', '2026/12']);
  assert.ok(asked[0].includes('/player/me/'));
  assert.deepEqual(d, { myRating: 1400, oppRating: 1500, timeControl: '180+2', timeClass: 'blitz' });
});
test('lookupGameDetails: nothing to look up gives null', async () => {
  const fetchFn = async () => { throw new Error('should not fetch'); };
  assert.equal(await lookupGameDetails({ site: 'PGN' }, { fetchFn }), null);
  assert.equal(await lookupGameDetails({ gameUrl: 'https://www.chess.com/game/live/1', date: 1 }, { fetchFn }), null, 'no username');
});
test('imports keep the time control', async () => {
  const [g] = pgnGames('[Event "x"]\n[White "Ben"]\n[Black "R"]\n[TimeControl "300+3"]\n\n1. e4 *', 'ben');
  assert.equal(g.timeControl, '300+3');
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'a', variant: 'standard', speed: 'blitz', createdAt: 1, status: 'resign', winner: 'white', pgn: '1. e4 *',
    clock: { initial: 180, increment: 0 }, players: { white: { user: { name: 'Ben' } }, black: { user: { name: 'R' } } } }) + '\n');
  const [l] = await lichessGames('ben');
  assert.equal(l.timeControl, '180+0');
  assert.equal(gameRecord(l, {}).timeControl, '180+0');
});
