// Your clock: what is saved with a game, which mistakes were rushed or came in time trouble,
// slow easy moves, looking up older games, and the page's wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { analyzeGameFull, DEFAULTS } from '../js/analyzer.js';
import { fetchClocks } from '../js/importers.js';
import { area, trainingPlan } from '../js/skills.js';
import * as C from '../js/clock.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const hms = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.round((s % 60) * 10) / 10).padStart(2, '0')}`;
const pgnOf = (sans, clocks, tags = '') => `${tags}${tags && '\n'}${sans.map((s, k) => `${k % 2 ? `${(k >> 1) + 1}...` : `${(k >> 1) + 1}.`} ${s}${clocks ? ` {[%clk ${hms(clocks[k])}]}` : ''}`).join(' ')} *`;
const movesOf = (pgn) => { const c = new Chess(); c.loadPgn(pgn); return c.history({ verbose: true }); };
const rec = (sans, clocks, o = {}, curve = []) => { const pgn = pgnOf(sans, clocks); return C.clockRecord({ pgn, userColor: 'w', timeControl: '600', site: 'Chess.com', ...o }, movesOf(pgn), curve); };

// 1. e4 d5 2. exd5 Qxd5 3. Nc3 Qe5+ 4. Be2
const SANS = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+', 'Be2'];
const CLK = [598, 599, 560, 590, 550, 580, 545.5];

test('time controls: plain, with an increment, in stages, and by the day', () => {
  assert.deepEqual(C.parseControl('600'), { b: 600, i: 0 });
  assert.deepEqual(C.parseControl('180+2'), { b: 180, i: 2 });
  assert.deepEqual(C.parseControl('40/7200:1800+30'), { b: 7200, i: 30 });
  assert.deepEqual(C.parseControl('5400+30'), { b: 5400, i: 30 });
  for (const x of ['1/86400', '', '-', '?', null]) assert.equal(C.parseControl(x), null, String(x));
});

test('a game keeps the time left after each of your moves', () => {
  assert.deepEqual(rec(SANS, CLK).l, [598, 560, 550, 545.5]);
  assert.deepEqual(rec(SANS, CLK, { userColor: 'b' }).l, [599, 590, 580]);
  assert.equal(rec(SANS, CLK).b, 600);
});

test('easy moves: taking back, the only legal move, and a game already won', () => {
  assert.deepEqual(rec(SANS, CLK).e, [], 'taking a pawn first is not taking back');
  assert.deepEqual(rec(SANS, CLK, { userColor: 'b' }).e, [[3, 'Qxd5', 'back']]);
  assert.deepEqual(rec(SANS, CLK, {}, [[3, 96], [4, 99]]).e, [[6, 'Be2', 'won']]);
  const only = ['f3', 'e5', 'Kf2', 'Bc5+', 'd4']; // three answers, so not forced
  assert.deepEqual(rec(only, [9, 9, 9, 9, 9]).e, []);
  const forced = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Bxf7+', 'Ke7']; // the king has one square
  assert.deepEqual(rec(forced, forced.map(() => 500), { userColor: 'b' }).e, [[7, 'Ke7', 'only']]);
});

test('a game without usable clock times says so, once', () => {
  assert.equal(rec(SANS, null), false);
  assert.equal(rec(SANS, CLK, { timeClass: 'daily', timeControl: '1/86400' }), false);
  const cut = pgnOf(SANS, CLK).replace(/ \{\[%clk 0:09:50\]\}/, '');
  assert.equal(C.clockRecord({ pgn: cut, userColor: 'w', timeControl: '600' }, movesOf(cut)), false, 'one clock is missing, so they no longer line up');
});

test('without a time control the first clock tells it, unless time was added', () => {
  assert.deepEqual([rec(SANS, CLK, { timeControl: '' }).b, rec(SANS, CLK, { timeControl: '' }).i], [600, 0]);
  assert.equal(rec(SANS, [598, 599, 560, 590, 565, 580, 545], { timeControl: '' }), false);
  const pgn = pgnOf(SANS, CLK, '[TimeControl "600+5"]');
  assert.equal(C.clockRecord({ pgn, userColor: 'w' }, movesOf(pgn)).i, 5);
});

