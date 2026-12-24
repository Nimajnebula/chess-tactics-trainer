// The daily session (js/session.js): the threat and the endgame of the day, the order of the steps,
// what is saved, and the words. Plus what it needs from today.js and level.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickThreat, pickEndgame, daySession, markStep, loadSession, threatOfDay, stepHref, nextWords, stepTitle, timeText, pathHtml, stepPlace } from '../js/session.js';
import { todaySet, pickToday, markToday, loadToday, doneText, todayLine } from '../js/today.js';
import { dayRows, levelPuzzle } from '../js/level.js';
import { ENDGAMES } from '../js/endgames.js';
import { OPENER } from '../js/starter.js';

const NOW = new Date(2026, 11, 24, 12).getTime(), DAY = 86400000;
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const T = (id, o = {}) => ({ id, threat: { uci: 'a1a2' }, ...o });
const EG = [{ id: 'hard', level: 4 }, { id: 'easy', level: 1 }, { id: 'mid', level: 2 }];
const setOf = (n, done = 0) => ({ ids: Array.from({ length: n }, (_, i) => `m${i}`), done, finished: n > 0 && done === n });
const make = (o = {}) => { const list = o.list || [T('t1'), T('t2')]; return daySession({ set: setOf(5), threats: () => list, getThreat: (id) => list.find((p) => p.id === id), endgames: EG, resultOf: () => null, now: NOW, ...o }); };

test('the threat of the day is the first one still to spot', () => {
  assert.equal(pickThreat([T('a'), T('b')], { now: NOW }), 'a');
  assert.equal(pickThreat([T('a', { spotted: NOW - DAY }), T('b')], { now: NOW }), 'b');
});
test('a position of today\'s moves is never also the threat', () => {
  assert.equal(pickThreat([T('a'), T('b')], { taken: ['a'], now: NOW }), 'b');
  assert.equal(pickThreat([T('a')], { taken: ['a'], now: NOW }), null);
  assert.equal(pickThreat([T('a', { last: NOW - 1000 })], { now: NOW }), null, 'played today');
});
test('one whose move you played this week comes after the others', () => {
  assert.equal(pickThreat([T('a', { last: NOW - 2 * DAY }), T('b')], { now: NOW }), 'b');
  assert.equal(pickThreat([T('a', { last: NOW - 2 * DAY })], { now: NOW }), 'a');
});
test('with every threat spotted, the one longest ago comes back after two weeks', () => {
  assert.equal(pickThreat([T('a', { spotted: NOW - 20 * DAY }), T('b', { spotted: NOW - 30 * DAY })], { now: NOW }), 'b');
  assert.equal(pickThreat([T('a', { spotted: NOW - 5 * DAY })], { now: NOW }), null);
  assert.equal(pickThreat([], { now: NOW }), null);
});

test('the endgame of the day is the easiest one not finished', () => {
  assert.equal(pickEndgame(EG, () => null, { now: NOW }), 'easy');
  assert.equal(pickEndgame(EG, (id) => (id === 'easy' ? { stars: 3 } : null), { now: NOW }), 'mid');
});
test('then the ones short of three stars, then another one each day', () => {
  assert.equal(pickEndgame(EG, (id) => ({ stars: id === 'mid' ? 2 : 3 }), { now: NOW }), 'mid');
  const days = [0, 1, 2].map((d) => pickEndgame(EG, () => ({ stars: 3 }), { now: NOW + d * DAY }));
  assert.equal(new Set(days).size, 3);
});
test('a skipped endgame stays away for a week, unless it is the only one', () => {
  assert.equal(pickEndgame(EG, () => null, { skips: { easy: NOW - DAY }, now: NOW }), 'mid');
  assert.equal(pickEndgame(EG, () => null, { skips: { easy: NOW - 8 * DAY }, now: NOW }), 'easy');
  assert.equal(pickEndgame([EG[1]], () => null, { skips: { easy: NOW }, now: NOW }), 'easy');
  assert.equal(pickEndgame([], () => null), null);
});
test('the real endgames give a starter one first', () => {
  assert.equal(ENDGAMES.find((e) => e.id === pickEndgame(ENDGAMES, () => null, { now: NOW })).level, 1);
});

