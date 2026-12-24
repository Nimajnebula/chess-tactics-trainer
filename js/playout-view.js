// Play it out, on the Train board: you against Stockfish from where the puzzle ended. The page
// behind the board is the evaluation bar, as always, and follows every move. Rules: js/playout.js.
import { Chess } from './vendor/chess.js';
import { uciToMove, winPct } from './analyzer.js';
import { playSound } from './sound.js';
import { scoreText } from './review.js';
import { puzzleWin } from './winbar.js';
import { goalOf, goalText, outcomeOf, overText, slipText } from './playout.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SIDE = { w: 'White', b: 'Black' };
const DEPTH = 14;

// board: the Train board. card: the element the words go in. onWin(win, score): your chances.
// onWon(p, moves): the position was won or held, in that many moves. nextLabel(): the main button's
// words, or nextHtml() for a button of the page's own. stopText(over): the way out; '' for none.
export function mountPlayout({ board, card, getEngine, onWin, onWon = () => {}, nextLabel = () => 'Next puzzle',
  nextHtml = () => `<button type="button" id="p-next" class="btn primary" aria-keyshortcuts="N" title="Shortcut: N">${esc(nextLabel())}</button>`,
  stopText = (over) => (over ? 'Back to the puzzle' : 'Stop') }) {
  let s = null; // { p, goal, me, start (moves that led here), chess, moves, wins, thinking, over, note, fail }
  let run = 0; // a newer game, take-back or stop makes an older search's answer void

  const mine = () => s.chess.turn() === s.me;
  const last = () => s.chess.history({ verbose: true }).at(-1)?.lan ?? s.p.lastMove;
  const draw = () => board.set({ chess: s.chess, orientation: s.me, lastMove: last(), marks: {}, locked: !!s.over || !mine() || s.thinking });

  function begin(p, moves) {
    const chess = new Chess(p.fen);
    for (const m of moves) chess.move(uciToMove(m));
    const mineFirst = chess.turn() === p.userColor;
    run++;
    s = { p, goal: mineFirst ? goalOf(p.bestWin ?? 50) : null, me: p.userColor, start: moves, chess, moves: 0, wins: [], thinking: false, over: null, note: '', fail: false };
    delete board.el.parentElement.dataset.won;
    draw();
    render();
    if (!mine()) reply();
  }

  function render() {
    if (!s) return;
    const [head, line] = s.over ? overText(s.over, s.goal, s.moves) : s.goal ? [s.goal === 'win' ? 'Now win it' : 'Now hold it', goalText(s.goal)] : ['Play it out', 'You against Stockfish, from here on.'];
    const turn = s.over ? '' : s.fail ? 'Stockfish could not move. Try again.' : s.thinking ? 'Stockfish is thinking…' : `${SIDE[s.me]} to move${s.moves ? `, move ${s.moves + 1}` : ''}`;
    const again = '<button type="button" id="po-again" class="txt">Start over</button>';
    const undo = `<button type="button" id="po-undo" class="txt"${s.thinking || !s.moves ? ' disabled' : ''}>Take back</button>`;
    const acts = s.over?.state === 'won'
      ? `${nextHtml()}<button type="button" id="po-again" class="txt">Play it again</button>`
      : s.over ? `<button type="button" id="po-undo" class="btn primary">Take back</button>${again}`
      : s.fail ? '<button type="button" id="po-retry" class="btn primary">Try again</button>' : undo + again;
    const stop = stopText(!!s.over);
    card.innerHTML = `<div class="card playing${s.over ? ` over ${s.over.state === 'won' ? 'ok' : 'no'}` : ''}" data-id="${esc(s.p.id)}">
      <h2 class="say">${head}</h2>
      <p class="status">${esc(line)}</p>
      <p class="po-turn" aria-live="polite">${esc([turn, s.note].filter(Boolean).join('. '))}</p>
      <div class="acts">${acts}${stop ? `<button type="button" id="po-stop" class="txt">${esc(stop)}</button>` : ''}</div>
    </div>`;
  }

  // The game may be over. After Stockfish's move, and after yours when it ends the game.
  function check() {
    const o = outcomeOf({ goal: s.goal, chess: s.chess, me: s.me, moves: s.moves, win: s.wins.at(-1) ?? null });
    if (o.state === 'playing') return false;
    s.over = o;
    s.note = '';
    const win = o.reason === 'checkmate' || o.reason === 'resigned' ? 100 : o.reason === 'checkmated' ? 0 : o.reason === 'held' ? s.wins.at(-1) : 50;
    onWin(win, null);
    draw();
    if (o.state === 'won') { playSound('solved'); board.el.parentElement.dataset.won = ''; onWon(s.p, s.moves); }
    render();
    return true;
  }

  async function reply() {
    const token = ++run;
    Object.assign(s, { thinking: true, fail: false });
    draw();
    render();
    let top;
    try {
      const engine = await getEngine();
      top = (await engine.analyse(s.chess.fen(), { depth: DEPTH })).lines[0];
      if (!top?.pv[0]) throw new Error('no move');
    } catch (e) {
      if (!s || run !== token) return;
      console.warn(e);
      Object.assign(s, { thinking: false, fail: true });
      return render();
    }
    if (!s || run !== token) return;
    const yours = s.chess.history().at(-1);
    s.chess.move(uciToMove(top.pv[0]));
    s.thinking = false;
    const win = 100 - winPct(top);
    s.goal ??= goalOf(win);
    s.note = s.moves ? slipText({ goal: s.goal, before: s.wins.at(-1), now: win, san: yours }) : '';
    s.wins.push(win);
    draw();
    // The score is Stockfish's own search, so it is seen from its side.
    onWin(win, scoreText({ lines: [top] }, s.me === 'w' ? 'b' : 'w'));
    if (!check()) render();
  }

  function takeBack() {
    if (!s || s.thinking || !s.moves) return;
    run++;
    // Your last move, and Stockfish's answer to it.
    if (mine()) { s.chess.undo(); s.wins.pop(); }
    s.chess.undo();
    s.moves--;
    Object.assign(s, { over: null, note: '', fail: false });
    delete board.el.parentElement.dataset.won;
    draw();
    onWin(s.wins.at(-1) ?? puzzleWin(s.p), null);
    render();
  }

  card.addEventListener('click', (e) => {
    const id = s && e.target.closest('button')?.id;
    if (id === 'po-undo') takeBack();
    else if (id === 'po-again') { begin(s.p, s.start); onWin(puzzleWin(s.p), null); }
    else if (id === 'po-retry') reply();
  });

  return {
    get active() { return !!s; },
    begin,
    render,
    stop() { run++; s = null; },
    move(uci) {
      if (!s || s.over || s.thinking || !mine()) return;
      try { s.chess.move(uciToMove(uci)); } catch { return; }
      s.moves++;
      s.note = '';
      if (!check()) reply();
    },
  };
}
