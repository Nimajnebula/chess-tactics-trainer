// Other players' puzzles and Puzzle survival: difficulty ratings, the shared rows turned into
// Train puzzles, and the rules of a survival run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  difficulty, communityPuzzles, communityId, recordCommunity, survivalPool, targetRating, pickNext,
  newRun, scoreRun, topRating, better, poolText, LIVES, START_RATING, STEP, MIN_RATING, MAX_RATING,
} from '../js/survival.js';
import { levelPuzzle } from '../js/level.js';
import * as S from '../js/survival.js';
import { Chess } from '../js/vendor/chess.js';
import { allUrl, fetchAllShared } from '../js/shared.js';
import { puzzlePlayers } from '../js/players.js';

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20'; // Nc7+ forks king and queen
const MATE1 = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 30'; // Ra8#
const HANGING = '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 40'; // Rxd5 wins a loose queen
const row = (o = {}) => ({ fen: FORK, solution: ['b5c7', 'e8d8', 'c7a8'], category: 'missed_win', themes: ['fork'], move_no: 20, side: 'w', last_move: null, mate: null, best_win: 95, played_win: 30, time_class: 'blitz', created_at: '2026-12-01T10:00:00Z', ...o });
const LICHESS = JSON.parse(readFileSync(new URL('../data/level-puzzles.json', import.meta.url), 'utf8')).puzzles.map((r) => levelPuzzle(r));
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

/* ---------- Difficulty ---------- */
test('difficulty is a rating between the bounds, in steps of 25', () => {
  for (const p of [row(), { fen: MATE1, solution: ['a1a8'], category: 'missed_win' }, { fen: HANGING, solution: ['d2d5'], category: 'blunder' }]) {
    const r = difficulty(p);
    assert.ok(r >= MIN_RATING && r <= MAX_RATING, `${r}`);
    assert.equal(r % 25, 0);
  }
});

test('a mate in one is easier than a three-move fork', () => {
  assert.ok(difficulty({ fen: MATE1, solution: ['a1a8'], category: 'missed_win', mate: 1 }) < difficulty(row()));
});

test('taking a loose queen is one of the easiest puzzles', () => {
  assert.ok(difficulty({ fen: HANGING, solution: ['d2d5'], category: 'blunder' }) <= 1000);
});

test('an answer cut short after one move is not taken for an easy puzzle', () => {
  // The same fork, saved as one move or as the whole line: finding Nc7+ is just as hard.
  const one = difficulty({ fen: FORK, solution: ['b5c7'], category: 'missed_win' });
  const two = difficulty({ fen: FORK, solution: ['b5c7', 'e8d8', 'c7a8'], category: 'missed_win' });
  assert.ok(Math.abs(two - one) <= 250, `${one} ${two}`);
});

test('a longer mate is harder', () => {
  const two = difficulty({ fen: '3r2k1/5ppp/8/8/8/2q5/4QPPP/4R1K1 w - - 0 1', solution: ['e2e8', 'd8e8', 'e1e8'], category: 'missed_win', mate: 2 });
  assert.ok(two > difficulty({ fen: MATE1, solution: ['a1a8'], category: 'missed_win', mate: 1 }));
});