test('the steps go moves, threat, endgame, and each opens when the one before is over', () => {
  const storage = box();
  let d = make({ storage });
  assert.deepEqual(d.steps.map((x) => x.kind), ['moves', 'threat', 'endgame']);
  assert.equal(d.step.kind, 'moves'); assert.equal(d.started, false);
  const set = setOf(5, 5);
  d = make({ storage, set });
  assert.equal(d.step.kind, 'threat'); assert.equal(d.started, true);
  assert.ok(markStep('threat', 't1', 1, { now: NOW, storage }));
  d = make({ storage, set });
  assert.equal(d.step.kind, 'endgame'); assert.equal(d.finished, false);
  markStep('endgame', 'easy', 1, { now: NOW, storage });
  d = make({ storage, set });
  assert.equal(d.step, null); assert.equal(d.finished, true);
});
test('without a threat there are two steps, and without moves the endgame is still there', () => {
  assert.deepEqual(make({ storage: box(), list: [] }).steps.map((x) => x.kind), ['moves', 'endgame']);
  assert.deepEqual(make({ storage: box(), list: [], set: setOf(0) }).steps.map((x) => x.kind), ['endgame']);
});
test('nothing at all is not a finished session', () => {
  assert.equal(make({ storage: box(), list: [], set: setOf(0), endgames: [] }).finished, false);
});
test('the picks stay for the day and are made again the next', () => {
  const storage = box();
  make({ storage });
  assert.equal(threatOfDay({ now: NOW, storage }), 't1');
  const other = [T('new'), T('t1')];
  assert.equal(make({ storage, list: other }).steps[1].id, 't1');
  assert.equal(threatOfDay({ now: NOW + DAY, storage }), null);
  assert.equal(make({ storage, list: other, now: NOW + DAY }).steps[1].id, 'new');
});
test('a threat found later joins only while the endgame is still ahead', () => {
  const storage = box();
  make({ storage, list: [] });
  assert.equal(make({ storage }).steps[1].kind, 'threat');
  const late = box();
  make({ storage: late, list: [] });
  markStep('endgame', 'easy', 1, { now: NOW, storage: late });
  assert.deepEqual(make({ storage: late, set: setOf(5, 5) }).steps.map((x) => x.kind), ['moves', 'endgame']);
});
test('a deleted threat is replaced, and one spotted from the list counts', () => {
  const storage = box();
  make({ storage });
  assert.equal(make({ storage, list: [T('t2')] }).steps[1].id, 't2');
  assert.equal(make({ storage, list: [T('t2', { spotted: NOW - 1000 })] }).steps[1].res, 1);
});
test('the first result stands, and only the step of the day counts', () => {
  const storage = box();
  make({ storage });
  assert.equal(markStep('threat', 'other', 1, { now: NOW, storage }), false);
  assert.equal(markStep('threat', null, 1, { now: NOW, storage }), false);
  assert.equal(markStep('threat', 't1', 0, { now: NOW, storage }), true);
  assert.equal(markStep('threat', 't1', 1, { now: NOW, storage }), false);
  assert.equal(markStep('endgame', 'easy', 1, { now: NOW + DAY, storage }), false, 'yesterday\'s session');
  assert.equal(loadSession(storage).res.threat, 0);
});
test('Skip finishes the step, and the next day has another endgame', () => {
  const storage = box();
  make({ storage });
  markStep('threat', 't1', 's', { now: NOW, storage });
  markStep('endgame', 'easy', 's', { now: NOW, storage });
  assert.equal(make({ storage, set: setOf(5, 5) }).finished, true);
  assert.equal(make({ storage, now: NOW + DAY }).steps.at(-1).id, 'mid');
});
test('damaged saves are ignored', () => {
  for (const bad of ['', '{', 'null', '5', '{"day":1,"res":4,"skips":"x"}']) {
    const storage = box(); storage.setItem('tactics-trainer.daily-session', bad);
    assert.equal(make({ storage }).steps.length, 3, bad);
  }
});

test('links and words of each step', () => {
  const d = make({ storage: box(), list: [T('chesscom:g1#27')] });
  assert.deepEqual(d.steps.map(stepHref), ['#train', '#threats/chesscom%3Ag1%2327', '#endgames/easy']);
  assert.equal(stepHref(null), '#done');
  assert.deepEqual(d.steps.map(nextWords), ['Next: your moves', 'Next: a threat', 'Next: an endgame']);
  assert.equal(nextWords(null), 'See how you did');
  assert.equal(stepTitle(d.steps[1], 'Ben'), 'One threat to spot, Ben');
  assert.equal(stepTitle(d.steps[2]), 'One endgame to play');
  assert.equal(stepPlace(d, 'threat'), 'Two of three');
  assert.equal(stepPlace(d, 'endgame'), 'Last one for today');
});
test('the time is for what is left', () => {
  assert.equal(timeText(make({ storage: box() }).steps), 'About 11 minutes.');
  assert.equal(timeText([{ kind: 'moves', n: 5, done: 5 }, { kind: 'endgame', n: 1, done: 0 }]), 'About three minutes.');
  assert.equal(timeText([]), 'About one minute.');
});
test('the row of marks has one for each move, one for the threat and one for the endgame', () => {
  const storage = box();
  const html = pathHtml(make({ storage, set: setOf(5, 2) }), { labels: true });
  assert.equal((html.match(/<i /g) || []).length, 7);
  assert.equal((html.match(/class="on"/g) || []).length, 2);
  assert.equal((html.match(/class="now"/g) || []).length, 1);
  assert.match(html, /aria-label="Step 1 of 3: five moves, then a threat, then an endgame"/);
  assert.match(html, /<b>Moves<\/b>.*<b>Threat<\/b>.*<b>Endgame<\/b>/);
  assert.ok(!/<b>/.test(pathHtml(make({ storage }))));
});

