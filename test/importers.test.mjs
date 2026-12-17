// Game download and parsing, with the Chess.com and Lichess APIs faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chessComGames, lichessGames, pgnGames } from '../js/importers.js';
import { userResult, openingInfo, openingLabel } from '../js/openings.js';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const pgn = (w, b, r, extra = '') => `[Event "Live Chess"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${r}"]\n${extra}[ECO "C65"]\n\n1. e4 e5 ${r}`;
const ccGame = (n, w, b, wr, br, over = {}) => ({
  url: `https://www.chess.com/game/live/${n}`, uuid: `u${n}`, rules: 'chess', time_class: 'blitz', end_time: 1765900000 + n,
  eco: 'https://www.chess.com/openings/Ruy-Lopez-Opening-Berlin-Defense-4.O-O', pgn: pgn(w, b, '*'),
  white: { username: w, result: wr }, black: { username: b, result: br }, ...over,
});
function fakeChessCom(games) {
  globalThis.fetch = async (url) => (String(url).endsWith('/archives')
    ? json({ archives: ['https://api.chess.com/pub/player/me/games/2026/11', 'https://api.chess.com/pub/player/me/games/2026/12'] })
    : String(url).endsWith('/12') ? json({ games }) : json({ games: [] }));
}

test('chess.com: win as white', async () => {
  fakeChessCom([ccGame(1, 'Me', 'Rival', 'win', 'checkmated')]);
  const [g] = await chessComGames('me');
  assert.deepEqual([g.userColor, g.result, g.how, g.opponent], ['w', 'win', 'checkmated', 'Rival']);
  assert.equal(userResult(g), 'win');
});
test('chess.com: loss on time as black', async () => {
  fakeChessCom([ccGame(2, 'Rival', 'ME', 'win', 'timeout')]);
  const [g] = await chessComGames('me');
  assert.deepEqual([g.userColor, g.result, g.how], ['b', 'timeout', 'timeout']);
  assert.equal(userResult(g), 'loss');
});
for (const code of ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']) {
  test(`chess.com: ${code} is a draw`, async () => {
    fakeChessCom([ccGame(3, 'Me', 'Rival', code, code)]);
    const [g] = await chessComGames('me');
    assert.equal(userResult(g), 'draw');
  });
}
for (const code of ['resigned', 'checkmated', 'abandoned', 'timeout']) {
  test(`chess.com: ${code} is a loss`, async () => {
    fakeChessCom([ccGame(4, 'Me', 'Rival', code, 'win')]);
    const [g] = await chessComGames('me');
    assert.equal(userResult(g), 'loss');
    assert.equal(g.how, code);
  });
}
test('chess.com: opening comes from the eco URL', async () => {
  fakeChessCom([ccGame(5, 'Me', 'Rival', 'win', 'resigned')]);
  const [g] = await chessComGames('me');
  assert.equal(openingInfo(g).name, 'Ruy Lopez: Berlin Defense');
  assert.equal(openingInfo(g).eco, 'C65');
  assert.equal(openingLabel({ opening: openingInfo(g) }), 'Ruy Lopez');
});
test('chess.com: variants and games without PGN are skipped', async () => {
  fakeChessCom([ccGame(6, 'Me', 'R', 'win', 'resigned', { rules: 'chess960' }), ccGame(7, 'Me', 'R', 'win', 'resigned', { pgn: '' }), ccGame(8, 'Me', 'R', 'win', 'resigned')]);
  const gs = await chessComGames('me');
  assert.deepEqual(gs.map((g) => g.url.split('/').pop()), ['8']);
});
test('chess.com: time control filter', async () => {
  fakeChessCom([ccGame(9, 'Me', 'R', 'win', 'resigned', { time_class: 'rapid' }), ccGame(10, 'Me', 'R', 'win', 'resigned')]);
  const gs = await chessComGames('me', { timeClass: 'rapid' });
  assert.deepEqual(gs.map((g) => g.timeClass), ['rapid']);
});
test('chess.com: max limits the count, newest first', async () => {
  fakeChessCom([1, 2, 3, 4, 5].map((n) => ccGame(n, 'Me', 'R', 'win', 'resigned')));
  const gs = await chessComGames('me', { max: 2 });
  assert.deepEqual(gs.map((g) => g.url.split('/').pop()), ['5', '4']);
});
test('chess.com: unknown user gives a clear error', async () => {
  globalThis.fetch = async () => json({}, 404);
  await assert.rejects(chessComGames('nobody'), /No player/);
});
test('chess.com: rate limit gives a clear error', async () => {
  globalThis.fetch = async () => json({}, 429);
  await assert.rejects(chessComGames('me'), /rate-limiting/);
});

