// The site label on puzzles, the name the site greets you by, and the title shown on your own
// side of a puzzle (an IM's games show "IM" next to their name).
import test from 'node:test';
import assert from 'node:assert/strict';
import { siteOf, puzzlePlayers, playersHtml } from '../js/players.js';
import { displayName } from '../js/accounts.js';
import { userTitle, setKnownTitled } from '../js/titles.js';
import { chessComGames, lichessGames, pgnGames } from '../js/importers.js';
import { gameRecord } from '../js/openings-view.js';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; setKnownTitled(new Map()); });
const json = (body) => new Response(JSON.stringify(body));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/* ---------- Site label ---------- */
test('site: a Lichess game is labeled Lichess even if it was saved as Chess.com', () => {
  assert.equal(siteOf({ site: 'Chess.com', gameUrl: 'https://lichess.org/abcd1234', gameId: 'lichess:abcd1234' }), 'Lichess');
});
test('site: a Lichess id alone is enough', () => {
  assert.equal(siteOf({ site: 'Chess.com', gameId: 'lichess:abcd1234' }), 'Lichess');
});
test('site: a Lichess game played as Black (link ends in /black)', () => {
  assert.equal(siteOf({ site: 'Chess.com', gameUrl: 'https://lichess.org/abcd1234/black' }), 'Lichess');
});
test('site: a Chess.com game is labeled Chess.com', () => {
  assert.equal(siteOf({ site: 'Lichess', gameUrl: 'https://www.chess.com/game/live/123', gameId: 'chesscom:u1' }), 'Chess.com');
});
test('site: a Chess.com id alone is enough', () => {
  assert.equal(siteOf({ gameId: 'chesscom:u1' }), 'Chess.com');
});
test('site: a saved game record (url, id) works the same as a puzzle', () => {
  assert.equal(siteOf({ id: 'lichess:abcd1234', url: 'https://lichess.org/abcd1234', site: 'Chess.com' }), 'Lichess');
});
test('site: lower-case labels are written properly', () => {
  assert.equal(siteOf({ site: 'lichess' }), 'Lichess');
  assert.equal(siteOf({ site: 'chess.com' }), 'Chess.com');
});
test('site: PGN and shared puzzles keep their own label', () => {
  assert.equal(siteOf({ site: 'PGN', gameId: 'pgn:xyz' }), 'PGN');
  assert.equal(siteOf({ site: 'Shared by a player', gameId: null }), 'Shared by a player');
});
test('site: nothing known gives an empty label', () => assert.equal(siteOf({}), ''));
test('site: a PGN game whose Site tag says "Chess.com" is a Chess.com game', () => {
  const [g] = pgnGames('[Event "Live Chess"]\n[Site "Chess.com"]\n[White "Me"]\n[Black "R"]\n[Result "1-0"]\n\n1. e4 e5 1-0', 'me');
  assert.equal(g.site, 'Chess.com');
});
test('site: a PGN game from Lichess is a Lichess game', () => {
  const [g] = pgnGames('[Event "Rated blitz game"]\n[Site "https://lichess.org/abcd1234"]\n[White "Me"]\n[Black "R"]\n[Result "1-0"]\n\n1. e4 e5 1-0', 'me');
  assert.equal(g.site, 'Lichess');
});
test('site: Lichess downloads are labeled Lichess', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'abcd1234', variant: 'standard', speed: 'blitz', status: 'resign', winner: 'white', pgn: '1. e4 e5 *',
    players: { white: { user: { name: 'Me' } }, black: { user: { name: 'R' } } } }) + '\n');
  const [g] = await lichessGames('me');
  assert.equal(g.site, 'Lichess');
  assert.equal(siteOf(g), 'Lichess');
});

/* ---------- Display name ---------- */
const g = (id, site, user) => ({ id, site, user });
test('name: the linked Chess.com username comes first', () => {
  assert.equal(displayName({ chesscom: { user: 'BenCC' }, lichess: { user: 'BenLi' } }, []), 'BenCC');
});
test('name: the linked Lichess username when no Chess.com account is linked', () => {
  assert.equal(displayName({ lichess: { user: 'BenLi' } }, [g('chesscom:1', 'Chess.com', 'GothamChess')]), 'BenLi');
});
test('name: a linked account wins over any imported games', () => {
  const games = Array.from({ length: 50 }, (_, i) => g(`chesscom:${i}`, 'Chess.com', 'GothamChess'));
  assert.equal(displayName({ chesscom: { user: 'BenCC' } }, games), 'BenCC');
});
test('name: no account linked: whoever played the first games imported, not the last import', () => {
  const seen = { 'chesscom:1': 100, 'chesscom:2': 200, 'chesscom:3': 300 };
  const games = [g('chesscom:3', 'Chess.com', 'GothamChess'), g('chesscom:1', 'Chess.com', 'Ben'), g('chesscom:2', 'Chess.com', 'GothamChess')];
  assert.equal(displayName({}, games, (id) => seen[id]), 'Ben');
});
test('name: no account linked: Chess.com games come before Lichess games', () => {
  const seen = { 'lichess:a': 1, 'chesscom:1': 50 };
  assert.equal(displayName({}, [g('lichess:a', 'Lichess', 'BenLi'), g('chesscom:1', 'Chess.com', 'BenCC')], (id) => seen[id]), 'BenCC');
});
test('name: no account linked and only Lichess games: the Lichess name', () => {
  assert.equal(displayName({}, [g('lichess:a', 'Lichess', 'BenLi')]), 'BenLi');
});
test('name: games from the Masters page never name you', () => {
  assert.equal(displayName({}, [g('master:chesscom:1', 'Chess.com', 'Hikaru')]), '');
});
test('name: PGN games and games without a player are skipped', () => {
  assert.equal(displayName({}, [g('pgn:1', 'PGN', 'Someone'), g('chesscom:1', 'Chess.com', '')]), '');
});
test('name: nothing known gives no name', () => {
  assert.equal(displayName(), '');
  assert.equal(displayName({}, []), '');
});

