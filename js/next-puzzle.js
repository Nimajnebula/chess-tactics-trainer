// Which puzzle Train plays next. The list keeps one order for the whole visit, so what was already on
// the board has to be remembered: without that, a missed or skipped puzzle is first in line again and
// the same two take turns. The picking is pure; what was shown is kept in this browser, so closing the
// site doesn't bring the last puzzles straight back.
export const SHOWN_KEY = 'tactics-trainer.shown';
export const BACK_AFTER = 10; // puzzles between a miss and seeing that one again
export const NEW_BETWEEN = 3; // at least this many puzzles between two that come back
export const GAME_REST = 3; // puzzles before another move from the same game, while there are others
const KEEP = 200;

// The position alone: the same one can be saved from two games, under two ids.
export const placeOf = (fen) => String(fen).split(' ').slice(0, 2).join(' ');

// shown: [[id, position, game], ...], the latest last; the same puzzle can be in it twice.
// The shown list with p at the end. Trying a puzzle and then leaving it counts once.
export function noteShown(shown, p) {
  if (!p || shown.at(-1)?.[0] === p.id) return shown;
  return [...shown, [p.id, placeOf(p.fen), p.gameId || null]].slice(-KEEP);
}

// list: the puzzles there are to play, in order. now: the id of the one on the board.
// back: whether a missed one returns before the new ones run out.
// First a missed one whose turn it is, then the first that hasn't been shown, then the one shown
// longest ago. The one on the board only when there is nothing else.
export function upNext(list, shown = [], { now = null, back = true } = {}) {
  const others = list.filter((p) => p.id !== now);
  if (!others.length) return list[0] || null;
  const byId = new Map(), byPlace = new Map(), again = [];
  shown.forEach(([id, place], i) => { again.push(byId.has(id)); byId.set(id, i); byPlace.set(place, i); });
  const at = new Map(others.map((p) => [p, byPlace.get(placeOf(p.fen)) ?? byId.get(p.id) ?? -1]));
  const games = new Set(shown.slice(-GAME_REST).map(([, , game]) => game).filter(Boolean));
  const rested = (p) => !games.has(p.gameId);
  const oldest = (a, b) => at.get(a) - at.get(b) || byId.has(a.id) - byId.has(b.id);
  if (back && !again.slice(-NEW_BETWEEN).some(Boolean)) {
    const due = others.filter((p) => p.attempts > 0 && !p.solved && byId.has(p.id) && shown.length - at.get(p) > BACK_AFTER && rested(p));
    if (due.length) return due.sort(oldest)[0];
  }
  const fresh = others.filter((p) => at.get(p) < 0);
  return fresh.find(rested) || fresh[0] || others.sort(oldest)[0];
}

export function loadShown(storage = globalThis.localStorage) {
  try {
    const s = JSON.parse(storage.getItem(SHOWN_KEY));
    return Array.isArray(s) ? s.filter((x) => Array.isArray(x) && typeof x[0] === 'string') : [];
  } catch { return []; }
}
export function saveShown(shown, storage = globalThis.localStorage) {
  try { storage.setItem(SHOWN_KEY, JSON.stringify(shown)); } catch { /* full, or private mode: this visit still remembers */ }
}
