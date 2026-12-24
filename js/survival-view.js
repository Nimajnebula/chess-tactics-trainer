// The Puzzle survival page: puzzles from every source, each one a little harder than the
// last, until three mistakes end the run. The rules and the ratings are in js/survival.js.
import { playSound } from './sound.js';
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { uciToMove, winPct, sameMove } from './analyzer.js';
import { titleFor } from './lounge.js';
import { notePractice } from './carry-over-view.js';
import { withDetails } from './level.js';
import { LIVES, classicPuzzles, survivalPool, pickNext, newRun, scoreRun, topRating, better, targetRating, fromLabel } from './survival.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const BEST_KEY = 'tactics-trainer.survival-best';

let board = null;
let deps = null; // { ownPuzzles(), loadCommunity() -> Promise<puzzles>, loadLevel() -> Promise<puzzles> }
let pool = null;
let run = null;
let cur = null; // { p, chess, step, done, ok, msg, cls }
let token = 0; // a newer puzzle or run cancels the timers of an older one

function readBest() {
  try { return JSON.parse(localStorage.getItem(BEST_KEY)) || null; } catch { return null; }
}
function saveBest() {
  const b = better(readBest(), run);
  try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch {}
  return b;
}

export function initSurvival(d) {
  deps = d;
  board = new Board($('sv-board'), { onMove: (uci) => userMove(uci) });
  $('sv-panel').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!id) return;
    if (id === 'sv-start' || id === 'sv-again') start();
    else if (id === 'sv-next') next();
    else if (id === 'sv-end') endRun();
  });
}

// Called by the router.
export function showSurvival() {
  renderStats();
  if (!run) renderIntro();
}

const counts = (list) => list.reduce((o, p) => ((o[p.from] = (o[p.from] || 0) + 1), o), {});

async function buildPool() {
  const quiet = (load) => load().catch((e) => { console.warn(e); return []; });
  const [community, level] = await Promise.all([quiet(deps.loadCommunity), quiet(deps.loadLevel)]);
  return survivalPool({ community, own: deps.ownPuzzles(), classics: classicPuzzles(), level });
}

function renderStats() {
  const best = readBest();
  const card = (key, num, label) => `<div class="stat ${key}"><span>${label}</span><b>${num}</b></div>`;
  const hearts = run ? `<span class="sv-lives" aria-label="${run.lives} of ${LIVES} lives">${'<i class="on"></i>'.repeat(Math.max(0, run.lives))}${'<i></i>'.repeat(LIVES - Math.max(0, run.lives))}</span>` : `${LIVES}`;
  $('sv-stats').innerHTML = card('solved', run ? run.solved : 0, 'Score')
    + card('streak', hearts, 'Lives')
    + card('total', best?.score ?? 0, 'Best');
}

function placeholderBoard() {
  board.set({ chess: new Chess(), orientation: 'w', lastMove: null, marks: {}, locked: true });
}

async function renderIntro() {
  placeholderBoard();
  const best = readBest();
  $('sv-panel').innerHTML = `<div class="card sv-card">
    <p class="eyebrow">Puzzle survival</p>
    <h2>How far can you go?</h2>
    <p>Puzzles from Lichess, everyone who plays here, your own games and famous combinations. Each one you solve brings a harder one. Three mistakes and the run is over. No hints, no clock.</p>
    <p class="meta" id="sv-pool">Counting puzzles…</p>
    ${best?.score ? `<p class="meta">Your best: <b>${best.score}</b> solved${best.rating ? `, up to a ${best.rating} puzzle` : ''}.</p>` : ''}
    <div class="row"><button type="button" id="sv-start" class="primary">Start a run</button></div>
  </div>`;
  const t = token;
  pool = await buildPool();
  if (t !== token || run || !$('sv-pool')) return;
  const c = counts(pool);
  const parts = [[c.community, "from other players"], [c.yours, 'from your games'], [c.classic, 'famous combinations'], [c.level, 'from Lichess']]
    .filter(([n]) => n).map(([n, what]) => `${n} ${what}`);
  $('sv-pool').textContent = `${pool.length} puzzles: ${parts.join(', ')}.`;
}

async function start() {
  token++;
  run = newRun();
  if (!pool) pool = await buildPool();
  next();
}

function next() {
  token++;
  if (!run) return;
  const p = withDetails(pickNext(pool || [], run.used, run.solved));
  if (!p) { run.over = true; run.allPlayed = true; return gameOver(); }
  cur = { p, chess: new Chess(p.fen), step: 0, done: false, ok: false, msg: '', cls: '' };
  board.set({ chess: cur.chess, orientation: p.userColor, lastMove: p.lastMove || null, marks: {}, locked: false });
  renderStats();
  renderCard();
}

