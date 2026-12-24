// Your puzzle rating: Glicko-2 checked against Glickman's worked example, the first-try rule,
// the daily chart points, and the rating travelling with the profile when signed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  glicko2Period, glicko2, START, PUZZLE_RD, PROVISIONAL_RD, MIN_RD, KEEP_HISTORY, cleanRating, ratePuzzle,
  isProvisional, ratingLabel, diffLabel, counts, mergeRatings, rateTry, chartPoints, MAX_CHANGE,
} from '../js/rating.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test("Glicko-2 matches Glickman's worked example", () => {
  // Glickman, "Example of the Glicko-2 system": 1500/200/0.06, tau 0.5, three games.
  const out = glicko2Period({ r: 1500, rd: 200, vol: 0.06 }, [
    { r: 1400, rd: 30, score: 1 }, { r: 1550, rd: 100, score: 0 }, { r: 1700, rd: 300, score: 0 },
  ], 0.5);
  near(out.r, 1464.06, 0.05, 'rating');
  near(out.rd, 151.52, 0.05, 'deviation');
  near(out.vol, 0.05999, 0.00001, 'volatility');
});
test('solving a puzzle raises the rating, missing it lowers it', () => {
  assert.ok(glicko2(START, 1500, 1).r > 1500);
  assert.ok(glicko2(START, 1500, 0).r < 1500);
});
test('a win against an even puzzle and a loss move the same distance', () => {
  near(glicko2(START, 1500, 1).r - 1500, 1500 - glicko2(START, 1500, 0).r, 1e-6, 'symmetric');
});
test('a harder puzzle gives more for solving it', () => {
  assert.ok(glicko2(START, 1900, 1).r > glicko2(START, 1300, 1).r);
});
test('missing an easy puzzle costs more than missing a hard one', () => {
  assert.ok(glicko2(START, 1100, 0).r < glicko2(START, 1900, 0).r);
});
test('the rating settles as puzzles are played', () => {
  let s = { ...START };
  for (let i = 0; i < 30; i++) s = glicko2(s, 1500, i % 2);
  assert.ok(s.rd < START.rd);
  assert.ok(s.rd >= MIN_RD);
  assert.ok(s.rd <= PROVISIONAL_RD, `deviation after 30 puzzles ${s.rd}`);
});
test('a new rating moves more than a settled one', () => {
  const settled = { r: 1500, rd: 60, vol: 0.06 };
  assert.ok(glicko2(START, 1500, 1).r - 1500 > glicko2(settled, 1500, 1).r - 1500);
});
test('the deviation stays between its floor and the start', () => {
  let s = { r: 1500, rd: MIN_RD, vol: 0.06 };
  for (let i = 0; i < 50; i++) s = glicko2(s, 1500, 1);
  assert.ok(s.rd >= MIN_RD && s.rd <= START.rd);
});
test('a puzzle has a fixed deviation', () => assert.equal(PUZZLE_RD, 80));

test('cleanRating gives the starting rating for nothing or junk', () => {
  for (const x of [null, undefined, 'x', 3, []]) {
    const c = cleanRating(x);
    assert.equal(c.r, 1500); assert.equal(c.rd, 350); assert.equal(c.n, 0); assert.deepEqual(c.hist, []);
  }
});
test('cleanRating keeps good values and drops bad history points', () => {
  const c = cleanRating({ r: 1612.4, rd: 90, vol: 0.06, n: 12, wins: 7, hist: [['2026-12-01', 1550], 'junk', ['2026-12-02', 'x'], ['2026-12-03', 1612.4]] });
  assert.equal(c.r, 1612.4); assert.equal(c.n, 12); assert.equal(c.wins, 7);
  assert.deepEqual(c.hist, [['2026-12-01', 1550], ['2026-12-03', 1612]]);
});
test('cleanRating keeps the deviation in range', () => {
  assert.equal(cleanRating({ rd: 5 }).rd, MIN_RD);
  assert.equal(cleanRating({ rd: 9999 }).rd, START.rd);
});