/* ---------- Your own title ---------- */
const gothamGame = (over = {}) => ({
  url: 'https://www.chess.com/game/live/9', uuid: 'u9', rules: 'chess', time_class: 'blitz', end_time: 1765900000,
  pgn: '[White "GothamChess"]\n[Black "Rival"]\n\n1. e4 e5 *', white: { username: 'GothamChess', result: 'win', rating: 2500 }, black: { username: 'Rival', result: 'resigned', rating: 2400 }, ...over,
});
function fakeChessCom(games) {
  globalThis.fetch = async (url) => (String(url).endsWith('/archives')
    ? json({ archives: ['https://api.chess.com/pub/player/gothamchess/games/2026/12'] })
    : json({ games }));
}
test('title: a Chess.com import saves the player\'s own title from the titled lists', async () => {
  fakeChessCom([gothamGame()]);
  const [game] = await chessComGames('GothamChess', { titled: new Map([['gothamchess', 'IM'], ['rival', 'FM']]) });
  assert.equal(game.userTitle, 'IM');
  assert.equal(game.opponentTitle, 'FM');
});
test('title: an untitled player gets no title field', async () => {
  fakeChessCom([gothamGame()]);
  const [game] = await chessComGames('GothamChess', { titled: new Map() });
  assert.equal('userTitle' in game, false);
});
test('title: a Lichess import saves the player\'s own title', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'abcd1234', variant: 'standard', speed: 'blitz', status: 'resign', winner: 'white', pgn: '1. e4 e5 *',
    players: { white: { user: { name: 'Me', title: 'IM' } }, black: { user: { name: 'R', title: 'GM' } } } }) + '\n');
  const [game] = await lichessGames('me');
  assert.deepEqual([game.userTitle, game.opponentTitle], ['IM', 'GM']);
});
test('title: a Lichess BOT title is left out', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'abcd1234', variant: 'standard', speed: 'blitz', status: 'resign', winner: 'white', pgn: '1. e4 e5 *',
    players: { white: { user: { name: 'Me', title: 'BOT' } }, black: { user: { name: 'R' } } } }) + '\n');
  const [game] = await lichessGames('me');
  assert.equal(game.userTitle, undefined);
});
test('title: a PGN import reads the player\'s own title tag', () => {
  const [game] = pgnGames('[Event "x"]\n[White "R"]\n[Black "Me"]\n[WhiteTitle "FM"]\n[BlackTitle "IM"]\n[Result "1-0"]\n\n1. e4 e5 1-0', 'me');
  assert.deepEqual([game.userColor, game.userTitle, game.opponentTitle], ['b', 'IM', 'FM']);
});
test('title: the saved game record keeps the player\'s title', () => {
  const rec = gameRecord({ site: 'Chess.com', userColor: 'w', user: 'GothamChess', userTitle: 'IM', opponent: 'R', pgn: '' }, {});
  assert.equal(rec.userTitle, 'IM');
});
test('title: your side of the puzzle shows your saved title', () => {
  const [you] = puzzlePlayers({ category: 'blunder', userColor: 'w', user: 'GothamChess', userTitle: 'IM', opponent: 'R', site: 'Chess.com' });
  assert.deepEqual([you.name, you.title, you.you], ['GothamChess', 'IM', true]);
});
test('title: puzzles saved before titles were kept look the player up in Chess.com\'s lists', () => {
  setKnownTitled(new Map([['gothamchess', 'IM']]));
  const p = { category: 'blunder', userColor: 'b', user: 'GothamChess', opponent: 'R', site: 'Chess.com', gameUrl: 'https://www.chess.com/game/live/9' };
  assert.equal(userTitle(p), 'IM');
  const html = playersHtml(p, { esc });
  assert.match(html, /<abbr class="ttl ttl-im" title="International Master">IM<\/abbr> GothamChess/);
});
test('title: the game record\'s title is used when the puzzle has none', () => {
  assert.equal(userTitle({ user: 'X', site: 'Lichess' }, { userTitle: 'GM' }), 'GM');
});
test('title: Chess.com\'s lists are not used for a Lichess game', () => {
  setKnownTitled(new Map([['gothamchess', 'IM']]));
  assert.equal(userTitle({ user: 'GothamChess', site: 'Lichess', gameUrl: 'https://lichess.org/abcd1234' }), '');
});
test('title: an untitled player shows no badge on their side', () => {
  const html = playersHtml({ category: 'blunder', userColor: 'w', user: 'Ben', opponent: 'R', site: 'Chess.com' }, { esc });
  assert.equal((html.match(/class="ttl/g) || []).length, 0);
});