/* ---------- Today's moves without games of your own ---------- */
const FILE = JSON.parse(readFileSync(new URL('../data/level-puzzles.json', import.meta.url))).puzzles;
test('a newcomer gets five that climb from easy to average', () => {
  const rows = dayRows(FILE, {}, null, 5, 3);
  assert.equal(new Set(rows.map((r) => r[0])).size, 5);
  const r = rows.map((x) => x[4]);
  assert.deepEqual(r, [...r].sort((a, b) => a - b));
  assert.ok(r[0] < 1100 && r[4] > 1300 && r[4] < 1700, r.join());
});
test('a newcomer starts with the same puzzle as on Train, once', () => {
  const ids = (progress, saved = null) => dayRows(FILE, progress, saved, 5, 3, OPENER).map((r) => r[0]);
  assert.equal(ids({})[0], OPENER[0]);
  assert.equal(new Set(ids({})).size, 5);
  assert.ok(!ids({ [`lichess:${OPENER[0]}`]: { attempts: 1 } }).includes(OPENER[0]));
  assert.notEqual(ids({}, { r: 1900, rd: 60, vol: 0.06, n: 30, wins: 15, hist: [] })[0], OPENER[0]);
});
test('with a rating they are near it, and never ones already tried', () => {
  const saved = { r: 1800, rd: 60, vol: 0.06, n: 30, wins: 15, hist: [] };
  const rows = dayRows(FILE, {}, saved, 5, 3);
  assert.ok(rows.every((r) => Math.abs(r[4] - 1700) <= 100), rows.map((r) => r[4]).join());
  const tried = Object.fromEntries(rows.map((r) => [`lichess:${r[0]}`, { attempts: 1 }]));
  const again = dayRows(FILE, tried, saved, 5, 3);
  assert.ok(again.every((r) => !tried[`lichess:${r[0]}`]));
  assert.equal(dayRows(FILE, {}, null, 10, 1).length, 10);
  assert.equal(dayRows([], {}, null, 5).length, 0);
});
const own = (id, o = {}) => ({ id, gameId: id, category: 'blunder', date: NOW - DAY, attempts: 0, solved: 0, box: 0, ...o });
test('puzzles at your level fill the day only when nothing of your own is left', () => {
  const spare = dayRows(FILE, {}, null, 5, 3), rows = spare.map((r) => levelPuzzle(r));
  const storage = box();
  assert.equal(todaySet([], { spare, now: NOW, storage }).ids.join(), rows.map((p) => p.id).join());
  assert.equal(loadToday(storage).extra.length, 5);
  assert.equal(todaySet([own('a')], { spare, now: NOW, storage: box() }).ids.join(), 'a');
  // Played, they count; with games in, your own moves take the place of the rest.
  markToday(rows[0].id, true, { now: NOW, storage });
  const mixed = todaySet([own('a'), own('b'), ...rows], { now: NOW, storage });
  assert.deepEqual(mixed.ids, [rows[0].id, 'a', 'b', rows[1].id, rows[2].id]);
  assert.equal(mixed.done, 1);
  assert.match(todayLine(mixed.left.map((id) => [own('a'), own('b'), ...rows].find((p) => p.id === id)), NOW), /^From two games/);
  // The next day they are gone.
  assert.equal(todaySet([own('a')], { now: NOW + DAY, storage }).ids.join(), 'a');
  assert.equal(loadToday(storage).extra, undefined);
});
test('one at your level that got away is not promised for tomorrow', () => {
  const p = { ...levelPuzzle(FILE[0]), bestSan: 'Qh7#' };
  assert.equal(doneText({ ids: [p.id], res: { [p.id]: 0 }, found: 0 }, [p]).line, 'Qh7# got away. New ones are here tomorrow.');
});
test('a move whose threat you just spotted waits behind the others', () => {
  const list = [own('a', { spotted: NOW - DAY, date: NOW }), own('b'), own('c')];
  assert.deepEqual(pickToday(list, { n: 2, now: NOW }), ['b', 'c']);
  assert.deepEqual(pickToday(list.slice(0, 1), { n: 2, now: NOW }), ['a']);
});
