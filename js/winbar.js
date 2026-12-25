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

// The big line beside the board: the job (beat: the move you played in your game), or how it went.
export function sayFor(p, { done = false, cls = '', mate = false, step = 0, moves = 1, tried = '', alt = '', beat = '' } = {}) {
  const best = alt || p.bestSan || '';
  if (done) {
    if (cls === 'no') return best ? `It was ${best}` : 'Here is the solution';
    if (p.category === 'brilliant' && best && !alt) return `${best} is brilliant`;
    if (mate) return best ? `${best.replace(/[#+]+$/, '')} is checkmate` : 'Checkmate';
    if (!best) return 'You found it';
    return p.category === 'missed_win' || p.category === 'basic' ? `${best} wins` : p.category === 'positional' ? `${best}, the quiet one` : `${best} it is`;
  }
  if (cls === 'no') return tried ? `${tried} isn't it` : 'Not that one';
  if (cls === 'ok') {
    const left = moves - Math.ceil(step / 2);
    return left === 1 ? 'That\'s it. One more' : 'That\'s it. Keep going';
  }
  return beat ? `Beat ${beat}` : `${SIDE[p.userColor] || 'White'} to move`;
}

// The number on its way from one chance to another, t from 0 to 1.
export const between = (from, to, t) => Math.round(from + (to - from) * (1 - (1 - Math.max(0, Math.min(1, t))) ** 3));

// Where the edge of the bar goes so that it never cuts through words: between two lines, or just
// above or below the text. edge is where the number puts it, lines are [top, bottom] of every line
// of text around it. Returns how far to move it, or 0 when there is no gap close by.
export function clearOf(edge, lines, most = 26) {
  const at = [];
  for (const [t, b] of [...lines].sort((x, y) => x[0] - y[0])) {
    if (at.length && t <= at.at(-1)[1] + 1) at.at(-1)[1] = Math.max(at.at(-1)[1], b); else at.push([t, b]);
  }
  const hit = at.find(([t, b]) => edge > t - 1 && edge < b + 1);
  if (!hit) return 0;
  const by = edge - hit[0] < hit[1] - edge ? hit[0] - 1 - edge : hit[1] + 1 - edge;
  return Math.abs(by) <= most ? Math.round(by) : 0;
}

// The same beside the board, where two columns stand next to each other. The words (first) matter
// most: the edge goes through the other column only when there is no other way.
export function clearOfBoth(edge, words, others, most = 26) {
  const cut = (at, lines) => lines.some(([t, b]) => at > t - 1 && at < b + 1);
  let best = 0, least = Infinity;
  for (let by = -most; by <= most; by++) {
    const cost = (cut(edge + by, words) ? 1000 : 0) + (cut(edge + by, others) ? 100 : 0) + Math.abs(by);
    if (cost < least) { least = cost; best = by; }
  }
  return least < 1000 ? best : 0;
}

// Whole pieces of text stay on one side: a headline or a paragraph is never half on black and half
// on white. blocks are [top, bottom] of every headline, paragraph and group of bars, first beside
// the board, others in the column next to it. Cutting a line is worse than cutting between two
// lines, and with no way round within `most` pixels the edge stays where it cuts the least.
export function clearOfBlocks(edge, { lines = [], blocks = [], others = [] }, most = 110, least = -Infinity) {
  const cuts = (at, list) => list.filter(([t, b]) => at > t - 1 && at < b + 1).length;
  let best = 0, low = Infinity;
  for (let by = -most; by <= most; by++) {
    if (by && edge + by < least) continue;
    const at = edge + by;
    const cost = cuts(at, lines) * 4000 + cuts(at, blocks) * 1000 + cuts(at, others) * 400 + Math.abs(by);
    if (cost < low) { low = cost; best = by; }
  }
  return Math.round(best);
}

/* ---------- On the page ---------- */
const state = {}; // page name -> { win, color, score, hidden }
let page = null;
let run = null; // a swing under way: { name, from, at }
const RUN_MS = 700; // as long as the page takes to move (css/app.css)

const now = () => globalThis.performance?.now?.() ?? Date.now();

function draw() {
  const root = document.documentElement;
  if (!page) { delete root.dataset.winbar; delete root.dataset.rest; return; }
  const { win = null, color = 'w', score = null, hidden = false } = state[page] || {};
  root.dataset.winbar = page;
  root.dataset.side = color === 'b' ? 'b' : 'w';
  // Hidden, the bar rests in the middle and says nothing about the position.
  const shown = hidden ? null : win;
  if (hidden) root.dataset.rest = ''; else delete root.dataset.rest;
  root.style.setProperty('--mine', shown ?? 50);
  if (ruler || globalThis.MutationObserver) nudgeSoon();
  const box = document.querySelector(`[data-win="${page}"]`);
  if (!box) return;
  // With a move still to find there is no number to give.
  const [num, text, sf] = hidden ? ['', '', ''] : edgeText(win, color, score);
  box.hidden = !num && !text;
  const on = run?.name === page && win != null && !hidden ? (now() - run.at) / RUN_MS : 1;
  box.querySelector('b').textContent = on < 1 ? `${between(run.from, win, on)}%` : num;
  box.querySelector('span').textContent = text;
  box.querySelector('small').textContent = sf;
}

