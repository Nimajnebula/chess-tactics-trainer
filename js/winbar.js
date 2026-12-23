// The page behind the board is an evaluation bar standing upright, like the one next to a board
// on Chess.com or Lichess: your color rises from the bottom, as high as your chance of winning.
// The number sits on the edge and says whose chance it is.
// The first half is pure, so it can be tested in Node; the second half draws it.

// A winning chance as a whole number from 0 to 100, or null when it isn't known.
export function clampWin(v) {
  if (v == null || v === '' || !Number.isFinite(+v)) return null;
  return Math.max(0, Math.min(100, Math.round(+v)));
}

// White's winning chance as seen from one side, or one side's chance as White's.
export const winFor = (color, whiteWin) => {
  const w = clampWin(whiteWin);
  return w == null ? null : color === 'b' ? 100 - w : w;
};

// What the bar shows for the position on the board: the chance the best move gives you. It is
// the same before you play, on the way, and once you have found it. null when the puzzle came
// without a number, and Stockfish has to be asked.
export function puzzleWin(p, { mate = false } = {}) {
  if (mate || p?.mate > 0) return 100;
  return clampWin(p?.bestWin);
}

const SIDE = { w: 'White', b: 'Black' };
// The words on the edge: [number, text, Stockfish's score]. The score only shows when Stockfish
// has just been asked, while you go through a game or a finished puzzle.
export function edgeText(win, color, score = null) {
  const w = clampWin(win);
  if (w == null) return ['', score === '…' ? 'Calculating…' : '', ''];
  if (score === '1-0' || score === '0-1') return [`${w}%`, 'Checkmate', ''];
  if (score === '½-½') return [`${w}%`, 'Draw', ''];
  return [`${w}%`, `chance for ${SIDE[color] || 'White'}`, score || ''];
}

// The big line under the board's eye level: whose move it is, or how it went.
export function sayFor(p, { done = false, cls = '', mate = false, step = 0, moves = 1, tried = '', alt = '' } = {}) {
  const best = alt || p.bestSan || '';
  if (done) {
    if (cls === 'no') return best ? `It was ${best}` : 'Here is the solution';
    if (mate) return best ? `${best.replace(/[#+]+$/, '')} is checkmate` : 'Checkmate';
    if (!best) return 'You found it';
    return p.category === 'missed_win' || p.category === 'basic' ? `${best} wins` : p.category === 'positional' ? `${best}, the quiet one` : `${best} is the move`;
  }
  if (cls === 'no') return tried ? `${tried} isn't it` : 'Not that one';
  if (cls === 'ok') {
    const left = moves - Math.ceil(step / 2);
    return left === 1 ? 'That\'s it. One more' : 'That\'s it. Keep going';
  }
  return `${SIDE[p.userColor] || 'White'} to move`;
}

/* ---------- On the page ---------- */
const state = {}; // page name -> { win, color, score }
let page = null;
// Above this the edge is near the top of the screen, so Today's headline goes under it.
export const HIGH = 66;

function draw() {
  const root = document.documentElement;
  const { win = null, color = 'w', score = null, off = false } = state[page] || {};
  if (!page || off) { delete root.dataset.winbar; if (!page) return; } else root.dataset.winbar = page;
  root.dataset.side = color === 'b' ? 'b' : 'w';
  root.dataset.high = String((win ?? 50) > HIGH);
  root.style.setProperty('--mine', win ?? 50);
  const box = document.querySelector(`[data-win="${page}"]`);
  if (!box) return;
  const [num, text, sf] = edgeText(win, color, score);
  box.hidden = off || (!num && !text);
  box.querySelector('b').textContent = num;
  box.querySelector('span').textContent = text;
  box.querySelector('small').textContent = sf;
}

// Which page's bar is behind everything; null for the pages without a board to play on.
export function showWinBar(name) { page = name; draw(); }

// A new chance for one page, for the player of `color`. It is kept while another page is open.
// score: Stockfish's score, when it has just been asked; off: the player wants to see the chances
// only after solving, so the page stays plain for now.
export function setWin(name, win, { color = 'w', score = null, off = false } = {}) {
  state[name] = { win: clampWin(win), color, score, off };
  if (page === name) draw();
}

// Stockfish is on a new position: everything stays where it was, with … after it until the new number is in.
export function waitWin(name) {
  if (!state[name]) return;
  state[name].score = '…';
  if (page === name) draw();
}
