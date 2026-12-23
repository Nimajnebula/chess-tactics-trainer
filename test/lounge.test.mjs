import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, partOfDay, eyebrow, streak, stats, headline, titleFor, upNext, miniBoardHtml } from '../js/lounge.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const NOW = at(2026, 12, 15, 19); // a Tuesday evening

test('dayKey is the local calendar day', () => assert.equal(dayKey(at(2026, 3, 7, 23)), '2026-03-07'));
test('part of day: morning', () => assert.equal(partOfDay(at(2026, 1, 1, 8)), 'morning'));
test('part of day: afternoon', () => assert.equal(partOfDay(at(2026, 1, 1, 13)), 'afternoon'));
test('part of day: evening', () => assert.equal(partOfDay(at(2026, 1, 1, 21)), 'evening'));
test('part of day: small hours count as evening', () => assert.equal(partOfDay(at(2026, 1, 1, 2)), 'evening'));
test('eyebrow names the weekday and time of day', () => assert.equal(eyebrow(NOW), 'Tuesday evening'));

test('streak: none without reviews', () => assert.equal(streak([], NOW), 0));
test('streak: today only', () => assert.equal(streak(['2026-12-15'], NOW), 1));
test('streak: three days in a row ending today', () => assert.equal(streak(['2026-12-13', '2026-12-14', '2026-12-15'], NOW), 3));
test('streak: still counts if today has no review yet', () => assert.equal(streak(['2026-12-13', '2026-12-14'], NOW), 2));
test('streak: a gap ends it', () => assert.equal(streak(['2026-12-11', '2026-12-13', '2026-12-14', '2026-12-15'], NOW), 3));
test('streak: an old run does not count', () => assert.equal(streak(['2026-12-10', '2026-12-11'], NOW), 0));
test('streak: crosses a month end', () => assert.equal(streak(['2026-11-30', '2026-12-01'], at(2026, 12, 1, 9)), 2));

const P = (o) => ({ id: o.id || Math.random().toString(36), due: 0, attempts: 0, solved: 0, ...o });
test('stats: counts new puzzles and total, not due ones', () => {
  const s = stats([P({ due: NOW - 1 }), P({ due: NOW + 1, attempts: 2 }), P({ due: NOW })], [], NOW);
  assert.equal(s.fresh, 2); assert.equal(s.total, 3); assert.equal('due' in s, false);
});
test('stats: solved counts puzzles solved at least once', () => {
  assert.equal(stats([P({ attempts: 3, solved: 2 }), P({ attempts: 1, solved: 1 }), P({ attempts: 5, solved: 0 }), P({})], [], NOW).solved, 2);
});
test('stats: nothing tried means 0 solved', () => assert.equal(stats([P({})], [], NOW).solved, 0));
test('stats: streak uses the review log', () => assert.equal(stats([], ['2026-12-14', '2026-12-15'], NOW).streak, 2));
test('stats: streak also uses each puzzle\'s last review', () => {
  assert.equal(stats([P({ last: at(2026, 12, 15, 9) }), P({ last: at(2026, 12, 14, 9) })], [], NOW).streak, 2);
});

test('headline: new puzzles with a name', () => assert.equal(headline({ fresh: 12, total: 63 }, 'Ben', NOW), 'Good evening, Ben. 12 new puzzles are ready.'));
test('headline: one new puzzle', () => assert.equal(headline({ fresh: 1, total: 5 }, '', NOW), 'Good evening. 1 new puzzle is ready.'));
test('headline: nothing new still invites you to play', () => assert.equal(headline({ fresh: 0, total: 5 }, '', NOW), 'Good evening. Ready for a puzzle?'));
test('headline: no puzzles yet', () => assert.match(headline({ fresh: 0, total: 0 }, '', NOW), /find the tactics/));

test('title: missed win', () => assert.equal(titleFor({ category: 'missed_win', userColor: 'w' }), 'White to play and win'));
test('title: blunder as Black', () => assert.equal(titleFor({ category: 'blunder', userColor: 'b' }), 'Black to play: find a better move'));
test('title: positional', () => assert.equal(titleFor({ category: 'positional', userColor: 'w' }), 'White to play: find the quiet move'));
test('title: master game names the player', () => assert.equal(titleFor({ category: 'master', userColor: 'w', player: 'Réti' }), 'Réti to play'));

