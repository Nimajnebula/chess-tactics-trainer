// A small click-or-drag chessboard drawn with HTML squares. A dragged piece follows the pointer,
// and a pawn reaching the last rank asks which piece to make (queen, knight, rook or bishop).
// Pieces that move slide to their new square, with a soft sound (js/glide.js, js/sound.js), and
// arrows can point out what a move does.
import { piecesOf, moveBetween } from './glide.js';
import { playSound } from './sound.js';

const FILES = 'abcdefgh';
const GLIDE_MS = 210;
const DRAG_PX = 4; // pointer travel before a press counts as a drag rather than a click

export class Board {
  constructor(el, { onMove } = {}) {
    this.el = el;
    this.onMove = onMove;
    this.chess = null;
    this.orientation = 'w';
    this.lastMove = null;
    this.marks = {}; // square -> class name (hint, good, bad)
    this.selected = null;
    this.locked = false;
    this.dragFrom = null;
    this.drag = null; // { x, y, ghost } while a piece is held
    this.promo = null; // { from, to, legal } while the promotion choice is open
    this.arrows = []; // [[from, to], ...] drawn over the position
    this.shown = null; // the pieces as last drawn, to see what moved
    this.glide = null; // { glides, taken, at } while pieces are on their way
    this.at = null; // the square the keyboard is on
    this.dropped = null; // the move made by dragging: that piece is already there
    el.classList.add('board');
    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    el.addEventListener('pointerup', (e) => this.#up(e));
    el.addEventListener('pointercancel', () => this.#endDrag());
    el.addEventListener('keydown', (e) => {
      if (this.promo && e.key === 'Escape') { e.preventDefault(); this.#closePromo(); return; }
      const sq = e.target.dataset.sq;
      if (sq && !this.locked && STEPS[e.key]) { e.preventDefault(); e.stopPropagation(); this.#step(sq, STEPS[e.key]); return; }
      if ((e.key === 'Enter' || e.key === ' ') && sq) { e.preventDefault(); this.#tap(e.target.dataset.sq); }
    });
  }

  set({ chess, orientation, lastMove, marks, locked, arrows } = {}) {
    const turned = orientation && orientation !== this.orientation;
    if (chess) this.chess = chess;
    if (orientation) this.orientation = orientation;
    if (lastMove !== undefined) this.lastMove = lastMove;
    if (marks) this.marks = marks;
    if (locked !== undefined) this.locked = locked;
    this.selected = null;
    this.promo = null;
    this.#endDrag();
    const moved = this.#moved(turned);
    if (arrows) this.arrows = arrows; else if (moved) this.arrows = [];
    this.render();
  }

  // Has the position changed since it was last drawn? One move slides; anything else is just there.
  #moved(turned) {
    if (!this.chess) return false;
    const now = piecesOf(this.chess);
    const was = this.shown;
    this.shown = now;
    const dropped = this.dropped;
    this.dropped = null;
    if (was && was.size === now.size && [...now].every(([sq, p]) => was.get(sq) === p)) { if (turned) this.glide = null; return false; }
    this.glide = null;
    const move = was && !turned && this.el.checkVisibility?.() !== false ? moveBetween(was, now) : null;
    if (!move) return true;
    // A move forward makes a sound; one taken back is quiet.
    if (move.color !== this.chess.turn()) playSound(move.taken.length ? 'capture' : 'move');
    const glides = move.glides.filter((g) => g.from + g.to !== dropped);
    if (!glides.length || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
    this.glide = { glides, taken: move.taken, at: performance.now() };
    return true;
  }

  // Slides the pieces still on their way. The board may be drawn again meanwhile: they go on from where they were.
  #slide() {
    const g = this.glide;
    if (!g) return;
    const gone = performance.now() - g.at;
    if (gone >= GLIDE_MS) { this.glide = null; return; }
    const dir = this.orientation === 'w' ? 1 : -1;
    const run = (el, frames, easing) => { const a = el.animate(frames, { duration: GLIDE_MS, easing }); a.currentTime = gone; return a; };
    for (const { from, to } of g.glides) {
      const sq = this.el.querySelector(`[data-sq="${to}"]`), pc = sq?.querySelector('.pc');
      if (!pc?.animate) continue;
      // A square is 100% wide and the piece in it 92%, so a step is a little more than the piece.
      const x = (from.charCodeAt(0) - to.charCodeAt(0)) * dir * 100 / 0.92, y = (to[1] - from[1]) * dir * 100 / 0.92;
      sq.classList.add('gliding');
      run(pc, [{ transform: `translate(${x}%, ${y}%)` }, { transform: 'none' }], 'cubic-bezier(.25, .7, .3, 1)').onfinish = () => sq.classList.remove('gliding');
    }
    for (const { square, piece } of g.taken) {
      const sq = this.el.querySelector(`[data-sq="${square}"]`);
      if (!sq?.animate) continue;
      const pc = document.createElement('b');
      pc.className = `pc ${piece[0]}${piece[1].toUpperCase()} taken`;
      sq.prepend(pc);
      run(pc, [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], 'linear').onfinish = () => pc.remove();
    }
  }

  // New arrows on the same position, without letting go of a piece being held.
  point(arrows) {
    this.arrows = arrows;
    this.el.querySelector('.bd-arrows')?.remove();
    this.el.insertAdjacentHTML('beforeend', this.#arrowsHtml());
  }

  // Arrows over the pieces, from the middle of one square to the middle of another.
  #arrowsHtml() {
    if (!this.arrows.length) return '';
    const at = (sq) => { const f = FILES.indexOf(sq[0]), r = +sq[1]; return this.orientation === 'w' ? [f + 0.5, 8.5 - r] : [7.5 - f, r - 0.5]; };
    return `<svg class="bd-arrows" viewBox="0 0 8 8" aria-hidden="true">${this.arrows.map(([from, to]) => {
      const [x1, y1] = at(from), [x2, y2] = at(to), len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len, bx = x2 - ux * 0.42, by = y2 - uy * 0.42;
      const n = (v) => v.toFixed(2);
      return `<g data-arrow="${from}${to}"><path d="M${n(x1 + ux * 0.3)} ${n(y1 + uy * 0.3)}L${n(bx)} ${n(by)}"/><path class="tip" d="M${n(bx - uy * 0.23)} ${n(by + ux * 0.23)}L${n(x2 - ux * 0.08)} ${n(y2 - uy * 0.08)}L${n(bx + uy * 0.23)} ${n(by - ux * 0.23)}z"/></g>`;
    }).join('')}</svg>`;
  }

  render() {
    if (!this.chess) return;
    const ranks = this.orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
    const files = this.orientation === 'w' ? [...FILES] : [...FILES].reverse();
    const targets = new Set(this.selected ? this.chess.moves({ square: this.selected, verbose: true }).map((m) => m.to) : []);
    const lm = this.lastMove ? [this.lastMove.slice(0, 2), this.lastMove.slice(2, 4)] : [];
    const turn = this.chess.turn();
    const held = this.el.contains(document.activeElement) ? document.activeElement.dataset?.sq : null; // drawn again under the keyboard: it stays on its square
    let html = '';
    ranks.forEach((r, ri) => files.forEach((f, fi) => {
      const sq = f + r;
      const p = this.chess.get(sq);
      const dark = (FILES.indexOf(f) + r) % 2 === 1 ? ' dark' : '';
      const cls = ['sq' + dark];
      if (lm.includes(sq)) cls.push('last');
      if (sq === this.selected) cls.push('sel');
      if (targets.has(sq)) cls.push(p ? 'cap' : 'dot');
      if (this.marks[sq]) cls.push(this.marks[sq]);
      if (p && p.type === 'k' && p.color === turn && this.chess.inCheck()) cls.push('check');
      const label = p ? `${p.color === 'w' ? 'White' : 'Black'} ${NAMES[p.type]} on ${sq}` : sq;
      const coordR = fi === 0 ? `<i class="cr">${r}</i>` : '';
      const coordF = ri === 7 ? `<i class="cf">${f}</i>` : '';
      const piece = p ? `<b class="pc ${p.color}${p.type.toUpperCase()}"></b>` : '';
      html += `<div class="${cls.join(' ')}" data-sq="${sq}" role="button" tabindex="-1" aria-label="${label}${targets.has(sq) ? ', can move here' : ''}"${sq === this.selected ? ' aria-pressed="true"' : ''}>${coordR}${coordF}${piece}</div>`;
    }));
    this.el.innerHTML = html + this.#arrowsHtml();
    this.#slide();
    this.el.setAttribute('role', 'group');
    if (!this.el.hasAttribute('aria-label')) this.el.setAttribute('aria-label', 'Chessboard');
    // One stop for Tab, and the arrow keys go from square to square. With a piece picked, Tab goes through its moves.
    const cells = [...this.el.querySelectorAll('[data-sq]')];
    const stop = held || this.selected || (this.#ownPiece(this.at) && this.at) || cells.map((d) => d.dataset.sq).reverse().find((sq) => this.#ownPiece(sq));
    for (const d of cells) if (d.dataset.sq === stop || targets.has(d.dataset.sq)) d.tabIndex = 0;
    if (held && !this.promo) this.el.querySelector(`[data-sq="${held}"]`)?.focus({ preventScroll: true });
    if (this.promo) this.#drawPromo();
  }

  // The keyboard goes one square over, as the board is turned.
  #step(sq, [df, dr]) {
    const way = this.orientation === 'w' ? 1 : -1;
    const f = FILES.indexOf(sq[0]) + df * way, r = +sq[1] + dr * way;
    if (f < 0 || f > 7 || r < 1 || r > 8) return;
    this.at = FILES[f] + r;
    const to = this.el.querySelector(`[data-sq="${this.at}"]`);
    if (!this.selected) this.el.querySelector(`[data-sq="${sq}"]`).tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
  }

  // The promotion choice: four pieces in a column over the square the pawn goes to, queen first.
  #drawPromo() {
    const { to } = this.promo;
    const color = this.chess.turn();
    const fileIdx = this.orientation === 'w' ? FILES.indexOf(to[0]) : 7 - FILES.indexOf(to[0]);
    const top = (to[1] === '8') === (this.orientation === 'w');
    const box = document.createElement('div');
    box.className = 'promo';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Promote the pawn to');
    box.innerHTML = `<div class="promo-col" style="left:${fileIdx * 12.5}%;${top ? 'top:0' : 'bottom:0'}">${
      (top ? PROMOS : [...PROMOS].reverse()).map((t) => `<span class="promo-pc" role="button" tabindex="0" data-promo="${t}" aria-label="${NAMES[t]}"><b class="pc ${color}${t.toUpperCase()}"></b></span>`).join('')}</div>`;
    box.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const t = e.target.closest('[data-promo]')?.dataset.promo;
      if (t) this.#choosePromo(t); else this.#closePromo();
    });
    box.addEventListener('keydown', (e) => {
      const t = e.target.closest?.('[data-promo]')?.dataset.promo;
      if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); this.#choosePromo(t); }
    });
    this.el.append(box);
    box.querySelector(`[data-promo="q"]`)?.focus({ preventScroll: true });
  }

