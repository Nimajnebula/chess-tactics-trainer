// Game downloads, with fetch replaced by canned API answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chessComGames, lichessGames, pgnGames } from '../js/importers.js';

const PGN = '[Event "Live"]\n[White "Me"]\n[Black "You"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';
const realFetch = globalThis.fetch;
let calls = [];
function mockFetch(handler) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const r = await handler(String(url));
    const status = r.status ?? 200;
    return { status, ok: status < 400, json: async () => r.json, text: async () => r.text };
  };
}
test.afterEach(() => { globalThis.fetch = realFetch; });

const ccGame = (n, extra = {}) => ({
  url: `https://www.chess.com/game/live/${n}`, uuid: `u${n}`, pgn: PGN, rules: 'chess', time_class: 'blitz', end_time: 1700000000 + n,
  white: { username: 'Me', result: 'win' }, black: { username: 'You', result: 'checkmated' }, ...extra,
});
function chessCom(months) {
  mockFetch((url) => url.endsWith('/archives')
    ? { json: { archives: Object.keys(months) } }
    : { json: { games: months[url] } });
}

test('Chess.com: reads games and the player colour', async () => {
  chessCom({ m1: [ccGame(1)] });
  const [g] = await chessComGames('Me');
  assert.equal(g.id, 'chesscom:u1');
  assert.equal(g.userColor, 'w');
  assert.equal(g.opponent, 'You');
  assert.equal(g.site, 'Chess.com');
});
test('Chess.com: username matching ignores case and spaces', async () => {
  chessCom({ m1: [ccGame(1)] });
  const [g] = await chessComGames('  yOU ');
  assert.equal(g.userColor, 'b');
  assert.equal(g.opponent, 'Me');
});
test('Chess.com: lowercases the username in the URL', async () => {
  chessCom({ m1: [ccGame(1)] });
  await chessComGames('MagnusCarlsen');
  assert.match(calls[0].url, /player\/magnuscarlsen\/games\/archives$/);
});
test('Chess.com: newest games first', async () => {
  chessCom({ m1: [ccGame(1)], m2: [ccGame(2), ccGame(3)] });
  const gs = await chessComGames('Me');
  assert.deepEqual(gs.map((g) => g.id), ['chesscom:u3', 'chesscom:u2', 'chesscom:u1']);
});
test('Chess.com: stops at max', async () => {
  chessCom({ m1: [ccGame(1)], m2: [ccGame(2), ccGame(3)] });
  const gs = await chessComGames('Me', { max: 2 });
  assert.equal(gs.length, 2);
  assert.equal(calls.length, 2, 'the older month is never downloaded');
});
test('Chess.com: filters by time control', async () => {
  chessCom({ m1: [ccGame(1), ccGame(2, { time_class: 'rapid' })] });
  const gs = await chessComGames('Me', { timeClass: 'rapid' });
  assert.deepEqual(gs.map((g) => g.id), ['chesscom:u2']);
});
test('Chess.com: skips variants and games without PGN', async () => {
  chessCom({ m1: [ccGame(1, { rules: 'chess960' }), ccGame(2, { pgn: '' }), ccGame(3)] });
  const gs = await chessComGames('Me');
  assert.deepEqual(gs.map((g) => g.id), ['chesscom:u3']);
});
test('Chess.com: dates are milliseconds', async () => {
  chessCom({ m1: [ccGame(1)] });
  const [g] = await chessComGames('Me');
  assert.equal(g.date, 1700000001000);
});
test('Chess.com: unknown player gives a clear error', async () => {
  mockFetch(() => ({ status: 404 }));
  await assert.rejects(chessComGames('nobody'), /No player with that username/);
});
test('Chess.com: rate limiting gives a clear error', async () => {
  mockFetch(() => ({ status: 429 }));
  await assert.rejects(chessComGames('Me'), /rate-limiting/);
});
test('Chess.com: other failures show the status', async () => {
  mockFetch(() => ({ status: 500 }));
  await assert.rejects(chessComGames('Me'), /\(500\)/);
});
test('Chess.com: a player with no archives has no games', async () => {
  mockFetch(() => ({ json: {} }));
  assert.deepEqual(await chessComGames('Me'), []);
});

