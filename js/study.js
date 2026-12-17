// Masters page logic: a famous game split into "find the move" moments, and the
// player's progress through them. No review schedule: just which moments were found.
import { Chess } from './vendor/chess.js';
import { classicPgn } from './masters.js';

// Analysis depth for added games. Anything that isn't a sensible number (such as "auto") means the default.
export const depthOf = (v, fallback = 14) => (v !== '' && v != null && Number.isFinite(+v) && +v >= 6 && +v <= 24 ? +v : fallback);

export const moveTag = (m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}`;
export const sameMove = (a, b) => a.slice(0, 4) === b.slice(0, 4) && (a[4] || 'q') === (b[4] || 'q');

// game: a CLASSICS entry or an added game ({ pgn, keys, ... }).
export function buildStudy(game) {
  const c = new Chess();
  c.loadPgn(game.pgn || classicPgn(game));
  const moves = c.history({ verbose: true });
  const moments = [];
  for (const k of game.keys || []) {
    const ply = moves.findIndex((m) => moveTag(m) === k.at);
    if (ply < 0) continue;
    const line = moves.slice(ply, ply + 2 * (k.moves || 1) - 1);
    moments.push({
      ply,
      at: k.at,
      color: moves[ply].color,
      solution: line.map((m) => m.lan),
      sans: line.map((m) => m.san),
      note: k.note || '',
    });
  }
  moments.sort((a, b) => a.ply - b.ply);
  return { moves, moments, result: c.header().Result || game.result || '*' };
}

// The position just before move `ply` (0 = the start).
export function positionAt(study, ply) {
  const c = new Chess();
  for (const m of study.moves.slice(0, ply)) c.move(m.san);
  return c;
}

// Is `uci` a right answer at `fen`, where the game continued with `expected`?
// The game move is right; so is any other move that mates on the spot.
export function judge(fen, uci, expected) {
  if (sameMove(uci, expected)) return 'right';
  const c = new Chess(fen);
  try { c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); } catch { return 'illegal'; }
  return c.isCheckmate() ? 'mate' : 'wrong';
}

// Move list text up to (not including) `ply`, like "1. e4 e5 2. Nf3".
export function movesText(moves, ply) {
  let out = '';
  moves.slice(0, ply).forEach((m, i) => {
    const n = m.before.split(' ')[5];
    if (m.color === 'w') out += `${n}. ${m.san} `;
    else out += i === 0 ? `${n}... ${m.san} ` : `${m.san} `;
  });
  return out.trim();
}

export function resultText(result, white, black) {
  if (result === '1-0') return `${white} won.`;
  if (result === '0-1') return `${black} won.`;
  if (result === '1/2-1/2') return 'The game was drawn.';
  return '';
}

/* ---------- Progress, kept apart from the puzzle collection ---------- */
const KEY = 'tactics-trainer.masters.v1';
const empty = () => ({ found: {}, added: {} });
let state = null;
const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);
function load() {
  if (state) return state;
  try { state = { ...empty(), ...JSON.parse(ls()?.getItem(KEY)) }; } catch { state = empty(); }
  if (!state.found || !state.added) state = empty();
  return state;
}
function save() { try { ls()?.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Could not save', e); } }

// 'clean' when found without help, 'helped' after a hint, a wrong try or "show me".
export function markFound(gameId, at, clean) {
  const s = load();
  const g = (s.found[gameId] ||= {});
  if (g[at] !== 'clean') g[at] = clean ? 'clean' : 'helped';
  save();
}
export const foundIn = (gameId) => ({ ...(load().found[gameId] || {}) });
export function progressOf(game) {
  const f = foundIn(game.id);
  const keys = (game.keys || []).map((k) => k.at);
  return { total: keys.length, found: keys.filter((a) => f[a]).length, clean: keys.filter((a) => f[a] === 'clean').length };
}
export function resetProgress(gameId) { delete load().found[gameId]; save(); }

// Games added from a top player's account or pasted PGN, with moments found by Stockfish.
export function addStudyGames(list) {
  const s = load();
  for (const g of list) s.added[g.id] = g;
  save();
}
export const addedGames = () => Object.values(load().added).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
export function removeAdded(id) { delete load().added[id]; delete load().found[id]; save(); }
export function _reset() { state = empty(); save(); } // tests

// Puzzles from analyzeMasterGame become moments of one added game.
export function studyGameFrom(game, puzzles) {
  const keys = puzzles.map((p) => ({
    at: `${p.moveNo}${p.userColor === 'w' ? '.' : '...'}${p.playedSan}`,
    moves: Math.ceil(p.solution.length / 2),
    note: p.mate > 0 ? `Mate in ${p.mate}.` : p.altSan && p.altWin != null
      ? `The only strong move: ${p.altSan} instead would have dropped from ${p.playedWin}% to ${p.altWin}% winning chances.` : '',
  }));
  return {
    id: game.id, title: `${game.white || 'White'} vs ${game.black || 'Black'}`, stars: ['Added'],
    white: game.white || 'White', black: game.black || 'Black', event: game.event || game.site || '',
    year: game.year || (game.date ? new Date(game.date).getFullYear() : null), result: (game.pgn.match(/\[Result "([^"]*)"\]/) || [])[1] || '*',
    url: game.url || null, pgn: game.pgn, keys, story: '', addedAt: Date.now(),
  };
}

// Players to filter the gallery by, most games first, "Others" and "Added" last.
export function playerFilters(games) {
  const n = new Map();
  for (const g of games) for (const s of g.stars || ['Others']) n.set(s, (n.get(s) || 0) + 1);
  const tail = ['Others', 'Added'];
  return [...n.entries()].sort((a, b) => tail.indexOf(a[0]) - tail.indexOf(b[0]) || b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));
}
