// The first thing a new visitor sees: a real position to play, before anything is asked of them.
// White can mate in two. The bar behind the page works as it does on Train: it rests in the middle,
// drops for a moment on a weaker move, and fills up on the mate.
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { uciToMove, winPct } from './analyzer.js';
import { setWin, swingWin, showWinBar } from './winbar.js';
import { playSound, muteHtml, drawMute } from './sound.js';
import { countSolve } from './community.js';

export const FIRST = { fen: 'r2qkbnr/ppp2ppp/2np4/4N3/2B1P3/2N4P/PPPP1PP1/R1BbK2R w KQkq - 0 7', last: 'h5d1', solution: ['c4f7', 'e8e7', 'c3d5'] };
const TRY_MS = 2200;
const REPLY_MS = 550;

// What a move does here: 'next' (right, one more to go), 'done' (mate) or 'wrong'. Pure.
export function firstStep(fen, step, uci) {
  const c = new Chess(fen);
  let mv;
  try { mv = c.move(uciToMove(uci)); } catch { return { verdict: 'illegal' }; }
  if (c.isCheckmate()) return { verdict: 'done', san: mv.san };
  return { verdict: mv.lan === FIRST.solution[step] ? 'next' : 'wrong', san: mv.san };
}

const WORDS = {
  start: ['Turn your own mistakes into puzzles', 'Winning Side finds the moves you missed in your Chess.com and Lichess games. This is what one feels like: you are White, and there is a mate in two.'],
  next: ['That\'s it. One more', 'The king had only one square to go to. Now finish it.'],
  done: ['Checkmate', 'You gave up the queen and mated with three small pieces. Somewhere in your own games there is a move like that, and Winning Side finds it.'],
  shown: ['That was the mate', 'It is easy to miss in a real game. Somewhere in your own games there is a move like that, and Winning Side finds it.'],
};

// Draws the puzzle in `box`. Returns { stop } for when the page moves on.
export function mountFirst(box, { account = true } = {}) {
  let chess = new Chess(FIRST.fen), step = 0, over = false, helped = false, timer = 0, trying = 0;
  box.innerHTML = `<div class="today first">
    <div class="today-l">
      <h1 id="fp-title"></h1>
      <div class="today-on"><p class="win-now" data-win="first" hidden><b></b> <span></span> <small></small></p><p class="lede" id="fp-sub" aria-live="polite"></p><div class="acts" id="fp-acts"></div></div>
    </div>
    <div class="fp-board"><div class="walnut"><div id="fp-board" aria-label="A position to play"></div></div></div>
  </div>`;
  const $ = (id) => box.querySelector(`#${id}`);
  const board = new Board($('fp-board'), { onMove });
  const say = (key, sub) => { $('fp-title').textContent = WORDS[key][0]; $('fp-sub').textContent = sub || WORDS[key][1]; };
  const rest = () => setWin('first', null, { color: 'w', hidden: true });

  function acts() {
    $('fp-acts').innerHTML = over
      ? `<a class="btn primary" href="#account/link">Add my games</a><button type="button" class="txt" data-fp="again">Play it again</button>${account ? '<a class="txt" href="#account/sign-in">Sign in</a>' : ''}`
      : `<button type="button" class="txt" data-fp="hint">Hint</button><button type="button" class="txt" data-fp="show">Show me</button><a class="txt" href="#account/link">Add my games</a>${account ? '<a class="txt" href="#account/sign-in">Sign in</a>' : ''}${muteHtml}`;
    drawMute(box);
  }
  function start() {
    clearTimeout(timer); trying++;
    chess = new Chess(FIRST.fen); step = 0; over = false; helped = false;
    delete $('fp-board').parentElement.dataset.won;
    board.set({ chess, orientation: 'w', lastMove: FIRST.last, marks: {}, locked: false });
    say('start');
    rest();
    acts();
  }
  function play(uci, marks = {}) {
    const mv = chess.move(uciToMove(uci));
    board.set({ chess, lastMove: mv.lan, marks });
    return mv;
  }
  function finish() {
    over = true;
    if (!helped) countSolve();
    board.set({ locked: true });
    say(helped === 'shown' ? 'shown' : 'done');
    playSound('solved');
    $('fp-board').parentElement.dataset.won = '';
    swingWin('first', 50, 100, { color: 'w' });
    acts();
  }
  function reply() {
    board.set({ locked: true });
    timer = setTimeout(() => {
      play(FIRST.solution[1]);
      step = 2;
      if (helped === 'shown') { timer = setTimeout(() => { play(FIRST.solution[2], { d5: 'good' }); finish(); }, REPLY_MS + 150); return; }
      board.set({ locked: false });
    }, REPLY_MS);
  }
  function onMove(uci) {
    if (over) return;
    settle();
    const { verdict, san } = firstStep(chess.fen(), step, uci);
    if (verdict === 'illegal') return;
    if (verdict === 'wrong') { wrong(uci, san); return; }
    play(uci, { [uci.slice(2, 4)]: 'good' });
    if (verdict === 'done') { finish(); return; }
    step = 1;
    say('next');
    reply();
  }
  // As on Train: the move stays for a moment while the bar shows what it was worth, then goes back.
  let undo = null;
  async function wrong(uci, san) {
    const probe = new Chess(chess.fen());
    const mv = probe.move(uciToMove(uci));
    const mine = ++trying;
    board.set({ chess: probe, lastMove: mv.lan, marks: { [mv.from]: 'bad', [mv.to]: 'bad tried' }, locked: true });
    $('fp-title').textContent = `${san} isn't it`;
    $('fp-sub').textContent = step ? 'Black gets away. There is a mate here.' : 'Black gets away. Look for a check.';
    undo = () => {
      undo = null;
      const last = chess.history({ verbose: true }).at(-1)?.lan ?? FIRST.last;
      board.set({ chess, lastMove: last, marks: {}, locked: false });
      rest();
    };
    clearTimeout(timer);
    timer = setTimeout(settle, TRY_MS);
    try {
      const { lines } = await (await getEngine()).analyse(probe.fen(), { depth: 10 });
      if (mine !== trying || !undo || !lines[0]) return;
      swingWin('first', 50, 100 - winPct(lines[0]), { color: 'w' });
      clearTimeout(timer);
      timer = setTimeout(settle, TRY_MS);
    } catch (e) { console.warn(e); }
  }
  function settle() { if (undo) { clearTimeout(timer); trying++; undo(); } }

  for (const type of ['pointerdown', 'keydown']) $('fp-board').parentElement.addEventListener(type, settle, true);
  $('fp-acts').addEventListener('click', (e) => {
    const act = e.target.closest('[data-fp]')?.dataset.fp;
    if (!act) return;
    settle();
    if (act === 'again') { start(); return; }
    if (step === 1) return; // Black is about to answer
    const next = FIRST.solution[step];
    if (act === 'hint') {
      board.set({ marks: { [next.slice(0, 2)]: 'hint' } });
      say(step ? 'next' : 'start', 'Move the highlighted piece. There is a mate in two.');
      return;
    }
    helped = 'shown';
    play(next, { [next.slice(2, 4)]: 'good' });
    if (step) finish(); else { step = 1; reply(); }
  });
  start();
  showWinBar('first');
  return { stop() { clearTimeout(timer); trying++; undo = null; } };
}
