// Practice your openings: where a line starts, whose turn it is, the words, and what is saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { readBook, bookAt, positionKey } from '../js/opening-book.js';
import { packPositions, readMasters, mastersAt } from '../js/master-moves.js';
import { COMMON, startLine, yourLines, otherLines, lineHref, readHref, stateOf, replyIn, answerTo, costWords, newRun, tally, endWords, partsAt, partsText, runsOf, saveRun, runText } from '../js/opening-practice.js';

const book = readBook(JSON.parse(fs.readFileSync(new URL('../data/openings/book.json', import.meta.url), 'utf8')));
const real = readMasters(JSON.parse(fs.readFileSync(new URL('../data/openings/masters.json', import.meta.url), 'utf8')));
const fenOf = (line) => { const c = new Chess(); (line ? line.split(' ') : []).forEach((s) => c.move(s)); return c.fen(); };
const db = readMasters({ games: 50, from: 2020, to: 2026, rating: 2300, positions: packPositions(new Map([
  [fenOf(''), { e2e4: [10, 5, 5], d2d4: [9, 5, 5] }], [fenOf('e4'), { c7c5: [5, 5, 5], e7e5: [5, 5, 0], a7a6: [1, 0, 0] }],
  [fenOf('e4 c5'), { g1f3: [8, 4, 2], a2a3: [0, 1, 0] }],
].map(([fen, m]) => [positionKey(fen), new Map(Object.entries(m))])), { minGames: 1, minMove: 1 }).packed });
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

