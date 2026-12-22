// Your chess profile: the overall rating, the wedge chart, the headline numbers and the style
// matches with modern players (js/profile.js), and the page wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { overallOf, bandOf, BANDS, styleOf, wedges, headline, bestOpening, latestRatings, learnFrom, styleMatches, MODERN, DRAWS } from '../js/profile.js';
import { AREAS } from '../js/skills.js';

const areaList = (ratings) => AREAS.map((a, i) => ({ key: a.key, name: a.name, rating: ratings[i], level: null, model: a.model, known: a.known, line: '' }));
const prof = (ratings) => {
  const areas = areaList(ratings);
  const rated = areas.filter((a) => a.rating != null);
  return { areas, rated: rated.length,
    strongest: [...rated].sort((a, b) => b.rating - a.rating)[0] || null,
    weakest: [...rated].sort((a, b) => a.rating - b.rating)[0] || null };
};
const SAMPLE = [68, 54, 77, 71, 86, 63, 48, 81]; // tactics, safety, opening, positional, endgame, converting, defense, time
const g = (result, over = {}) => ({ result, site: 'chesscom', timeClass: 'blitz', date: 1, opening: { name: 'Italian Game: Giuoco Piano' }, ...over });

/* ---------- Overall rating and bands ---------- */
test('overall is the rounded average of the rated areas', () => {
  assert.equal(overallOf(prof(SAMPLE)), 69);
  assert.equal(overallOf(prof([80, null, 60, null, null, null, null, null])), 70);
});

test('overall is null before any area has enough games', () => {
  assert.equal(overallOf(prof(Array(8).fill(null))), null);
  assert.equal(overallOf(null), null);
});

test('bands follow the skills scale: 70 strong, 55 good, 40 fair, below that weak', () => {
  assert.deepEqual([100, 70, 69, 55, 54, 40, 39, 0].map(bandOf), ['strong', 'strong', 'good', 'good', 'fair', 'fair', 'weak', 'weak']);
  assert.equal(bandOf(null), 'none');
  assert.deepEqual(BANDS.map((b) => b.key), ['strong', 'good', 'fair', 'weak']);
});

test('the style label comes from the strongest area, once it is at least 55', () => {
  assert.equal(styleOf(prof(SAMPLE)), 'Endgame player');
  assert.equal(styleOf(prof([90, 10, 10, 10, 10, 10, 10, 10])), 'Tactician');
  assert.equal(styleOf(prof([50, 10, 10, 10, 10, 10, 10, 10])), null);
  assert.equal(styleOf(prof(Array(8).fill(null))), null);
});

/* ---------- Wedge chart ---------- */
test('one wedge per area, clockwise from the top, each a closed path', () => {
  const ws = wedges(areaList(SAMPLE));
  assert.equal(ws.length, 8);
  assert.deepEqual(ws.map((w) => w.key), AREAS.map((a) => a.key));
  for (const w of ws) assert.match(w.d, /^M[-\d.]+,[-\d.]+ L.* A.* L.* A.*Z$/);
  // The first wedge starts just right of straight up.
  const [x, y] = ws[0].d.slice(1).split(' ')[0].split(',').map(Number);
  assert.ok(x > 0 && x < 5 && y < -40, `${x},${y}`);
});

test('a wedge reaches further out the higher the rating', () => {
  const radius = (w) => Number(w.d.match(/ A([\d.]+),/)[1]);
  const ws = wedges(areaList([100, 0, 50, 50, 50, 50, 50, 50]), { inner: 40, outer: 140 });
  assert.equal(radius(ws[0]), 140);
  assert.equal(radius(ws[1]), 40);
  assert.equal(radius(ws[2]), 90);
});

test('an unrated area draws as an empty outline at full length, so the chart keeps its shape', () => {
  const ws = wedges(areaList([null, 50, 50, 50, 50, 50, 50, 50]), { inner: 40, outer: 140 });
  assert.equal(ws[0].empty, true);
  assert.equal(ws[0].band, 'none');
  assert.equal(Number(ws[0].d.match(/ A([\d.]+),/)[1]), 140);
  assert.equal(ws[1].empty, false);
});

test('labels sit outside the chart, anchored away from the middle', () => {
  const ws = wedges(areaList(SAMPLE), { outer: 150 });
  for (const w of ws) assert.ok(Math.hypot(w.label.x, w.label.y) > 160);
  assert.equal(ws[1].label.anchor, 'start'); // right side
  assert.equal(ws[6].label.anchor, 'end'); // left side
});

test('ratings outside 0 to 100 are clamped', () => {
  const radius = (w) => Number(w.d.match(/ A([\d.]+),/)[1]);
  const ws = wedges(areaList([140, -20, 50, 50, 50, 50, 50, 50]), { inner: 40, outer: 140 });
  assert.equal(radius(ws[0]), 140);
  assert.equal(radius(ws[1]), 40);
});

/* ---------- Headline numbers ---------- */
test('headline: record, games, chances taken, puzzles solved and survival best', () => {
  const games = [g('win'), g('win'), g('loss'), g('draw'), g('aborted')];
  const puzzles = [{ category: 'blunder', solved: 2 }, { category: 'missed_win', solved: 0 }, { category: 'master', solved: 3 }, { category: 'positional', solved: 1 }];
  const h = headline(games, puzzles, { found: 3, chances: 4 }, 23);
  assert.deepEqual(h.record, { win: 2, loss: 1, draw: 1 });
  assert.equal(h.games, 5);
  assert.equal(h.chances, 75);
  assert.equal(h.solved, 2, 'master games are not your puzzles');
  assert.equal(h.survival, 23);
});