// On a phone the words are under the board, right where the edge of the bar comes down, so it
// moves a few pixels to the nearest gap. On a computer it does the same for the words beside the board.
const NARROW = '(max-width: 860px)';
let ruler = null;
let due = 0;
function nudge() {
  const root = document.documentElement;
  const view = document.querySelector('main > .view:not([hidden])');
  const narrow = matchMedia(NARROW).matches;
  const section = narrow ? view : view?.querySelector('.panel:has(.say-col), .today-l, .say-side, .desk') || view;
  if (!page || !section) { root.style.removeProperty('--nudge'); return; }
  if (!ruler) {
    ruler = document.createElement('div');
    ruler.style.cssText = 'position:absolute;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
    document.body.append(ruler);
  }
  const { win = null, hidden = false } = state[page] || {};
  const edge = Math.max(((100 - (hidden ? 50 : win ?? 50)) / 100) * ruler.offsetHeight, 48); // like --edge in css/app.css
  const lines = [], blocks = new Map(), beside = new Map();
  const add = (r, block, to) => {
    const t = r.top + scrollY, h = r.height;
    if (!h || r.width <= 1) return;
    const line = [t + h * 0.1, t + h * 0.9], was = to.get(block);
    if (to === blocks) lines.push(line);
    to.set(block, was ? [Math.min(was[0], line[0]), Math.max(was[1], line[1])] : line);
  };
  const walk = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement;
    if (!n.data.trim() || el.closest('.board, .mini, .sr, .acts > .btn, .rv-side') || !el.checkVisibility()) continue;
    const block = el.closest('.wcs, .win-now, .acts, .path, .nums, .rv-progress, h1, h2, h3, p, li, tr, button, a') || el;
    range.selectNodeContents(n);
    const main = narrow || !section.matches('.panel, .desk') || el.closest('.say-col');
    for (const r of range.getClientRects()) add(r, block, main ? blocks : beside);
  }
  for (const s of section.querySelectorAll('button svg')) if (s.checkVisibility()) add(s.getBoundingClientRect(), s, blocks);
  const top = narrow ? 48 : 96;
  // A bar with a chance on it stays whole too.
  for (const bar of section.querySelectorAll('.wc > div')) if (bar.checkVisibility()) { const r = bar.getBoundingClientRect(); lines.push([r.top - 2, r.bottom + 2]); }
  root.style.setProperty('--nudge', `${clearOfBlocks(edge, { lines, blocks: [...blocks.values()], others: [...beside.values()] }, narrow ? 60 : 110, top)}px`);
}
// Soon after the words change, and at least four times a second while they keep changing (a counter
// that runs would otherwise put it off until it stops).
let asked = 0;
const nudgeSoon = () => {
  if (!page) return;
  clearTimeout(due);
  asked ||= now();
  due = setTimeout(() => { asked = 0; nudge(); }, Math.max(0, Math.min(80, 250 - (now() - asked))));
};
if (globalThis.MutationObserver && globalThis.document?.querySelector('main')) {
  new MutationObserver(nudgeSoon).observe(document.querySelector('main'), { childList: true, characterData: true, subtree: true });
  addEventListener('resize', nudgeSoon);
  document.fonts?.ready.then(nudgeSoon);
}

// Which page's bar is behind everything; null for the pages without a board to play on.
export function showWinBar(name) { page = name; draw(); if (!name) globalThis.document?.documentElement.style.removeProperty?.('--nudge'); }

// A new chance for one page, for the player of `color`. It is kept while another page is open.
// score: Stockfish's score, when it has just been asked; hidden: a puzzle is being solved, so the
// bar rests in the middle and doesn't say who is better.
export function setWin(name, win, { color = 'w', score = null, hidden = false } = {}) {
  state[name] = { win: clampWin(win), color, score, hidden };
  if (hidden && run?.name === name) run = null;
  if (page === name) draw();
}

// A move was played: the bar and its number go from what the position was worth to what the move
// left. A new number while they are on their way only changes where they end up.
export function swingWin(name, from, to, opts = {}) {
  const start = clampWin(from);
  const still = !globalThis.requestAnimationFrame || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (start == null || clampWin(to) == null || page !== name || still) return setWin(name, to, opts);
  const root = document.documentElement;
  root.dataset.jump = '';
  setWin(name, start, opts);
  document.querySelector('.winbar i')?.getBoundingClientRect(); // the page is there before it moves
  delete root.dataset.jump;
  const mine = run = { name, from: start, at: now() };
  setWin(name, to, opts);
  const step = () => {
    if (run !== mine) return;
    if (now() - mine.at >= RUN_MS) run = null; else requestAnimationFrame(step);
    if (page === name) draw();
  };
  requestAnimationFrame(step);
}

// Stockfish is on a new position: everything stays where it was, with … after it until the new number is in.
export function waitWin(name) {
  if (!state[name]) return;
  state[name].score = '…';
  if (page === name) draw();
}
