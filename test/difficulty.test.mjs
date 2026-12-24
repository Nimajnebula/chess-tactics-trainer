// How hard a puzzle is (js/difficulty.js), and the Lichess puzzles behind "My level" (js/level.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { uciToMove } from '../js/analyzer.js';
import { difficulty, estimate, missedBy, ESTIMATE_RD } from '../js/difficulty.js';
import { levelPuzzle, withDetails, levelTarget, nearLevel, levelQueue, loadLevelRows, _resetLevel, EASIER, LEVEL_FILE } from '../js/level.js';
import { ratePuzzle, cleanRating, MAX_CHANGE, PROVISIONAL_RD } from '../js/rating.js';
import { survivalPool, pickNext, fromLabel, communityPuzzles } from '../js/survival.js';
import { howHtml } from '../js/how.js';

const { puzzles: rows, license } = JSON.parse(readFileSync(new URL(`../${LEVEL_FILE}`, import.meta.url), 'utf8'));
const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const MIDGAME = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7';
const own = (o = {}) => ({ fen: FORK, solution: ['b5c7'], category: 'blunder', ...o });

/* ---------- The estimate ---------- */
test('the estimate follows what solvers found hard: over the shipped puzzles it goes up with their ratings', () => {
  const some = rows.filter((_, i) => i % 5 === 0);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const est = (list) => mean(list.map(([, fen, lastMove, answer]) => estimate({ fen, lastMove, solution: answer.split(' ') })));
  const third = Math.floor(some.length / 3);
  const [easy, mid, hard] = [some.slice(0, third), some.slice(third, 2 * third), some.slice(2 * third)].map(est);
  assert.ok(easy + 150 < mid && mid + 80 < hard, `${easy} ${mid} ${hard}`);
});
test('the estimate is off by less than 350 points on average', () => {
  const some = rows.filter((r, i) => i % 5 === 0);
  const off = some.map(([, fen, lastMove, answer, rating]) => Math.abs(rating - estimate({ fen, lastMove, solution: answer.split(' ') })));
  assert.ok(off.reduce((a, b) => a + b, 0) / off.length < 350);
});
test('a quiet one-move answer in a full position is not rated as a beginner puzzle', () => {
  assert.ok(difficulty({ fen: MIDGAME, solution: ['c3d5'], category: 'blunder' }) >= 1400);
});
test('the same mistake is a harder puzzle when a stronger player made it', () => {
  const [club, expert, master] = [1000, 2100, 2500].map((myRating) => difficulty(own({ myRating })));
  assert.ok(club < expert && expert <= master, `${club} ${expert} ${master}`);
});
test('who missed it moves the estimate by less than 300 points', () => {
  for (const p of [own(), own({ solution: ['b5c7', 'e8d8', 'c7a8'], category: 'missed_win' }), { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 30', solution: ['a1a8'], mate: 1, category: 'missed_win' }]) {
    const gap = difficulty({ ...p, myRating: 2150 }) - difficulty(p);
    assert.ok(gap >= 0 && gap <= 300, String(gap));
  }
});
test('a puzzle missed by a beginner says little about it', () => {
  assert.ok(Math.abs(difficulty(own({ myRating: 700 })) - difficulty(own())) <= 25);
});
test('missedBy reads the right player: you in your games, the side to move in shared ones', () => {
  assert.equal(missedBy({ category: 'blunder', myRating: 2150, oppRating: 1900 }), 2150);
  const shared = { category: 'blunder', community: true, userColor: 'b', players: { w: { elo: 1900 }, b: { elo: 2222 } } };
  assert.equal(missedBy(shared), 2222);
  assert.equal(missedBy({ ...shared, players: undefined }), null);
  assert.equal(missedBy({ category: 'master', myRating: 2700 }), null, 'a master found the move');
  assert.equal(missedBy(null), null);
});
test("a shared puzzle's rating uses the rating of the player who missed it", () => {
  const row = { fen: FORK, solution: ['b5c7'], category: 'blunder', themes: [], move_no: 20, side: 'w', best_win: 95, played_win: 30, white: 'A', black: 'B', black_elo: 900 };
  const [strong] = communityPuzzles([{ ...row, white_elo: 2300 }]), [weak] = communityPuzzles([{ ...row, white_elo: 900 }]);
  assert.ok(strong.rating > weak.rating, `${strong.rating} ${weak.rating}`);
});
test('the estimate is the same however often it is asked for', () => {
  assert.equal(difficulty(own({ myRating: 2000 })), difficulty(own({ myRating: 2000 })));
});

/* ---------- The puzzles at your level ---------- */
test('there are puzzles for everyone, from under 700 to over 2200, and plenty in between', () => {
  assert.equal(license, 'CC0');
  assert.ok(rows.length >= 2000);
  assert.ok(rows[0][4] < 700 && rows.at(-1)[4] > 2200);
  for (let r = 800; r < 2200; r += 100) assert.ok(rows.filter((x) => x[4] >= r && x[4] < r + 100).length >= 100, `rated ${r}`);
});
test('every one of them can be played, once each', () => {
  assert.equal(new Set(rows.map((r) => r[0])).size, rows.length);
  assert.equal(new Set(rows.map((r) => r[1])).size, rows.length);
  for (const [id, fen, last, answer, rating] of rows) {
    const c = new Chess(fen), line = answer.split(' ');
    assert.match(id, /^\w{5}$/);
    assert.equal(line.length % 2, 1, `${id} ends on the solver's move`);
    assert.equal(c.get(last.slice(2, 4))?.color, c.turn() === 'w' ? 'b' : 'w', `${id}: the last move was the opponent's`);
    for (const u of line) c.move(uciToMove(u));
    assert.ok(rating >= 300 && rating <= 3000);
  }
});
test('a row becomes a puzzle for Train, with your tries on it', () => {
  const p = levelPuzzle(rows[0], { [`lichess:${rows[0][0]}`]: { attempts: 2, solved: 1 } });
  assert.equal(p.rating, rows[0][4]);
  assert.equal(p.userColor, rows[0][1].split(' ')[1]);
  assert.deepEqual([p.attempts, p.solved, p.category, p.level], [2, 1, 'level', true]);
});
test('its name, mate and themes are worked out when it comes up', () => {
  const mate = rows.find(([, fen, , a]) => { const c = new Chess(fen); a.split(' ').forEach((u) => c.move(uciToMove(u))); return c.isCheckmate() && a.split(' ').length === 3; });
  const p = withDetails(levelPuzzle(mate));
  assert.equal(p.mate, 2);
  assert.ok(p.bestSan && p.themes.includes('mate in 2'));
  const mine = { id: 'x', bestSan: 'e4' };
  assert.equal(withDetails(mine), mine);
  assert.equal(withDetails(null), null);
});
test('puzzles near your level come first, a little under your rating', () => {
  const list = rows.map((r) => levelPuzzle(r));
  for (const r of [700, 1100, 1500, 2100]) {
    const target = levelTarget({ r, rd: 60 });
    assert.equal(target, r - EASIER);
    for (const p of levelQueue(list, target, 7).slice(0, 40)) assert.ok(Math.abs(p.rating - target) < 100, `${p.rating} for ${r}`);
  }
  assert.equal(levelTarget(null), 1500 - EASIER);
});
test('the order stays put for one visit and changes with the next', () => {
  const ids = (seed) => nearLevel(rows.map((r) => levelPuzzle(r)), 1400, seed).slice(0, 20).map((p) => p.id);
  assert.deepEqual(ids(3), ids(3));
  assert.notDeepEqual(ids(3), ids(4));
});
test('solved ones leave the queue and missed ones wait until the new ones are done', () => {
  const list = [1400, 1410, 1420].map((rating, i) => ({ id: `p${i}`, rating, attempts: i ? 1 : 0, solved: i === 2 ? 1 : 0 }));
  assert.deepEqual(levelQueue(list, 1420, 1).map((p) => p.id), ['p0', 'p1']);
});
test('the file downloads once, and again after a failure', async () => {
  _resetLevel();
  let n = 0;
  await assert.rejects(loadLevelRows(async () => { n++; return new Response('', { status: 500 }); }), /500/);
  const good = async () => { n++; return new Response(JSON.stringify({ puzzles: rows.slice(0, 2) })); };
  assert.equal((await loadLevelRows(good)).length, 2);
  await loadLevelRows(good);
  assert.equal(n, 2);
  _resetLevel();
});

/* ---------- What it does to your rating ---------- */
const settled = { r: 1500, rd: 60, vol: 0.06, n: 40, wins: 20, hist: [] };
test('an estimated puzzle moves your rating less than a measured one', () => {
  const est = ratePuzzle(settled, 1500, true, 'd', 1, { rd: ESTIMATE_RD }).diff, real = ratePuzzle(settled, 1500, true, 'd', 1, { measured: true }).diff;
  assert.ok(est > 0 && est < real, `${est} ${real}`);
});
test('a new player reaches a beginner level in a few measured puzzles', () => {
  let r = null;
  for (let i = 0; i < 6; i++) r = ratePuzzle(r, levelTarget(r), false, 'd', 1, { measured: true }).rating;
  assert.ok(r.r < 1150, String(r.r));
  assert.ok(Math.abs(ratePuzzle(null, 1400, false, 'd', 1, { measured: true }).diff) <= MAX_CHANGE.measured);
});
test('a settled rating still moves at most 30 points on a measured puzzle', () => {
  assert.ok(settled.rd < PROVISIONAL_RD);
  assert.ok(Math.abs(ratePuzzle(settled, 400, false, 'd', 1, { measured: true }).diff) <= MAX_CHANGE.settled);
});
test('a rating saved before this update is kept as it is', () => {
  const old = { r: 1812.5, rd: 71, vol: 0.06, n: 60, wins: 41, hist: [['2026-12-20', 1812]], mt: 5 };
  assert.deepEqual(cleanRating(old), old);
});
test('puzzles at your level are counted apart, so the old clear-up never resets a rating for them', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const store = await import('../js/store.js');
  store.resetLocal();
  store.addPuzzle({ id: 'basic:x', category: 'basic', fen: FORK, solution: ['b5c7'] });
  let r = null;
  for (let i = 0; i < 3; i++) r = ratePuzzle(r, 1400, true, 'd', 1, { measured: true }).rating;
  assert.equal(cleanRating(r).lib, 3);
  store.setPuzzleRating(r); // as synced to a device where they weren't played
  assert.equal(store.fixOldClear(), false);
  assert.equal(store.puzzleRating().n, 3);
});

/* ---------- Survival and the words ---------- */
test('Survival draws on them, and two runs start differently', () => {
  const pool = survivalPool({ level: rows.map((r) => levelPuzzle(r)) });
  assert.equal(pool.length, rows.length);
  assert.equal(fromLabel(pool[0]), 'Lichess puzzle');
  const first = new Set();
  for (let i = 0; i < 40; i++) { const p = pickNext(pool, new Set(), 0, () => i / 40); first.add(p.id); assert.ok(Math.abs(p.rating - 800) <= 60, String(p.rating)); }
  assert.ok(first.size > 15, `${first.size} different first puzzles`);
});
test('How it works gives the real number of puzzles and says the rest are estimates', () => {
  const html = howHtml();
  assert.ok(html.includes(`${rows.length.toLocaleString('en-US')} free (CC0) Lichess puzzles`));
  assert.match(html, /off by about 300 points/);
});
