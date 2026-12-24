// The opening book: names by position, book moves, and what the feedback says about them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { readBook, loadBook, bookAt, bookMoves, gameBook, bookBest, positionKey } from '../js/opening-book.js';
import { openingIdea, ideaKeys } from '../js/opening-ideas.js';
import { coachText } from '../js/coach.js';
import { gradeMoves, gameMoves } from '../js/review.js';

const raw = JSON.parse(fs.readFileSync(new URL('../data/openings/book.json', import.meta.url), 'utf8'));
const book = readBook(raw);
const play = (pgn) => gameMoves(`${pgn} *`).moves;
const words = (pgn) => gameBook(book, play(pgn));

test('the book holds every named opening position', () => {
  assert.ok(raw.names.length > 3000); assert.ok(book.size > 7500);
  assert.match(raw.source, /CC0/);
  for (const v of book.values()) assert.ok(v.name && v.lines > 0);
});
test('openings are named by position', () => {
  const name = (pgn) => bookAt(book, play(pgn).at(-1).after)?.name;
  assert.equal(name('1. e4 e5 2. Nf3 Nc6 3. Bb5'), 'Ruy Lopez');
  assert.equal(name('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6'), 'Sicilian Defense: Najdorf Variation');
  assert.equal(name('1. d4 d5 2. c4 e6'), "Queen's Gambit Declined");
  assert.equal(name('1. c4 e6 2. d4 d5'), "Queen's Gambit Declined", 'another move order, the same opening');
  assert.equal(name('1. a4 a5 2. h4 h5 3. Ra3 Ra6'), undefined);
});
test('the key ignores move counters but not the side to move', () => {
  const f = new Chess().fen();
  assert.equal(positionKey(f), positionKey(f.replace('0 1', '5 9')));
  assert.notEqual(positionKey(f), positionKey(f.replace(' w ', ' b ')));
});
test('book moves in a position, the best known first', () => {
  const m = bookMoves(book, new Chess().fen());
  assert.equal(m[0].san, 'e4'); assert.equal(m[1].san, 'd4'); assert.ok(m.length >= 18);
  assert.deepEqual(bookMoves(book, '4k3/8/8/8/8/8/8/4K3 w - - 0 1'), []);
});
test('a book move names its opening and says once what it is about', () => {
  const t = words('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4');
  assert.match(t[4].text, /^This is the Ruy Lopez\. White's bishop leans on the knight/);
  assert.equal(t[5].text, 'This is the Ruy Lopez: Morphy Defense.', 'the idea is not repeated');
  assert.ok(t.every((x) => x.book));
});
test('leaving the book names the moves that are known', () => {
  const t = words('1. e4 e5 2. Nf3 Nc6 3. Bb5 h5 4. O-O');
  assert.equal(t[5].book, false);
  assert.equal(t[5].text, 'This leaves the named opening lines.');
  assert.match(t[5].left, /^In the Ruy Lopez, they go on with a6 \(Morphy Defense\), .+ or .+\.$/);
  assert.equal(t[6].text, '', 'nothing more after that');
});
test('another move order back into the book is still book', () => {
  const t = words('1. e4 e6 2. Nf3 d5 3. exd5 exd5 4. d4');
  assert.ok(t.every((x) => x.book));
  assert.match(t[4].text, /another order here, on the way to the French Defense: Exchange Variation/);
});
test('a game from a set-up position has no opening', () => {
  const c = new Chess('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'); c.move('e4');
  assert.deepEqual(gameBook(book, c.history({ verbose: true })), [{ book: false, name: '', text: '' }]);
  assert.deepEqual(gameBook(book, []), []);
});
test('ideas belong to real openings, and variations find theirs', () => {
  for (const k of ideaKeys) assert.ok(raw.names.some((n) => n.startsWith(k)), k);
  assert.equal(openingIdea('Italian Game: Evans Gambit, Main Line'), openingIdea('Italian Game: Evans Gambit'));
  assert.equal(openingIdea("King's Gambit Accepted: Fischer Defense"), openingIdea("King's Gambit"));
  assert.notEqual(openingIdea("Queen's Gambit Declined"), openingIdea("Queen's Gambit"));
  assert.equal(openingIdea('Zaire Defense'), ''); assert.equal(openingIdea(undefined), '');
  for (const k of ideaKeys) assert.doesNotMatch(openingIdea(k), /defence|colour|centre|practise|favour/i, 'American spelling');
});
test('book moves are graded as book, unless they cost real winning chances', () => {
  const moves = play('1. e4 e5 2. Nf3');
  const ev = (win, pv) => ({ win, lines: [{ pv: [pv], cp: 0, win }, { pv: ['a2a3'], cp: 0, win: win - 2 }] });
  const known = [true, true, true];
  assert.deepEqual(gradeMoves(moves, [ev(52, 'd2d4'), ev(48, 'c7c5'), ev(52, 'd2d4'), ev(48, 'b8c6')], { known }).map((g) => g.grade), ['book', 'book', 'book']);
  assert.equal(gradeMoves(moves, [ev(52, 'd2d4'), ev(70, 'c7c5')], { known })[0].grade, 'blunder');
});
test('the coach mentions the book for the best move', () => {
  const m = play('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6');
  const fen = m[5].before;
  assert.deepEqual(bookBest(book, fen, 'a7a6'), { opening: 'Ruy Lopez', known: true, name: 'Ruy Lopez: Morphy Defense' });
  assert.equal(bookBest(book, '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2'), null);
  const best = { fen, line: ['a7a6', 'b5a4'] };
  const t = coachText({ best, book: bookBest(book, fen, 'a7a6'), intro: true }).best;
  assert.match(t, /^This is from the Ruy Lopez\. a6 .*book move.*, the Ruy Lopez: Morphy Defense\.$/);
  assert.doesNotMatch(coachText({ best, book: bookBest(book, fen, 'h7h5') }).best, /book/);
});
test('the book is asked for once, and again after a failure', async () => {
  let n = 0;
  await assert.rejects(loadBook(async () => { n++; return { ok: false }; }));
  await new Promise((r) => setTimeout(r));
  const ok = async () => { n++; return { ok: true, json: async () => raw }; };
  const [a, b] = await Promise.all([loadBook(ok), loadBook(ok)]);
  assert.equal(a, b); assert.equal(n, 2); assert.equal(a.size, book.size);
});