function fakeLichess(games) {
  globalThis.fetch = async () => new Response(games.map((g) => JSON.stringify(g)).join('\n') + '\n');
}
const liGame = (id, over = {}) => ({
  id, variant: 'standard', speed: 'blitz', createdAt: 1765900000000, status: 'resign', winner: 'white', pgn: '1. e4 e5 *',
  players: { white: { user: { name: 'Me' } }, black: { user: { name: 'Rival' } } },
  opening: { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation, English Attack' }, ...over,
});
test('lichess: win as white', async () => {
  fakeLichess([liGame('a')]);
  const [g] = await lichessGames('me');
  assert.deepEqual([g.userColor, g.result, g.how], ['w', 'win', 'resign']);
});
test('lichess: loss as black', async () => {
  fakeLichess([liGame('b', { players: { white: { user: { name: 'Rival' } }, black: { user: { name: 'me' } } } })]);
  const [g] = await lichessGames('me');
  assert.deepEqual([g.userColor, g.result], ['b', 'loss']);
  assert.match(g.url, /\/black$/);
});
for (const status of ['draw', 'stalemate', 'outoftime', 'timeout']) {
  test(`lichess: no winner with status ${status} is a draw`, async () => {
    fakeLichess([liGame('c', { winner: undefined, status })]);
    const [g] = await lichessGames('me');
    assert.equal(g.result, 'draw');
  });
}
for (const status of ['aborted', 'started', 'noStart']) {
  test(`lichess: unfinished game (${status}) has no result`, async () => {
    fakeLichess([liGame('d', { winner: undefined, status })]);
    const [g] = await lichessGames('me');
    assert.equal(userResult(g), null);
  });
}
test('lichess: opening name and family', async () => {
  fakeLichess([liGame('e')]);
  const [g] = await lichessGames('me');
  assert.equal(openingLabel({ opening: openingInfo(g) }, 'family'), 'Sicilian Defense');
  assert.equal(openingLabel({ opening: openingInfo(g) }, 'variation'), 'Sicilian Defense: Najdorf Variation');
});
test('lichess: variants are skipped', async () => {
  fakeLichess([liGame('f', { variant: 'chess960' }), liGame('g')]);
  assert.deepEqual((await lichessGames('me')).map((g) => g.id), ['lichess:g']);
});
test('lichess: games against the computer name the level', async () => {
  fakeLichess([liGame('h', { players: { white: { user: { name: 'Me' } }, black: { aiLevel: 4 } } })]);
  assert.equal((await lichessGames('me'))[0].opponent, 'Stockfish level 4');
});
test('lichess: time control maps to perfType', async () => {
  let asked = '';
  globalThis.fetch = async (url) => { asked = String(url); return new Response(''); };
  await lichessGames('me', { timeClass: 'daily' });
  assert.match(asked, /perfType=correspondence/);
  assert.match(asked, /opening=true/);
});

test('pgn: result from the Result tag for white', () => {
  const [g] = pgnGames(pgn('Me', 'Rival', '1-0'), 'me');
  assert.equal(userResult(g), 'win');
});
test('pgn: result from the Result tag for black', () => {
  const [g] = pgnGames(pgn('Rival', 'Me', '1-0'), 'me');
  assert.deepEqual([g.userColor, userResult(g)], ['b', 'loss']);
});
test('pgn: draw', () => assert.equal(userResult(pgnGames(pgn('Me', 'R', '1/2-1/2'), 'me')[0]), 'draw'));
test('pgn: several games split apart', () => {
  const gs = pgnGames(`${pgn('Me', 'A', '1-0')}\n\n${pgn('B', 'Me', '1-0')}`, 'me');
  assert.deepEqual(gs.map((g) => g.opponent), ['A', 'B']);
});
test('pgn: Opening and Termination tags are used', () => {
  const [g] = pgnGames(pgn('Me', 'R', '0-1', '[Opening "French Defense: Winawer Variation"]\n[Termination "Rival won on time"]\n'), 'me');
  assert.equal(openingInfo(g).name, 'French Defense: Winawer Variation');
  assert.match(g.how, /on time/);
});
test('pgn: ECOUrl tag from a chess.com download is used', () => {
  const [g] = pgnGames(pgn('Me', 'R', '0-1', '[ECOUrl "https://www.chess.com/openings/Scandinavian-Defense-Mieses-Kotroc-Variation"]\n'), 'me');
  assert.equal(openingInfo(g).name, 'Scandinavian Defense: Mieses Kotroc Variation');
});

// Opponent titles.
test('chess.com: opponent title comes from the titled-player lists', async () => {
  fakeChessCom([ccGame(30, 'Me', 'Hikaru', 'win', 'resigned'), ccGame(31, 'BotezLive', 'me', 'win', 'resigned'), ccGame(32, 'me', 'Nobody', 'win', 'resigned')]);
  const titled = new Map([['hikaru', 'GM'], ['botezlive', 'WFM']]);
  const gs = await chessComGames('me', { titled });
  assert.deepEqual(gs.map((g) => [g.opponent, g.opponentTitle]), [['Nobody', ''], ['BotezLive', 'WFM'], ['Hikaru', 'GM']]);
});
test('chess.com: no titled lists means no titles', async () => {
  fakeChessCom([ccGame(33, 'Me', 'Hikaru', 'win', 'resigned')]);
  const [g] = await chessComGames('me');
  assert.equal(g.opponentTitle, '');
});
test('lichess: opponent title comes with the game', async () => {
  fakeLichess([liGame('t1', { players: { white: { user: { name: 'Me' } }, black: { user: { name: 'DrNykterstein', title: 'GM' } } } }),
    liGame('t2', { players: { white: { user: { name: 'SomeNM', title: 'nm' } }, black: { user: { name: 'me' } } } }),
    liGame('t3', { players: { white: { user: { name: 'me' } }, black: { user: { name: 'maia1', title: 'BOT' } } } })]);
  const gs = await lichessGames('me');
  assert.deepEqual(gs.map((g) => g.opponentTitle), ['GM', 'NM', '']);
});
test('pgn: opponent title from WhiteTitle / BlackTitle tags', () => {
  const [a] = pgnGames(pgn('Me', 'Carlsen', '1-0', '[BlackTitle "GM"]\n[WhiteTitle "FM"]\n'), 'me');
  const [b] = pgnGames(pgn('Polgar', 'Me', '1-0', '[WhiteTitle "WGM"]\n'), 'me');
  const [c] = pgnGames(pgn('Me', 'Rival', '1-0'), 'me');
  assert.deepEqual([a.opponentTitle, b.opponentTitle, c.opponentTitle], ['GM', 'WGM', '']);
});

test('chess.com: ratings for you and your opponent', async () => {
  fakeChessCom([ccGame(9, 'Rival', 'Me', 'win', 'resigned', { white: { username: 'Rival', result: 'win', rating: 1650 }, black: { username: 'Me', result: 'resigned', rating: 1500 } })]);
  const [g] = await chessComGames('me');
  assert.deepEqual([g.myRating, g.oppRating], [1500, 1650]);
});
test('lichess: ratings for you and your opponent', async () => {
  fakeLichess([liGame('r', { players: { white: { user: { name: 'Me' }, rating: 1720 }, black: { user: { name: 'Rival' }, rating: 1801 } } })]);
  const [g] = await lichessGames('me');
  assert.deepEqual([g.myRating, g.oppRating], [1720, 1801]);
});
test('lichess: a game without ratings has none', async () => {
  fakeLichess([liGame('n')]);
  const [g] = await lichessGames('me');
  assert.equal('myRating' in g, false);
});
