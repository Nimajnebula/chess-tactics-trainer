// The page behind the board is an evaluation bar. The width of the white side (its height, from
// the bottom, on a phone) is your winning chance, and it moves with every move. Your side is
// always the white one, also when you play Black.
// The first half is pure, so it can be tested in Node; the second half draws it.

// A winning chance as a whole number from 0 to 100, or null when it isn't known.
export function clampWin(v) {
  if (v == null || v === '' || !Number.isFinite(+v)) return null;
  return Math.max(0, Math.min(100, Math.round(+v)));
}

// White's winning chance as seen from one side.
export const winFor = (color, whiteWin) => {
  const w = clampWin(whiteWin);
  return w == null ? null : color === 'b' ? 100 - w : w;
};

// What the bar shows before you play: only what the move in the game left you, never what is
// still on the board, because that would give the answer away. In a master game the move played
// is the answer, and the basic puzzles have no game behind them, so those start even and unmarked.
export function startWin(p) {
  if (!p || p.category === 'master' || p.category === 'basic') return null;
  return clampWin(p.playedWin);
}

// What the bar shows once the puzzle's own move is found: at the end of the line, or on the way.
export function foundWin(p, { mate = false } = {}) {
  if (mate || p?.mate > 0) return 100;
  return clampWin(p?.bestWin);
}

// The big line over the puzzle: what to do now, or how it went.
const FIND = {
  missed_win: 'Find the win you missed',
  blunder: 'Find a better move',
  positional: 'Find the quiet move',
  master: 'Find the master\'s move',
  basic: 'Find the best move',
};
export function sayFor(p, { done = false, cls = '', clean = true, mate = false, step = 0, moves = 1 } = {}) {
  if (done) return cls === 'no' ? 'Here is the solution' : mate ? 'Checkmate' : clean ? 'You found it' : 'That\'s the move';
  if (cls === 'no') return 'Not that one';
  if (cls === 'ok') {
    const left = moves - Math.ceil(step / 2);
    return left === 1 ? 'That\'s it. One more' : 'That\'s it. Keep going';
  }
  if (p.community && p.category === 'missed_win') return 'Find the win they missed';
  return FIND[p.category] || 'Find the best move';
}

/* ---------- On the page ---------- */
const state = {}; // page name -> { win, who }
let page = null;

function draw() {
  const root = document.documentElement;
  if (!page) { delete root.dataset.winbar; return; }
  root.dataset.winbar = page;
  const { win = null, who = 'your' } = state[page] || {};
  root.style.setProperty('--win-share', win ?? 50);
  const box = document.querySelector(`[data-win="${page}"]`);
  if (!box) return;
  box.hidden = win == null;
  box.querySelector('b').textContent = win == null ? '' : `${win}%`;
  box.querySelector('span').textContent = `${who} chance of winning`;
}

// Which page's bar is behind everything; null for the pages without a board to play on.
export function showWinBar(name) { page = name; draw(); }

// A new chance for one page. It is kept while another page is open.
export function setWin(name, win, who = 'your') {
  state[name] = { win: clampWin(win), who };
  if (page === name) draw();
}
