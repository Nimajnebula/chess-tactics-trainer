// The parts of a simpler site that need no browser: rows, answers first, Continue, swipes, the clock's worst moments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rowHtml, rowsHtml } from '../js/rows.js';
import { swipeOf } from '../js/swipe.js';
import { saveLast, lastThing, dropLast } from '../js/last.js';
import { carryOn } from '../js/practice-view.js';
import { worstMoments } from '../js/clock.js';
import { openingsAnswer, recordText } from '../js/openings.js';
import { habitTitle } from '../js/you-view.js';
import { matches } from '../js/opening-practice-view.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('a row is one button, one link, or only words', () => {
  assert.match(rowHtml({ title: 'Pins', data: { set: 'pin' } }), /^<li><button type="button" class="item" data-set="pin">.*<\/button><\/li>$/s);
  assert.match(rowHtml({ title: 'Pins', href: '#x' }), /^<li><a href="#x" class="item">/);
  assert.match(rowHtml({ title: 'Pins' }), /^<li><div class="item">/);
  assert.equal(rowsHtml([{ title: 'a' }, { title: 'b' }]).match(/<li>/g).length, 2);
});
test('names in a row are never read as HTML', () => {
  const h = rowHtml({ title: '<img>', text: '"x"', end: '<b>', data: { set: '"><i>' }, label: '<u>' });
  assert.doesNotMatch(h, /<img>|<b><\/em>|<i>|<u>/);
});

const at = (x, y, t = 0) => ({ x, y, t });
test('a swipe to the left goes on, to the right goes back', () => {
  assert.equal(swipeOf(at(300, 200), at(200, 210, 200), 390), 'next');
  assert.equal(swipeOf(at(100, 200), at(200, 210, 200), 390), 'prev');
});
test('scrolling, a small slip, a slow drag and the edge of the screen are no swipe', () => {
  assert.equal(swipeOf(at(300, 200), at(240, 300, 200), 390), null);
  assert.equal(swipeOf(at(300, 200), at(270, 200, 200), 390), null);
  assert.equal(swipeOf(at(300, 200), at(200, 200, 1200), 390), null);
  assert.equal(swipeOf(at(10, 200), at(200, 200, 200), 390), null);
  assert.equal(swipeOf(at(380, 200), at(200, 200, 200), 390), null);
});

test('the last thing is kept, forgotten after three weeks, and dropped when it is done', () => {
  const s = store();
  assert.equal(lastThing(0, s), null);
  saveLast({ kind: 'endgame', title: 'Queen and king', href: '#endgames/q' }, 1000, s);
  assert.equal(lastThing(2000, s).title, 'Queen and king');
  assert.equal(lastThing(1000 + 22 * 86400000, s), null);
  dropLast('#endgames/other', s);
  assert.ok(lastThing(2000, s), 'something else that ended leaves it alone');
  dropLast('#endgames/q', s);
  assert.equal(lastThing(2000, s), null);
  s.setItem('tactics-trainer.last', '{broken');
  assert.equal(lastThing(0, s), null);
});
const P = (id, more = {}) => ({ id, fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', userColor: 'w', solved: 0, box: 0, ...more });
test('Continue goes on with a set while something is left to find', () => {
  const last = { kind: 'set', title: 'Knight forks', ids: ['a', 'b', 'gone'] };
  const top = carryOn(last, { puzzles: [P('a', { solved: 1, box: 1 }), P('b')] });
  assert.equal(top.text, 'You left off with 1 still to find.');
  assert.deepEqual([top.cta, top.set.ids.length, top.boards.length], ['Continue', 3, 1]);
  assert.equal(carryOn(last, { puzzles: [P('a', { solved: 1, box: 1 })] }), null);
  assert.equal(carryOn(null), null);
});
test('Continue goes on with a lesson, and with an endgame until it is won', () => {
  assert.equal(carryOn({ kind: 'lesson', title: 'Najdorf', href: '#lines/learn/sicilian.najdorf~3', text: 'x' }).href, '#lines/learn/sicilian.najdorf~3');
  const eg = { kind: 'endgame', title: 'Q', href: '#endgames/q' };
  assert.equal(carryOn(eg, { won: () => true }), null);
  assert.equal(carryOn(eg, { won: () => false }).cta, 'Continue');
});

const D = (moveNo, share, cost, kind = 'rushed') => ({ moveNo, share, cost, kind, date: 0 });
test('the chart marks three moments at most: the costliest, in order', () => {
  const w = worstMoments([D(30, 0.2, 40), D(10, 0.8, 90), D(20, 0.5, 60), D(40, 0.1, 5)]);
  assert.deepEqual(w.map((d) => d.moveNo), [10, 20, 30]);
});
test('a hurried mistake comes before one with time taken, and two marks never cover each other', () => {
  assert.deepEqual(worstMoments([D(10, 0.8, 90, 'time'), D(20, 0.5, 1)], Infinity, 1).map((d) => d.moveNo), [20]);
  assert.deepEqual(worstMoments([D(10, 0.8, 90), D(11, 0.78, 80), D(30, 0.3, 5)]).map((d) => d.moveNo), [10, 30]);
  assert.deepEqual(worstMoments([D(60, 0.1, 90)], 40), []);
});

const O = (name, score, n = 5, color = 'w') => ({ name, score, n, color });
test('Openings starts with the answer', () => {
  const best = O('Ruy Lopez', 70), worst = O('French Defense', 30, 4, 'b');
  assert.deepEqual(openingsAnswer({ favorite: best, best, worst }), { title: 'Your best opening: Ruy Lopez', text: 'You score 70% with it in 5 games. French Defense goes worst, at 30%.' });
  assert.match(openingsAnswer({ favorite: best, best, worst: O('Ruy Lopez', 10, 3, 'b') }).text, /As Black it goes worst, at 10%/);
  assert.equal(openingsAnswer({ favorite: O('Ruy Lopez', 50, 1), best: null, worst: null }).title, 'You play the Ruy Lopez most');
});
test('a record is in words', () => {
  assert.equal(recordText({ wins: 0, draws: 0, losses: 3 }), '0 won, 3 lost');
  assert.equal(recordText({ wins: 1, draws: 2, losses: 3 }), '1 won, 2 drawn, 3 lost');
});
test('Habits starts with the answer', () => {
  assert.equal(habitTitle('Missing knight forks'), 'You keep missing knight forks');
  assert.equal(habitTitle('Endgame mistakes'), 'Endgame mistakes');
});
test('the search finds openings by name, side or moves, in any order and without accents', () => {
  const r = { title: 'Grünfeld', text: 'As Black', more: '1. d4 Nf6' };
  for (const q of ['grunfeld', 'black grün', 'nf6']) assert.ok(matches(r, q), q);
  assert.ok(!matches(r, 'white'));
});

test('no code words are left on the pages', () => {
  const pages = ['js/scorecard-view.js', 'js/openings-view.js', 'js/clock-view.js', 'js/you-view.js'].map(read).join('') + read('index.html');
  assert.doesNotMatch(pages, /Spot rate|Click a card|\}W \$|class="foot"/);
  assert.match(read('js/how.js'), /Stockfish 19 in your browser/);
});
