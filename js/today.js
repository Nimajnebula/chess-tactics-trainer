// Today's set: a few moves from your own games, picked once a day. Moves you missed come back the
// next day, moves you found rest for at least a week, and the newest games go first.
// The picking and the wording are pure, so they can be tested in Node; the set itself is saved in
// this browser.
import { dayKey } from './lounge.js';

const KEY = 'tactics-trainer.today';
const DAY = 86400000;
export const REST_DAYS = 7;
const WEIGHT = { missed_win: 0, blunder: 1, positional: 2 };
const PER_GAME = 2; // moves from one game, while there are others to choose from

const missed = (p) => p.attempts > 0 && !p.box;

// The ids of today's moves, in the order they are played.
export function pickToday(list, { n = 5, now = Date.now() } = {}) {
  const today = dayKey(now);
  const own = list.filter((p) => p.category !== 'master' && !p.daily && !p.weekly && !p.community);
  // The basic puzzles only fill in while there is nothing from your own games.
  const real = own.filter((p) => p.category !== 'basic');
  const pool = real.length ? real : own;
  const newest = (a, b) => (b.date || 0) - (a.date || 0) || (WEIGHT[a.category] ?? 9) - (WEIGHT[b.category] ?? 9) || String(a.id).localeCompare(String(b.id));
  const back = pool.filter((p) => missed(p) && !(p.last && dayKey(p.last) === today)).sort((a, b) => (a.last || 0) - (b.last || 0) || newest(a, b));
  const rested = pool.filter((p) => p.attempts > 0 && !missed(p) && (p.last || 0) <= now - REST_DAYS * DAY).sort((a, b) => (a.last || 0) - (b.last || 0));
  const seen = {};
  const fresh = [], more = [];
  for (const p of pool.filter((x) => !x.attempts && !x.solved).sort(newest)) {
    const g = p.gameId || p.id;
    seen[g] = (seen[g] || 0) + 1;
    (seen[g] > PER_GAME ? more : fresh).push(p);
  }
  // Missed moves take at most half the set, so there is something new every day.
  const half = Math.ceil(n / 2);
  const order = [...back.slice(0, half), ...fresh, ...more, ...rested, ...back.slice(half)];
  return order.slice(0, n).map((p) => p.id);
}

/* ---------- The saved set: { day, ids, res: { id: 1 found, 0 missed }, gain: { id: rating points } } ---------- */
export function loadToday(storage = globalThis.localStorage) {
  try {
    const s = JSON.parse(storage.getItem(KEY));
    if (s && typeof s === 'object' && s.day && Array.isArray(s.ids)) return { day: s.day, ids: s.ids, res: s.res && typeof s.res === 'object' ? s.res : {}, ...(s.gain && typeof s.gain === 'object' ? { gain: s.gain } : {}) };
  } catch {}
  return null;
}
const save = (s, storage) => { try { storage.setItem(KEY, JSON.stringify(s)); } catch {} };

// Today's set as it stands: a new day starts a new one, deleted puzzles leave it, and until it is
// finished new games or a bigger number of moves a day fill it up.
export function todaySet(list, { n = 5, now = Date.now(), storage = globalThis.localStorage } = {}) {
  const day = dayKey(now);
  const have = new Map(list.map((p) => [p.id, p]));
  const old = loadToday(storage);
  let s = old?.day === day ? { day, ids: old.ids.filter((id) => have.has(id)), res: old.res, gain: old.gain } : { day, ids: [], res: {} };
  // Played today somewhere else (Analysis, Your puzzles): that counts too.
  for (const id of s.ids) {
    const p = have.get(id);
    if (!(id in s.res) && p.attempts > 0 && p.last && dayKey(p.last) === day) s.res = { ...s.res, [id]: p.box ? 1 : 0 };
  }
  const done = s.ids.filter((id) => id in s.res);
  const finished = s.ids.length > 0 && done.length === s.ids.length;
  if (!finished) {
    const waiting = s.ids.filter((id) => !(id in s.res));
    const fill = pickToday(list, { n: n + s.ids.length, now }).filter((id) => !s.ids.includes(id));
    s.ids = [...done, ...[...waiting, ...fill].slice(0, Math.max(0, n - done.length))];
  }
  s = { day, ids: s.ids, res: Object.fromEntries(Object.entries(s.res).filter(([id]) => s.ids.includes(id))), ...(s.gain ? { gain: s.gain } : {}) };
  if (JSON.stringify(s) !== JSON.stringify(old)) save(s, storage);
  const left = s.ids.filter((id) => !(id in s.res));
  return { ...s, left, done: s.ids.length - left.length, found: s.ids.filter((id) => s.res[id] === 1).length, finished: s.ids.length > 0 && !left.length };
}

