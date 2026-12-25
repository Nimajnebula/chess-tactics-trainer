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

// Which position the evaluation bar is about, in words: "After 61. Kd7: White mates in 6 more
// moves." Mates are counted from the position on the board, not from the start of the puzzle.
export function nowText(line, ev) {
  const fen = line.fen();
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  let where = 'Start position';
  if (line.ply) {
    const [, side, , , , no] = line.fens[line.ply - 1].split(' ');
    where = `After ${no}${side === 'b' ? '...' : '.'} ${line.moves[line.ply - 1].san}`;
  }
  if (!ev) return `${where}: checking…`;
  if (ev.over) return `${where}: ${ev.over === 'mate' ? 'checkmate' : 'draw'}.`;
  const mate = ev.lines?.[0]?.mate;
  if (!mate) return `${where}: ${standing(ev.lines?.[0], turn)}.`;
  const n = Math.abs(mate);
  const who = (mate > 0) === (turn === 'w') ? 'White' : 'Black';
  return `${where}: ${who} mates in ${n}${line.ply ? ' more' : ''} move${n === 1 ? '' : 's'}.`;
}

// What a score means, in words: "White is much better". `turn` is the side the score is for.
export function standing(l, turn) {
  const other = turn === 'w' ? 'Black' : 'White', mover = turn === 'w' ? 'White' : 'Black';
  if (l?.mate) return `${l.mate > 0 ? mover : other} mates in ${Math.abs(l.mate)}`;
  const cp = l?.cp || 0, by = Math.abs(cp);
  if (by < 50) return 'about equal';
  return `${cp > 0 ? mover : other} is ${by < 150 ? 'a little better' : by < 350 ? 'much better' : 'winning'}`;
}

// A puzzle's forced mate, position by position: fen -> { mate, pv }, scored for the side to move.
// Empty unless the solution is the whole mate.
export function knownMates(fen, solution = [], mate = 0) {
  const known = new Map();
  if (!(mate > 0) || solution.length !== 2 * mate - 1) return known;
  const l = new Line(fen, solution);
  if (l.length !== solution.length || !new Chess(l.fen()).isCheckmate()) return known;
  solution.forEach((_, k) => {
    const left = mate - Math.ceil(k / 2);
    known.set(l.fens[k], { mate: k % 2 ? -left : left, pv: solution.slice(k) });
  });
  return known;
}

// The board's quick search can miss the fastest mate and call a mate in 4 a mate in 5. Where the
// puzzle already has a faster one, that line goes first.
export function withKnownMate(lines, known) {
  const top = lines[0];
  if (!known || (top?.mate && top.mate > 0 === known.mate > 0 && Math.abs(top.mate) <= Math.abs(known.mate))) return lines;
  return [known, ...lines.filter((l) => l.pv?.[0] !== known.pv[0])].slice(0, Math.max(1, lines.length));
}

// How many engine lines to show (1 to 5), kept between visits.
const LINES_KEY = 'tactics-trainer.engineLines';
export const MAX_LINES = 5;
export const clampLines = (n) => Math.max(1, Math.min(MAX_LINES, Math.round(+n) || 1));
function savedLines() {
  try { return clampLines(localStorage.getItem(LINES_KEY) || 1); } catch { return 1; }
}

// A move with its number, which never end up on two different lines.
const numbered = (m, html) => `<span class="ex-step">${m.num ? `<span class="ex-no">${m.num}</span>` : ''}${html}</span>`;

// One engine line as a row: its first move, what it leads to in words, and how play may go on.
// Every move has the moves that lead up to it, so a tap can play them all.
function lineHtml(fen, l, n = 7) {
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const line = new Line(fen, l.pv.slice(0, n));
  const moves = line.numbered().map((m, i) => ({ ...m, upTo: line.moves.slice(0, i + 1).map((x) => x.lan).join(' ') }));
  if (!moves.length) return '';
  const said = standing(l, turn);
  const btn = (m, cls) => `<button type="button" class="${cls}" data-pv="${esc(m.upTo)}" aria-label="Play ${esc(m.num)} ${esc(m.san)}">${esc(m.san)}</button>`;
  const rest = moves.slice(1).map((m) => numbered(m, btn(m, 'ex-mv'))).join(' ');
  return `<li>${btn(moves[0], 'ex-pv')}<span class="ex-say">${esc(said[0].toUpperCase() + said.slice(1))}${l.mate ? '' : ` <span class="ex-score">(${esc(scoreText({ lines: [l] }, turn))})</span>`}</span>${rest ? `<span class="ex-then">then ${rest}</span>` : ''}</li>`;
}

