import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dayStart, nextDayStart, ZONE, START_HOUR, dayKey, dayLabel, isSacrifice, interest, hash, best,
  standout, STANDOUT, toShared, fromShared, sharedOfDay, asTrainPuzzle, toShare, poolEnd, MAX_SOLUTION, AUTO_SINCE,
} from '../js/daily.js';
import { sharedConfig, dailyUrl, fetchDailyPool, share } from '../js/shared.js';

const T = Date.UTC(2026, 11, 17, 15); // Thursday 17 Dec 2026, 10:00 AM in New York
const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const mk = (o = {}) => ({ id: 'g#1', category: 'missed_win', fen: FORK, solution: ['b5c7'], themes: ['check', 'fork'], userColor: 'w', moveNo: 20, bestWin: 90, playedWin: 50, mate: null, ...o });

/* days: a new move of the day at 7:00 AM Eastern */
const DAY = 86400000;
const HOUR = 3600000;
const TODAY = Date.UTC(2026, 11, 17, 12); // 7:00 AM EST (UTC-5) on Dec 17
test('a new day starts at 7:00 AM in New York', () => {
  assert.equal(ZONE, 'America/New_York');
  assert.equal(START_HOUR, 7);
});
test('the day started at 7:00 AM Eastern this morning', () => assert.equal(dayStart(T), TODAY));
test('7:00 AM sharp is the start of its own day', () => assert.equal(dayStart(TODAY), TODAY));
test('6:59 AM Eastern still belongs to the day before', () => assert.equal(dayStart(TODAY - 60000), TODAY - DAY));
test('midnight UTC is not a boundary', () => assert.equal(dayKey(Date.UTC(2026, 11, 18, 0, 30)), '2026-12-17'));
test('midnight in New York is not a boundary', () => assert.equal(dayKey(Date.UTC(2026, 11, 18, 5, 30)), '2026-12-17'));
test('a minute before the next 7:00 AM is still the same day', () => assert.equal(dayStart(TODAY + DAY - 60000), TODAY));
test('dayKey names the date in New York', () => assert.equal(dayKey(T), '2026-12-17'));
test('dayKey changes at 7:00 AM Eastern', () => {
  assert.equal(dayKey(TODAY + DAY - 1), '2026-12-17');
  assert.equal(dayKey(TODAY + DAY), '2026-12-18');
});
test('dayKey is the same all day', () => assert.equal(dayKey(TODAY), dayKey(TODAY + DAY - 1)));
test('dayKey crosses the new year at 7:00 AM on Jan 1', () => {
  assert.equal(dayKey(Date.UTC(2027, 0, 1, 11, 59)), '2026-12-31');
  assert.equal(dayKey(Date.UTC(2027, 0, 1, 12)), '2027-01-01');
});
test('summer time: the day starts at 11:00 UTC (7:00 AM EDT)', () => {
  assert.equal(dayStart(Date.UTC(2027, 6, 4, 15)), Date.UTC(2027, 6, 4, 11));
  assert.equal(dayKey(Date.UTC(2027, 6, 4, 10, 59)), '2027-07-03');
});
test('spring forward: 7:00 AM on Mar 14, 2027 is 11:00 UTC', () => {
  assert.equal(dayStart(Date.UTC(2027, 2, 14, 11)), Date.UTC(2027, 2, 14, 11));
  assert.equal(dayKey(Date.UTC(2027, 2, 14, 10, 59)), '2027-03-13');
  assert.equal(nextDayStart(Date.UTC(2027, 2, 13, 15)) - dayStart(Date.UTC(2027, 2, 13, 15)), 23 * HOUR);
});
test('fall back: 7:00 AM on Nov 7, 2027 is 12:00 UTC', () => {
  assert.equal(dayStart(Date.UTC(2027, 10, 7, 12)), Date.UTC(2027, 10, 7, 12));
  assert.equal(dayKey(Date.UTC(2027, 10, 7, 11, 30)), '2027-11-06');
  assert.equal(nextDayStart(Date.UTC(2027, 10, 6, 15)) - dayStart(Date.UTC(2027, 10, 6, 15)), 25 * HOUR);
});
test('nextDayStart is tomorrow at 7:00 AM Eastern', () => assert.equal(nextDayStart(T), TODAY + DAY));
test('every day of a year starts at 7:00 AM in New York', () => {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  const keys = new Set();
  for (let d = dayStart(Date.UTC(2027, 0, 1, 15)), i = 0; i < 366; i++, d = nextDayStart(d)) {
    assert.equal(fmt.format(new Date(d)), '07:00');
    keys.add(dayKey(d));
  }
  assert.equal(keys.size, 366);
});
test('the same day everywhere: the result does not depend on the computer\'s time zone', () => {
  assert.equal(dayKey(T), '2026-12-17'); // Node runs these in whatever zone the machine has
  assert.equal(dayLabel(T), 'Dec 17');
});
test('dayLabel names the day', () => assert.equal(dayLabel(T), 'Dec 17'));
test('dayLabel stays on the day until the next 7:00 AM', () => assert.equal(dayLabel(TODAY + DAY - 1), 'Dec 17'));
test('the pool ends when today\'s move started', () => assert.equal(poolEnd(T), TODAY));

