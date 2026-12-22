// Analyzes many games at once: several Stockfish engines work side by side, games are taken
// from a queue that can keep filling while downloads continue, and the depth of the analysis
// is paced so the whole batch finishes within the chosen setting's time limit.

import { DEFAULTS } from './analyzer.js';

// The choices on the Import page: how long a batch may take, and the most thorough level it
// may use. Every choice is paced: few games get the top level, many get lighter ones.
export const MODES = {
  quick: { label: 'Quick', minutes: 2, maxLevel: 4 },
  auto: { label: 'Auto', minutes: 5, maxLevel: 2 },
  standard: { label: 'Standard', minutes: 10, maxLevel: 1 },
  deep: { label: 'Deep', minutes: 20, maxLevel: 0 },
};
export const DEFAULT_MODE = 'auto';
export const modeOf = (name) => MODES[name] || MODES[DEFAULT_MODE];
export const AUTO_DEADLINE_MS = MODES.auto.minutes * 60000;

// Analysis settings for one level.
export function cfgFor(level = 2) {
  const L = LEVELS[Math.max(0, Math.min(level, LEVELS.length - 1))];
  return { ...DEFAULTS, screen: L.screen !== false, screenNodes: L.screenNodes, depth: L.depth, confirmNodes: L.confirmNodes };
}

// "1:05" style clock text.
export const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// From most to least thorough. `cost` is the relative time per game on one engine, measured on
// test games (cost 1 took about 5.7 s a game). Level 0 checks every move fully; the others
// screen first and fully check only the moves that need it.
export const LEVELS = [
  { screen: false, screenNodes: 0, depth: 16, confirmNodes: 400000, cost: 6 },
  { screenNodes: 30000, depth: 16, confirmNodes: 300000, cost: 2.4 },
  { screenNodes: 20000, depth: 14, confirmNodes: 200000, cost: 1 },
  { screenNodes: 12000, depth: 12, confirmNodes: 150000, cost: 0.44 },
  { screenNodes: 6000, depth: 10, confirmNodes: 100000, cost: 0.22 },
  { screenNodes: 4000, depth: 9, confirmNodes: 100000, cost: 0.15 },
  { screenNodes: 2500, depth: 8, confirmNodes: 100000, cost: 0.11 },
];
export const NOMINAL_MS = 5700; // a cost-1 game on one engine

// How many engines to run: leave one core for the page, and stay small on low-memory devices.
export function engineCount(cores = 2, memoryGb) {
  let n = Math.max(1, Math.min((cores || 2) - 1, 8));
  if (memoryGb && memoryGb <= 2) n = Math.min(n, 1);
  else if (memoryGb && memoryGb <= 4) n = Math.min(n, 2);
  return n;
}

// Picks the most thorough level that still fits the time left.
// `speed` is this machine's measured time per cost unit (ms), learned as games finish.
export class Pace {
  constructor({ deadlineMs, workers = 1, maxLevel = 0, now = () => Date.now() }) {
    this.start = now();
    this.deadline = this.start + deadlineMs;
    this.workers = workers;
    this.maxLevel = maxLevel;
    this.now = now;
    this.speed = NOMINAL_MS;
    this.samples = 0;
  }

  // Remaining games (best guess), so the level reflects the whole batch, not just the queue.
  level(remaining) {
    const left = Math.max(0, this.deadline - this.now());
    const perGame = (left * this.workers * 0.75) / Math.max(1, remaining);
    for (let l = this.maxLevel; l < LEVELS.length; l++) {
      if (LEVELS[l].cost * this.speed <= perGame) return l;
    }
    return LEVELS.length - 1;
  }

  // A game took `ms` at `level`: update the machine speed (moving average).
  record(level, ms) {
    const s = ms / LEVELS[level].cost;
    this.samples++;
    const k = this.samples < 4 ? 1 / this.samples : 0.15;
    this.speed = this.speed * (1 - k) + s * k;
  }
}

// A queue that downloads push into while engines take from it.
export class GameQueue {
  constructor() {
    this.items = [];
    this.waiting = [];
    this.closed = false;
    this.added = 0;
  }
  push(games) {
    for (const g of games) {
      this.added++;
      const w = this.waiting.shift();
      if (w) w(g);
      else this.items.push(g);
    }
  }
  close() {
    this.closed = true;
    for (const w of this.waiting.splice(0)) w(null);
  }
  get size() { return this.items.length; }
  // Resolves true once a game is waiting (without taking it), or false if the queue closes empty.
  // Lets a caller hold off starting engines until there is something to analyze.
  ready() {
    if (this.items.length) return Promise.resolve(true);
    if (this.closed) return Promise.resolve(false);
    return new Promise((r) => this.waiting.push((g) => {
      if (g == null) return r(false);
      this.items.unshift(g);
      r(true);
    }));
  }
  take() {
    if (this.items.length) return Promise.resolve(this.items.shift());
    if (this.closed) return Promise.resolve(null);
    return new Promise((r) => this.waiting.push(r));
  }
}

// Runs `analyze(game, engine, level)` for every game in `queue`, one game per engine at a time.
// `pace` may be null (fixed `level`). `total()` gives the best guess of the batch size.
// Calls onResult(game, result, { level, ms }) or onError(game, err) as each game finishes.
export async function analyzeMany({ engines, queue, analyze, pace = null, level = 1, total, onResult, onError, signal }) {
  let done = 0;
  const guess = () => Math.max(total?.() ?? 0, queue.added);
  const worker = async (engine) => {
    for (;;) {
      if (signal?.aborted) return;
      const game = await queue.take();
      if (game == null || signal?.aborted) return;
      const lvl = pace ? pace.level(Math.max(1, guess() - done)) : level;
      const t = Date.now();
      try {
        const result = await analyze(game, engine, lvl);
        const ms = Date.now() - t;
        pace?.record(lvl, ms);
        done++;
        onResult?.(game, result, { level: lvl, ms, done });
      } catch (err) {
        if (err?.name === 'AbortError') return;
        done++;
        onError?.(game, err, { done });
      }
    }
  };
  await Promise.all(engines.map(worker));
  if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
  return done;
}
