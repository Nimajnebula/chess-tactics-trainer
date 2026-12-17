// Batch analysis of a whole game history: engine count, pacing, the game queue and the pool.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, NOMINAL_MS, Pace, GameQueue, analyzeMany, cfgFor, engineCount, clock, AUTO_DEADLINE_MS, MODES, DEFAULT_MODE, modeOf } from '../js/batch.js';
import { DEFAULTS } from '../js/analyzer.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fakeNow = (t = 0) => { const f = () => t; f.add = (ms) => (t += ms); return f; };

test('engineCount leaves one core free', () => assert.equal(engineCount(8), 7));
test('engineCount runs at least one engine', () => assert.equal(engineCount(1), 1));
test('engineCount caps at eight engines', () => assert.equal(engineCount(32), 8));
test('engineCount stays small on low-memory devices', () => {
  assert.equal(engineCount(8, 2), 1);
  assert.equal(engineCount(8, 4), 2);
  assert.equal(engineCount(8, 8), 7);
});
test('engineCount copes with an unknown core count', () => assert.equal(engineCount(undefined), 1));

test('levels go from most to least thorough', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].cost < LEVELS[i - 1].cost);
    assert.ok(LEVELS[i].depth <= LEVELS[i - 1].depth);
    if (LEVELS[i - 1].screen !== false) assert.ok(LEVELS[i].screenNodes < LEVELS[i - 1].screenNodes);
  }
});
test('auto deadline is five minutes', () => assert.equal(AUTO_DEADLINE_MS, 300000));

test('cfgFor uses the level settings', () => {
  const c = cfgFor(3);
  assert.equal(c.depth, LEVELS[3].depth);
  assert.equal(c.screenNodes, LEVELS[3].screenNodes);
  assert.equal(c.screen, true);
  assert.equal(c.skipMoves, DEFAULTS.skipMoves);
});
test('cfgFor: the top level checks every move', () => assert.equal(cfgFor(0).screen, false));
test('cfgFor: other levels screen first', () => {
  for (let l = 1; l < LEVELS.length; l++) assert.equal(cfgFor(l).screen, true);
});
test('cfgFor: an out-of-range level is clamped', () => {
  assert.equal(cfgFor(99).depth, LEVELS.at(-1).depth);
  assert.equal(cfgFor(-3).depth, LEVELS[0].depth);
});

test("time limits are Ben's: quick 2, auto 5, standard 10, deep 20 minutes", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(MODES).map(([k, m]) => [k, m.minutes])), { quick: 2, auto: 5, standard: 10, deep: 20 });
});
test('auto is the default setting', () => {
  assert.equal(DEFAULT_MODE, 'auto');
  assert.equal(modeOf('nonsense'), MODES.auto);
});
test('longer settings may go deeper', () => {
  assert.ok(MODES.deep.maxLevel < MODES.standard.maxLevel);
  assert.ok(MODES.standard.maxLevel < MODES.auto.maxLevel);
  assert.ok(MODES.auto.maxLevel < MODES.quick.maxLevel);
});
test('only deep may check every move of a game fully', () => {
  for (const [k, m] of Object.entries(MODES)) assert.equal(cfgFor(m.maxLevel).screen === false, k === 'deep', k);
});
test('the auto limit matches its setting', () => assert.equal(AUTO_DEADLINE_MS, MODES.auto.minutes * 60000));
for (const [name, m] of Object.entries(MODES)) {
  test(`${name}: 500 games fit in ${m.minutes} minutes on 8 engines`, () => {
    const p = new Pace({ deadlineMs: m.minutes * 60000, workers: 8, maxLevel: m.maxLevel, now: fakeNow() });
    const l = p.level(500);
    assert.ok((LEVELS[l].cost * NOMINAL_MS * 500) / 8 <= m.minutes * 60000, `${name} picked level ${l}`);
  });
  test(`${name}: a few games get its most thorough level`, () => {
    const p = new Pace({ deadlineMs: m.minutes * 60000, workers: 4, maxLevel: m.maxLevel, now: fakeNow() });
    assert.equal(p.level(3), m.maxLevel);
  });
}
test('a longer setting analyzes the same batch at least as deeply', () => {
  const lv = (m) => new Pace({ deadlineMs: m.minutes * 60000, workers: 4, maxLevel: m.maxLevel, now: fakeNow() }).level(200);
  assert.ok(lv(MODES.deep) <= lv(MODES.standard));
  assert.ok(lv(MODES.standard) <= lv(MODES.auto));
  assert.ok(lv(MODES.auto) <= lv(MODES.quick));
});

