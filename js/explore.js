// After a puzzle: an analysis board on the same position. An evaluation bar, buttons (and
// arrow keys) to step back and forward through the line, and any move you play starts
// your own line from there, checked by Stockfish.
import { Chess } from './vendor/chess.js';
import { uciToMove, winPct } from './analyzer.js';
import { scoreText, whiteWin, lineSan } from './review.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A line of moves from a start position, with a cursor. Playing a move that differs from
// the next one in the line replaces the rest of the line with it.
export class Line {
  constructor(fen, moves = [], ply = moves.length) {
    this.start = fen;
    this.moves = [];
    this.fens = [fen];
    const c = new Chess(fen);
    for (const u of moves) {
      let mv;
      try { mv = c.move(uciToMove(u)); } catch { break; }
      this.moves.push({ lan: mv.lan, san: mv.san });
      this.fens.push(c.fen());
    }
    this.ply = Math.max(0, Math.min(this.moves.length, ply));
  }

  get length() { return this.moves.length; }
  fen() { return this.fens[this.ply]; }
  last() { return this.ply ? this.moves[this.ply - 1].lan : null; }

  go(where) {
    const n = this.moves.length;
    if (where === 'first') this.ply = 0;
    else if (where === 'last') this.ply = n;
    else if (where === 'prev') this.ply = Math.max(0, this.ply - 1);
    else if (where === 'next') this.ply = Math.min(n, this.ply + 1);
    else if (Number.isInteger(where)) this.ply = Math.max(0, Math.min(n, where));
    return this.ply;
  }

  // Play a move from the current position. Returns the move, or null when it is illegal.
  play(uci) {
    if (this.moves[this.ply]?.lan === uci) { this.ply++; return this.moves[this.ply - 1]; }
    const c = new Chess(this.fen());
    let mv;
    try { mv = c.move(uciToMove(uci)); } catch { return null; }
    if (!mv) return null;
    this.moves.splice(this.ply);
    this.fens.splice(this.ply + 1);
    this.moves.push({ lan: mv.lan, san: mv.san });
    this.fens.push(c.fen());
    this.ply++;
    return this.moves[this.ply - 1];
  }

  // "12. Nf3 Nc6 13. Bb5" style text, as [{ k, label }] with move numbers.
  numbered() {
    const [, side, , , , no] = this.start.split(' ');
    let n = +no || 1;
    let white = side !== 'b';
    return this.moves.map((m, i) => {
      const num = white ? `${n}.` : i === 0 ? `${n}...` : '';
      const item = { k: i + 1, num, san: m.san };
      if (!white) n++;
      white = !white;
      return item;
    });
  }
}

