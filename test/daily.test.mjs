import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dayStart, dayKey, dayLabel, isSacrifice, interest, hash, best,
  yourBest, toShared, fromShared, sharedOfDay, asTrainPuzzle, toShare, recentWindow, MAX_SOLUTION, WINDOW_DAYS,
} from '../js/daily.js';
import { sharedConfig, recentUrl, fetchRecent, share } from '../js/shared.js';

const T = Date.UTC(2026, 11, 17, 12); // Thursday 17 Dec 2026
const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const mk = (o = {}) => ({ id: 'g#1', category: 'missed_win', fen: FORK, solution: ['b5c7'], themes: ['check', 'fork'], userColor: 'w', moveNo: 20, bestWin: 90, playedWin: 50, mate: null, ...o });

/* days */
const DAY = 86400000;
const TODAY = Date.UTC(2026, 11, 17);
test('day starts at midnight UTC', () => assert.equal(dayStart(T), TODAY));
test('midnight is the start of its own day', () => assert.equal(dayStart(TODAY), TODAY));
test('a minute to midnight is still the same day', () => assert.equal(dayStart(TODAY + DAY - 60000), TODAY));
test('dayKey names the date', () => assert.equal(dayKey(T), '2026-12-17'));
test('dayKey changes at midnight UTC', () => assert.equal(dayKey(TODAY + DAY), '2026-12-18'));
test('dayKey is the same all day', () => assert.equal(dayKey(TODAY), dayKey(TODAY + DAY - 1)));
test('dayKey crosses the new year', () => assert.equal(dayKey(Date.UTC(2027, 0, 1, 3)), '2027-01-01'));
test('dayLabel names the day', () => assert.equal(dayLabel(T), 'Dec 17'));
test('dayLabel uses UTC, not the local clock', () => assert.equal(dayLabel(TODAY + DAY - 1), 'Dec 17'));
test('recentWindow is the two weeks before today', () => {
  const { from, to } = recentWindow(T);
  assert.equal(to, TODAY);
  assert.equal(from, TODAY - WINDOW_DAYS * DAY);
  assert.equal(WINDOW_DAYS, 14);
});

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
test('yourBest ignores master puzzles', () => {
  const m = mk({ id: 'm', category: 'master', famous: true, mate: 5 });
  const own = mk({ id: 'o', category: 'blunder' });
  assert.equal(yourBest([m, own], T).id, 'o');
});
test('yourBest with no own puzzles is null', () => assert.equal(yourBest([], T), null));