test('sacrifice: queen check that a pawn can take', () => assert.ok(isSacrifice('6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', 'd1d8') === false));
test('sacrifice: bishop takes a defended pawn', () => assert.ok(isSacrifice('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', 'c4f7')));
test('sacrifice: a plain capture of a free piece is not one', () => assert.ok(!isSacrifice('4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', 'd1d5')));
test('sacrifice: a quiet move to a safe square is not one', () => assert.ok(!isSacrifice('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a5')));
test('sacrifice: a pawn move never counts', () => assert.ok(!isSacrifice('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4e5')));
test('sacrifice: checkmate is not called a sacrifice', () => assert.ok(!isSacrifice('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8')));
test('sacrifice: an illegal move is not one', () => assert.ok(!isSacrifice(FORK, 'a1a8')));
test('sacrifice: a broken position is not one', () => assert.ok(!isSacrifice('nonsense', 'e2e4')));
test('sacrifice: the Opera game queen offer', () => {
  assert.ok(isSacrifice('4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', 'b3b8'));
});

/* interest */
test('interest: a fork is noted', () => assert.ok(interest(mk()).reasons.includes('Fork')));
test('interest: a quiet move scores higher than a capture', () => {
  assert.ok(interest(mk({ themes: ['quiet move'] })).score > interest(mk({ themes: ['capture'] })).score);
});
test('interest: mate in 3 beats mate in 1', () => assert.ok(interest(mk({ mate: 3, themes: [] })).score > interest(mk({ mate: 1, themes: [] })).score));
test('interest: mate in 1 is not listed as a reason', () => assert.ok(!interest(mk({ mate: 1, themes: [] })).reasons.some((r) => /Mate/.test(r))));
test('interest: longer mates are capped', () => assert.equal(interest(mk({ mate: 9, themes: [] })).score, interest(mk({ mate: 5, themes: [] })).score));
test('interest: a missed win beats a blunder, all else equal', () => assert.ok(interest(mk()).score > interest(mk({ category: 'blunder' })).score));
test('interest: a bigger swing scores higher', () => assert.ok(interest(mk({ playedWin: 10 })).score > interest(mk({ playedWin: 60 })).score));
test('interest: a longer combination is noted', () => assert.ok(interest(mk({ solution: ['b5c7', 'e8d8', 'c7a8'] })).reasons.includes('2-move combination')));
test('interest: a famous game is noted', () => assert.ok(interest(mk({ category: 'master', famous: true })).reasons.includes('Famous game')));
test('interest: promotion is noted', () => assert.ok(interest(mk({ themes: ['promotion'] })).reasons.includes('Promotion')));
test('interest: works without themes or solution', () => assert.equal(typeof interest({ category: 'blunder', fen: FORK }).score, 'number'));
test('interest: whole numbers', () => assert.ok(Number.isInteger(interest(mk({ playedWin: 47 })).score)));