test('up next skips the puzzle on the board', () => {
  const q = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(upNext(q, 'b').map((p) => p.id), ['a', 'c']);
});
test('up next stops at n', () => assert.equal(upNext(Array.from({ length: 9 }, (_, i) => ({ id: i })), null, 5).length, 5));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const cells = (html) => [...html.matchAll(/<i class="ms([^"]*)">(.*?)<\/i>/g)].map((m) => ({ cls: m[1], pc: (m[2].match(/pc (\w+)/) || [])[1] }));
test('mini board has 64 squares and 32 pieces', () => {
  const c = cells(miniBoardHtml(START));
  assert.equal(c.length, 64);
  assert.equal(c.filter((x) => x.pc).length, 32);
});
test('mini board: a8 rook top left for White', () => assert.equal(cells(miniBoardHtml(START))[0].pc, 'bR'));
test('mini board: a8 is light, h8 is dark', () => {
  const c = cells(miniBoardHtml(START));
  assert.ok(!c[0].cls.includes('dark')); assert.ok(c[7].cls.includes('dark'));
});
test('mini board turns for Black', () => {
  const c = cells(miniBoardHtml(START, 'b'));
  assert.equal(c[0].pc, 'wR'); assert.equal(c[3].pc, 'wK');
});
test('mini board marks the last move', () => {
  const c = cells(miniBoardHtml(START, 'w', 'e2e4'));
  assert.equal(c.filter((x) => x.cls.includes('last')).length, 2);
  assert.ok(c[52].cls.includes('last')); // e2
});

import { positionAfter, tone } from '../js/lounge.js';
test('position after 1. e4 e5', () => {
  const r = positionAfter(['e4', 'e5']);
  assert.match(r.fen, /^rnbqkbnr\/pppp1ppp\/8\/4p3\/4P3\/8\/PPPP1PPP\/RNBQKBNR w/);
  assert.equal(r.lastMove, 'e7e5');
});
test('position after no moves is the start', () => assert.equal(positionAfter([]).lastMove, null));
test('position stops at a bad move', () => assert.equal(positionAfter(['e4', 'Ke5', 'e5']).lastMove, 'e2e4'));
test('tone: good, even, bad, none', () => assert.deepEqual([60, 50, 40, null].map(tone), ['good', 'even', 'bad', 'none']));

import { statBadge, phaseTip } from '../js/lounge.js';
test('statBadge: "X of Y unit" becomes X/Y', () => {
  assert.deepEqual(statBadge('12 of 13 games'), { big: '12/13', small: 'games' });
  assert.deepEqual(statBadge('0 of 4 losses on time'), { big: '0/4', small: 'losses on time' });
});
test('statBadge: percentages and other numbers', () => {
  assert.deepEqual(statBadge('64% score'), { big: '64%', small: 'score' });
  assert.deepEqual(statBadge('58% after move 15'), { big: '58%', small: 'after move 15' });
  assert.deepEqual(statBadge('1.4 vs 0.6 mistakes a game'), { big: '1.4', small: 'vs 0.6 mistakes a game' });
});
test('statBadge: "None ..." becomes 0, empty is a dash', () => {
  assert.deepEqual(statBadge('None hanging in 9 games'), { big: '0', small: 'hanging in 9 games' });
  assert.deepEqual(statBadge(''), { big: '–', small: '' });
  assert.deepEqual(statBadge(undefined), { big: '–', small: '' });
});
test('phaseTip names the phase with most mistakes', () => {
  const t = phaseTip({ opening: 5, middlegame: 7, endgame: 2 });
  assert.equal(t.phase, 'middlegame');
  assert.equal(t.share, 50);
  assert.match(t.text, /50% of your big mistakes come in the middlegame/);
  assert.equal(phaseTip({ opening: 3, middlegame: 0, endgame: 0 }).phase, 'opening');
  assert.equal(phaseTip({ opening: 0, middlegame: 1, endgame: 4 }).phase, 'endgame');
});
test('phaseTip is null with no mistakes', () => {
  assert.equal(phaseTip({ opening: 0, middlegame: 0, endgame: 0 }), null);
  assert.equal(phaseTip(null), null);
});