test('yourBest picks only from imported-game categories', () => {
  const odd = mk({ id: 'x', category: 'weird', mate: 5 });
  assert.equal(yourBest([odd, mk({ id: 'o' })], T).id, 'o');
});
test('yourBest is the same all day', () => {
  const list = [mk({ id: 'a' }), mk({ id: 'b', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', solution: ['a1a8'], themes: [] })];
  assert.equal(yourBest(list, TODAY).id, yourBest(list, TODAY + DAY - 1).id);
});

/* what is shared */
const own = mk({ id: 'g1#40', opponent: 'SecretRival', gameUrl: 'https://lichess.org/abc', site: 'Lichess', date: '2026-12-01', lastMove: 'e7e8', timeClass: 'blitz' });
test('toShared sends the position and the answer', () => {
  const s = toShared(own);
  assert.equal(s.fen, FORK);
  assert.deepEqual(s.solution, ['b5c7']);
  assert.equal(s.side, 'w');
});
test('toShared leaves out names and links', () => {
  const text = JSON.stringify(toShared(own));
  for (const bad of ['SecretRival', 'lichess.org', 'g1#40', '2026-12-01']) assert.ok(!text.includes(bad), bad);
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

/* the daily pick */
const MATE1 = { ...row, fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], category: 'blunder', last_move: null, themes: [] };
const MATE1B = { ...MATE1, fen: '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1', solution: ['a1a8'] };
const at = (r, d) => ({ ...r, created_at: new Date(TODAY - d * DAY + 3600000).toISOString() }); // shared d days ago
test('sharedOfDay skips bad rows', () => assert.equal(sharedOfDay([{ ...row, fen: 'x' }, row], T).fen, FORK));
test('sharedOfDay of nothing is null', () => assert.equal(sharedOfDay([], T), null));
test('sharedOfDay picks the most interesting', () => assert.equal(sharedOfDay([MATE1, row], T).fen, FORK));
test('sharedOfDay never picks a master game', () => {
  assert.equal(sharedOfDay([{ ...row, category: 'master' }], T), null);
  assert.equal(sharedOfDay([{ ...row, category: 'master', fen: FORK }, MATE1], T).fen, MATE1.fen);
});
test('sharedOfDay waits until a position was shared before today', () => {
  const today = { ...row, created_at: new Date(TODAY + 3600000).toISOString() };
  assert.equal(sharedOfDay([today], T), null);
  assert.equal(sharedOfDay([today], T + DAY).fen, FORK);
});
test('sharedOfDay does not depend on row order', () => {
  const rows = [at(row, 5), at(MATE1, 3), at(MATE1B, 2)];
  assert.equal(sharedOfDay(rows, T).fen, sharedOfDay([...rows].reverse(), T).fen);
});
test('sharedOfDay is the same all day', () => {
  const rows = [at(row, 5), at(MATE1, 3), at(MATE1B, 2)];
  assert.equal(sharedOfDay(rows, TODAY).fen, sharedOfDay(rows, TODAY + DAY - 1).fen);
});
test('sharedOfDay moves on to a new position the next day', () => {
  const rows = [at(row, 5), at(MATE1, 5)];
  const a = sharedOfDay(rows, T).fen;
  const b = sharedOfDay(rows, T + DAY).fen;
  assert.notEqual(a, b);
});
test('sharedOfDay does not repeat while there is something new', () => {
  const rows = [at(row, 10), at(MATE1, 4), at(MATE1B, 4)];
  const picks = [0, 1, 2].map((i) => sharedOfDay(rows, TODAY + i * DAY).fen);
  assert.equal(new Set(picks).size, 3, picks.join(' | '));
});
test('sharedOfDay: a newly shared standout is picked the next day', () => {
  const rows = [at(MATE1, 6), at(MATE1B, 6), { ...row, created_at: new Date(TODAY + 3600000).toISOString() }];
  assert.notEqual(sharedOfDay(rows, T).fen, FORK);
  assert.equal(sharedOfDay(rows, T + DAY).fen, FORK);
});
test('sharedOfDay with one position keeps showing it', () => {
  const rows = [at(row, 10)];
  assert.equal(sharedOfDay(rows, T).fen, FORK);
  assert.equal(sharedOfDay(rows, T + DAY).fen, FORK);
});
test('sharedOfDay starts a new round once everything has been used', () => {
  const rows = [at(row, 10), at(MATE1, 10)];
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
test('toShare skips dull ones', () => assert.equal(toShare([mk({ category: 'blunder', themes: ['capture'], bestWin: 60, playedWin: 50 })], new Set()).length, 0));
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
test('recentUrl asks for the last two weeks, up to today', () => {
  const u = recentUrl(cfg, T);
  assert.ok(u.startsWith('https://abc.supabase.co/rest/v1/shared_puzzles?'));
  assert.ok(u.includes('created_at=gte.2026-12-03T00:00:00.000Z'));
  assert.ok(u.includes('created_at=lt.2026-12-17T00:00:00.000Z'));
});
test('recentUrl leaves out master games', () => assert.ok(recentUrl(cfg, T).includes('category=neq.master')));
test('fetchRecent sends the key and returns rows', async () => {
  let seen;
  const rows = await fetchRecent(cfg, T, async (url, opts) => { seen = opts; return { ok: true, json: async () => [row] }; });
  assert.equal(rows.length, 1);
  assert.equal(seen.headers.apikey, 'sb_publishable_x');
  assert.equal(seen.headers.Authorization, undefined);
});
test('fetchRecent sends a bearer for older anon keys', async () => {
  let seen;
  await fetchRecent(sharedConfig('https://a.co', 'eyJabc'), T, async (u, o) => { seen = o; return { ok: true, json: async () => [] }; });
  assert.equal(seen.headers.Authorization, 'Bearer eyJabc');
});
test('fetchRecent fails on an error', async () => {
  await assert.rejects(fetchRecent(cfg, T, async () => ({ ok: false, status: 500 })), /500/);
});
test('fetchRecent copes with a non-list answer', async () => {
  assert.deepEqual(await fetchRecent(cfg, T, async () => ({ ok: true, json: async () => ({}) })), []);
});
test('share posts only the shared fields and skips duplicates', async () => {
  let url, opts;
  const n = await share(cfg, [own], async (u, o) => { url = u; opts = o; return { ok: true }; });
  assert.equal(n, 1);
  assert.equal(opts.method, 'POST');
  assert.ok(url.endsWith('/rest/v1/shared_puzzles?on_conflict=fen'));
  assert.match(opts.headers.Prefer, /ignore-duplicates/);
  assert.ok(!opts.body.includes('SecretRival'));
});
test('share with nothing sends nothing', async () => {
  let called = false;
  assert.equal(await share(cfg, [], async () => { called = true; }), 0);
  assert.equal(called, false);
});
test('share fails on an error', async () => {
  await assert.rejects(share(cfg, [own], async () => ({ ok: false, status: 401 })), /401/);
});
