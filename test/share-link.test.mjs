// Send a puzzle to a friend: what a link holds, and that nothing in one is trusted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { puzzleCode, puzzleLink, readPuzzle, cleanName, sentLine, sentDone, shareText } from '../js/share-link.js';
import { MAX_SOLUTION } from '../js/daily.js';
import { basicPuzzles } from '../js/basics.js';

const P = { id: 'chesscom:1#13', gameId: 'chesscom:1', gameUrl: 'https://www.chess.com/game/live/1', opponent: 'SecretRival', user: 'Ben', fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', category: 'blunder', userColor: 'w', lastMove: 'b8a8', mate: null, moveNo: 18, bestWin: 98, playedWin: 30 };
const pack = (row) => Buffer.from(JSON.stringify(row)).toString('base64url');
const row = (x = {}) => { const r = [1, P.fen, P.solution.join(' '), 0, '', 0, 18, 98, 30, 'Ben', 'Nf4']; for (const [i, v] of Object.entries(x)) r[i] = v; return r; };

test('a puzzle comes out of its link as it went in', () => {
  const q = readPuzzle(puzzleCode(P, 'Ben'));
  for (const k of ['fen', 'solution', 'bestSan', 'playedSan', 'category', 'userColor', 'lastMove', 'mate', 'moveNo', 'bestWin', 'playedWin']) assert.deepEqual(q[k], P[k], k);
  assert.equal(q.by, 'Ben');
  assert.ok(q.sent && q.community && q.id.startsWith('sent:'));
  assert.ok(q.themes.includes('fork'));
});
test('the opponent, the game and its address are not in the link', () => {
  const text = Buffer.from(puzzleCode(P, 'Ben'), 'base64url').toString();
  assert.doesNotMatch(text, /SecretRival|chess\.com|chesscom/);
});
test('the link holds only characters chats keep, and drops an old #', () => {
  const url = puzzleLink(P, 'Zoë', 'https://site.test/app/#train');
  assert.match(url, /^https:\/\/site\.test\/app\/#p\/[A-Za-z0-9_-]+$/);
  assert.ok(url.length < 300);
  assert.equal(readPuzzle(url.split('#p/')[1]).by, 'Zoë');
});
test('the same puzzle always gets the same id, another one another', () => {
  assert.equal(readPuzzle(puzzleCode(P, 'A')).id, readPuzzle(puzzleCode(P, 'B')).id);
  assert.notEqual(readPuzzle(puzzleCode({ ...P, solution: ['d5c7'] })).id, readPuzzle(puzzleCode(P)).id);
});
test('a master game, a basic puzzle and another player\'s puzzle name nobody', () => {
  for (const x of [{ category: 'master', playedSan: 'Nc7+' }, { category: 'basic' }, { community: true }]) {
    const q = readPuzzle(puzzleCode({ ...P, ...x }, 'Ben'));
    assert.deepEqual([q.by, q.playedSan], ['', null]);
    assert.equal(sentLine(q), 'A friend sent you this one. Can you find it?');
    assert.equal(sentDone(q), '');
  }
});
test('every basic puzzle can be sent', () => {
  for (const p of basicPuzzles()) { const q = readPuzzle(puzzleCode(p)); assert.equal(q?.bestSan, p.bestSan, p.id); assert.equal(q.mate, p.mate || null); }
});
test('a mate puzzle keeps its mate count', () => {
  assert.equal(readPuzzle(puzzleCode({ ...P, fen: '7k/8/5K2/8/8/8/8/Q7 w - - 0 1', solution: ['f6f7'], mate: 2 })).mate, 2);
});
test('broken links give nothing, and never throw', () => {
  const good = puzzleCode(P);
  for (const x of [undefined, null, '', 'x', '%%%', good.slice(0, -20), good.slice(5), `${good}!!`, 'A'.repeat(5000), pack({}), pack([]), pack('hi'), pack(null), pack(row({ 0: 2 }))]) assert.equal(readPuzzle(x), null, String(x).slice(0, 30));
});
test('illegal positions and moves are refused', () => {
  for (const x of [{ 1: 'hello' }, { 1: 5 }, { 2: 'd5d6' }, { 2: '' }, { 2: 'd5c7 e8d7 c7a8 <b>' }, { 2: ['d5c7'] }, { 1: P.fen.replace(' w ', ' x ') }]) assert.equal(readPuzzle(pack(row(x))), null, JSON.stringify(x));
  const c = new Chess(), long = [];
  while (long.length <= MAX_SOLUTION) long.push(c.move(c.moves()[0]).lan);
  assert.equal(readPuzzle(pack(row({ 1: new Chess().fen(), 2: long.join(' ') }))), null);
});
test('numbers and moves that make no sense are left out', () => {
  const q = readPuzzle(pack(row({ 3: 99, 4: 'zz', 5: -3, 7: 900, 8: 'x', 10: 'Qh9' })));
  assert.deepEqual([q.category, q.lastMove, q.mate, q.bestWin, q.playedWin, q.playedSan], ['missed_win', null, null, null, null, null]);
});
test('a name cannot carry a page or a web address into the site', () => {
  assert.equal(cleanName('<img src=x onerror=alert(1)>'), 'img srcx onerroralert1');
  assert.equal(cleanName('https://evil.test/x'), 'httpsevil.testx');
  assert.equal(cleanName('x'.repeat(99)).length, 30);
  assert.equal(cleanName({}), '');
  assert.equal(readPuzzle(pack(row({ 9: '<b>Ben</b>' }))).by, 'bBenb');
});
test('the words before a puzzle give nothing away; the move played comes after it', () => {
  const q = readPuzzle(puzzleCode(P, 'Ben'));
  assert.equal(sentLine(q), 'Ben missed this one. Can you find it?');
  assert.equal(sentDone(q), 'Ben played Nf4 in the game.');
  assert.equal(shareText(q), 'Can you find the best move? White to play.');
  assert.equal(sentLine({ ...q, by: '' }), 'A friend missed this one. Can you find it?');
});
test('chats get a title, words and a picture of the right size', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const k of ['og:title', 'og:description', 'og:image', 'og:image:alt']) assert.match(html, new RegExp(`<meta property="${k}" content="[^"]+">`));
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /og:image" content="https:\/\/nimajnebula\.github\.io\/chess-tactics-trainer\/img\/share\.png"/);
  const png = readFileSync(new URL('../img/share.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 300000);
});
test('a friend\'s puzzle never moves your puzzle rating', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /const isRated = \(p\) => !isBasic\(p\) && !p\.sent/);
});