/* ---------- Which openings ---------- */
for (const o of COMMON) test(`${o.name}: its first moves lead there, and masters have played on from it`, () => {
  const fen = fenOf(o.line.join(' '));
  assert.ok(bookAt(book, fen), 'in the book');
  assert.notEqual(stateOf(real, fen, o.color), 'end');
});
test('practice starts where your usual line becomes the opening', () => {
  assert.deepEqual(startLine(book, 'Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6'.split(' ')), 'e4 e5 Nf3 Nc6 Bb5'.split(' '));
  assert.deepEqual(startLine(book, 'Sicilian Defense', 'e4 c5 Nf3'.split(' ')), ['e4', 'c5']);
  assert.deepEqual(startLine(book, "Alekhine's Defense", 'e4 Nf6 e5'.split(' ')), ['e4', 'Nf6'], "Chess.com's name for it");
});
test('an opening the book knows by another name starts after three moves each', () => {
  assert.deepEqual(startLine(book, 'Some Odd System', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4'.split(' ')), 'e4 e5 Nf3 Nc6 Bb5 a6'.split(' '));
  assert.deepEqual(startLine(book, 'Broken', ['e4', 'Qh9']), ['e4']);
});
const stat = (name, color, line, n) => ({ name, color, line: line.split(' ').filter(Boolean), n, score: 50 });
test('your openings come first, and are not offered twice', () => {
  const yours = yourLines(book, [stat('Sicilian Defense', 'b', 'e4 c5 Nf3', 9), stat('Italian Game', 'w', 'e4 e5 Nf3 Nc6 Bc4', 4), stat('Unknown', 'w', '', 2)]);
  assert.deepEqual(yours.map((y) => [y.name, y.color, y.games]), [['Sicilian Defense', 'b', 9], ['Italian Game', 'w', 4]]);
  const names = otherLines(yours).map((o) => o.name);
  assert.equal(names.length, COMMON.length - 2);
  assert.ok(!names.includes('Italian Game') && !names.includes('Sicilian Defense'));
});
test('playing against an opening does not hide it for the other color', () => {
  assert.ok(otherLines(yourLines(book, [stat('Sicilian Defense', 'w', 'e4 c5 Nf3', 9)])).some((o) => o.name === 'Sicilian Defense'));
});

/* ---------- Addresses ---------- */
test('an address holds the color and the moves, and reads back', () => {
  assert.equal(lineHref('b', ['e4', 'c5']), '#lines/b/e4_c5');
  assert.equal(lineHref('w', ['e4'], true), '#lines/see-w/e4');
  assert.deepEqual(readHref('b', 'e4_c5'), { color: 'b', see: false, line: ['e4', 'c5'] });
  assert.deepEqual(readHref('see-w', ''), { color: 'w', see: true, line: [] });
});
test('checks and castling survive the address', () => {
  const line = 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 Bxf7+'.split(' ');
  assert.deepEqual(readHref('w', lineHref('w', line).split('/')[2]).line, line);
});
test('a broken address stops at the last good move, and nonsense is no address', () => {
  assert.deepEqual(readHref('w', 'e4_e5_Ke7_d4').line, ['e4', 'e5']);
  assert.equal(readHref('x', 'e4'), null);
  assert.equal(readHref(undefined), null);
});

/* ---------- Playing ---------- */
test('whose turn it is, and where the book ends', () => {
  assert.equal(stateOf(db, fenOf('e4 c5'), 'w'), 'yours');
  assert.equal(stateOf(db, fenOf('e4'), 'w'), 'reply');
  assert.equal(stateOf(db, fenOf('e4'), 'b'), 'yours');
  assert.equal(stateOf(db, fenOf('e4 c5 Nf3'), 'w'), 'end');
});
test('the reply is one masters choose', () => {
  assert.equal(replyIn(db, fenOf('e4'), () => 0).san, 'c5');
  assert.equal(replyIn(db, fenOf('e4'), () => 0.99).san, 'e5');
});
test('a master move is confirmed, a rare one is let through, another one stops you', () => {
  const f = fenOf('e4 c5');
  assert.deepEqual(answerTo(db, f, { uci: 'g1f3', san: 'Nf3' }), { kind: 'main', text: 'Nf3, like masters in 93% of games.' });
  assert.equal(answerTo(db, f, { uci: 'a2a3', san: 'a3' }).kind, 'played');
  assert.deepEqual(answerTo(db, f, { uci: 'h2h4', san: 'h4' }), { kind: 'new', text: 'Masters hardly ever play h4 here.' });
});
test('leaving the book does not name the right move by itself', () => {
  assert.doesNotMatch(answerTo(db, fenOf('e4 c5'), { uci: 'h2h4', san: 'h4' }).text, /Nf3/);
});
test('what a move out of the book costs, without calling a good move bad', () => {
  assert.match(costWords(54, 53), /nothing wrong/);
  assert.match(costWords(54, 60), /nothing wrong/);
  assert.equal(costWords(54, 48), 'It is playable, but costs you 6 points of winning chances.');
  assert.equal(costWords(54, 10), 'It costs you 44 points of winning chances.');
  assert.equal(costWords(null, 10), '');
});
test('only moves found at the first try count as such', () => {
  let r = newRun();
  r = tally(r, 'main');
  r = tally(r, 'new'); r = tally(r, 'new'); r = tally(r, 'main');
  r = tally(r, 'played');
  assert.deepEqual(r, { asked: 3, first: 2, tries: 0 });
});
test('the words at the end', () => {
  assert.equal(endWords({ asked: 0, first: 0 })[0], 'The book ends here');
  assert.equal(endWords({ asked: 6, first: 6 })[0], '6 master moves in a row');
  assert.equal(endWords({ asked: 1, first: 1 })[0], 'A master move');
  assert.match(endWords({ asked: 6, first: 4 })[1], /found 4 of 6 moves at the first try/);
});

/* ---------- Your usual line ---------- */
test('where your usual line parts from the masters, on your own moves only', () => {
  const p = partsAt(db, ['e4', 'c5', 'a3'], 'w');
  assert.deepEqual([p.ply, p.san], [2, 'a3']);
  assert.equal(partsText(p), 'You usually play 2. a3, played in only 7% of master games. They choose Nf3 (93%).');
  assert.equal(partsText(partsAt(db, ['e4', 'c5', 'h4'], 'w')), 'You usually play 2. h4, hardly ever played by masters. They choose Nf3 (93%).');
  assert.equal(partsAt(db, ['e4', 'a6'], 'w'), null, "the opponent's odd move is not yours");
  assert.equal(partsAt(db, ['e4', 'a6'], 'b').san, 'a6');
  assert.equal(partsAt(db, ['e4', 'c5', 'Nf3', 'd6', 'd4'], 'w'), null, 'past the games there is nothing to compare');
});
test('the text can leave out what they choose', () => assert.doesNotMatch(partsText(partsAt(db, ['e4', 'c5', 'h4'], 'w'), { name: false }), /Nf3/));

/* ---------- Saved ---------- */
test('the best run is kept, by share and then by length', () => {
  const s = mem(), l = ['e4', 'c5'];
  assert.equal(runsOf('b', l, s), null);
  assert.equal(runText(null), 'Not practiced yet');
  saveRun('b', l, { asked: 6, first: 4 }, s);
  saveRun('b', l, { asked: 5, first: 2 }, s);
  assert.deepEqual(runsOf('b', l, s), { runs: 2, first: 4, asked: 6 });
  saveRun('b', l, { asked: 4, first: 4 }, s);
  saveRun('b', l, { asked: 7, first: 7 }, s);
  assert.deepEqual(runsOf('b', l, s), { runs: 4, first: 7, asked: 7 });
  assert.equal(runText(runsOf('b', l, s)), 'Best run: 7 of 7');
  assert.equal(runsOf('w', l, s), null, 'each color has its own');
});
test('a run without a move is not saved, and a broken store does no harm', () => {
  const s = mem();
  assert.equal(saveRun('w', [], { asked: 0, first: 0 }, s), null);
  assert.equal(runsOf('w', [], { getItem: () => '{oops' }), null);
});
test('playing any common opening to the end of the book always works', () => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const o of COMMON) {
    const c = new Chess();
    o.line.forEach((x) => c.move(x));
    let n = 0;
    for (let st; (st = stateOf(real, c.fen(), o.color)) !== 'end'; n++) {
      const m = st === 'reply' ? replyIn(real, c.fen(), random) : mastersAt(real, c.fen()).moves[0];
      c.move(m.san);
      assert.ok(n < 60, `${o.name} never ends`);
    }
    assert.ok(n > 2, `${o.name} ends after ${n} half-moves`);
  }
});