test('clock formats minutes and seconds', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(65000), '1:05');
  assert.equal(clock(299400), '4:59');
});
test('clock never goes negative', () => assert.equal(clock(-5000), '0:00'));


test('pace: a few games get the most thorough level', () => {
  const p = new Pace({ deadlineMs: 300000, workers: 4, now: fakeNow() });
  assert.equal(p.level(10), 0);
});
test('pace: a huge history gets the lightest level', () => {
  const p = new Pace({ deadlineMs: 300000, workers: 1, now: fakeNow() });
  assert.equal(p.level(100000), LEVELS.length - 1);
});
test('pace: more engines allow a deeper level', () => {
  const one = new Pace({ deadlineMs: 300000, workers: 1, now: fakeNow() });
  const eight = new Pace({ deadlineMs: 300000, workers: 8, now: fakeNow() });
  assert.ok(eight.level(400) < one.level(400));
});
test('pace: never more thorough than maxLevel', () => {
  const p = new Pace({ deadlineMs: 300000, workers: 4, maxLevel: 2, now: fakeNow() });
  assert.equal(p.level(1), 2);
});
test('pace: the chosen level fits the time left', () => {
  const p = new Pace({ deadlineMs: 300000, workers: 4, now: fakeNow() });
  for (const n of [50, 200, 800, 2000]) {
    const l = p.level(n);
    if (l < LEVELS.length - 1) assert.ok((LEVELS[l].cost * NOMINAL_MS * n) / 4 <= 300000, `${n} games at level ${l}`);
  }
});
test('pace: a slow machine steps down', () => {
  const p = new Pace({ deadlineMs: 300000, workers: 4, now: fakeNow() });
  const before = p.level(200);
  for (let i = 0; i < 5; i++) p.record(before, LEVELS[before].cost * NOMINAL_MS * 4);
  assert.ok(p.level(200) > before);
});
test('pace: a fast machine steps up', () => {
  const p = new Pace({ deadlineMs: 300000, workers: 4, now: fakeNow() });
  const before = p.level(400);
  for (let i = 0; i < 5; i++) p.record(before, (LEVELS[before].cost * NOMINAL_MS) / 4);
  assert.ok(p.level(400) < before);
});
test('pace: running out of time drops to the lightest level', () => {
  const now = fakeNow();
  const p = new Pace({ deadlineMs: 300000, workers: 4, now });
  now.add(299000);
  assert.equal(p.level(20), LEVELS.length - 1);
});
test('pace: the first sample replaces the guess', () => {
  const p = new Pace({ deadlineMs: 300000, workers: 1, now: fakeNow() });
  const unit = LEVELS.findIndex((l) => l.cost === 1);
  p.record(unit, 1000);
  assert.equal(p.speed, 1000);
});

test('queue: hands out games in order', async () => {
  const q = new GameQueue();
  q.push([1, 2, 3]);
  assert.deepEqual([await q.take(), await q.take(), await q.take()], [1, 2, 3]);
});
test('queue: a taker waits for the next push', async () => {
  const q = new GameQueue();
  const p = q.take();
  q.push(['late']);
  assert.equal(await p, 'late');
});
test('queue: closing ends waiting takers', async () => {
  const q = new GameQueue();
  const p = q.take();
  q.close();
  assert.equal(await p, null);
});
test('queue: games pushed before closing are still handed out', async () => {
  const q = new GameQueue();
  q.push(['a']);
  q.close();
  assert.equal(await q.take(), 'a');
  assert.equal(await q.take(), null);
});
test('queue: counts every game added', () => {
  const q = new GameQueue();
  q.push([1, 2]);
  q.push([3]);
  assert.equal(q.added, 3);
  assert.equal(q.size, 3);
});

