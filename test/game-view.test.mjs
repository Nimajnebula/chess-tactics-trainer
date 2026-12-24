// Playing through a master game: addresses, reading Lichess's PGN, the graph and the move list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameHref, ownHref, readGameHref, idIn, readPgn, loadPgn } from '../js/master-games.js';
import { aboutGame, chancesOf, listHtml } from '../js/game-view.js';
import { followHtml } from '../js/opening-practice.js';
import { CLASSICS, classicPgn } from '../js/masters.js';
import { Chess } from '../js/vendor/chess.js';

const PGN = `[Event "Round 6: Alpha, Ana - Beta, Bo"]
[White "Alpha, Ana"]
[Black "Beta, Bo"]
[Result "0-1"]
[Date "2023.10.06"]
[Round "6.1"]
[BroadcastName "Test Cup 2023 | Open"]
[Annotator "Quote \\"Q\\""]

1. f3 { [%eval -0.7] [%clk 1:30:00] } { A note (with 1. e4 in it) } 1... e5 $1 { [%eval -0.65] } (1... d5 2. d4 (2. c4 e6) 2... c6) 2. g4?? { [%eval #-1] } 2... Qh4# 0-1`;

test('the address of a game carries the position', () => {
  assert.equal(gameHref({ id: 'abcd1234/efgh5678' }, 6), '#game/abcd1234/efgh5678/6');
  assert.equal(gameHref({ id: 'abcd1234/efgh5678' }), '#game/abcd1234/efgh5678');
  assert.equal(ownHref('opera', 3), '#game/m/opera/3');
});
test('the address is read back', () => {
  assert.deepEqual(readGameHref('#game/abcd1234/efgh5678/6'), { id: 'abcd1234/efgh5678', ply: 6 });
  assert.deepEqual(readGameHref('#game/abcd1234/efgh5678'), { id: 'abcd1234/efgh5678', ply: 0 });
  assert.deepEqual(readGameHref(ownHref('a b/c', 2)), { own: 'a b/c', ply: 2 });
});
for (const bad of ['', '#game', '#game/abcd1234', '#game/../x', '#game/abcd1234/efgh567', '#lines/w/e4', '#game/m/%E0%A4%A', '#game/abcd1234/<b>45678']) {
  test(`"${bad}" is not the address of a game`, () => assert.equal(readGameHref(bad), null));
}
test('a strange position in the address is the start', () => {
  for (const p of ['-1', 'x', '1e3', '99999']) assert.equal(readGameHref(`#game/abcd1234/efgh5678/${p}`).ply, 0);
});
test('the id in a broadcast address', () => {
  assert.equal(idIn('https://lichess.org/broadcast/some-cup/round-1/abcd1234/efgh5678'), 'abcd1234/efgh5678');
  for (const u of ['https://www.chess.com/game/live/1', 'https://evil.example/broadcast/a/b/abcd1234/efgh5678', null, '']) assert.equal(idIn(u), null);
});

test('a PGN from Lichess: tags, moves without side lines, and a score after each move', () => {
  const { tags, sans, scores } = readPgn(PGN);
  assert.equal(tags.White, 'Alpha, Ana');
  assert.equal(tags.Annotator, 'Quote "Q"');
  assert.deepEqual(sans, ['f3', 'e5', 'g4', 'Qh4#']);
  assert.deepEqual(scores, [{ cp: -70 }, { cp: -65 }, { mate: -1 }, null]);
});
test('a PGN without scores, or without moves', () => {
  assert.deepEqual(readPgn('1. e4 e5 2.Nf3 *'), { tags: {}, sans: ['e4', 'e5', 'Nf3'], scores: [null, null, null] });
  assert.deepEqual(readPgn('[White "A"]\n\n*').sans, []);
});
test('every famous game is read to its last move', () => {
  for (const g of CLASSICS) {
    const { sans } = readPgn(classicPgn(g)), c = new Chess();
    for (const s of sans) c.move(s);
    const whole = new Chess(); whole.loadPgn(classicPgn(g));
    assert.deepEqual(c.history(), whole.history(), g.id);
  }
});
test('what the page says about a game', () => {
  const a = aboutGame(readPgn(PGN).tags);
  assert.deepEqual([a.white, a.black, a.result], ['Ana Alpha', 'Bo Beta', '0-1']);
  assert.match(a.place, /^Test Cup.*round 6/);
  assert.equal(a.place.match(/2023/g).length, 1, 'the year is said once');
  assert.equal(aboutGame({}).result, '*');
});
test('the graph needs a score for every move', () => {
  const { scores } = readPgn(PGN);
  assert.equal(chancesOf(scores), null);
  const all = chancesOf(scores, 0);
  assert.equal(all.length, 5);
  assert.ok(all[0] > 50 && all[1] < 50);
  assert.deepEqual(all.slice(3), [0, 0]);
  assert.equal(chancesOf([]), null);
});
test('the list of moves marks the one on the board and escapes what it is given', () => {
  const html = listHtml(['e4', 'e5', 'Nf3'], 2);
  assert.equal(html.match(/data-ply/g).length, 3);
  assert.match(html, /class="rv-mv on" aria-current="true" data-ply="2">e5</);
  assert.match(html, /2\.<\/span>/);
  assert.doesNotMatch(listHtml(['<img>'], 0), /<img>/);
});
test('Opening practice opens its games on this site', () => {
  const html = followHtml({ count: 1, ply: 6, games: [{ id: 'abcd1234/efgh5678', white: 'A', black: 'B', year: 2024, result: 1, event: 'Cup' }] });
  assert.match(html, /href="#game\/abcd1234\/efgh5678\/6"/);
  assert.doesNotMatch(html, /lichess|_blank/);
});
test('a game is asked for once, and again after a failure', async () => {
  let n = 0;
  const good = async (url) => { n++; assert.equal(url, 'https://lichess.org/api/study/aaaa1111/bbbb2222.pgn?variations=false'); return { ok: true, text: async () => PGN }; };
  await assert.rejects(loadPgn('aaaa1111/bbbb2222', async () => ({ ok: false, status: 429 })), { status: 429 });
  assert.equal(await loadPgn('aaaa1111/bbbb2222', good), PGN);
  await loadPgn('aaaa1111/bbbb2222', good);
  assert.equal(n, 1);
});
