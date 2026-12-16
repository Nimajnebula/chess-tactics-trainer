// Analyzes many games at once: several Stockfish engines work side by side, games are taken
// from a queue that can keep filling while downloads continue, and (in "auto" mode) the depth
// of the analysis is paced so the whole batch finishes before a deadline.

import { DEFAULTS } from './analyzer.js';

export const AUTO_DEADLINE_MS = 5 * 60000;

// Analysis settings for a choice on the Import page: 'auto' (paced, uses `level`) or a depth.
// Deep (18) checks every move fully; the others screen first.
export function cfgFor(mode, level = 1) {
  if (mode === 'auto') {
    const L = LEVELS[level];
    return { ...DEFAULTS, screen: true, screenNodes: L.screenNodes, depth: L.depth };
  }
  const depth = +mode || DEFAULTS.depth;
  return { ...DEFAULTS, depth, screen: depth < 18, screenNodes: depth <= 10 ? 6000 : 20000 };
}

// "1:05" style clock text.
export const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// From most to least thorough. `cost` is the relative time per game, measured on test games
// (level 0 took about 5.7 s a game on one engine, level 4 about 0.35 s).
export const LEVELS = [
  { screenNodes: 20000, depth: 14, cost: 1 },
  { screenNodes: 12000, depth: 12, cost: 0.39 },
  { screenNodes: 6000, depth: 10, cost: 0.18 },
  { screenNodes: 4000, depth: 9, cost: 0.11 },
  { screenNodes: 2500, depth: 8, cost: 0.07 },
];
export const NOMINAL_MS = 5700; // level 0, one engine, one game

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