function fakeRun(engineCount, gameCount, { delay = 5, fail = () => false } = {}) {
  const engines = Array.from({ length: engineCount }, (_, i) => ({ id: i, busy: false }));
  const queue = new GameQueue();
  queue.push(Array.from({ length: gameCount }, (_, i) => ({ id: i })));
  queue.close();
  let live = 0, peak = 0;
  const analyze = async (g, e) => {
    assert.equal(e.busy, false, 'an engine works on one game at a time');
    e.busy = true; live++; peak = Math.max(peak, live);
    await sleep(delay);
    e.busy = false; live--;
    if (fail(g)) throw new Error('bad pgn');
    return { puzzles: [g.id] };
  };
  return { engines, queue, analyze, peak: () => peak };
}

test('pool: every game is analyzed once', async () => {
  const r = fakeRun(3, 20);
  const seen = [];
  await analyzeMany({ ...r, onResult: (g) => seen.push(g.id) });
  assert.deepEqual(seen.sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i));
});
test('pool: engines work side by side', async () => {
  const r = fakeRun(4, 12);
  await analyzeMany(r);
  assert.equal(r.peak(), 4);
});
test('pool: runs faster with more engines', async () => {
  const t1 = Date.now(); await analyzeMany(fakeRun(1, 12, { delay: 20 })); const one = Date.now() - t1;
  const t4 = Date.now(); await analyzeMany(fakeRun(4, 12, { delay: 20 })); const four = Date.now() - t4;
  assert.ok(four * 2 < one, `${four}ms with 4 engines vs ${one}ms with 1`);
});
test('pool: a bad game is reported and the rest carry on', async () => {
  const r = fakeRun(2, 6, { fail: (g) => g.id === 2 });
  const ok = [], bad = [];
  const n = await analyzeMany({ ...r, onResult: (g) => ok.push(g.id), onError: (g, e) => bad.push([g.id, e.message]) });
  assert.equal(n, 6);
  assert.equal(ok.length, 5);
  assert.deepEqual(bad, [[2, 'bad pgn']]);
});
test('pool: stopping ends the run with AbortError', async () => {
  const r = fakeRun(2, 50, { delay: 10 });
  const ac = new AbortController();
  let n = 0;
  setTimeout(() => ac.abort(), 35);
  await assert.rejects(analyzeMany({ ...r, signal: ac.signal, onResult: () => n++ }), { name: 'AbortError' });
  assert.ok(n < 50);
});
test('pool: games that arrive while it runs are analyzed', async () => {
  const queue = new GameQueue();
  const seen = [];
  const run = analyzeMany({ engines: [{}, {}], queue, analyze: async (g) => g, onResult: (g) => seen.push(g) });
  queue.push(['a']);
  await sleep(5);
  queue.push(['b', 'c']);
  await sleep(5);
  queue.close();
  await run;
  assert.deepEqual(seen.sort(), ['a', 'b', 'c']);
});
test('pool: the level comes from the pace', async () => {
  const levels = [];
  const queue = new GameQueue();
  queue.push([0, 1, 2]);
  queue.close();
  const pace = new Pace({ deadlineMs: 300000, workers: 1, now: fakeNow() });
  pace.record = () => {}; // keep the nominal speed: these fake games take no time
  await analyzeMany({ engines: [{}], queue, pace, total: () => 100000, analyze: async (g, e, l) => levels.push(l) });
  assert.deepEqual(levels, [LEVELS.length - 1, LEVELS.length - 1, LEVELS.length - 1]);
});
test('pool: a fixed level is used without a pace', async () => {
  const levels = [];
  const queue = new GameQueue();
  queue.push([1, 2]);
  queue.close();
  await analyzeMany({ engines: [{}], queue, level: 2, analyze: async (g, e, l) => levels.push(l) });
  assert.deepEqual(levels, [2, 2]);
});
test('pool: onResult gets the level and timing', async () => {
  const queue = new GameQueue();
  queue.push([1]);
  queue.close();
  let info;
  await analyzeMany({ engines: [{}], queue, level: 1, analyze: async () => ({}), onResult: (g, r, i) => (info = i) });
  assert.equal(info.level, 1);
  assert.equal(info.done, 1);
  assert.ok(info.ms >= 0);
});