  #choosePromo(t) {
    const { from, to, legal } = this.promo;
    this.promo = null;
    this.render();
    this.onMove?.(from + to + t, legal.filter((m) => m.promotion === t));
  }

  #closePromo() {
    this.promo = null;
    this.render();
  }

  #sqAt(e) {
    const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sq]');
    return t && this.el.contains(t) ? t.dataset.sq : null;
  }

  #ownPiece(sq) {
    const p = sq && this.chess?.get(sq);
    return !!p && p.color === this.chess.turn();
  }

  #down(e) {
    if (this.locked || this.promo || (e.button !== undefined && e.button !== 0)) return;
    const sq = this.#sqAt(e);
    if (!sq) return;
    e.preventDefault();
    if (this.selected && sq !== this.selected && !this.#ownPiece(sq)) { this.#tryMove(this.selected, sq); return; }
    if (this.#ownPiece(sq)) {
      this.selected = sq === this.selected ? null : sq;
      this.dragFrom = sq;
      this.drag = { x: e.clientX, y: e.clientY, ghost: null };
      try { this.el.setPointerCapture?.(e.pointerId); } catch { /* not a real pointer */ }
      this.render();
    }
  }

  // Held and moved far enough: the piece lifts off its square and follows the pointer.
  #move(e) {
    const d = this.drag;
    if (!d || !this.dragFrom) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_PX) return;
      const from = this.el.querySelector(`[data-sq="${this.dragFrom}"]`);
      const pc = from?.querySelector('.pc');
      if (!pc) return;
      const size = from.getBoundingClientRect().width;
      d.ghost = document.createElement('div');
      d.ghost.className = 'drag-ghost';
      d.ghost.style.width = d.ghost.style.height = `${size}px`;
      d.ghost.innerHTML = `<b class="${pc.className}"></b>`;
      document.body.append(d.ghost);
      from.classList.add('lifted');
      this.selected = this.dragFrom;
    }
    d.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    const over = this.#sqAt(e);
    this.el.querySelectorAll('.sq.over').forEach((x) => x.classList.remove('over'));
    if (over && over !== this.dragFrom) this.el.querySelector(`[data-sq="${over}"]`)?.classList.add('over');
  }

  #endDrag() {
    const g = this.drag?.ghost;
    this.drag = null;
    if (g) {
      g.remove();
      this.el.querySelectorAll('.lifted, .over').forEach((x) => x.classList.remove('lifted', 'over'));
    }
    return !!g;
  }

  #up(e) {
    const from = this.dragFrom;
    this.dragFrom = null;
    const dragged = this.#endDrag();
    if (this.locked || !from) return;
    const to = this.#sqAt(e);
    if (to && to !== from) {
      this.dropped = dragged ? from + to : null;
      this.#tryMove(from, to);
      this.dropped = null;
    } else if (dragged && to === from) { this.selected = from; this.render(); }
    else if (dragged) { this.selected = null; this.render(); }
  }

  #tap(sq) {
    if (this.locked) return;
    if (this.selected && sq !== this.selected && !this.#ownPiece(sq)) return this.#tryMove(this.selected, sq);
    if (this.#ownPiece(sq)) { this.selected = sq; this.render(); this.el.querySelector(`[data-sq="${sq}"]`)?.focus(); }
  }

  #tryMove(from, to) {
    const legal = this.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    this.selected = null;
    if (!legal.length) { this.render(); return; }
    if (legal.some((m) => m.promotion)) { this.promo = { from, to, legal }; this.render(); return; }
    this.onMove?.(from + to, legal);
  }
}

const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const PROMOS = ['q', 'n', 'r', 'b'];
const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
