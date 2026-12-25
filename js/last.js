// Pick up where you left off: the last opening, endgame or set of puzzles you were in, kept on this
// device, for the top of the Practice page. Only the ways to save, read and clear it are here;
// js/practice-view.js says what is left of it.
export const LAST_KEY = 'tactics-trainer.last';
const DAYS = 21; // older than this, you have moved on

// { kind: 'lesson' | 'line' | 'endgame' | 'set', title, at: when } and, by kind, href, fen, color, text or ids.
export function saveLast(what, now = Date.now(), storage = globalThis.localStorage) {
  try { storage.setItem(LAST_KEY, JSON.stringify({ ...what, at: now })); } catch { /* private mode */ }
}
export function lastThing(now = Date.now(), storage = globalThis.localStorage) {
  try {
    const x = JSON.parse(storage.getItem(LAST_KEY));
    return x?.title && x.kind && now - x.at < DAYS * 86400000 && (x.href || x.ids?.length) ? x : null;
  } catch { return null; }
}
// Finished: forget it, unless something else was begun meanwhile. href: the address it was saved with.
export function dropLast(href, storage = globalThis.localStorage) {
  try { if (JSON.parse(storage.getItem(LAST_KEY))?.href === href) storage.removeItem(LAST_KEY); } catch { /* nothing kept */ }
}