/* picking */
test('hash is stable', () => assert.equal(hash('2026-12-17'), hash('2026-12-17')));
test('hash differs between days', () => assert.notEqual(hash('2026-12-17'), hash('2026-12-18')));
test('best picks the most interesting', () => {
  const dull = mk({ id: 'a', themes: ['capture'], category: 'blunder', fen: '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', solution: ['d1d5'] });
  const cool = mk({ id: 'b', mate: 4, themes: ['quiet move'] });
  assert.equal(best([dull, cool], 'w').id, 'b');
});
test('best does not depend on order', () => {
  const a = mk({ id: 'a', fen: FORK });
  const b = mk({ id: 'b', fen: FORK.replace(' 20', ' 21') });
  assert.equal(best([a, b], '2026-W51').id, best([b, a], '2026-W51').id);
});
test('best of nothing is null', () => assert.equal(best([], 'w'), null));
/* what is shared */
const own = mk({ id: 'g1#40', opponent: 'SecretRival', gameUrl: 'https://lichess.org/abc', site: 'Lichess', date: '2026-12-01', lastMove: 'e7e8', timeClass: 'blitz' });
test('toShared sends the position and the answer', () => {
  const s = toShared(own);
  assert.equal(s.fen, FORK);
  assert.deepEqual(s.solution, ['b5c7']);
  assert.equal(s.side, 'w');
});
test('toShared leaves out game links, puzzle ids and dates', () => {
  const text = JSON.stringify(toShared(own));
  for (const bad of ['lichess.org', 'g1#40', '2026-12-01']) assert.ok(!text.includes(bad), bad);
});
test('toShared sends both players\' names, so others see who played it', () => {
  const s = toShared(own);
  assert.equal(s.black, 'SecretRival');
  assert.equal(s.site, 'Lichess');
});
test('toShared keeps at most 8 themes', () => assert.equal(toShared(mk({ themes: Array(12).fill('x') })).themes.length, 8));

const row = { ...toShared(own), created_at: '2026-12-10T10:00:00Z' };
test('fromShared reads a good row back', () => {
  const p = fromShared(row);
  assert.equal(p.fen, FORK);
  assert.equal(p.bestSan, 'Nc7+');
  assert.ok(p.themes.includes('fork'));
});
test('fromShared rejects a broken position', () => assert.equal(fromShared({ ...row, fen: 'xx' }), null));
test('fromShared rejects an illegal move', () => assert.equal(fromShared({ ...row, solution: ['a1a8'] }), null));
test('fromShared rejects a move in the wrong format', () => assert.equal(fromShared({ ...row, solution: ['Nc7+'] }), null));
test('fromShared rejects an empty solution', () => assert.equal(fromShared({ ...row, solution: [] }), null));
test('fromShared rejects an overlong solution', () => assert.equal(fromShared({ ...row, solution: Array(MAX_SOLUTION + 1).fill('b5c7') }), null));
test('fromShared rejects an unknown category', () => assert.equal(fromShared({ ...row, category: 'hack' }), null));
test('fromShared rejects the wrong side to move', () => assert.equal(fromShared({ ...row, side: 'b' }), null));
test('fromShared rejects nothing at all', () => assert.equal(fromShared(null), null));
test('fromShared works out themes itself', () => assert.ok(!fromShared({ ...row, themes: ['<script>'] }).themes.includes('<script>')));
test('fromShared drops odd numbers', () => assert.equal(fromShared({ ...row, best_win: 900 }).bestWin, null));
test('fromShared drops a bad last move', () => assert.equal(fromShared({ ...row, last_move: '<img>' }).lastMove, null));
test('fromShared trims a long time class', () => assert.equal(fromShared({ ...row, time_class: 'x'.repeat(50) }).timeClass.length, 20));
test('fromShared counts a mate that ends the line', () => {
  const r = { ...row, fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], mate: null, last_move: null };
  assert.equal(fromShared(r).mate, 1);
});
test('fromShared rejects master games: only imported games count', () => assert.equal(fromShared({ ...row, category: 'master' }), null));
test('fromShared keeps when it was shared', () => assert.equal(fromShared(row).sharedAt, '2026-12-10T10:00:00Z'));

