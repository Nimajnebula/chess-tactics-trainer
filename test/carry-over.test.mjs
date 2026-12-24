// Does practice carry over: the practice log, the comparison before and since, and its words.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const L = await import('../js/practice-log.js');
const C = await import('../js/carry-over.js');
const store = await import('../js/store.js');
const { notePractice, carryHtml, carryLine } = await import('../js/carry-over-view.js');
const { dayKey } = await import('../js/lounge.js');

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const at = (day) => new Date(`${day}T12:00:00`).getTime();
const LOG = { 'knight-fork': { f: '2026-06-01', r: '2026-06-10', n: 12, l: '2026-06-20' } };
const puzzle = (id, over = {}) => ({ id, gameId: id, category: 'missed_win', fen: FORK, solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 90, playedWin: 50, ...over });
// `found` games with the tactic played and `missed` games with it missed, all on one day.
function side(day, found, missed, motifs = ['knight fork']) {
  const games = [], puzzles = [];
  for (let i = 0; i < found + missed; i++) {
    const id = `${day}-${motifs}-${i}`;
    games.push({ id, date: at(day), result: 'win', userColor: 'w', found: i < found ? [{ motifs }] : [] });
    if (i >= found) puzzles.push(puzzle(id));
  }
  return { games, puzzles };
}
const join = (...xs) => ({ games: xs.flatMap((x) => x.games), puzzles: xs.flatMap((x) => x.puzzles) });
const run = (data, log = LOG) => C.carryOver({ log, ...data });

