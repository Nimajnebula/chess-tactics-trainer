// Puzzles page: filtering, ordering and paging the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { filterPuzzles, sortPuzzles, pageOf, kindCounts, PAGE_SIZE } from '../js/library.js';

const NOW = 1_000_000;
const P = (id, category, extra = {}) => ({ id, category, due: NOW - 1, date: 0, ...extra });
const list = [
  P('a', 'blunder', { opponent: 'Rival', playedSan: 'Qxb2', bestSan: 'Rd1+', date: 3 }),
  P('b', 'missed_win', { opponent: 'shkaba1', bestSan: 'Nxc7+', themes: ['fork', 'check'], date: 1 }),
  P('c', 'positional', { opponent: 'Rival', due: NOW + 5, date: 2 }),
  P('d', 'master', { white: 'Paul Morphy', black: 'Duke Karl', event: 'Paris Opera' }),
  P('e', 'missed_win', { opponent: 'Other', date: 9, due: NOW + 1 }),
];

test('filter: all returns everything', () => assert.equal(filterPuzzles(list, { now: NOW }).length, 5));
test('filter: by kind', () => assert.deepEqual(filterPuzzles(list, { cat: 'missed_win', now: NOW }).map((p) => p.id), ['b', 'e']));
test('filter: master kind', () => assert.deepEqual(filterPuzzles(list, { cat: 'master', now: NOW }).map((p) => p.id), ['d']));
test('filter: no due-only filter any more, due dates are ignored', () => assert.deepEqual(filterPuzzles(list, { dueOnly: true, now: NOW }).map((p) => p.id), ['a', 'b', 'c', 'd', 'e']));
test('filter: search by opponent, any case', () => assert.deepEqual(filterPuzzles(list, { q: 'rIVaL', now: NOW }).map((p) => p.id), ['a', 'c']));
test('filter: search by move', () => assert.deepEqual(filterPuzzles(list, { q: 'nxc7', now: NOW }).map((p) => p.id), ['b']));
test('filter: search by theme', () => assert.deepEqual(filterPuzzles(list, { q: 'fork', now: NOW }).map((p) => p.id), ['b']));
test('filter: search a master game by player', () => assert.deepEqual(filterPuzzles(list, { q: 'morphy', now: NOW }).map((p) => p.id), ['d']));
test('filter: every word must match', () => assert.deepEqual(filterPuzzles(list, { q: 'rival qxb2', now: NOW }).map((p) => p.id), ['a']));
test('filter: blank search matches all', () => assert.equal(filterPuzzles(list, { q: '   ', now: NOW }).length, 5));
test('filter: kind and search combine', () => {
  assert.deepEqual(filterPuzzles(list, { cat: 'positional', q: 'rival' }).map((p) => p.id), ['c']);
  assert.deepEqual(filterPuzzles(list, { cat: 'blunder', q: 'rival' }).map((p) => p.id), ['a']);
});
test('filter: no match gives an empty list', () => assert.deepEqual(filterPuzzles(list, { q: 'zzz', now: NOW }), []));

test('sort: missed wins first, then blunders, positional, master', () =>
  assert.deepEqual(sortPuzzles(list).map((p) => p.category), ['missed_win', 'missed_win', 'blunder', 'positional', 'master']));
test('sort: newest game first within a kind', () => assert.deepEqual(sortPuzzles(list).slice(0, 2).map((p) => p.id), ['e', 'b']));
test('sort: does not change the input', () => { const ids = list.map((p) => p.id); sortPuzzles(list); assert.deepEqual(list.map((p) => p.id), ids); });

const many = Array.from({ length: 45 }, (_, i) => i);
test('page: first page holds PAGE_SIZE items', () => { const r = pageOf(many); assert.equal(r.items.length, PAGE_SIZE); assert.equal(r.from, 1); assert.equal(r.to, PAGE_SIZE); });
test('page: 15 a page, three rows of five cards', () => assert.equal(PAGE_SIZE, 15));
test('page: counts pages', () => assert.equal(pageOf(many).pages, 3));
test('page: last page holds the rest', () => { const r = pageOf(many.slice(0, 40), 2); assert.deepEqual(r.items, [30, 31, 32, 33, 34, 35, 36, 37, 38, 39]); assert.equal(r.to, 40); });
test('page: past the end shows the last page', () => assert.equal(pageOf(many, 99).page, 2));
test('page: negative page shows the first', () => assert.equal(pageOf(many, -3).page, 0));
test('page: empty list has one empty page', () => assert.deepEqual(pageOf([]), { items: [], page: 0, pages: 1, from: 0, to: 0, total: 0 }));
test('page: exact multiple has no empty page', () => assert.equal(pageOf(many.slice(0, 30)).pages, 2));
test('page: custom size', () => assert.equal(pageOf(many, 0, 10).pages, 5));

test('kindCounts: totals per kind, no due counts', () => {
  const c = kindCounts(list, NOW);
  assert.deepEqual(c.all, { n: 5 });
  assert.deepEqual(c.missed_win, { n: 2 });
  assert.deepEqual(c.positional, { n: 1 });
  assert.equal(c.master, undefined, 'master games have their own page, not a puzzle kind');
});
test('kindCounts: empty list', () => assert.deepEqual(kindCounts([]).all, { n: 0 }));

import { libraryStats, playLabel, LEARNED_BOX } from '../js/library.js';
test('library stats: totals, new and learned', () => {
  const s = libraryStats([{ attempts: 0, box: LEARNED_BOX }, { attempts: 2, box: 0 }, { box: 5 }]);
  assert.equal(s.total, 3); assert.equal(s.fresh, 2); assert.equal(s.learned, 2);
  assert.equal('due' in s, false);
});
test('library stats: solved counts puzzles solved at least once, not a share of attempts', () => {
  const s = libraryStats([{ attempts: 4, solved: 1 }, { attempts: 3, solved: 0 }, { attempts: 0 }, { attempts: 1, solved: 1 }]);
  assert.equal(s.solved, 2);
  assert.equal('solvedPct' in s, false);
});
test('library stats: empty list', () => assert.deepEqual(libraryStats([]), { total: 0, fresh: 0, learned: 0, solved: 0 }));
test('play label: never tried is New', () => assert.equal(playLabel({ attempts: 0, due: 0 }), 'New'));
test('play label: shows how often it was solved', () => assert.equal(playLabel({ attempts: 3, solved: 2 }), 'Solved 2 of 3'));
test('play label: never mentions a date', () => assert.equal(playLabel({ attempts: 1, solved: 0, due: Date.now() + 9e9 }), 'Solved 0 of 1'));