// The engine's lines as rows to show: score from White's view ("+1.2", "-M3"), the moves
// in SAN (up to `n` plies), and the first move to play when the row is picked.
export function lineRows(fen, lines = [], n = 8) {
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  return lines.filter((l) => l?.pv?.length).map((l) => ({
    score: scoreText({ lines: [l] }, turn),
    sans: lineSan(fen, l.pv, n),
    first: l.pv[0],
  }));
}

// The analysis board itself. `els`: { wrap, bar, tools } elements in the page; `board`: a Board.
export function createExplorer({ board, els, getEngine, depth = 16, isShown = () => true, onWin = () => {}, arrows = () => [] }) {
  let line = null;
  let orient = 'w';
  let won = null; // { fen, sq, seen }: the position a right move ended in keeps its check mark
  let known = new Map(); // the puzzle's own mate, see knownMates
  const evals = new Map(); // `${lines}|${fen}` -> { win, lines, over }
  let shownLines = savedLines();
  const key = (fen) => `${shownLines}|${fen}`;

  const fill = () => els.bar.querySelector('i');
  const score = () => els.bar.querySelector('b');

  function evalOf(fen) {
    if (evals.has(key(fen))) return evals.get(key(fen));
    const c = new Chess(fen);
    if (c.isCheckmate()) evals.set(key(fen), { win: 0, lines: [], over: 'mate' });
    else if (c.isDraw()) evals.set(key(fen), { win: 50, lines: [], over: 'draw' });
    return evals.get(key(fen)) || null;
  }

  async function analyse(fen) {
    const k = key(fen);
    if (evalOf(fen) || evals.has(`?${k}`)) return;
    evals.set(`?${k}`, true);
    try {
      const eng = await getEngine();
      const found = await eng.analyse(fen, { depth, multipv: shownLines });
      const lines = withKnownMate(found.lines, known.get(fen));
      evals.set(k, { win: lines[0] ? winPct(lines[0]) : 50, lines });
    } catch (e) {
      console.warn(e);
    } finally {
      evals.delete(`?${k}`);
    }
    if (line && line.fen() === fen && key(fen) === k) render();
  }

  function render() {
    if (!line) return;
    const fen = line.fen();
    const chess = new Chess(fen);
    const turn = chess.turn();
    board.set({ chess, orientation: orient, lastMove: line.last(), marks: won?.fen === fen ? { [won.sq]: won.seen ? 'good set' : 'good' } : {}, locked: false, arrows: arrows(line) });
    if (won) won.seen = true;
    const ev = evalOf(fen);
    const w = ev ? whiteWin(ev, turn) : 50;
    const bar = els.bar;
    bar.classList.toggle('flip', orient === 'b');
    bar.classList.toggle('wait', !ev);
    bar.classList.toggle('bdown', w < 50);
    fill().style.height = `${w}%`;
    onWin(ev ? w : null, ev ? scoreText(ev, turn) : '…'); // null: still thinking
    score().textContent = ev ? scoreText(ev, turn) : '…';
    bar.setAttribute('aria-label', ev ? `Evaluation ${scoreText(ev, turn)}, White's winning chances ${Math.round(w)}%` : 'Evaluating');
    els.tools.querySelector('.ex-now').textContent = nowText(line, ev);
    const moves = line.numbered().map((m) => numbered(m, `<button type="button" class="ex-mv${m.k === line.ply ? ' on' : ''}" data-ply="${m.k}">${esc(m.san)}</button>`)).join(' ');
    els.tools.querySelector('.ex-line').innerHTML = `<button type="button" class="ex-mv ex-start${line.ply === 0 ? ' on' : ''}" data-ply="0">Start</button> ${moves}`;
    const best = els.tools.querySelector('.ex-best'), more = els.tools.querySelector('.ex-nlines');
    // While Stockfish thinks, the list keeps its room, so nothing under it jumps.
    best.style.minHeight = ev ? '' : `${best.offsetHeight}px`;
    const rows = (ev?.lines || []).filter((l) => l?.pv?.length);
    const side = turn === 'w' ? 'White' : 'Black';
    best.innerHTML = ev?.over === 'mate' ? 'Checkmate.'
      : ev?.over === 'draw' ? 'Draw.'
      : ev ? `<b class="ex-head">${side}'s best move${rows.length > 1 ? `s, strongest first` : ' here'}</b><ol class="ex-lines">${rows.map((l) => lineHtml(fen, l)).join('')}</ol>`
      : `Stockfish is looking for ${side}'s best move${shownLines > 1 ? 's' : ''}…`;
    // One tap for more moves to compare, one to go back to the best.
    const next = shownLines < 3 ? [3, 'Compare other moves'] : shownLines < MAX_LINES ? [MAX_LINES, 'Show more moves'] : null;
    const ways = [next, shownLines > 1 && [1, 'Only the best']].filter(Boolean);
    more.hidden = !!ev?.over || chess.moves().length < 2;
    if (more.dataset.n !== String(shownLines)) {
      const had = more.contains(document.activeElement);
      more.dataset.n = shownLines;
      more.innerHTML = ways.map(([n, words]) => `<button type="button" data-lines="${n}">${words}</button>`).join('');
      if (had) more.querySelector('button').focus();
    }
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
    const n = e.target.closest('[data-lines]');
    if (n) {
      shownLines = clampLines(n.dataset.lines);
      try { localStorage.setItem(LINES_KEY, shownLines); } catch { /* private mode */ }
      return render();
    }
    const pv = e.target.closest('[data-pv]');
    if (pv && line) { for (const uci of pv.dataset.pv.split(' ')) if (!line.play(uci)) break; return render(); }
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
    open(fen, moves = [], { orientation = 'w', solution, mate, solved = false } = {}) {
      known = knownMates(fen, solution, mate);
      line = new Line(fen, moves);
      orient = orientation;
      won = solved && line.last() ? { fen: line.fen(), sq: line.last().slice(2, 4), seen: false } : null;
      els.wrap.classList.add('exploring');
      els.bar.hidden = false;
      els.tools.hidden = false;
      render();
    },
    // Another line from the same start, with the cursor after `ply` moves.
    show(moves, ply) {
      if (!line) return;
      line = new Line(line.start, moves, ply);
      render();
    },
    // The arrows may be known now: draw them without touching the pieces.
    point() { if (line) board.point(arrows(line)); },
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
export function mountExplorer({ boardEl, board, prefix, getEngine, isShown, onWin, arrows }) {
  const wrap = boardEl.closest('.board-wrap');
  wrap.classList.add('ex-wrap');
  wrap.insertAdjacentHTML('afterbegin', `<div class="rv-bar ex-bar" id="${prefix}-bar" role="img" hidden><i></i><b></b></div>`);
  const col = document.createElement('div');
  col.className = 'ex-col';
  wrap.replaceWith(col);
  col.append(wrap);
  col.insertAdjacentHTML('beforeend', `<div class="ex-tools" id="${prefix}-tools" hidden>
  <p class="ex-title"><b>Analysis board</b> <span class="meta">Step through the line, or play any move to try your own.</span></p>
  <p class="ex-now" aria-live="polite"></p>
  <div class="row rv-nav">
    <button type="button" data-nav="first" aria-label="Start of the line"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2.6v14H6zM19 5v14l-9.4-7z"/></svg></button>
    <button type="button" data-nav="prev" aria-label="Previous move"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 4.5v15L6.5 12z"/></svg></button>
    <button type="button" data-nav="next" aria-label="Next move" class="primary"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5v15l11-7.5z"/></svg></button>
    <button type="button" data-nav="last" aria-label="End of the line"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 5H18v14h-2.6zM5 5v14l9.4-7z"/></svg></button>
    <button type="button" data-nav="flip" class="ghost">Flip board</button>
  </div>
  <p class="ex-line"></p>
  <div class="ex-best"></div>
  <div class="ex-nlines"></div>
</div>`);
  return createExplorer({ board, getEngine, isShown, onWin, arrows, els: { wrap, bar: col.querySelector('.ex-bar'), tools: col.querySelector('.ex-tools') } });
}