test('the log keeps the first day, the day of the fifth time, the count and the last day', () => {
  let log = {};
  for (const [d, times] of [['2026-06-01', 2], ['2026-06-03', 2], ['2026-06-05', 1], ['2026-06-09', 1]]) log = L.note(log, ['pin'], d, { times });
  assert.deepEqual(log, { pin: { f: '2026-06-01', r: '2026-06-05', n: 6, l: '2026-06-09' } });
});
test('noting practice leaves the old log alone', () => {
  const old = L.note({}, ['pin'], '2026-06-01');
  L.note(old, ['pin'], '2026-06-02');
  assert.equal(old.pin.n, 1);
});
test('two devices: merging is the same in either order and twice over', () => {
  const a = { pin: { f: '2026-06-02', r: null, n: 3, l: '2026-06-04' } }, b = { pin: { f: '2026-06-01', r: '2026-06-03', n: 7, l: '2026-06-03' }, fork: { f: '2026-06-01', r: null, n: 1, l: '2026-06-01' } };
  const m = L.mergeLogs(a, b);
  assert.deepEqual(m.pin, { f: '2026-06-01', r: '2026-06-03', n: 7, l: '2026-06-04' });
  assert.ok(L.sameLog(m, L.mergeLogs(b, a)) && L.sameLog(m, L.mergeLogs(m, b)));
});
test('a damaged log entry is dropped on its own', () => {
  assert.deepEqual(Object.keys(L.cleanLog({ pin: 3, fork: { f: 'x', n: 2 }, mate: { f: '2026-06-01', n: 2 } })), ['mate']);
  for (const bad of [null, [], 'x', 5]) assert.deepEqual(L.cleanLog(bad), {});
});
test('a puzzle trains the tactics in its answer, from any source', () => {
  assert.deepEqual(C.trains(puzzle('a')), ['knight-fork']);
  assert.deepEqual(C.trains({ fen: FORK, solution: ['b5c7'], category: 'level' }), ['knight-fork']);
  assert.deepEqual(C.trains({ id: 'x', fen: 'nonsense', solution: ['a1a2'] }), []);
});
test('practice from before the log is worked out from the saved puzzles', () => {
  const log = C.logFrom([puzzle('a', { attempts: 3, added: at('2026-05-01'), last: at('2026-05-04') }), puzzle('b', { attempts: 2, added: at('2026-05-02'), last: at('2026-05-09') }), puzzle('c', { attempts: 0, added: at('2026-04-01') })]);
  assert.deepEqual(log['knight-fork'], { f: '2026-05-01', r: '2026-05-09', n: 5, l: '2026-05-09' });
});
test('luck: agrees with Fisher\'s exact test', () => {
  assert.ok(Math.abs(C.luck(3, 10, 8, 10) - 0.0698) < 0.001);
  assert.ok(Math.abs(C.luck(1, 10, 9, 10) - 0.00109) < 0.0001);
  assert.equal(C.luck(5, 10, 5, 10), 1);
  assert.equal(C.luck(8, 8, 8, 8), 1);
});
test('found much more often since: better', () => {
  const [x] = run(join(side('2026-05-20', 2, 8), side('2026-06-15', 9, 1))).compared;
  assert.equal(x.state, 'better');
  assert.deepEqual([x.before.found, x.before.n, x.since.found, x.since.n], [2, 10, 9, 10]);
  assert.match(C.carryText(x), /rise this big is rarely luck/);
});
test('a drop is reported just as plainly', () => {
  const [x] = run(join(side('2026-05-20', 9, 1), side('2026-06-15', 2, 8))).compared;
  assert.equal(x.state, 'worse');
  assert.match(C.carryText(x), /drop/);
});
test('a small rise is not called an improvement', () => {
  const [x] = run(join(side('2026-05-20', 4, 6), side('2026-06-15', 6, 4))).compared;
  assert.equal(x.state, 'unclear');
  assert.match(C.carryText(x), /^Up so far, but .* luck/);
});
test('no change says so', () => assert.equal(C.carryText(run(join(side('2026-05-20', 5, 5), side('2026-06-15', 5, 5))).compared[0]), 'The same as before.'));
test('too few chances since: early, even when every one was found', () => {
  const r = run(join(side('2026-05-20', 2, 8), side('2026-06-15', 7, 0)));
  assert.equal(r.compared.length, 0);
  assert.equal(r.waiting[0].state, 'early');
  assert.match(C.carryText(r.waiting[0]), /^7 of the 8 chances/);
});
test('too few chances from before: nothing to compare with', () => {
  const x = run(join(side('2026-05-20', 1, 0), side('2026-06-15', 9, 1))).waiting[0];
  assert.equal(x.state, 'nothing');
  assert.match(C.carryText(x), /Only 1 chance in/);
});
test('practiced fewer than five times: no games count yet', () => {
  const x = run(join(side('2026-05-20', 2, 8), side('2026-06-15', 9, 1)), { 'knight-fork': { f: '2026-06-01', r: null, n: 3, l: '2026-06-02' } }).waiting[0];
  assert.equal(x.state, 'practice');
  assert.equal(x.since.n, 0);
  assert.match(C.carryText(x), /3 of 5 times/);
});
test('games while you were still practicing count on neither side', () => {
  const x = run(join(side('2026-06-01', 3, 3), side('2026-06-05', 3, 3), side('2026-06-10', 3, 3))).waiting[0];
  assert.deepEqual([x.before.n, x.since.n], [0, 0]);
});
test('games from long before the practice are left out', () => assert.equal(run(side('2025-06-01', 5, 5)).waiting[0].before.n, 0));
test('games without saved found tactics are left out: they know only the misses', () => {
  const d = side('2026-06-15', 0, 9);
  for (const g of d.games) delete g.found;
  assert.equal(run(d).waiting[0].since.n, 0);
});
test('tactics you never practiced are shown next to it, once there are enough', () => {
  const own = join(side('2026-05-20', 2, 8), side('2026-06-15', 9, 1));
  assert.equal(run(own).compared[0].others, null);
  const [x] = run(join(own, side('2026-05-21', 9, 0, ['pin']), side('2026-06-16', 8, 0, ['pin']))).compared;
  assert.match(C.othersText(x), /haven't practiced stayed at 100% over/);
});
test('a moment with a practiced tactic in it does not count for the ones left alone', () => {
  const both = ['knight fork', 'hanging piece'];
  assert.equal(run(join(side('2026-05-20', 9, 0, both), side('2026-06-15', 9, 0, both))).compared[0].others, null);
});
test('nothing practiced: no rows', () => assert.deepEqual(run(side('2026-05-20', 5, 5), {}), { compared: [], waiting: [] }));

test('finishing a puzzle is logged, and earlier tries are not counted twice', () => {
  store.resetLocal();
  store.addGame('a', [puzzle('a')], { found: [], result: 'win' });
  store.record('a', true); // before the log existed
  assert.equal(store.practiceLog(), null);
  for (let i = 0; i < 4; i++) { notePractice(store.get('a')); store.record('a', true); }
  const x = store.practiceLog()['knight-fork'];
  assert.deepEqual([x.n, x.r], [5, dayKey(Date.now())]);
});
test('the log survives a backup and a start over, but not signing out', () => {
  const text = store.exportJson();
  store.clearAll();
  assert.equal(store.practiceLog()['knight-fork'].n, 5);
  store.resetLocal();
  assert.equal(store.practiceLog(), null);
  store.importJson(text);
  assert.equal(store.practiceLog()['knight-fork'].n, 5);
});
test('sync: the account\'s practice comes in, and practice it lacks goes back up', () => {
  store.markSynced(store.pending().stamps);
  assert.equal(store.pending().profile, null);
  store.applyProfile({ mt: Date.now() + 1e6, practice: { pin: { f: '2026-06-01', r: null, n: 2, l: '2026-06-01' } } });
  assert.deepEqual(Object.keys(store.practiceLog()).sort(), ['knight-fork', 'pin']);
  const up = store.pending().profile;
  assert.equal(up.practice['knight-fork'].n, 5);
  store.markSynced(store.pending().stamps);
  store.applyProfile({ ...up, mt: Date.now() + 2e6 });
  assert.equal(store.pending().profile, null);
});
test('the section: empty, waiting and compared', () => {
  store.resetLocal();
  assert.match(carryHtml([], [], {}), /Practice a tactic/);
  store.addPractice(['pin'], {});
  assert.match(carryHtml([], [], {}), /Too early to tell/);
  store.resetLocal();
  store.addPractice([], LOG);
  const d = join(side('2026-05-20', 2, 8), side('2026-06-15', 9, 1));
  const html = carryHtml(d.games, d.puzzles, {});
  assert.match(html, /Found more often/);
  assert.match(html, /can't prove/);
  assert.match(carryLine(d.games, d.puzzles, {}), /9 of 10\. Before, 2 of 10/);
  assert.equal(carryLine([], [], {}), '');
  assert.doesNotMatch(html, /primary/); // yellow is for the main button only
  assert.doesNotMatch(carryHtml(d.games, d.puzzles, { color: 'b' }), /Found more often/);
});
