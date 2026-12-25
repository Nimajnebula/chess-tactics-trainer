// Your chess profile: the overall rating, your results in words, and the headline numbers
// (js/profile.js), and the page wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { overallOf, bandOf, BANDS, headline, bestOpening, latestRatings } from '../js/profile.js';
import { readdirSync } from 'node:fs';
import { tally, winShare, wonText, notWonText } from '../js/results.js';
import { AREAS } from '../js/skills.js';

const areaList = (ratings) => AREAS.map((a, i) => ({ key: a.key, name: a.name, rating: ratings[i], level: null, line: '' }));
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

/* ---------- Results in plain words ---------- */
const results = (...r) => r.map((result) => ({ result }));
test('only a win counts as won, a draw does not', () => {
  assert.equal(winShare(results('win', 'loss')), 50);
  assert.equal(winShare(results('win', 'draw')), 50);
  assert.equal(winShare(results('draw', 'draw', 'draw')), 0);
});
test('the share is a whole number of percent', () => {
  assert.equal(winShare(results('win', 'loss', 'loss')), 33);
  assert.equal(winShare(results('win', 'win', 'loss')), 67);
});
test('all won is 100 and all lost is 0', () => {
  assert.equal(winShare(results('win', 'win')), 100);
  assert.equal(winShare(results('loss')), 0);
});
test('games without a result are left out', () => assert.equal(winShare(results('win', 'aborted', undefined)), 100));
test('without a finished game there is no share', () => {
  assert.equal(winShare([]), null);
  assert.equal(winShare(), null);
  assert.equal(winShare(results('aborted')), null);
});
test('a record says how many you won, and the draws when there are any', () => {
  assert.equal(wonText(tally(results('win', 'win', 'loss'))), 'won 2 of 3');
  assert.equal(wonText(tally(results('win', 'draw', 'draw', 'loss', 'aborted'))), 'won 1 of 4 and drew 2');
  assert.equal(wonText({ n: 4, wins: 1, draws: 2 }, true), 'won 1 of 4 games and drew 2');
  assert.equal(wonText({ n: 1, wins: 1, draws: 0 }, true), 'won 1 of 1 game');
});
test('the games you did not win: lost, drew, or both', () => {
  assert.equal(notWonText(4, { losses: 7, draws: 0 }), '4 of the 7 games you lost');
  assert.equal(notWonText(1, { losses: 1, draws: 2 }), '1 of the 3 games you lost or drew');
  assert.equal(notWonText(2, { losses: 2, draws: 0 }), 'every game you lost');
  assert.equal(notWonText(1, { losses: 0, draws: 1 }), 'the one game you drew');
});
test('no page talks about points, a share or a score for your results', () => {
  const dir = new URL('../js/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const s = readFileSync(new URL(f, dir), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(s, /of the points|points? you dropped|You scored? \$|% score`|share of the points|Masters scored/i, f);
  }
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

/* ---------- Your numbers, not other people's ---------- */
test('no page about you compares you with a named player', () => {
  const src = ['js/profile.js', 'js/profile-view.js', 'js/skills.js', 'js/weaknesses-view.js', 'js/you-view.js'].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  for (const name of ['Tal', 'Petrosian', 'Kasparov', 'Karpov', 'Capablanca', 'Carlsen', 'Lasker', 'Nakamura', 'Bluebaum', 'Firouzja', 'Caruana', 'Gukesh', 'Karjakin']) assert.doesNotMatch(src, new RegExp(`\\b${name}\\b`), name);
  assert.doesNotMatch(src, /play like|style like|learn from/i);
  for (const a of AREAS) assert.ok(!a.model && !a.known, a.key);
});

/* ---------- Page wiring ---------- */
test('You is one page with five tabs, and the old addresses still lead there', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(html, /<section id="view-profile" class="view" hidden>/);
  assert.match(html, /<a href="#profile" data-view="you">You<\/a>/);
  assert.doesNotMatch(html, /id="menu-you"|id="view-week"/);
  assert.match(app, /const YOU_VIEWS = \['profile', 'weaknesses', 'scorecard', 'openings', 'clock'\];/);
  assert.equal(html.match(/<div data-you-tabs><\/div>/g).length, 5);
  for (const v of ['profile', 'weaknesses', 'scorecard', 'openings', 'clock']) {
    const view = html.slice(html.indexOf(`id="view-${v}"`), html.indexOf('\n  <section', html.indexOf(`id="view-${v}"`)));
    assert.match(view, /data-you-tabs/, v);
  }
  assert.match(app, /if \(v === 'profile'\) renderPlay\(arg\);/);
  assert.match(app, /const PARTS = \{ daily: 'practice' \};/);
  assert.match(app, /if \(name === 'week'\) \{ location\.replace\(`#profile/);
});

test('the profile page text uses American spelling', () => {
  const js = readFileSync(new URL('../js/profile-view.js', import.meta.url), 'utf8') + readFileSync(new URL('../js/profile.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /\b(colour|practise|analyse[sd]?|favourite|centre|defence)\b/i);
});