/* what counts as a standout move */
const QUIET = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1';
const OPERA = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16';
const PROMO = '8/5P1k/8/8/8/8/8/4K3 w - - 0 1';
const sd = (o) => standout(mk(o));
test('standout: a sacrifice', () => assert.equal(sd({ fen: OPERA, solution: ['b3b8', 'd7b8', 'd1d8'], themes: [], mate: 2, bestWin: 100, playedWin: 60 }), 'Sacrifice'));
test('standout: a sacrifice with no win figures still counts', () => assert.equal(sd({ fen: OPERA, solution: ['b3b8'], themes: [], bestWin: null, playedWin: null }), 'Sacrifice'));
test('standout: a sacrifice that does not win is left out', () => assert.equal(sd({ fen: OPERA, solution: ['b3b8'], themes: [], bestWin: 40, playedWin: 5 }), null));
test('standout: a forced mate in two or more', () => assert.equal(sd({ solution: ['b5c7', 'e8d8', 'c7a8'], themes: [], mate: 3, bestWin: 100, playedWin: 90 }), 'Mate in 3'));
test('standout: a mate in one never counts', () => assert.equal(sd({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], mate: 1, bestWin: 100, playedWin: 10 }), null));
test('standout: an underpromotion that wins', () => assert.equal(sd({ fen: PROMO, solution: ['f7f8n'], themes: ['promotion'], bestWin: 90, playedWin: 20 }), 'Underpromotion'));
test('standout: promoting to a queen is not an underpromotion', () => assert.equal(sd({ fen: PROMO, solution: ['f7f8q'], themes: ['promotion'], bestWin: 90, playedWin: 20 }), null));
test('standout: a winning quiet move the player missed', () => assert.equal(sd({ fen: QUIET, solution: ['a1a5'], themes: ['quiet move'], bestWin: 85, playedWin: 30 }), 'Quiet move'));
test('standout: a quiet move with a small swing is left out', () => assert.equal(sd({ fen: QUIET, solution: ['a1a5'], themes: ['quiet move'], bestWin: 85, playedWin: 70 }), null));
test('standout: a quiet move that does not win is left out', () => assert.equal(sd({ fen: QUIET, solution: ['a1a5'], themes: ['quiet move'], bestWin: 60, playedWin: 10 }), null));
test('standout: a quiet move with no win figures is left out', () => assert.equal(sd({ fen: QUIET, solution: ['a1a5'], themes: ['quiet move'], bestWin: null, playedWin: null }), null));
test('standout: a winning fork played out', () => assert.equal(sd({ solution: ['b5c7', 'e8d8', 'c7a8'], bestWin: 95, playedWin: 30 }), 'Fork'));
test('standout: a one-move fork is left out', () => assert.equal(sd({ solution: ['b5c7'], bestWin: 95, playedWin: 30 }), null));
test('standout: a winning combination', () => assert.equal(sd({ solution: ['b5c7', 'e8d8', 'c7a8'], themes: ['check'], bestWin: 95, playedWin: 30 }), 'Combination'));
test('standout: a plain capture is left out', () => assert.equal(sd({ fen: '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', solution: ['d1d5'], themes: ['capture'], bestWin: 95, playedWin: 20 }), null));
test('standout: a combination that starts with a capture is left out', () => {
  assert.equal(sd({ fen: '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', solution: ['d1d5', 'e8e7', 'd5d6'], themes: ['capture'], bestWin: 95, playedWin: 20 }), null);
});
test('standout: thresholds', () => assert.deepEqual(STANDOUT, { win: 70, swing: 30, sacrificeWin: 60 }));
test('standout: a broken position or move is left out', () => {
  assert.equal(sd({ fen: 'nonsense' }), null);
  assert.equal(sd({ solution: ['a1a8'] }), null);
  assert.equal(sd({ solution: [] }), null);
  assert.equal(standout(null), null);
});

