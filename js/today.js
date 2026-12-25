// Today's set: a few moves from your own games and one from another player's, picked once a day. Moves you missed come back the
// next day, moves you found rest for at least a week, and the newest games go first.
// The picking and the wording are pure, so they can be tested in Node; the set itself is saved in
// this browser.
import { dayKey } from './lounge.js';

const KEY = 'tactics-trainer.today';
const DAY = 86400000;
export const REST_DAYS = 7;
const WEIGHT = { missed_win: 0, blunder: 1, positional: 2 };
const PER_GAME = 2; // moves from one game, while there are others to choose from

export const GUEST_FROM = 3; // sets this long hold one puzzle from another player's game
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
  // Its threat was spotted lately, and the answer to that is this very move: after the others.
  const known = (p) => p.spotted > now - REST_DAYS * DAY;
  const rested = pool.filter((p) => p.attempts > 0 && !missed(p) && (p.last || 0) <= now - REST_DAYS * DAY).sort((a, b) => (a.last || 0) - (b.last || 0));
  const seen = {};
  const fresh = [], more = [], told = [];
  for (const p of pool.filter((x) => !x.attempts && !x.solved).sort(newest)) {
    if (known(p)) { told.push(p); continue; }
    const g = p.gameId || p.id;
    seen[g] = (seen[g] || 0) + 1;
    (seen[g] > PER_GAME ? more : fresh).push(p);
  }
  // Missed moves take at most half the set, so there is something new every day.
  const half = Math.ceil(n / 2);
  const order = [...back.slice(0, half), ...fresh, ...more, ...rested, ...told, ...back.slice(half)];
  return order.slice(0, n).map((p) => p.id);
}

/* ---------- The saved set: { day, ids, res: { id: 1 found, 0 missed }, gain: { id: rating points },
   extra: [rows of js/level.js, for a day with nothing from your own games],
   guest: the shared row (js/shared.js) of the one from another player } ---------- */
export function loadToday(storage = globalThis.localStorage) {
  try {
    const s = JSON.parse(storage.getItem(KEY));
    if (s && typeof s === 'object' && s.day && Array.isArray(s.ids)) return { day: s.day, ids: s.ids, res: s.res && typeof s.res === 'object' ? s.res : {}, ...(s.gain && typeof s.gain === 'object' ? { gain: s.gain } : {}), ...(Array.isArray(s.extra) && s.extra.length ? { extra: s.extra } : {}), ...(s.guest && typeof s.guest === 'object' ? { guest: s.guest } : {}) };
  } catch {}
  return null;
}
const rowId = (row) => `lichess:${row[0]}`;
const save = (s, storage) => { try { storage.setItem(KEY, JSON.stringify(s)); } catch {} };