// How a move of the set went. The first result stands, so trying again doesn't change it.
export function markToday(id, found, { now = Date.now(), storage = globalThis.localStorage } = {}) {
  const s = loadToday(storage);
  if (!s || s.day !== dayKey(now) || !s.ids.includes(id) || id in s.res) return false;
  s.res[id] = found ? 1 : 0;
  save(s, storage);
  return true;
}

// What a move of the set did to your puzzle rating, for the end of it.
export function noteGain(id, diff, { now = Date.now(), storage = globalThis.localStorage } = {}) {
  const s = loadToday(storage);
  if (!s || s.day !== dayKey(now) || !s.ids.includes(id) || !Number.isFinite(diff)) return false;
  s.gain = { ...s.gain, [id]: diff };
  save(s, storage);
  return true;
}

/* ---------- Words ---------- */
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const NTH = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
export const word = (n) => WORDS[n] ?? String(n);
export const lower = (n) => word(n).toLowerCase();
// "Second of five", for the puzzle on the board.
export const placeOf = (k, n) => `${NTH[k] ?? k} of ${lower(n)}`;
export const setName = (n) => `Today's ${lower(n)}`;

// The headline on Today.
export function todayTitle(set, name = '') {
  const who = name ? `, ${name}` : '';
  if (set.finished) return `That's today done${who}`;
  const k = set.left.length;
  return set.done ? `${word(k)} left to find${who}` : `${word(k)} move${k === 1 ? '' : 's'} to find${who}`;
}

// The line under it: where the moves come from and how long they take.
export function todayLine(puzzles, now = Date.now()) {
  const k = puzzles.length;
  const minutes = Math.max(1, Math.round(k * 1.2));
  const time = `About ${lower(minutes)} minute${minutes === 1 ? '' : 's'}.`;
  if (puzzles.every((p) => p.category === 'basic')) return `Basic ones, for trying out the site. ${time}`;
  const games = new Set(puzzles.map((p) => p.gameId || p.id)).size;
  const oldest = Math.min(...puzzles.map((p) => p.date || 0));
  const since = !oldest ? '' : dayKey(oldest) === dayKey(now) ? ' today' : oldest >= now - 2 * DAY ? ' since yesterday' : oldest >= now - 7 * DAY ? ' this week' : '';
  const from = games === 1 ? `All from one game you played${since}.` : `From ${lower(games)} games you played${since}.`;
  const back = puzzles.filter(missed).length;
  const line = since ? from : games === 1 ? 'All from one of your games.' : `From ${lower(games)} of your games.`;
  return `${line}${back ? ` ${word(back)} you missed before.` : ''} ${time}`;
}

// When the set is finished: "Four of five.", then what happens to the ones that got away.
export function doneText(set, puzzles) {
  const n = set.ids.length;
  const gone = puzzles.filter((p) => set.res[p.id] === 0);
  const head = set.found === n ? (n === 1 ? 'Found it.' : `All ${lower(n)}.`) : `${set.found ? word(set.found) : 'None'} of ${lower(n)}.`;
  const names = gone.map((p) => p.bestSan).filter(Boolean);
  const line = !gone.length ? 'Nothing got away. New ones are here tomorrow.'
    : gone.length === 1 ? `${names[0] || 'One'} got away. It comes back tomorrow.`
    : gone.length === 2 && names.length === 2 ? `${names[0]} and ${names[1]} got away. They come back tomorrow.`
    : `${word(gone.length)} got away. They come back tomorrow.`;
  return { head, line };
}