function renderCard() {
  const { p, done, msg, cls } = cur;
  const userMoves = Math.ceil(p.solution.length / 2);
  $('sv-panel').innerHTML = `<div class="card sv-card cat-${esc(p.category)}">
    <div class="card-top"><span class="chip sv-rating" title="How hard this puzzle is">Rating ${p.rating}</span><span class="meta">Puzzle ${run.history.length + (done ? 0 : 1)} · ${esc(fromLabel(p))}</span></div>
    <h2 class="title"><span class="turn ${p.userColor}"></span>${esc(p.from !== 'yours' ? `${p.userColor === 'w' ? 'White' : 'Black'} to play` : titleFor(p))}${p.mate > 0 ? ` and mate in ${p.mate}` : ''}</h2>
    <p class="prompt">Find the best move${userMoves > 1 ? ` (${userMoves} moves)` : ''}.</p>
    <p class="status ${cls}" aria-live="polite">${esc(msg)}</p>
    <div class="row acts">
      ${done && !run.over ? `<button type="button" id="sv-next" class="primary">Next puzzle</button>` : ''}
      ${done && run.over ? '' : '<button type="button" id="sv-end" class="ghost">End run</button>'}
    </div>
    <p class="count">Next puzzles aim for a rating of about ${targetRating(run.solved)}.</p>
  </div>`;
}

function setMsg(msg, cls = '') { cur.msg = msg; cur.cls = cls; renderCard(); }

function play(uci, marks = {}) {
  const mv = cur.chess.move(uciToMove(uci));
  board.set({ lastMove: mv.lan, marks });
  return mv;
}

async function userMove(uci) {
  if (!cur || cur.done || !run || run.over) return;
  const { p } = cur;
  const expected = p.solution[cur.step];
  if (sameMove(uci, expected)) return advance(expected);
  const probe = new Chess(cur.chess.fen());
  const mv = probe.move(uciToMove(uci));
  if (probe.isCheckmate()) { play(uci, { [uci.slice(2, 4)]: 'good' }); return solved(`${mv.san} is checkmate.`); }
  // Another first move can be just as good: Stockfish decides.
  if (cur.step === 0) {
    const t = token;
    board.set({ locked: true });
    setMsg('Checking your move…');
    try {
      const eng = await getEngine();
      const { lines } = await eng.analyse(probe.fen(), { depth: 12 });
      if (t !== token) return;
      const yours = lines[0] ? 100 - winPct(lines[0]) : 50;
      const need = p.bestWin != null ? Math.max(p.bestWin - 5, 60) : 80;
      if (yours >= need) { play(uci, { [uci.slice(2, 4)]: 'good' }); return solved(`${mv.san} works too.`); }
    } catch (e) { console.warn(e); }
    if (t !== token) return;
  }
  missed(uci, mv.san);
}

function advance(uci) {
  const mv = play(uci, { [uci.slice(2, 4)]: 'good' });
  cur.step++;
  if (cur.step >= cur.p.solution.length) return solved(`${mv.san} is right.`);
  setMsg(`${mv.san} is right. Keep going.`, 'ok');
  board.set({ locked: true });
  const t = token;
  setTimeout(() => {
    if (t !== token) return;
    play(cur.p.solution[cur.step]);
    cur.step++;
    board.set({ locked: false });
  }, 450);
}

function solved(text) {
  cur.done = true;
  cur.ok = true;
  playSound('solved');
  notePractice(cur.p);
  run = scoreRun(run, cur.p, true);
  saveBest();
  board.set({ locked: true });
  renderStats();
  setMsg(`${text} Solved! Score ${run.solved}.`, 'ok');
  const t = token;
  setTimeout(() => { if (t === token) next(); }, 900);
}

// A wrong move costs a life; the answer is shown on the board.
function missed(uci, san) {
  cur.done = true;
  notePractice(cur.p);
  run = scoreRun(run, cur.p, false);
  saveBest();
  renderStats();
  const right = new Chess(cur.chess.fen());
  let best = cur.p.solution[cur.step];
  let bestSan = best;
  try { bestSan = right.move(uciToMove(best)).san; } catch {}
  board.set({ locked: true, marks: { [uci.slice(0, 2)]: 'bad', [uci.slice(2, 4)]: 'bad', [best.slice(0, 2)]: 'hint', [best.slice(2, 4)]: 'good' } });
  const left = run.lives;
  setMsg(`${san} isn't it. The move was ${bestSan}. ${left > 0 ? `${left} ${left === 1 ? 'life' : 'lives'} left.` : 'That was your last life.'}`, 'no');
  if (run.over) setTimeout(gameOver, 1200);
}

function endRun() {
  if (!run) return;
  run.over = true;
  gameOver();
}

function gameOver() {
  if (!run) return;
  token++;
  const b = saveBest();
  const top = topRating(run);
  const record = run.solved > 0 && b.score === run.solved && b.at > Date.now() - 5000;
  renderStats();
  board.set({ locked: true });
  $('sv-panel').innerHTML = `<div class="card sv-card sv-over">
    <p class="eyebrow">${run.allPlayed ? 'Every puzzle played' : 'Run over'}</p>
    <h2>${run.solved} solved${record ? ': a new best!' : ''}</h2>
    <p>${top ? `Your hardest solve was rated ${top}.` : 'Try again: the first puzzles are the easiest.'}${run.allPlayed ? ' You have played every puzzle there is. Import more games, or come back when more players have shared theirs.' : ''}</p>
    <p class="meta">Best: ${b.score} solved${b.rating ? `, up to ${b.rating}` : ''}.</p>
    <div class="sv-runlog" aria-label="This run">${run.history.map((h) => `<i class="${h.ok ? 'ok' : 'no'}" title="${h.rating}"></i>`).join('')}</div>
    <div class="row"><button type="button" id="sv-again" class="primary">Play again</button><a class="btn" href="#train">Back to training</a></div>
  </div>`;
  run = null;
  cur = null;
}
