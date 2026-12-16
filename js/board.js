// A small click-or-drag chessboard drawn with HTML squares.
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const FILES = 'abcdefgh';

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
    el.classList.add('board');
    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointerup', (e) => this.#up(e));
    el.addEventListener('keydown', (e) => {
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
      const piece = p ? `<b class="pc ${p.color}">${GLYPH[p.type]}\uFE0E</b>` : '';
      html += `<div class="${cls.join(' ')}" data-sq="${sq}" role="gridcell" tabindex="-1" aria-label="${label}">${coordR}${coordF}${piece}</div>`;
    }));
    this.el.innerHTML = html;
    this.el.setAttribute('role', 'grid');
    this.el.querySelectorAll('[data-sq]').forEach((d) => { if (this.#ownPiece(d.dataset.sq) || targets.has(d.dataset.sq)) d.tabIndex = 0; });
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
    if (this.locked) return;
    const sq = this.#sqAt(e);
    if (!sq) return;
    e.preventDefault();
    if (this.selected && sq !== this.selected && !this.#ownPiece(sq)) { this.#tryMove(this.selected, sq); return; }
    if (this.#ownPiece(sq)) {
      this.selected = sq === this.selected ? null : sq;
      this.dragFrom = sq;
      this.render();
    }
  }

  #up(e) {
    const from = this.dragFrom;
    this.dragFrom = null;
    if (this.locked || !from) return;
    const to = this.#sqAt(e);
    if (to && to !== from) this.#tryMove(from, to);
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
    const promo = legal.find((m) => m.promotion) ? 'q' : '';
    this.onMove?.(from + to + promo, legal);
  }
}

const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