test('ratePuzzle: the first puzzle starts the chart at 1500', () => {
  const res = ratePuzzle(null, 1500, true, '2026-12-18', 1000);
  assert.equal(res.before, 1500);
  assert.ok(res.after > 1500);
  assert.equal(res.diff, res.after - res.before);
  assert.deepEqual(res.rating.hist, [['start', 1500], ['2026-12-18', res.after]]);
  assert.equal(res.rating.n, 1); assert.equal(res.rating.wins, 1); assert.equal(res.rating.mt, 1000);
});
test('ratePuzzle: one chart point a day, the last rating that day', () => {
  let r = ratePuzzle(null, 1500, true, '2026-12-18').rating;
  r = ratePuzzle(r, 1500, true, '2026-12-18').rating;
  assert.equal(r.hist.length, 2);
  assert.equal(r.hist[1][1], Math.round(r.r));
  r = ratePuzzle(r, 1500, false, '2026-12-19').rating;
  assert.equal(r.hist.length, 3);
  assert.equal(r.n, 3); assert.equal(r.wins, 2);
});
test('ratePuzzle: the chart keeps its last points', () => {
  let r = null;
  for (let i = 0; i < KEEP_HISTORY + 30; i++) r = ratePuzzle(r, 1500, i % 2 === 0, `d${String(i).padStart(4, '0')}`).rating;
  assert.equal(r.hist.length, KEEP_HISTORY);
  assert.equal(r.hist.at(-1)[0], `d${String(KEEP_HISTORY + 29).padStart(4, '0')}`);
});
test('a missed puzzle shows a negative change', () => {
  const res = ratePuzzle(null, 1500, false, '2026-12-18');
  assert.ok(res.diff < 0);
});

test('the rating is provisional at first and shown with a question mark', () => {
  assert.equal(isProvisional(null), true);
  assert.equal(ratingLabel(null), '1500?');
  assert.equal(ratingLabel({ r: 1623.6, rd: 80 }), '1624');
  assert.equal(isProvisional({ r: 1623.6, rd: 80 }), false);
});
test('changes are written with a sign', () => {
  assert.equal(diffLabel(12), '+12');
  assert.equal(diffLabel(-7), '−7');
  assert.equal(diffLabel(0), '±0');
});
test('only the first try at a puzzle counts', () => {
  assert.equal(counts({ attempts: 0 }), true);
  assert.equal(counts({}), true);
  assert.equal(counts({ attempts: 1 }), false);
  assert.equal(counts(null), false);
});
test('of two ratings from before tries were kept, the one changed last wins and the other is set aside', () => {
  const a = { r: 1600, n: 3, mt: 10 }, b = { r: 1700, n: 4, mt: 20 };
  assert.deepEqual(mergeRatings(a, b), { rating: b, tries: [], aside: a });
  assert.deepEqual(mergeRatings(b, a), { rating: b, tries: [], aside: a });
  assert.equal(mergeRatings(null, b).rating, b);
  assert.equal(mergeRatings(a, null).rating, a);
});
test('a try the account lacks is added once, however often it syncs', () => {
  const try1 = { t: 5, opp: 1500, solved: true, day: '2026-12-18' }, try2 = { t: 6, opp: 1600, solved: false, day: '2026-12-17' };
  const phone = rateTry(null, 'phone', try1).rating, laptop = rateTry(null, 'laptop', try2).rating;
  const both = mergeRatings(laptop, phone, [try2], 'laptop').rating;
  assert.equal(both.n, 2); assert.equal(both.wins, 1);
  assert.deepEqual(both.hist.map((h) => h[0]), ['start', '2026-12-18'], 'the chart stays in order');
  assert.equal(mergeRatings(both, both, [try2], 'laptop').rating, both);
  assert.equal(mergeRatings(phone, both, [try1], 'phone').rating, both);
});

test('chart points fill the box, newest on the right', () => {
  const c = chartPoints([['start', 1500], ['2026-12-01', 1560], ['2026-12-02', 1480]], { width: 600, height: 160, pad: 8 });
  assert.equal(c.pts.length, 3);
  assert.equal(c.pts[0].x, 8); assert.equal(c.pts[2].x, 592);
  assert.ok(c.pts[1].y < c.pts[0].y && c.pts[2].y > c.pts[0].y, 'higher ratings sit higher');
  assert.ok(c.min <= 1480 && c.max >= 1560);
  assert.match(c.line, /^M8 [\d.]+ L300 [\d.]+ L592 [\d.]+$/);
  assert.ok(c.ticks.every((t) => t.v % 50 === 0 && t.y >= 0 && t.y <= 160));
});
test('a flat chart still spans at least 100 points', () => {
  const c = chartPoints([['start', 1500], ['d', 1500]]);
  assert.ok(c.max - c.min >= 100);
});
test('an empty chart draws nothing', () => assert.equal(chartPoints([]).line, ''));

/* ---------- The store ---------- */
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage = globalThis.localStorage || mem();
const store = await import('../js/store.js');