test('a Lichess berserk starts with half the time and no increment', () => {
  const c = [90, 180, 80, 175, 70, 170, 60];
  const r = rec(SANS, c, { timeControl: '180+2', site: 'Lichess' });
  assert.deepEqual([r.b, r.i], [90, 0]);
  assert.equal(rec(SANS, c, { timeControl: '180+2' }).b, 180, 'Chess.com has no berserk');
});

test('time spent on a move counts the increment, and an unexplained gain is no answer', () => {
  const tm = { b: 180, i: 2, l: [180, 175, 177, 400], e: [] };
  assert.deepEqual(C.moveTime(tm, 2), { left: 180, spent: 7 });
  assert.deepEqual(C.moveTime(tm, 5), { left: 175, spent: 0 });
  assert.equal(C.moveTime(tm, 6), null);
  assert.equal(C.moveTime(tm, 20), null);
  assert.equal(C.moveTime(false, 2), null);
});

test('rushed is a third of the usual pace; time trouble a tenth of the clock, and it goes first', () => {
  const ten = { b: 600, i: 0 }, blitz = { b: 180, i: 2 };
  assert.equal(C.pace(ten), 15);
  assert.equal(C.pace(blitz), 6.5);
  assert.equal(C.kindOf(ten, { left: 400, spent: 5 }), 'rushed');
  assert.equal(C.kindOf(ten, { left: 400, spent: 5.1 }), 'time');
  assert.equal(C.kindOf(ten, { left: 60, spent: 1 }), 'trouble');
  assert.equal(C.kindOf(ten, { left: 61, spent: 1 }), 'rushed');
  assert.equal(C.kindOf(blitz, { left: 100, spent: 3 }), 'time');
});

test('mistakes are only looked for where the analysis looks for them', () => assert.equal(C.CLOCK.from, DEFAULTS.skipMoves));

/* ---------- The report ---------- */
// A 10-minute game as White: 10 seconds a move, unless `spent` ({ move number: seconds }) says otherwise.
const tmOf = (n, spent = {}, e = []) => { let left = 600; return { b: 600, i: 0, l: Array.from({ length: n }, (_, j) => (left = Math.max(0, left - (spent[j + 1] ?? 10)))), e }; };
let id = 0;
const G = (tm, o = {}) => ({ id: `chesscom:${++id}`, url: `https://www.chess.com/game/live/${id}`, site: 'Chess.com', opponent: 'Rival', userColor: 'w', result: 'loss', how: 'resigned', timeClass: 'rapid', date: id, tm, ...o });
const P = (g, no, o = {}) => ({ id: `${g.id}#${2 * no - 2}`, gameId: g.id, ply: 2 * no - 2, moveNo: no, category: 'blunder', bestWin: 60, playedWin: 10, playedSan: 'h3', solution: ['a2a3'], ...o });

test('each mistake lands in one group, with the time you had', () => {
  const g = G(tmOf(30, { 12: 2, 20: 40, 21: 300 }));
  const r = C.clockReport([g], [P(g, 12), P(g, 20), P(g, 30)]);
  assert.deepEqual([r.groups.rushed.n, r.groups.time.n, r.groups.trouble.n, r.total], [1, 1, 1, 3]);
  assert.equal(r.groups.rushed.left, 490);
  assert.deepEqual(r.groups.rushed.ids, [`${g.id}#22`]);
  assert.equal(r.groups.rushed.moves + r.groups.time.moves + r.groups.trouble.moves, 26, 'moves 5 to 30');
  assert.deepEqual(r.dots.map((d) => [d.moveNo, d.kind]), [[12, 'rushed'], [20, 'time'], [30, 'trouble']]);
});

test('Black\'s moves are matched to Black\'s clock', () => {
  const g = G(tmOf(20, { 10: 1 }), { userColor: 'b' });
  const r = C.clockReport([g], [P(g, 10, { ply: 19 })]);
  assert.equal(r.groups.rushed.n, 1);
  assert.equal(r.dots[0].spent, 1);
});

