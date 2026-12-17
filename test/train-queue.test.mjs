// Train order is random, and solved puzzles move to the Solved tab instead of coming up again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSolved, filterPuzzles, kindCounts, trainQueue, shuffled } from '../js/library.js';

const KIND = ['missed_win', 'blunder', 'positional', 'master'];
const make = (n, solvedEvery = 0) => Array.from({ length: n }, (_, i) => ({
  id: `g${i}#${i * 2}`, category: KIND[i % 4], date: 1700000000000 + i * 86400000, opponent: `Opp${i}`,
  attempts: solvedEvery && i % solvedEvery === 0 ? 2 : 0, solved: solvedEvery && i % solvedEvery === 0 ? 1 : 0,
}));

test('isSolved: solved at least once', () => {
  assert.equal(isSolved({ solved: 1 }), true);
  assert.equal(isSolved({ solved: 0, attempts: 3 }), false);
  assert.equal(isSolved({}), false);
});

test('Train leaves solved puzzles out', () => {
  const list = make(40, 3);
  const q = trainQueue(list, { seed: 1 });
  assert.equal(q.length, list.filter((p) => !isSolved(p)).length);
  assert.ok(q.every((p) => !isSolved(p)));
});

test('Train holds every unsolved puzzle exactly once', () => {
  const list = make(50);
  const q = trainQueue(list, { seed: 5 });
  assert.deepEqual(q.map((p) => p.id).sort(), list.map((p) => p.id).sort());
});

test('Train order is random: not by date, kind or import order', () => {
  const list = make(60);
  const ids = trainQueue(list, { seed: 123 }).map((p) => p.id);
  assert.notDeepEqual(ids, list.map((p) => p.id));
  assert.notDeepEqual(ids, [...list].reverse().map((p) => p.id));
  const kinds = trainQueue(list, { seed: 123 }).slice(0, 12).map((p) => p.category);
  assert.ok(new Set(kinds).size >= 3, 'kinds are mixed: ' + kinds.join(' '));
});

test('a new visit gives a new order; the same visit keeps its order', () => {
  const list = make(30);
  const a = trainQueue(list, { seed: 1 }).map((p) => p.id);
  assert.deepEqual(trainQueue(list, { seed: 1 }).map((p) => p.id), a);
  assert.notDeepEqual(trainQueue(list, { seed: 2 }).map((p) => p.id), a);
});

test('solving a puzzle takes it out without reshuffling the rest', () => {
  const list = make(20);
  const before = trainQueue(list, { seed: 9 }).map((p) => p.id);
  const solvedId = before[0];
  const after = trainQueue(list.map((p) => (p.id === solvedId ? { ...p, solved: 1, attempts: 1 } : p)), { seed: 9 }).map((p) => p.id);
  assert.deepEqual(after, before.slice(1));
});

test('every puzzle can come first: the shuffle is spread out', () => {
  const list = make(8);
  const firsts = new Set();
  for (let seed = 0; seed < 400; seed++) firsts.add(trainQueue(list, { seed })[0].id);
  assert.equal(firsts.size, 8);
});

test('Train kind filter: one kind, or mine (no master games)', () => {
  const list = make(24, 5);
  assert.ok(trainQueue(list, { cat: 'blunder', seed: 3 }).every((p) => p.category === 'blunder' && !isSolved(p)));
  assert.ok(trainQueue(list, { cat: 'mine', seed: 3 }).every((p) => p.category !== 'master'));
});

test('a practice set puts solved puzzles last, so a finished set can be played again', () => {
  const list = make(12, 2);
  const ids = new Set(list.slice(0, 6).map((p) => p.id));
  const q = trainQueue(list, { ids, seed: 4 });
  assert.equal(q.length, 6);
  const firstSolved = q.findIndex(isSolved);
  assert.ok(firstSolved > 0 && q.slice(firstSolved).every(isSolved));
});

test('shuffled does not change the list it is given', () => {
  const list = make(10);
  const ids = list.map((p) => p.id);
  shuffled(list, 7);
  assert.deepEqual(list.map((p) => p.id), ids);
});

test('Puzzles page: tabs show puzzles to solve, and Solved shows the solved ones', () => {
  const list = make(20, 4);
  const solved = filterPuzzles(list, { cat: 'solved' });
  assert.equal(solved.length, 5);
  assert.ok(solved.every(isSolved));
  assert.ok(filterPuzzles(list, { cat: 'all' }).every((p) => !isSolved(p)));
  assert.ok(filterPuzzles(list, { cat: 'blunder' }).every((p) => !isSolved(p) && p.category === 'blunder'));
  assert.equal(filterPuzzles(list, { cat: 'solved', q: 'opp0' }).length, 1);
});

test('tab counts: to solve by kind, plus solved', () => {
  const list = make(20, 4);
  const c = kindCounts(list);
  assert.equal(c.solved.n, 5);
  assert.equal(c.all.n, 15);
  const unsolvedMasters = list.filter((p) => p.category === 'master' && !isSolved(p)).length;
  assert.equal(c.missed_win.n + c.blunder.n + c.positional.n + unsolvedMasters, c.all.n);
});