test('a positional (quiet) puzzle is harder than the same move as a missed win', () => {
  const p = { fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', solution: ['e1d2'] };
  assert.ok(difficulty({ ...p, category: 'positional' }) > difficulty({ ...p, category: 'missed_win' }));
});

test('a quiet first move is harder than a capture', () => {
  const quiet = difficulty({ fen: '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 40', solution: ['e1f2'], category: 'missed_win' });
  const take = difficulty({ fen: HANGING, solution: ['d2d5'], category: 'missed_win' });
  assert.ok(quiet > take);
});

test('broken puzzles get a middle rating instead of throwing', () => {
  assert.equal(difficulty({ fen: 'nonsense', solution: ['e2e4'] }), 1200);
  assert.equal(difficulty({ fen: FORK, solution: [] }), 1200);
  assert.equal(difficulty({ fen: FORK, solution: ['a1a8'] }), 1200);
  assert.equal(difficulty(null), 1200);
});

test('estimates spread over several hundred rating points', () => {
  const rs = LICHESS.filter((_, i) => i % 20 === 0).map(({ rating, ...p }) => difficulty(p));
  assert.ok(rs.length > 20);
  assert.ok(Math.max(...rs) - Math.min(...rs) >= 600, `${Math.min(...rs)}..${Math.max(...rs)}`);
});

/* ---------- Other players' puzzles ---------- */
test('shared rows become Train puzzles with a stable id and a rating', () => {
  const [p] = communityPuzzles([row()]);
  assert.equal(p.id, communityId(FORK));
  assert.equal(p.community, true);
  assert.equal(p.source, 'community');
  assert.equal(p.userColor, 'w');
  assert.equal(p.bestSan, 'Nc7+');
  assert.equal(p.rating, difficulty(p));
  assert.equal(p.attempts, 0);
  assert.equal(p.solved, 0);
});

test('the same position always gets the same id, and different ones differ', () => {
  assert.equal(communityId(FORK), communityId(FORK));
  assert.notEqual(communityId(FORK), communityId(MATE1));
  assert.match(communityId(FORK), /^community:[0-9a-z]+$/);
});

test('broken shared rows are dropped', () => {
  const list = communityPuzzles([row({ fen: 'broken' }), row({ solution: ['a1a8'] }), row({ side: 'b' }), row({ category: 'secret' }), null]);
  assert.equal(list.length, 0);
});

test('positions you have yourself are left out (they are probably yours)', () => {
  assert.equal(communityPuzzles([row()], new Set([FORK])).length, 0);
});

test('a position shared twice appears once', () => {
  assert.equal(communityPuzzles([row(), row({ created_at: '2026-12-02T00:00:00Z' })]).length, 1);
});

test('progress on other players\' puzzles is applied', () => {
  const id = communityId(FORK);
  const [p] = communityPuzzles([row()], new Set(), { [id]: { attempts: 2, solved: 1 } });
  assert.equal(p.attempts, 2);
  assert.equal(p.solved, 1);
});

test('recordCommunity counts attempts and solves without changing the old object', () => {
  const a = {};
  const b = recordCommunity(a, 'community:x', false);
  const c = recordCommunity(b, 'community:x', true);
  assert.deepEqual(a, {});
  assert.deepEqual(b['community:x'], { attempts: 1, solved: 0 });
  assert.deepEqual(c['community:x'], { attempts: 2, solved: 1 });
});

test('other players\' puzzles never show names', () => {
  const [p] = communityPuzzles([row()]);
  assert.deepEqual(puzzlePlayers(p, { me: 'Ben' }), []);
});

test('nothing in a shared puzzle names the player who shared it', () => {
  const [p] = communityPuzzles([row({ opponent: 'Rival', user: 'Someone', game_url: 'https://x' })]);
  assert.equal(p.opponent, undefined);
  assert.equal(p.user, undefined);
  assert.equal(p.gameUrl, undefined);
});

test('allUrl asks for every puzzle shared since the clear-out, newest first, with every column the table has', () => {
  const u = new URL(allUrl({ url: 'https://demo.supabase.co', key: 'k' }));
  assert.equal(u.pathname, '/rest/v1/shared_puzzles');
  assert.equal(u.searchParams.get('order'), 'created_at.desc,id.desc');
  assert.ok(+u.searchParams.get('limit') >= 1000);
  assert.equal(u.searchParams.get('select'), '*');
  assert.equal(u.searchParams.get('created_at'), 'gte.2026-12-22T05:00:00.000Z');
});

test('fetchAllShared returns the rows, and sends the public key', async () => {
  let seen;
  const rows = await fetchAllShared({ url: 'https://demo.supabase.co', key: 'sb_publishable_x' }, async (url, init) => {
    seen = init.headers;
    return new Response(JSON.stringify([row()]), { status: 200 });
  });
  assert.equal(rows.length, 1);
  assert.equal(seen.apikey, 'sb_publishable_x');
});

test('fetchAllShared throws on an error and copes with a non-list reply', async () => {
  await assert.rejects(fetchAllShared({ url: 'https://d', key: 'k' }, async () => new Response('', { status: 500 })), /HTTP 500/);
  assert.deepEqual(await fetchAllShared({ url: 'https://d', key: 'k' }, async () => new Response('{}', { status: 200 })), []);
});

/* ---------- Survival ---------- */
const P = (fen, rating, extra = {}) => ({ fen, rating, solution: ['e2e4'], category: 'missed_win', userColor: 'w', ...extra });

test('only Lichess puzzles, once per position: no other player\'s, none from your games, no master games', () => {
  const L = (fen, rating) => P(fen, rating, { level: true });
  const pool = survivalPool([L('a', 900), P('b', 1100, { community: true }), P('c', 1200), P('m', 1500, { category: 'master' }), L('a', 950), L('d', 1300)]);
  assert.deepEqual(pool.map((p) => [p.fen, p.rating]), [['a', 900], ['d', 1300]]);
});

test('every puzzle in the pool has its own Lichess rating, from beginner to master strength', () => {
  const pool = survivalPool(LICHESS);
  assert.equal(pool.length, LICHESS.length);
  assert.ok(pool.every((p) => /^lichess:/.test(p.id) && Number.isFinite(p.rating)));
  const text = poolText(pool);
  const [, n, low, high] = text.match(/^(\d+) Lichess puzzles, rated (\d+) to (\d+)\.$/).map(Number);
  assert.ok(n > 2000 && low < 500 && high > 2300, text);
});

test('the pool skips puzzles with no answer or no rating', () => {
  assert.equal(survivalPool([{ fen: 'x', solution: [], rating: 900, level: true }, { solution: ['e2e4'], rating: 900, level: true }, { fen: 'y', solution: ['e2e4'], level: true }]).length, 0);
});

test('a perfect run climbs step by step with the Lichess ratings, right up to the hardest', () => {
  const pool = survivalPool(LICHESS);
  let run = newRun();
  for (let i = 0; i < 40; i++) {
    const p = pickNext(pool, run.used, run.solved);
    const aim = Math.min(targetRating(i), 2250);
    assert.ok(Math.abs(p.rating - aim) <= 110, `puzzle ${i + 1}: aimed for ${aim}, got ${p.rating}`);
    run = scoreRun(run, p, true);
  }
  assert.ok(topRating(run) >= 2250, String(topRating(run)));
});

test('the target rating starts low and climbs with each solve, up to the top', () => {
  assert.equal(targetRating(0), START_RATING);
  assert.equal(targetRating(5), START_RATING + 5 * STEP);
  assert.equal(targetRating(10000), MAX_RATING);
});

test('the first puzzle is one of the easiest', () => {
  const pool = [P('a', 2000), P('b', 900), P('c', 1500), P('d', 2400)];
  assert.equal(pickNext(pool, new Set(), 0, () => 0).fen, 'b');
});

test('puzzles get harder as the score goes up', () => {
  const pool = Array.from({ length: 40 }, (_, i) => P(`p${i}`, 600 + i * 50));
  const early = pickNext(pool, new Set(), 0, () => 0.5).rating;
  const late = pickNext(pool, new Set(), 20, () => 0.5).rating;
  assert.ok(late > early + 600, `${early} ${late}`);
});

test('a puzzle is never played twice in a run', () => {
  const pool = [P('a', 800), P('b', 820), P('c', 840)];
  let run = newRun();
  const seen = [];
  for (let i = 0; i < 3; i++) {
    const p = pickNext(pool, run.used, run.solved, seq(0.9, 0.1, 0.5));
    seen.push(p.fen);
    run = scoreRun(run, p, true);
  }
  assert.deepEqual([...new Set(seen)].sort(), ['a', 'b', 'c']);
  assert.equal(pickNext(pool, run.used, run.solved), null);
});

test('the pick is random among the closest few, never far off the target', () => {
  const pool = [P('a', 800), P('b', 825), P('c', 850), P('z', 2600)];
  const picks = new Set([0, 0.3, 0.6, 0.99].map((r) => pickNext(pool, new Set(), 0, () => r).fen));
  assert.ok(picks.size > 1);
  assert.ok(!picks.has('z'));
});

test('puzzles well below the target are passed over while harder ones remain', () => {
  const pool = [P('easy', 800), P('right', 1500)];
  assert.equal(pickNext(pool, new Set(), 10, () => 0).fen, 'right'); // target 1400
});

test('an empty pool gives no puzzle', () => {
  assert.equal(pickNext([], new Set(), 0), null);
});

test('a run starts with three lives and nothing solved', () => {
  const r = newRun();
  assert.equal(LIVES, 3);
  assert.equal(r.lives, 3);
  assert.equal(r.solved, 0);
  assert.equal(r.over, false);
});

test('solving adds to the score; a mistake costs a life', () => {
  let r = newRun();
  r = scoreRun(r, P('a', 900), true);
  assert.equal(r.solved, 1);
  assert.equal(r.lives, 3);
  r = scoreRun(r, P('b', 950), false);
  assert.equal(r.solved, 1);
  assert.equal(r.lives, 2);
  assert.ok(r.used.has('a') && r.used.has('b'));
});

test('three mistakes end the run', () => {
  let r = newRun();
  for (const f of ['a', 'b']) r = scoreRun(r, P(f, 900), false);
  assert.equal(r.over, false);
  r = scoreRun(r, P('c', 900), false);
  assert.equal(r.over, true);
  assert.equal(r.lives, 0);
});

test('scoreRun leaves the old run as it was', () => {
  const r = newRun();
  scoreRun(r, P('a', 900), true);
  assert.equal(r.solved, 0);
  assert.equal(r.used.size, 0);
});

test('topRating is the hardest puzzle solved, not missed', () => {
  let r = newRun();
  r = scoreRun(r, P('a', 900), true);
  r = scoreRun(r, P('b', 2000), false);
  r = scoreRun(r, P('c', 1200), true);
  assert.equal(topRating(r), 1200);
  assert.equal(topRating(newRun()), 0);
});

test('the best score only goes up', () => {
  let r = newRun();
  r = scoreRun(r, P('a', 900), true);
  r = scoreRun(r, P('b', 1000), true);
  const b = better(null, r, 5);
  assert.deepEqual(b, { score: 2, rating: 1000, at: 5 });
  assert.equal(better({ score: 7, rating: 1800, at: 1 }, r).score, 7);
  assert.equal(better({ score: 1, rating: 800, at: 1 }, r, 9).score, 2);
});

/* ---------- The pages ---------- */
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const view = readFileSync(new URL('../js/survival-view.js', import.meta.url), 'utf8');

test('Train has a My games / Everyone switch', () => {
  const train = html.slice(html.indexOf('id="view-train"'), html.indexOf('id="view-import"'));
  assert.match(train, /id="f-src"/);
  assert.match(train, /data-src="mine"[^>]*>My games</);
  assert.match(train, /data-src="community"[^>]*>Everyone</);
});

test('the Survival page has its own board and panel', () => {
  const sv = html.slice(html.indexOf('id="view-survival"'), html.indexOf('id="view-openings"'));
  assert.match(sv, /id="sv-board"/);
  assert.match(sv, /id="sv-panel"/);
  assert.match(sv, /id="sv-stats"/);
  assert.match(app, /'survival'/);
});

test('the Survival page starts safely: a broken page cannot blank the site', () => {
  assert.match(app, /safely\('Survival', /);
});

test('other players\' puzzles are not added to your collection', () => {
  assert.match(app, /if \(!p\.community\) return store\.record\(p\.id, correct\);/);
});

test('survival best score is kept in this browser', () => {
  assert.match(view, /BEST_KEY = 'tactics-trainer\.survival-best'/);
});

test('the new pages use American spelling', () => {
  const survival = readFileSync(new URL('../js/survival.js', import.meta.url), 'utf8');
  for (const s of [view, survival, html]) assert.doesNotMatch(s, /\b(practise|colour|favourite|recognise|analysed)\b/i);
});

/* ---------- The look: the same page as Train ---------- */
test('a mistake is kept with the run, to look back at', () => {
  const miss = { tried: 'Qd2', best: 'Qc2+' };
  const run = S.scoreRun(S.newRun(), { fen: 'x', rating: 900 }, false, miss);
  assert.deepEqual(run.history, [{ fen: 'x', rating: 900, ok: false, miss }]);
  assert.deepEqual(S.scoreRun(S.newRun(), { fen: 'x', rating: 900 }, true).history, [{ fen: 'x', rating: 900, ok: true }]);
});

test('what a mistake leaves you with, in words', () => {
  assert.deepEqual([2, 1, 0].map(S.livesLeft), ['Two lives left.', 'One life left.', 'That was your last life.']);
});

test('the board before a run is a legal position', () => {
  assert.ok(new Chess(S.OPENER).moves().length > 0);
});

test('Survival has the evaluation bar behind it, and nothing about the position before it is solved', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('index.html'), /<p class="win-now" data-win="survival" hidden>/);
  const view = read('js/survival-view.js');
  assert.match(view, /hidden: !cur\.done \|\| win == null/);
  assert.doesNotMatch(view, /mate in/);
  assert.match(read('js/app.js'), /v === 'survival' \? 'survival'/);
});
