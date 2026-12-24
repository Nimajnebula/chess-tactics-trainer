// How much you have practiced each tactic, as one small record per tactic (the pattern keys of
// js/weaknesses.js): { f: the first day, r: the day it had been practiced ENOUGH times, n: how many
// times, l: the last day }. It is part of the profile that is synced, which has to stay small, so
// there is no list of days. js/carry-over.js reads it. Pure, no imports, so js/store.js can use it.

export const ENOUGH = 5; // practiced this often, a tactic counts as trained

const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');
const least = (a, b) => (!a || (b && b < a) ? b : a) || null;
const most = (a, b) => (!a || (b && b > a) ? b : a) || null;

// The log after practicing these tactics `times` times on `day`. from: the first day it may have
// been practiced, when that is not known exactly.
export function note(log, keys, day, { times = 1, from = day } = {}) {
  const out = { ...log };
  for (const k of keys) {
    const x = out[k] || { f: null, r: null, n: 0, l: null };
    const n = x.n + times;
    out[k] = { f: least(x.f, from), r: x.r || (n >= ENOUGH ? day : null), n, l: most(x.l, day) };
  }
  return out;
}

// A saved log made safe to use: a damaged entry is dropped on its own.
export function cleanLog(log) {
  const out = {};
  for (const [k, x] of Object.entries(log && typeof log === 'object' && !Array.isArray(log) ? log : {})) {
    if (!x || !isDay(x.f) || !(x.n > 0)) continue;
    out[k] = { f: x.f, r: isDay(x.r) ? x.r : null, n: Math.floor(x.n), l: isDay(x.l) ? x.l : x.f };
  }
  return out;
}

// The logs of two devices. The higher count wins: adding them up would count the same practice again at every sync.
export function mergeLogs(a, b) {
  const out = cleanLog(a);
  for (const [k, y] of Object.entries(cleanLog(b))) {
    const x = out[k];
    out[k] = x ? { f: least(x.f, y.f), r: least(x.r, y.r), n: Math.max(x.n, y.n), l: most(x.l, y.l) } : y;
  }
  return out;
}

export const sameLog = (a, b) => {
  const flat = (log) => JSON.stringify(Object.entries(cleanLog(log)).sort(([x], [y]) => (x < y ? -1 : 1)));
  return flat(a) === flat(b);
};
