// The page behind the board is an evaluation bar, like the one next to a Stockfish score: the
// white side is White's winning chance and the black side Black's, whichever color you play. So
// at +1.8 most of the page is white, also when you are Black. White is on the left. A scale
// under the header says what it is: the score sits on the edge and moves with it.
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

// The score on the edge, in pawns for White. Stockfish's own text (`score`) when there is one;
// otherwise it is worked out from the winning chance, the other way round from winPct in
// js/analyzer.js. '' near 0 and 100, where
// a rounded chance says too little about the score.
export function edgeScore(white, score = null) {
  if (score != null) return score;
  const w = clampWin(white);
  if (w == null || w < 5 || w > 95) return '';
  const v = (Math.log(w / (100 - w)) / 0.368208).toFixed(1);
  return +v > 0 ? `+${v}` : +v === 0 ? '0.0' : v;
}

// The words next to it.
export function edgeWords(white, score = null) {
  const w = clampWin(white);
  if (w == null || score === '…') return 'Calculating…';
  if (score === '1-0' || score === '0-1') return 'Checkmate';
  if (score === '½-½') return 'Draw';
  if (w >= 45 && w <= 55) return 'Even';
  return `${w > 50 ? 'White' : 'Black'} is ${Math.max(w, 100 - w) >= 75 ? 'winning' : 'better'}`;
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
const state = {}; // page name -> { win, who, color, score }
let page = null;

function draw() {
  const root = document.documentElement;
  if (!page) { delete root.dataset.winbar; return; }
  root.dataset.winbar = page;
  const { win = null, who = 'your', color = 'w', score = null } = state[page] || {};
  const white = winFor(color, win);
  root.style.setProperty('--win-share', white ?? 50);
  const edge = document.getElementById('edge');
  if (edge) {
    const shown = edgeScore(white, score);
    edge.className = (white ?? 50) < 50 ? 'black' : 'white'; // the words stand on the bigger side
    edge.parentElement.classList.toggle('full', white != null && (white < 8 || white > 92)); // no room to name the other
    edge.querySelector('span').textContent = edgeWords(white, score);
    edge.querySelector('b').textContent = shown === '…' ? '' : shown;
  }
  const box = document.querySelector(`[data-win="${page}"]`);
  if (!box) return;
  box.hidden = win == null;
  box.querySelector('b').textContent = win == null ? '' : `${win}%`;
  box.querySelector('span').textContent = `${who} chance of winning`;
}

// Which page's bar is behind everything; null for the pages without a board to play on.
export function showWinBar(name) { page = name; draw(); }

// A new chance for one page, for the player of `color`. It is kept while another page is open.
// who: whose chance the words say it is; score: Stockfish's score, when it has just been asked.
export function setWin(name, win, { who = 'your', color = 'w', score = null } = {}) {
  state[name] = { win: clampWin(win), who, color, score };
  if (page === name) draw();
}

// Stockfish is on a new position: the bar stays where it was, but the old score goes.
export function waitWin(name) {
  if (!state[name]) return;
  state[name].score = '…';
  if (page === name) draw();
}