test('the store keeps the rating and marks the profile for upload', () => {
  store.resetLocal();
  assert.equal(store.puzzleRating(), null);
  const { rating } = ratePuzzle(null, 1500, true, '2026-12-18', 5000);
  store.setPuzzleRating(rating);
  assert.equal(store.puzzleRating().n, 1);
  assert.deepEqual(store.pending().profile.rating, rating);
});
test('clearing puzzles resets the rating, and it can be earned again', () => {
  store.clearAll();
  assert.equal(store.puzzleRating(), null);
  store.setPuzzleRating(ratePuzzle(store.puzzleRating(), 1500, true, '2026-12-18').rating);
  assert.equal(store.puzzleRating().n, 1);
});
test("the account's rating wins when it changed later", () => {
  store.resetLocal();
  store.setPuzzleRating({ ...START, n: 2, wins: 1, hist: [], mt: 100 });
  store.applyProfile({ accounts: {}, days: [], rating: { r: 1720, rd: 90, vol: 0.06, n: 40, wins: 30, hist: [], mt: 200 }, mt: 0 });
  assert.equal(store.puzzleRating().n, 40);
});
test("this browser's rating stays when it changed later", () => {
  store.resetLocal();
  store.setPuzzleRating({ ...START, n: 5, wins: 1, hist: [], mt: 300 });
  store.applyProfile({ accounts: {}, days: [], rating: { r: 1720, rd: 90, vol: 0.06, n: 40, wins: 30, hist: [], mt: 200 }, mt: 0 });
  assert.equal(store.puzzleRating().n, 5);
});

/* ---------- The pages ---------- */
const { ratingSectionHtml, ratingChartHtml, dayText } = await import('../js/rating-view.js');
test('the Profile section invites you to start before any rated puzzle', () => {
  assert.match(ratingSectionHtml(null), /starts at 1500/);
  assert.doesNotMatch(ratingSectionHtml(null), /<svg/);
});
test('the Profile section shows the number, the facts, and at the top a chart with a table', () => {
  let r = null;
  for (const [d, ok] of [['2026-12-16', true], ['2026-12-17', false], ['2026-12-18', true]]) r = ratePuzzle(r, 1500, ok, d).rating;
  const html = ratingSectionHtml(r);
  assert.match(html, new RegExp(`<b>${ratingLabel(r).replace('?', '\\?')}</b>`));
  assert.match(html, /Puzzles rated<\/dt><dd>3</);
  assert.match(html, /Solved first try<\/dt><dd>67%</);
  const chart = ratingChartHtml(r);
  assert.match(chart, /<path class="rt-line" d="M/);
  assert.match(chart, /Show as a table/);
  assert.equal((chart.match(/<tr><td>/g) || []).length, 4);
});
test('chart days are written out in American style', () => {
  assert.equal(dayText('2026-12-18'), 'Dec 18, 2026');
  assert.equal(dayText('start'), 'Start');
});
test('Train rates only first tries, and a skip after a wrong move counts as a miss', () => {
  const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(src, /rated: isRated\(p\)/);
  assert.match(src, /ratePuzzleTry\(correct && cur\.clean\)/);
  assert.match(src, /id === 'p-skip' && !cur\.done && !cur\.clean\) \{ markToday\(cur\.p\.id, false\); ratePuzzleTry\(false\)/);
});
test('one puzzle moves a new rating at most 60 points', () => {
  assert.equal(ratePuzzle(null, 400, false, 'd').diff, -MAX_CHANGE.provisional);
  assert.equal(ratePuzzle(null, 2800, true, 'd').diff, MAX_CHANGE.provisional);
});
test('one puzzle moves a settled rating at most 30 points', () => {
  const settled = { r: 1500, rd: 70, vol: 0.06, n: 50, wins: 25, hist: [] };
  assert.ok(Math.abs(ratePuzzle(settled, 400, false, 'd').diff) <= 30);
  assert.ok(Math.abs(ratePuzzle(settled, 2800, true, 'd').diff) <= 30);
});
test('How it works explains the puzzle rating with its real numbers', async () => {
  const { howHtml } = await import('../js/how.js');
  const html = howHtml();
  assert.match(html, /Your puzzle rating/);
  assert.match(html, new RegExp(`at most ${MAX_CHANGE.provisional} points`));
  assert.match(html, new RegExp(`${MAX_CHANGE.settled} once settled`));
  assert.match(html, /first try/);
});
