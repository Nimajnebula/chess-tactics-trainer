// Puzzles and review schedule, kept in this browser's localStorage.
import { dayKey } from './lounge.js';

const KEY = 'tactics-trainer.v1';
const DAY = 86400000;
export const INTERVALS = [0, 1, 3, 7, 16, 35]; // days until the next review, by box

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.puzzles) {
      // Master games moved to their own page (js/study.js), so their old puzzles leave the collection.
      for (const [id, p] of Object.entries(s.puzzles)) if (p.category === 'master') delete s.puzzles[id];
      return { analysed: {}, games: {}, ...s };
    }
  } catch {}
  return { puzzles: {}, analysed: {}, games: {}, lastImport: null };
}

// While a big import runs, saves are held and written every few seconds instead of after
// every game (writing the whole store thousands of times would slow the import down).
let held = 0;
let dirty = false;
export let saveError = null;

export function save() {
  if (held) { dirty = true; return; }
  write();
}

function write() {
  dirty = false;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveError = null;
  } catch (e) {
    saveError = e;
    console.warn('Could not save', e);
  }
}

// Returns { flush, release }: flush writes pending changes now, release ends the hold.
export function holdSaves() {
  held++;
  let open = true;
  return {
    flush: () => { if (dirty) write(); },
    release: () => {
      if (!open) return;
      open = false;
      held--;
      if (!held && dirty) write();
    },
  };
}

export const all = () => Object.values(state.puzzles);
export const get = (id) => state.puzzles[id];
export const isAnalysed = (gameId) => !!state.analysed[gameId];
export const lastImport = () => state.lastImport;
export function setLastImport(v) { state.lastImport = v; save(); }

// Per-game records for the opening report (result, opening, winning chances by move).
export const games = () => Object.values(state.games);
// Games analyzed before the strengths report (no `found` list) count as not done, so they are checked again.
export const hasGame = (gameId) => !!state.games[gameId]?.found;

// Add details to a saved game record (such as ratings) without analyzing it again.
// Returns true if anything changed.
export function updateGame(gameId, fields) {
  const g = state.games[gameId];
  if (!g) return false;
  const changed = Object.entries(fields).filter(([k, v]) => v != null && g[k] !== v);
  if (!changed.length) return false;
  for (const [k, v] of changed) g[k] = v;
  save();
  return true;
}

export function addGame(gameId, puzzles, summary) {
  state.analysed[gameId] = Date.now();
  if (summary) state.games[gameId] = { id: gameId, ...summary };
  for (const p of puzzles) {
    if (!state.puzzles[p.id]) state.puzzles[p.id] = { ...p, box: 0, due: Date.now(), attempts: 0, solved: 0, added: Date.now() };
  }
  save();
}

// One puzzle on its own (the puzzle of the week), without marking its game as analyzed.
export function addPuzzle(p) {
  if (!state.puzzles[p.id]) state.puzzles[p.id] = { ...p, box: 0, due: Date.now(), attempts: 0, solved: 0, added: Date.now() };
  save();
  return state.puzzles[p.id];
}

export function record(id, correct) {
  const p = state.puzzles[id];
  if (!p) return;
  p.attempts++;
  if (correct) p.solved++;
  p.box = correct ? Math.min(p.box + 1, INTERVALS.length - 1) : 0;
  p.due = Date.now() + (correct ? INTERVALS[p.box] * DAY : 10 * 60000);
  p.last = Date.now();
  // One entry per day with a review, for the streak on the Train page.
  const days = state.days || (state.days = []);
  const today = dayKey(p.last);
  if (days[days.length - 1] !== today) days.push(today);
  if (days.length > 400) days.splice(0, days.length - 400);
  save();
}

export function remove(id) { delete state.puzzles[id]; save(); }

export function clearAll() { state = { puzzles: {}, analysed: {}, games: {}, lastImport: state.lastImport }; save(); }

export function exportJson() { return JSON.stringify(state); }
export function importJson(text) {
  const s = JSON.parse(text);
  if (!s || typeof s.puzzles !== 'object') throw new Error('That is not a puzzle backup.');
  for (const [id, p] of Object.entries(s.puzzles)) if (p?.category === 'master') delete s.puzzles[id];
  state = { analysed: {}, games: {}, ...s };
  save();
}

// Totals for the menu badges: all puzzles, and those due for review now.
export function counts(now = Date.now()) {
  const ps = Object.values(state.puzzles);
  return { all: ps.length, due: ps.filter((p) => p.due <= now).length };
}

// Days (YYYY-MM-DD) with at least one review.
export const reviewDays = () => state.days || [];