test('headline: no chances yet reads as unknown, not 0%', () => {
  assert.equal(headline([], [], { found: 0, chances: 0 }).chances, null);
});

test('best opening: the highest score over at least three games', () => {
  const games = [
    g('win'), g('win'), g('loss'),
    g('win', { opening: { name: 'Sicilian Defense: Najdorf' } }), g('win', { opening: { name: 'Sicilian Defense' } }), g('win', { opening: { name: 'Sicilian Defense' } }), g('draw', { opening: { name: 'Sicilian Defense' } }),
    g('win', { opening: { name: 'French Defense' } }), g('win', { opening: { name: 'French Defense' } }),
  ];
  assert.deepEqual(bestOpening(games), { name: 'Sicilian Defense', games: 4, score: 88 });
});

test('best opening: none with fewer than three games in any opening', () => {
  assert.equal(bestOpening([g('win'), g('win')]), null);
});

test('latest rating on each site comes from the newest game', () => {
  const games = [g('win', { myRating: 1400, date: 1 }), g('win', { myRating: 1432, date: 5 }), g('win', { site: 'lichess', timeClass: 'rapid', myRating: 1610, date: 2 }), g('win', { site: 'lichess' })];
  assert.deepEqual(latestRatings(games), [{ site: 'chesscom', timeClass: 'blitz', rating: 1432 }, { site: 'lichess', timeClass: 'rapid', rating: 1610 }]);
});

/* ---------- Players to learn from ---------- */
test('learn from: the models for your two best areas and your weakest one', () => {
  const l = learnFrom(prof(SAMPLE));
  assert.deepEqual(l.map((x) => [x.key, x.why]), [['endgame', 'strength'], ['time', 'strength'], ['defense', 'weakness']]);
  assert.equal(l[0].model, 'José Raúl Capablanca');
  assert.deepEqual(learnFrom(prof(Array(8).fill(null))), []);
});

/* ---------- Modern players with a style like yours ---------- */
test('style matches: your standout areas, strongest first, at most three', () => {
  const m = styleMatches([], prof(SAMPLE));
  assert.deepEqual(m.map((x) => x.player), ['Magnus Carlsen', 'Hikaru Nakamura', 'Fabiano Caruana']);
  assert.deepEqual(m.map((x) => x.grade), ['A', 'A', 'B']);
});

test('style matches: someone who draws a lot is compared with Bluebaum', () => {
  const games = [...Array(6).fill(0).map(() => g('draw')), ...Array(6).fill(0).map(() => g('win'))];
  const m = styleMatches(games, prof(Array(8).fill(50)));
  assert.equal(m[0].player, 'Matthias Bluebaum');
  assert.equal(m[0].trait, 'draws');
  assert.match(m[0].why, /You drew 50% of your games/);
  assert.equal(m[0].grade, 'A');
});

test('style matches: a drawing style makes the list even when the areas are higher', () => {
  const games = [...Array(3).fill(0).map(() => g('draw')), ...Array(7).fill(0).map(() => g('win'))];
  const m = styleMatches(games, prof([90, 90, 90, 90, 90, 90, 90, 90]));
  assert.equal(m.length, 3);
  assert.equal(m[0].player, 'Matthias Bluebaum');
  assert.equal(m[0].grade, 'A', '30% drawn is a strong match');
});

test('style matches: a few draws, or too few games, are not a drawing style', () => {
  const few = [g('draw'), g('draw'), g('win')];
  assert.ok(!styleMatches(few, prof(Array(8).fill(50))).some((x) => x.trait === 'draws'));
  const rare = [g('draw'), ...Array(19).fill(0).map(() => g('win'))];
  assert.ok(!styleMatches(rare, prof(Array(8).fill(50))).some((x) => x.trait === 'draws'));
  assert.equal(DRAWS.min, 10);
});

test('style matches: areas under 55 and unrated ones never match', () => {
  assert.deepEqual(styleMatches([], prof([54, null, 30, 10, 0, 20, 40, 50])), []);
});

test('every trait has one modern player, and every skill area is covered', () => {
  const traits = MODERN.map((x) => x.trait);
  assert.equal(new Set(traits).size, traits.length);
  for (const a of AREAS) assert.ok(traits.includes(a.key), a.key);
  assert.ok(traits.includes('draws'));
  for (const p of MODERN) assert.ok(p.short && p.player.includes(p.short) && /^(is|was) /.test(p.known), p.player);
});

/* ---------- Page wiring ---------- */
test('the Profile page has its own view in the Your play section', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(html, /<section id="view-profile" class="view" hidden>/);
  assert.match(html, /id="pf-body"/);
  assert.match(html, /<a href="#profile" data-view="you">/);
  assert.equal([...html.matchAll(/aria-label="Your play">/g)].length, 4, 'Profile, Strengths & weaknesses, Openings and Settings share one set of tabs');
  assert.match(app, /const YOU_VIEWS = \['profile', 'weaknesses', 'openings', 'settings'\];/);
  assert.match(app, /if \(v === 'profile'\) renderProfile\(\);/);
});

test('the profile page text uses American spelling', () => {
  const js = readFileSync(new URL('../js/profile-view.js', import.meta.url), 'utf8') + readFileSync(new URL('../js/profile.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /\b(colour|practise|analyse[sd]?|favourite|centre|defence)\b/i);
});
