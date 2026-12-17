// Chess.com's own accuracy: kept on import, looked up again later, and shown instead of ours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chessComGames, accuraciesOf, chessComAccuracies } from '../js/importers.js';
import { shownAccuracy } from '../js/review.js';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const url = 'https://www.chess.com/game/live/189865713914';
const pgn = '[Event "Live Chess"]\n[White "shkaba1"]\n[Black "nimajnebula125"]\n[Result "0-1"]\n[EndDate "2026.12.16"]\n\n1. e4 c6 0-1';
const ccGame = (over = {}) => ({ url, uuid: 'u1', rules: 'chess', time_class: 'blitz', end_time: 1797453330, pgn,
  white: { username: 'shkaba1', result: 'timeout' }, black: { username: 'nimajnebula125', result: 'win' }, ...over });

test('accuraciesOf reads Chess.com\'s numbers', () => {
  assert.deepEqual(accuraciesOf({ accuracies: { white: 85.56, black: 81.17 } }), { accuracies: { w: 85.56, b: 81.17, site: 'Chess.com' } });
});
test('accuraciesOf gives nothing for a game not reviewed on Chess.com', () => {
  assert.deepEqual(accuraciesOf({}), {});
  assert.deepEqual(accuraciesOf(null), {});
  assert.deepEqual(accuraciesOf({ accuracies: { white: 80 } }), {}, 'both sides are needed');
  assert.deepEqual(accuraciesOf({ accuracies: { white: 'x', black: 70 } }), {});
});
test('import keeps Chess.com\'s accuracy when the game has one', async () => {
  globalThis.fetch = async (u) => (String(u).endsWith('/archives')
    ? json({ archives: ['https://api.chess.com/pub/player/nimajnebula125/games/2026/12'] })
    : json({ games: [ccGame({ accuracies: { white: 85.56, black: 81.17 } }), ccGame({ url: url + '0', uuid: 'u2' })] }));
  const games = await chessComGames('nimajnebula125');
  const a = games.find((g) => g.url === url);
  const b = games.find((g) => g.url !== url);
  assert.deepEqual(a.accuracies, { w: 85.56, b: 81.17, site: 'Chess.com' });
  assert.equal(b.accuracies, undefined);
});
test('a game is looked up again in its month for an accuracy added later', async () => {
  let asked = null;
  globalThis.fetch = async (u) => { asked = String(u); return json({ games: [ccGame({ accuracies: { white: 85.56, black: 81.17 } })] }); };
  const acc = await chessComAccuracies({ url, pgn, userColor: 'b' });
  assert.deepEqual(acc, { w: 85.56, b: 81.17, site: 'Chess.com' });
  assert.equal(asked, 'https://api.chess.com/pub/player/nimajnebula125/games/2026/12');
});
test('the lookup falls back to the game date for the month', async () => {
  let asked = null;
  globalThis.fetch = async (u) => { asked = String(u); return json({ games: [] }); };
  const acc = await chessComAccuracies({ url, pgn: '[White "a"]\n[Black "b"]\n\n*', userColor: 'w', date: Date.UTC(2026, 10, 3) });
  assert.equal(acc, null);
  assert.equal(asked, 'https://api.chess.com/pub/player/a/games/2026/11');
});
test('no lookup for games that are not from Chess.com', async () => {
  globalThis.fetch = async () => { throw new Error('should not fetch'); };
  assert.equal(await chessComAccuracies({ url: 'https://lichess.org/abc', pgn }), null);
  assert.equal(await chessComAccuracies({ url: null, pgn }), null);
  assert.equal(await chessComAccuracies(null), null);
});
test('a reviewed-later game still not reviewed gives null', async () => {
  globalThis.fetch = async () => json({ games: [ccGame()] });
  assert.equal(await chessComAccuracies({ url, pgn, userColor: 'w' }), null);
});
test('Chess.com\'s accuracy is shown when there is one, rounded to a tenth', () => {
  assert.deepEqual(shownAccuracy(77.7, { w: 85.56, b: 81.17, site: 'Chess.com' }, 'b'), { value: 81.2, source: 'chesscom', lichess: 77.7 });
  assert.deepEqual(shownAccuracy(null, { w: 90, b: 80, site: 'Chess.com' }, 'w'), { value: 90, source: 'chesscom', lichess: null });
});
test('Lichess\'s formula is shown otherwise', () => {
  assert.deepEqual(shownAccuracy(77.7, undefined, 'w'), { value: 77.7, source: 'formula', lichess: 77.7 });
  assert.deepEqual(shownAccuracy(null, null, 'b'), { value: null, source: 'formula', lichess: null });
});