test('a mistake too lost to be a puzzle still counts, but is not offered for practice', () => {
  const g = G(tmOf(20, { 10: 1 }));
  const r = C.clockReport([g], [P(g, 10, { bestWin: 20 }), P(g, 11, { category: 'master' })]);
  assert.equal(r.total, 1);
  assert.deepEqual(r.groups.rushed.ids, []);
});

test('slow easy moves: the biggest part of the clock first, never a move that was a mistake', () => {
  const e = [[18, 'Rxd1', 'back'], [28, 'Kf1', 'only'], [32, 'Qb7', 'won'], [36, 'Nxe5', 'back']];
  const g = G(tmOf(25, { 10: 40, 15: 60, 17: 20, 19: 50 }, e));
  const r = C.clockReport([g], [P(g, 19)]);
  assert.deepEqual(r.easy.list.map((x) => [x.moveNo, x.why, x.spent]), [[15, 'only', 60], [10, 'back', 40]]);
  assert.equal(r.easy.spent, 100);
});

test('games without clock times: daily, none in the file, and ones to look up', () => {
  const gs = [G(undefined), G(false), G(undefined, { timeClass: 'daily' }), G(undefined, { id: 'pgn:x', url: null }), G(tmOf(10))];
  const r = C.clockReport(gs, []);
  assert.deepEqual([r.n, r.daily, r.without, r.missing.length], [1, 1, 2, 1]);
  assert.equal(r.missing[0], gs[0]);
  assert.deepEqual([C.clockReport([], []).n, C.clockReport([], []).total], [0, 0]);
});

test('time left unused in lost games leaves out the ones lost on time', () => {
  const r = C.clockReport([G(tmOf(30)), G(tmOf(30)), G(tmOf(30)), G(tmOf(60), { how: 'timeout' }), G(tmOf(10), { result: 'win' })], []);
  assert.equal(r.unused, 50);
  assert.equal(r.flagged, 1);
  assert.equal(C.clockReport([G(tmOf(30))], []).unused, null, 'one game is no habit');
});

test('the average line stops where few games are left', () => {
  const r = C.clockReport([...Array.from({ length: 9 }, () => G(tmOf(20))), G(tmOf(50))], []);
  assert.equal(r.line.length, 20);
  assert.ok(Math.abs(r.line[9] - 500 / 600) < 1e-9);
});

const many = (no, spent, n = 6) => { const gs = Array.from({ length: n }, () => G(tmOf(30, spent))); return C.clockReport(gs, gs.map((g) => P(g, no))); };
test('the headline names the habit, or says the clock is fine, or that it is too early', () => {
  const rushed = many(12, { 12: 2 });
  assert.equal(C.clockTitle(rushed), '6 of your 6 big mistakes were rushed');
  assert.equal(C.clockLine(rushed), 'You still had 8:10 left on average when you played them. From 6 games with clock times.');
  const low = many(30, { 21: 300 });
  assert.equal(C.clockTitle(low), '6 of your 6 big mistakes came in time trouble');
  assert.equal(C.clockTitle(many(12, {})), 'Your clock is not the problem');
  const few = many(12, { 12: 2 }, 1);
  assert.equal(C.clockTitle(few), 'Your clock');
  assert.match(C.clockLine(few), /^Only 1 big mistake so far/);
  assert.match(C.clockLine(C.clockReport([G(tmOf(9))], [])), /^No big mistakes to look at yet\. From 1 game /);
});

test('times and rates in words', () => {
  assert.deepEqual([1, 4.5, 41.6, 75, 3700].map(C.timeText), ['1 second', '4.5 seconds', '42 seconds', '1:15', '1:01:40']);
  assert.equal(C.rateText({ n: 3, moves: 42 }), '1 in 14');
  assert.equal(C.rateText({ n: 0, moves: 42 }), '');
});