// Today's set as it stands: a new day starts a new one, deleted puzzles leave it, and until it is
// finished new games or a bigger number of moves a day fill it up.
// spare: rows of puzzles at your level, for when nothing from your own games is left to play. Once the
// set has them, `list` must hold them too. Your own moves take their place as soon as there are any.
// guest: { id, row }, a puzzle from another player's game. It takes one place in the middle of a set of
// your own moves that you have not started; from then on `list` must hold it too.
export function todaySet(list, { n = 5, spare = [], guest = null, now = Date.now(), storage = globalThis.localStorage } = {}) {
  const day = dayKey(now);
  const have = new Map(list.map((p) => [p.id, p]));
  const old = loadToday(storage);
  let s = old?.day === day ? { day, ids: old.ids.filter((id) => have.has(id)), res: old.res, gain: old.gain, extra: old.extra, guest: old.guest } : { day, ids: [], res: {} };
  // Played today somewhere else (Analysis, Your puzzles): that counts too.
  for (const id of s.ids) {
    const p = have.get(id);
    if (!(id in s.res) && p.attempts > 0 && p.last && dayKey(p.last) === day) s.res = { ...s.res, [id]: p.box ? 1 : 0 };
  }
  let guestId = s.guest ? s.ids.find((id) => { const p = have.get(id); return p.community && !p.level; }) : null;
  const done = s.ids.filter((id) => id in s.res);
  const finished = s.ids.length > 0 && done.length === s.ids.length;
  if (!finished) {
    const waiting = s.ids.filter((id) => !(id in s.res) && !have.get(id).level);
    const level = s.ids.filter((id) => !(id in s.res) && have.get(id).level);
    const fill = pickToday(list, { n: n + s.ids.length, now }).filter((id) => !s.ids.includes(id));
    s.ids = [...done, ...[...waiting, ...fill, ...level].slice(0, Math.max(0, n - done.length))];
    if (!s.ids.length && spare.length) { s.extra = spare.slice(0, n); s.ids = s.extra.map(rowId); }
    const others = s.ids.filter((id) => have.get(id)?.community);
    if (guest && !others.length && !done.length && n >= GUEST_FROM && s.ids.length && have.get(s.ids[0])?.category !== 'basic' && !s.extra) {
      s.guest = guest.row;
      s.ids = s.ids.slice(0, n - 1);
      s.ids.splice(Math.ceil(s.ids.length / 2), 0, guest.id);
      guestId = guest.id;
    }
  }
  s = { day, ids: s.ids, res: Object.fromEntries(Object.entries(s.res).filter(([id]) => s.ids.includes(id))), ...(s.gain ? { gain: s.gain } : {}), ...(s.extra?.some((r) => s.ids.includes(rowId(r))) ? { extra: s.extra } : {}), ...(guestId && s.ids.includes(guestId) ? { guest: s.guest } : {}) };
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

export function minutesText(minutes) {
  const m = Math.max(1, Math.round(minutes));
  return `About ${lower(m)} minute${m === 1 ? '' : 's'}.`;
}

// The line under it: where the moves come from and how long they take.
// time: how long the whole session takes, in words.
export function todayLine(puzzles, now = Date.now(), time = minutesText(puzzles.length * 1.2)) {
  if (puzzles.every((p) => p.category === 'basic')) return `Basic ones, for trying out the site. ${time}`;
  if (puzzles.every((p) => p.level)) return `Lichess puzzles near your level. ${time}`;
  const others = puzzles.filter((p) => p.community && !p.level).length;
  puzzles = puzzles.filter((p) => !p.community);
  if (!puzzles.length) return `From another player's game. ${time}`;
  const games = new Set(puzzles.map((p) => p.gameId || p.id)).size;
  const oldest = Math.min(...puzzles.map((p) => p.date || 0));
  const since = !oldest ? '' : dayKey(oldest) === dayKey(now) ? ' today' : oldest >= now - 2 * DAY ? ' since yesterday' : oldest >= now - 7 * DAY ? ' this week' : '';
  const from = games === 1 ? `All from one game you played${since}.` : `From ${lower(games)} games you played${since}.`;
  const back = puzzles.filter(missed).length;
  const line = since ? from : games === 1 ? 'All from one of your games.' : `From ${lower(games)} of your games.`;
  return `${line}${back ? ` ${word(back)} you missed before.` : ''}${others ? ' One is from another player.' : ''} ${time}`;
}

// When the set is finished: "Four of five.", then what happens to the ones that got away.
export function doneText(set, puzzles) {
  const n = set.ids.length;
  const gone = puzzles.filter((p) => set.res[p.id] === 0);
  const head = set.found === n ? (n === 1 ? 'Found it.' : `All ${lower(n)}.`) : `${set.found ? word(set.found) : 'None'} of ${lower(n)}.`;
  const names = gone.map((p) => p.bestSan).filter(Boolean);
  // A puzzle that isn't from your own games doesn't come back by itself.
  const line = gone.length && gone.every((p) => p.community) ? `${gone.length === 1 ? names[0] || 'One' : gone.length === 2 && names.length === 2 ? `${names[0]} and ${names[1]}` : word(gone.length)} got away. New ones are here tomorrow.`
    : !gone.length ? 'Nothing got away. New ones are here tomorrow.'
    : gone.length === 1 ? `${names[0] || 'One'} got away. It comes back tomorrow.`
    : gone.length === 2 && names.length === 2 && !gone.some((p) => p.community) ? `${names[0]} and ${names[1]} got away. They come back tomorrow.`
    : `${word(gone.length)} got away. ${!gone.some((p) => p.community) ? 'They come' : gone.filter((p) => !p.community).length === 1 ? 'Yours comes' : 'Yours come'} back tomorrow.`;
  return { head, line };
}