/* the daily pick */
const FORK3 = { ...row, solution: ['b5c7', 'e8d8', 'c7a8'], best_win: 95, played_win: 30 };
const QROW = { ...row, fen: QUIET, solution: ['a1a5'], last_move: null, best_win: 85, played_win: 25, category: 'positional' };
const SAC = { ...row, fen: OPERA, solution: ['b3b8', 'd7b8', 'd1d8'], last_move: null, best_win: 100, played_win: 50, mate: null };
const MATE1 = { ...row, fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], category: 'blunder', last_move: null, themes: [] };
const at = (r, d) => ({ ...r, created_at: new Date(TODAY - d * DAY + 3600000).toISOString() }); // shared d days ago
test('sharedOfDay skips bad rows', () => assert.equal(sharedOfDay([{ ...FORK3, fen: 'x' }, FORK3], T).fen, FORK));
test('sharedOfDay of nothing is null', () => assert.equal(sharedOfDay([], T), null));
test('sharedOfDay only features standout moves', () => {
  assert.equal(sharedOfDay([row, MATE1], T), null);
  assert.equal(sharedOfDay([row, MATE1, QROW], T).fen, QUIET);
});
test('sharedOfDay picks the most interesting standout first', () => assert.equal(sharedOfDay([at(QROW, 1), at(SAC, 1)], T).fen, OPERA));
test('sharedOfDay never picks a master game', () => {
  assert.equal(sharedOfDay([{ ...SAC, category: 'master' }], T), null);
  assert.equal(sharedOfDay([{ ...SAC, category: 'master' }, QROW], T).fen, QUIET);
});
test('sharedOfDay uses positions from any time before today', () => assert.equal(sharedOfDay([at(FORK3, 400)], T).fen, FORK));
test('sharedOfDay waits until a position was shared before today', () => {
  const today = { ...FORK3, created_at: new Date(TODAY + 3600000).toISOString() };
  assert.equal(sharedOfDay([today], T), null);
  assert.equal(sharedOfDay([today], T + DAY).fen, FORK);
});
test('sharedOfDay does not depend on row order', () => {
  const rows = [at(FORK3, 5), at(QROW, 3), at(SAC, 2)];
  assert.equal(sharedOfDay(rows, T).fen, sharedOfDay([...rows].reverse(), T).fen);
});
test('sharedOfDay is the same all day', () => {
  const rows = [at(FORK3, 5), at(QROW, 3), at(SAC, 2)];
  assert.equal(sharedOfDay(rows, TODAY).fen, sharedOfDay(rows, TODAY + DAY - 1).fen);
});
test('sharedOfDay moves on to a new position the next day', () => {
  const rows = [at(FORK3, 5), at(QROW, 5)];
  assert.notEqual(sharedOfDay(rows, T).fen, sharedOfDay(rows, T + DAY).fen);
});
test('sharedOfDay does not repeat while there is something new', () => {
  const rows = [at(FORK3, 100), at(QROW, 100), at(SAC, 100)];
  const picks = [0, 1, 2].map((i) => sharedOfDay(rows, TODAY + i * DAY).fen);
  assert.equal(new Set(picks).size, 3, picks.join(' | '));
});
test('sharedOfDay: a newly shared standout is picked the next day', () => {
  const rows = [at(FORK3, 40), at(QROW, 40), { ...SAC, created_at: new Date(TODAY + 3600000).toISOString() }];
  assert.notEqual(sharedOfDay(rows, T).fen, OPERA);
  assert.equal(sharedOfDay(rows, T + DAY).fen, OPERA);
});
test('sharedOfDay with one standout keeps showing it', () => {
  const rows = [at(FORK3, 10), at(MATE1, 10)];
  assert.equal(sharedOfDay(rows, T).fen, FORK);
  assert.equal(sharedOfDay(rows, T + DAY).fen, FORK);
});
test('sharedOfDay never shows the same move two days running while there are others', () => {
  const rows = [at(FORK3, 90), at(QROW, 60), at(SAC, 30)];
  const picks = Array.from({ length: 40 }, (_, i) => sharedOfDay(rows, TODAY + i * DAY).fen);
  for (let i = 1; i < picks.length; i++) assert.notEqual(picks[i], picks[i - 1], `day ${i}`);
});
test('sharedOfDay shows each move once per round', () => {
  const rows = [at(FORK3, 90), at(QROW, 90), at(SAC, 90)];
  const picks = Array.from({ length: 9 }, (_, i) => sharedOfDay(rows, TODAY + i * DAY).fen);
  for (let i = 0; i < 9; i += 3) assert.equal(new Set(picks.slice(i, i + 3)).size, 3, picks.join(' | '));
});
test('sharedOfDay copes with a big pool quickly', () => {
  const many = Array.from({ length: 2000 }, (_, i) => ({ ...QROW, fen: QUIET, created_at: new Date(TODAY - (i % 365 + 1) * DAY).toISOString() }));
  const t0 = Date.now();
  sharedOfDay(many, T);
  assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0}ms`);
});
test('sharedOfDay starts a new round once everything has been used', () => {
  const rows = [at(FORK3, 10), at(QROW, 10)];
  const picks = [0, 1, 2, 3].map((i) => sharedOfDay(rows, TODAY + i * DAY).fen);
  assert.equal(new Set(picks).size, 2);
  assert.notEqual(picks[0], picks[1]);
  assert.notEqual(picks[2], picks[3]);
});

test('asTrainPuzzle has one id per day', () => assert.equal(asTrainPuzzle(fromShared(row), T).id, 'daily:2026-12-17'));
test('asTrainPuzzle: a new id the next day', () => assert.equal(asTrainPuzzle(fromShared(row), T + DAY).id, 'daily:2026-12-18'));
test('asTrainPuzzle plays as a master-style puzzle', () => {
  const p = asTrainPuzzle(fromShared(row), T);
  assert.equal(p.category, 'master');
  assert.equal(p.daily, '2026-12-17');
  assert.equal(p.playedSan, 'Nc7+');
  assert.equal(p.event, 'Move of the day, Dec 17');
});

test('toShare picks the most interesting first', () => {
  const a = mk({ id: 'a', category: 'blunder', themes: [] });
  const b = mk({ id: 'b', mate: 4 });
  assert.equal(toShare([a, b], new Set())[0].id, 'b');
});
test('toShare skips ones already shared', () => assert.equal(toShare([mk({ id: 'a' })], new Set(['a'])).length, 0));
test('toShare skips master games', () => assert.equal(toShare([mk({ category: 'master', famous: true })], new Set()).length, 0));
test('toShare sends standout moves first', () => {
  const big = mk({ id: 'big', playedWin: 0 });
  const star = mk({ id: 'star', fen: QUIET, solution: ['a1a5'], themes: ['quiet move'], category: 'blunder', bestWin: 85, playedWin: 30 });
  assert.equal(toShare([big, star], new Set())[0].id, 'star');
});
test('toShare sends a standout, however plain it scores', () => {
  const star = mk({ id: 'star', fen: QUIET, solution: ['a1a5'], themes: ['quiet move'], category: 'blunder', bestWin: 72, playedWin: 40 });
  assert.equal(toShare([star], new Set()).length, 1);
});
test('toShare sends plain ones too: every puzzle has a chance of being seen', () => assert.equal(toShare([mk({ category: 'blunder', themes: ['capture'], bestWin: 60, playedWin: 50 })], new Set()).length, 1));
test('toShare sends them all at once', () => assert.equal(toShare(Array.from({ length: 300 }, (_, i) => mk({ id: `p${i}` })), new Set()).length, 300));
test('toShare leaves out what the database or another player\'s browser would refuse', () => {
  assert.deepEqual(toShare([mk({ category: 'basic' }), mk({ solution: [] }), mk({ solution: ['a1a1'] }), mk({ userColor: 'b' }), mk({ fen: 'x' })], new Set()), []);
});
test('unnamed puzzles shared since sharing became automatic are not behind named ones', () => {
  const at = (t, o) => ({ ...toShared(mk(o)), white: null, black: null, created_at: new Date(t).toISOString() });
  const later = AUTO_SINCE + 3 * DAY;
  const named = { ...at(AUTO_SINCE + HOUR, { bestWin: 90 }), white: 'A', black: 'B' };
  const plain = at(AUTO_SINCE + HOUR, { fen: 'q3kb1r/7p/8/1N6/8/8/8/1RB1K2R w - - 0 20', bestWin: 95, solution: ['b5c7', 'e8d8', 'c7a8'] });
  const first = sharedOfDay([named, plain], AUTO_SINCE + DAY);
  assert.equal(first.fen, plain.fen);
  assert.ok(sharedOfDay([named, plain], later));
});
test('toShare sends at most n', () => {
  const list = Array.from({ length: 9 }, (_, i) => mk({ id: `p${i}` }));
  assert.equal(toShare(list, new Set(), 5).length, 5);
});

/* the shared database */
const cfg = sharedConfig('https://abc.supabase.co/', 'sb_publishable_x');
test('no config, no database', () => assert.equal(sharedConfig('', ''), null));
test('the shipped config points at the Supabase project', () => assert.match(sharedConfig().url, /^https:\/\/[a-z0-9]+\.supabase\.co$/));
test('the shipped key is a public one, never a secret', () => {
  const { key } = sharedConfig();
  assert.ok(key.startsWith('sb_publishable_'), 'use the publishable key');
  assert.ok(!/secret|service_role/i.test(key));
});
test('config trims the trailing slash', () => assert.equal(cfg.url, 'https://abc.supabase.co'));
test('dailyUrl asks for everything shared before today', () => {
  const u = dailyUrl(cfg, T);
  assert.ok(u.startsWith('https://abc.supabase.co/rest/v1/shared_puzzles?'));
  assert.ok(u.includes('created_at=gte.2026-12-22T05:00:00.000Z'), 'nothing from before the clear-out');
  assert.ok(u.includes('created_at=lt.2026-12-17T12:00:00.000Z'));
});
test('dailyUrl leaves out master games', () => assert.ok(dailyUrl(cfg, T).includes('category=neq.master')));
test('fetchDailyPool sends the key and returns rows', async () => {
  let seen;
  const rows = await fetchDailyPool(cfg, T, async (url, opts) => { seen = opts; return { ok: true, json: async () => [row] }; });
  assert.equal(rows.length, 1);
  assert.equal(seen.headers.apikey, 'sb_publishable_x');
  assert.equal(seen.headers.Authorization, undefined);
});
test('fetchDailyPool sends a bearer for older anon keys', async () => {
  let seen;
  await fetchDailyPool(sharedConfig('https://a.co', 'eyJabc'), T, async (u, o) => { seen = o; return { ok: true, json: async () => [] }; });
  assert.equal(seen.headers.Authorization, 'Bearer eyJabc');
});
test('fetchDailyPool fails on an error', async () => {
  await assert.rejects(fetchDailyPool(cfg, T, async () => ({ ok: false, status: 500 })), /500/);
});
test('fetchDailyPool copes with a non-list answer', async () => {
  assert.deepEqual(await fetchDailyPool(cfg, T, async () => ({ ok: true, json: async () => ({}) })), []);
});
test('share posts only the shared fields and skips duplicates', async () => {
  let url, opts;
  const n = await share(cfg, [own], async (u, o) => { url = u; opts = o; return { ok: true }; }, null, { names: true });
  assert.equal(n, 1);
  assert.equal(opts.method, 'POST');
  assert.ok(url.endsWith('/rest/v1/shared_puzzles?on_conflict=fen'));
  assert.match(opts.headers.Prefer, /ignore-duplicates/);
  assert.ok(opts.body.includes('SecretRival'), 'the players\' names go with the puzzle');
  assert.ok(!opts.body.includes('lichess.org/abc'), 'the game link never does');
});
test('share with nothing sends nothing', async () => {
  let called = false;
  assert.equal(await share(cfg, [], async () => { called = true; }), 0);
  assert.equal(called, false);
});
test('share fails on an error', async () => {
  await assert.rejects(share(cfg, [own], async () => ({ ok: false, status: 401 })), /401/);
});