const liGame = (id, extra = {}) => JSON.stringify({
  id, variant: 'standard', pgn: PGN, speed: 'blitz', createdAt: 1700000000000, winner: 'white',
  players: { white: { user: { name: 'Me' } }, black: { user: { name: 'You' } } }, ...extra,
});
test('Lichess: reads NDJSON games', async () => {
  mockFetch(() => ({ text: [liGame('a1'), liGame('a2')].join('\n') + '\n' }));
  const gs = await lichessGames('Me');
  assert.deepEqual(gs.map((g) => g.id), ['lichess:a1', 'lichess:a2']);
  assert.equal(gs[0].result, 'win');
});
test('Lichess: black games link to the black side', async () => {
  mockFetch(() => ({ text: liGame('b1') }));
  const [g] = await lichessGames('you');
  assert.equal(g.userColor, 'b');
  assert.equal(g.url, 'https://lichess.org/b1/black');
  assert.equal(g.result, 'loss');
});
test('Lichess: draws are draws', async () => {
  mockFetch(() => ({ text: liGame('d1', { winner: undefined }) }));
  assert.equal((await lichessGames('Me'))[0].result, 'draw');
});
test('Lichess: skips variants', async () => {
  mockFetch(() => ({ text: [liGame('v1', { variant: 'atomic' }), liGame('v2')].join('\n') }));
  assert.deepEqual((await lichessGames('Me')).map((g) => g.id), ['lichess:v2']);
});
test('Lichess: names a computer opponent', async () => {
  mockFetch(() => ({ text: liGame('c1', { players: { white: { user: { name: 'Me' } }, black: { aiLevel: 5 } } }) }));
  assert.equal((await lichessGames('Me'))[0].opponent, 'Stockfish level 5');
});
test('Lichess: asks for the right time control', async () => {
  mockFetch(() => ({ text: '' }));
  await lichessGames('Me', { max: 7, timeClass: 'daily' });
  assert.match(calls[0].url, /perfType=correspondence/);
  assert.match(calls[0].url, /max=7/);
});
test('Lichess: no time-control filter for "all"', async () => {
  mockFetch(() => ({ text: '' }));
  await lichessGames('Me');
  assert.doesNotMatch(calls[0].url, /perfType/);
});

test('PGN: splits several games', () => {
  const gs = pgnGames(`${PGN}\n\n${PGN.replace('"Me"', '"Other"')}`, '');
  assert.equal(gs.length, 2);
});
test('PGN: finds the player by name', () => assert.equal(pgnGames(PGN, 'you')[0].userColor, 'b'));
test('PGN: with no name, plays White', () => assert.equal(pgnGames(PGN, '')[0].userColor, 'w'));
test('PGN: the same game gets the same id', () => assert.equal(pgnGames(PGN, '')[0].id, pgnGames(PGN, 'x')[0].id));
test('PGN: different games get different ids', () =>
  assert.notEqual(pgnGames(PGN, '')[0].id, pgnGames(PGN.replace('Qxf7#', 'Qxf7'), '')[0].id));
test('PGN: reads the date header', () => {
  const g = pgnGames(PGN.replace('[White', '[Date "2024.05.06"]\n[White'), '')[0];
  assert.equal(new Date(g.date).getUTCFullYear(), 2024);
});
test('PGN: recognises a Lichess link', () => {
  const g = pgnGames(PGN.replace('[White', '[Site "https://lichess.org/abc"]\n[White'), '')[0];
  assert.equal(g.site, 'Lichess');
  assert.equal(g.url, 'https://lichess.org/abc');
});
test('PGN: handles Windows line endings', () => assert.equal(pgnGames(`${PGN}\r\n\r\n${PGN}`.replace(/\n/g, '\r\n'), '').length, 2));
test('PGN: empty text has no games', () => assert.deepEqual(pgnGames('   ', ''), []));