// The analysis board itself. `els`: { wrap, bar, tools } elements in the page; `board`: a Board.
export function createExplorer({ board, els, getEngine, depth = 16, isShown = () => true }) {
  let line = null;
  let orient = 'w';
  const evals = new Map(); // fen -> { win, lines, over }

  const fill = () => els.bar.querySelector('i');
  const score = () => els.bar.querySelector('b');

  function evalOf(fen) {
    if (evals.has(fen)) return evals.get(fen);
    const c = new Chess(fen);
    if (c.isCheckmate()) evals.set(fen, { win: 0, lines: [], over: 'mate' });
    else if (c.isDraw()) evals.set(fen, { win: 50, lines: [], over: 'draw' });
    return evals.get(fen) || null;
  }

  async function analyse(fen) {
    if (evalOf(fen) || evals.has(`?${fen}`)) return;
    evals.set(`?${fen}`, true);
    try {
      const eng = await getEngine();
      const { lines } = await eng.analyse(fen, { depth, multipv: 1 });
      evals.set(fen, { win: lines[0] ? winPct(lines[0]) : 50, lines });
    } catch (e) {
      console.warn(e);
    } finally {
      evals.delete(`?${fen}`);
    }
    if (line && line.fen() === fen) render();
  }

  function render() {
    if (!line) return;
    const fen = line.fen();
    const chess = new Chess(fen);
    const turn = chess.turn();
    board.set({ chess, orientation: orient, lastMove: line.last(), marks: {}, locked: false });
    const ev = evalOf(fen);
    const w = ev ? whiteWin(ev, turn) : 50;
    const bar = els.bar;
    bar.classList.toggle('flip', orient === 'b');
    bar.classList.toggle('wait', !ev);
    bar.classList.toggle('bdown', w < 50);
    fill().style.height = `${w}%`;
    score().textContent = ev ? scoreText(ev, turn) : '…';
    bar.setAttribute('aria-label', ev ? `Evaluation ${scoreText(ev, turn)}, White's winning chances ${Math.round(w)}%` : 'Evaluating');
    const moves = line.numbered().map((m) => `${m.num ? `<span class="ex-no">${m.num}</span>` : ''}<button type="button" class="ex-mv${m.k === line.ply ? ' on' : ''}" data-ply="${m.k}">${esc(m.san)}</button>`).join(' ');
    const best = ev?.lines?.[0]?.pv?.length ? lineSan(fen, ev.lines[0].pv, 5).join(' ') : '';
    els.tools.querySelector('.ex-line').innerHTML = `<button type="button" class="ex-mv ex-start${line.ply === 0 ? ' on' : ''}" data-ply="0">Start</button> ${moves}`;
    els.tools.querySelector('.ex-best').innerHTML = ev?.over === 'mate' ? 'Checkmate.'
      : ev?.over === 'draw' ? 'Draw.'
      : ev ? `Best line: <b>${esc(best) || '…'}</b> <span class="meta">(${esc(scoreText(ev, turn))})</span>`
      : 'Stockfish is checking this position…';
    els.tools.querySelectorAll('[data-nav]').forEach((b) => {
      const k = b.dataset.nav;
      if (k === 'first' || k === 'prev') b.disabled = line.ply === 0;
      if (k === 'next' || k === 'last') b.disabled = line.ply >= line.length;
    });
    if (!ev) analyse(fen);
  }

  function go(where) {
    if (!line) return;
    if (where === 'flip') orient = orient === 'w' ? 'b' : 'w';
    else line.go(where);
    render();
  }

  els.tools.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) return go(nav.dataset.nav);
    const mv = e.target.closest('[data-ply]');
    if (mv) go(+mv.dataset.ply);
  });
  addEventListener('keydown', (e) => {
    if (!line || !isShown() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key];
    if (k) { e.preventDefault(); go(k); }
  });

  return {
    get active() { return !!line; },
    get line() { return line; },
    // Open on `fen` with the moves played from it; the cursor starts at the end.
    open(fen, moves = [], { orientation = 'w' } = {}) {
      line = new Line(fen, moves);
      orient = orientation;
      els.wrap.classList.add('exploring');
      els.bar.hidden = false;
      els.tools.hidden = false;
      render();
    },
    close() {
      if (!line) return;
      line = null;
      els.wrap.classList.remove('exploring');
      els.bar.hidden = true;
      els.tools.hidden = true;
    },
    // A move on the board while exploring.
    move(uci) {
      if (!line || !line.play(uci)) return false;
      render();
      return true;
    },
    go,
  };
}

// Put an explorer around a board already in the page: the bar goes to the left of the
// board, the tools below it.
export function mountExplorer({ boardEl, board, prefix, getEngine, isShown }) {
  const wrap = boardEl.closest('.board-wrap');
  wrap.classList.add('ex-wrap');
  wrap.insertAdjacentHTML('afterbegin', `<div class="rv-bar ex-bar" id="${prefix}-bar" role="img" hidden><i></i><b></b></div>`);
  const col = document.createElement('div');
  col.className = 'ex-col';
  wrap.replaceWith(col);
  col.append(wrap);
  col.insertAdjacentHTML('beforeend', `<div class="ex-tools" id="${prefix}-tools" hidden>
  <p class="ex-title"><b>Analysis board</b> <span class="meta">Step through the line, or play any move to try your own.</span></p>
  <div class="row rv-nav">
    <button type="button" data-nav="first" aria-label="Start of the line">⏮</button>
    <button type="button" data-nav="prev" aria-label="Previous move">◀</button>
    <button type="button" data-nav="next" aria-label="Next move" class="primary">▶</button>
    <button type="button" data-nav="last" aria-label="End of the line">⏭</button>
    <button type="button" data-nav="flip" class="ghost">Flip board</button>
  </div>
  <p class="ex-line"></p>
  <p class="ex-best"></p>
</div>`);
  return createExplorer({ board, getEngine, isShown, els: { wrap, bar: col.querySelector('.ex-bar'), tools: col.querySelector('.ex-tools') } });
}