/* ---------- Importing, and older games ---------- */
test('the analysis keeps the clock with the game', async () => {
  const engine = { analyse: async () => ({ lines: [{ cp: 20, pv: ['a2a3'] }] }) };
  const game = { id: 'x', pgn: pgnOf(SANS, CLK), userColor: 'b', timeControl: '600' };
  assert.deepEqual((await analyzeGameFull(game, engine)).summary.tm, { b: 600, i: 0, l: [599, 590, 580], e: [[3, 'Qxd5', 'back']] });
  assert.equal((await analyzeGameFull({ ...game, pgn: pgnOf(SANS, null) }, engine)).summary.tm, false);
});

test('older games: Lichess answers a hundred at a time, Chess.com a month at a time', async () => {
  const li = Array.from({ length: 101 }, (_, k) => ({ id: `lichess:g${k}`, userColor: 'w' }));
  const cc = [1, 2, 3].map((k) => ({ id: `chesscom:${k}`, url: `https://www.chess.com/game/live/${k}`, date: Date.UTC(2026, 10, 5), userColor: 'w' }));
  const asked = [], got = [], missed = [];
  const fetchFn = async (url, opts = {}) => {
    asked.push(url);
    if (/lichess/.test(url)) return { ok: true, status: 200, text: async () => opts.body.split(',').filter((x) => x !== 'g5').map((x) => JSON.stringify({ id: x, pgn: '1. e4 *', clock: { initial: 180, increment: 2 } })).join('\n') };
    if (!/2026\/11/.test(url)) return { ok: true, status: 200, json: async () => ({ games: [] }) };
    return { ok: true, status: 200, json: async () => ({ games: [1, 2].map((k) => ({ url: `https://www.chess.com/game/live/${k}`, pgn: '1. d4 *', time_control: '600', white: { username: 'Me' }, black: { username: 'You' } })) }) };
  };
  const warn = console.warn; console.warn = () => {};
  await fetchClocks([...li, ...cc], { userOf: () => 'Me', fetchFn, onGame: (g, x) => got.push([g.id, x.timeControl]), onMiss: (g) => missed.push(g.id) });
  console.warn = warn;
  assert.equal(asked.filter((u) => /lichess/.test(u)).length, 2);
  assert.equal(asked.filter((u) => /2026\/11/.test(u)).length, 1);
  assert.equal(got.length, 102);
  assert.deepEqual(got[0], ['lichess:g0', '180+2']);
  assert.deepEqual(got.at(-1), ['chesscom:2', '600']);
  assert.deepEqual(missed, ['lichess:g5', 'chesscom:3']);
});

test('a site that does not answer marks its games as missed, and leaving the page stops the rest', async () => {
  const warn = console.warn; console.warn = () => {};
  const missed = [];
  await fetchClocks([{ id: 'lichess:a' }], { fetchFn: async () => { throw new TypeError('offline'); }, onGame: assert.fail, onMiss: (g) => missed.push(g.id) });
  console.warn = warn;
  assert.deepEqual(missed, ['lichess:a']);
  await fetchClocks([{ id: 'lichess:a' }, { id: 'chesscom:b', url: 'https://www.chess.com/game/live/1' }], { keepGoing: () => false, fetchFn: assert.fail, onGame: assert.fail });
});

/* ---------- The page ---------- */
test('Clock management leads to the page', () => {
  assert.equal(area('time').drill.href, '#clock');
  assert.equal(trainingPlan({ key: 'clock', advice: 'x' }).steps.find((s) => s.key === 'drill').action.href, '#clock');
});

test('the page explains the numbers with the ones in use', async () => {
  const { howHtml } = await import('../js/clock-view.js');
  assert.match(howHtml(), /15 seconds a move in a 10-minute game/);
  assert.match(howHtml(), /a 97% chance of winning or better/);
});

test('one main button at most, American spelling', () => {
  const view = read('js/clock-view.js');
  assert.doesNotMatch(view, /'primary'/); // every row is a button of its own
  assert.doesNotMatch(view + read('js/clock.js'), /\b(colour|practise|favourite|centre|defence|analyse[sd]?)\b/i);
});
