// What Train plays while there is nothing from your own games: Lichess puzzles (js/level.js),
// starting with one that is built in, so a first visit has a real puzzle on the board at once.
// Pure functions.
import { isPlayable } from './analyzer.js';
import { isOwn } from './basics.js';
import { isSolved } from './library.js';
import { levelPuzzle, levelQueue, levelTarget } from './level.js';

// One row of data/level-puzzles.json, copied here so it needs no download.
export const OPENER = ['wxpaa', '2r5/pp2kpp1/1qr1pnb1/3p2B1/1b1P4/2N1QP2/PPP1N2P/1K1R3R w - - 3 18', 'a5b6', 'c3d5 e7e8 d5b6', 1012];
export const opener = (progress = {}) => levelPuzzle(OPENER, progress);

// Easy ones until there is a puzzle rating to go by. The first tries move the rating a lot, so
// the ones after that are near the player's strength.
export const START_AT = 1100;
export const starterTarget = (rating) => (rating ? levelTarget(rating) : START_AT);

// Nothing from your own games yet, and nothing else in the collection left to solve.
export function needsStarter(puzzles) {
  const list = puzzles.filter((p) => isPlayable(p));
  return !list.some((p) => isOwn(p) && !p.daily && !p.weekly) && list.every(isSolved);
}

// The puzzles in the order they are played. `list` is empty until the file is here: then it is
// only the opener, and nothing once that has been played.
export function starterQueue(list, { rating = null, progress = {}, seed = 0 } = {}) {
  const first = opener(progress);
  const open = !rating && !first.attempts;
  return [...(open ? [list.find((p) => p.id === first.id) || first] : []), ...levelQueue(open ? list.filter((p) => p.id !== first.id) : list, starterTarget(rating), seed)];
}
