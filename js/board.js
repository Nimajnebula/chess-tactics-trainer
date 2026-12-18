// A small click-or-drag chessboard drawn with HTML squares. A dragged piece follows the pointer,
// and a pawn reaching the last rank asks which piece to make (queen, knight, rook or bishop).
const FILES = 'abcdefgh';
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
    el.classList.add('board');
    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    el.addEventListener('pointerup', (e) => this.#up(e));
    el.addEventListener('pointercancel', () => this.#endDrag());
    el.addEventListener('keydown', (e) => {
      if (this.promo && e.key === 'Escape') { e.preventDefault(); this.#closePromo(); return; }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.sq) { e.preventDefault(); this.#tap(e.target.dataset.sq); }
    });
  }

  set({ chess, orientation, lastMove, marks, locked } = {}) {
    if (chess) this.chess = chess;
    if (orientation) this.orientation = orientation;
    if (lastMove !== undefined) this.lastMove = lastMove;
    if (marks) this.marks = marks;
    if (locked !== undefined) this.locked = locked;
    this.selected = null;
    this.promo = null;
    this.#endDrag();
    this.render();
  }

  render() {
    if (!this.chess) return;
    const ranks = this.orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
    const files = this.orientation === 'w' ? [...FILES] : [...FILES].reverse();
    const targets = new Set(this.selected ? this.chess.moves({ square: this.selected, verbose: true }).map((m) => m.to) : []);
    const lm = this.lastMove ? [this.lastMove.slice(0, 2), this.lastMove.slice(2, 4)] : [];
    const turn = this.chess.turn();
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
      html += `<div class="${cls.join(' ')}" data-sq="${sq}" role="gridcell" tabindex="-1" aria-label="${label}">${coordR}${coordF}${piece}</div>`;
    }));
    this.el.innerHTML = html;
    this.el.setAttribute('role', 'grid');
    this.el.querySelectorAll('[data-sq]').forEach((d) => { if (this.#ownPiece(d.dataset.sq) || targets.has(d.dataset.sq)) d.tabIndex = 0; });
    if (this.promo) this.#drawPromo();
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
    const p = this.chess?.get(sq);
    return p && p.color === this.chess.turn();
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
    if (to && to !== from) this.#tryMove(from, to);
    else if (dragged && to === from) { this.selected = from; this.render(); }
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

const PROMOS = ['q', 'n', 'r', 'b'];
const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
