// The Puzzle survival page: puzzles from every source, each one a little harder than the
// last, until three mistakes end the run. The rules and the ratings are in js/survival.js.
// It looks like Train: the page behind the board is the evaluation bar. It rests in the middle
// while you think, falls when a move is wrong and rises once the right one is on the board.
import { playSound } from './sound.js';
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { uciToMove, winPct, sameMove } from './analyzer.js';
import { miniBoardHtml } from './lounge.js';
import { setWin, swingWin, puzzleWin, sayFor } from './winbar.js';
import { titleFor } from './lounge.js';
import { notePractice } from './carry-over-view.js';
import { withDetails } from './level.js';
import { LIVES, OPENER, classicPuzzles, survivalPool, pickNext, newRun, scoreRun, topRating, better, fromLabel, livesLeft } from './survival.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const BEST_KEY = 'tactics-trainer.survival-best';
const SOLVED_MS = 1500; // the bar is up, and there was time to read the number
const TRIED_MS = 1500; // a wrong move stays on the board this long before the right one

let board = null;
let deps = null; // { ownPuzzles(), loadCommunity() -> Promise<puzzles>, loadLevel() -> Promise<puzzles> }
let pool = null;
let run = null;
let cur = null; // { p, chess, step, done, msg, cls, best, tried, alt, mate }
let toBeat = 0; // the best score when this run began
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
  $('view-survival').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!id) return;
    if (id === 'sv-start' || id === 'sv-again') start();
    else if (id === 'sv-next') { if (run?.over) gameOver(); else next(); }
    else if (id === 'sv-end') endRun();
  });
}

// Called by the router.
export function showSurvival() {
  if (!run) renderIntro();
}

// Which part of the run is on the page: intro, play or over (css/app.css lays each one out).
function stage(name) {
  $('view-survival').dataset.sv = name;
  if (name !== 'over') $('sv-missed').innerHTML = '';
}

const counts = (list) => list.reduce((o, p) => ((o[p.from] = (o[p.from] || 0) + 1), o), {});

async function buildPool() {
  const quiet = (load) => load().catch((e) => { console.warn(e); return []; });
  const [community, level] = await Promise.all([quiet(deps.loadCommunity), quiet(deps.loadLevel)]);
  return survivalPool({ community, own: deps.ownPuzzles(), classics: classicPuzzles(), level });
}

const nums = (list) => list.filter(Boolean).map(([key, num, label]) => `<div class="stat ${key}"><b>${num}</b><span>${label}</span></div>`).join('');

// Beside the board during a run: the score, the lives and the best run so far.
function renderStats() {
  const left = Math.max(0, run.lives), best = readBest()?.score;
  const hearts = `<span class="sv-lives" role="img" aria-label="${left} of ${LIVES} lives">${'<i class="on"></i>'.repeat(left)}${'<i></i>'.repeat(LIVES - left)}</span>`;
  $('sv-stats').innerHTML = nums([['solved', run.solved, 'solved'], ['streak', hearts, 'lives'], best && ['total', best, 'best run']])
    + (run.over ? '' : '<button type="button" id="sv-end" class="txt">End run</button>');
}

async function renderIntro() {
  stage('intro');
  board.set({ chess: new Chess(OPENER), orientation: 'w', lastMove: null, marks: {}, arrows: [], locked: true });
  setWin('survival', 50, { hidden: true });
  $('sv-stats').innerHTML = '';
  const best = readBest();
  $('sv-panel').innerHTML = `<div class="card">
    <p class="status">Each puzzle is harder than the last. Three mistakes and the run is over. No hints, no clock.</p>
    <div class="acts"><button type="button" id="sv-start" class="btn primary">Start a run</button></div>
    ${best?.score ? `<div class="stats sv-nums">${nums([['total', best.score, 'your best run'], best.rating && ['top', best.rating, 'hardest solved']])}</div>` : ''}
    <p class="sv-note" id="sv-pool">Counting puzzles…</p>
  </div>`;
  const t = token;
  pool = await buildPool();
  if (t !== token || run || !$('sv-pool')) return;
  const c = counts(pool);
  const parts = [[c.level, 'from Lichess'], [c.community, 'from other players'], [c.yours, 'from your games'], [c.classic, 'famous combinations']]
    .filter(([n]) => n).map(([n, what]) => `${n} ${what}`);
  $('sv-pool').textContent = `${pool.length} puzzles: ${parts.join(', ')}.`;
}

async function start() {
  token++;
  run = newRun();
  toBeat = readBest()?.score ?? 0;
  if (!pool) pool = await buildPool();
  next();
}

function next() {
  token++;
  if (!run) return;
  const p = withDetails(pickNext(pool || [], run.used, run.solved));
  if (!p) { run.over = true; run.allPlayed = true; return gameOver(); }
  cur = { p, chess: new Chess(p.fen), step: 0, done: false, msg: '', cls: '', best: puzzleWin(p), tried: '', alt: '', mate: false };
  stage('play');
  delete $('sv-board').parentElement.dataset.won;
  board.set({ chess: cur.chess, orientation: p.userColor, lastMove: p.lastMove || null, marks: {}, arrows: [], locked: false });
  bar(null);
  renderStats();
  renderCard();
  if (cur.best == null) askBest();
}

// Your chance on the bar. Nothing shows until the puzzle is over: it would give the answer away.
const bar = (win) => setWin('survival', win, { color: cur.p.userColor, hidden: !cur.done || win == null });

// Lichess puzzles come without a winning chance: Stockfish works it out while you think.
async function askBest() {
  const mine = cur;
  try {
    const { lines } = await (await getEngine()).analyse(mine.p.fen, { depth: 12 });
    if (!lines[0]) return;
    mine.best = winPct(lines[0]);
    if (cur === mine && mine.done && mine.up) bar(mine.best);
  } catch (e) { console.warn(e); }
}

function renderCard() {
  const { p, done, msg, cls, step, tried, alt, mate } = cur;
  const moves = Math.ceil(p.solution.length / 2);
  const say = done && cls === 'no' && !cur.up ? `${tried} isn't it` : sayFor(p, { done, cls, mate, step, moves, alt });
  $('sv-panel').innerHTML = `<div class="card${done ? ` over ${cls}` : ''}">
    <h2 class="say">${esc(say)}</h2>
    <p class="status ${cls}" aria-live="polite">${esc(msg || `Find the best move${moves > 1 ? `. It takes ${moves} moves` : ''}.`)}</p>
    <p class="sv-about">Puzzle ${run.history.length + (done ? 0 : 1)}, <span class="sv-rating" title="How hard this puzzle is">rated ${p.rating}</span>${done ? `<br>${esc(fromLabel(p))}` : ''}</p>
    ${done && cls === 'no' ? `<div class="acts"><button type="button" id="sv-next" class="btn primary">${run.over ? 'See how you did' : 'Next puzzle'}</button></div>` : ''}
  </div>`;
}

function setMsg(msg, cls = '') { cur.msg = msg; cur.cls = cls; renderCard(); }

function play(uci, marks = {}) {
  const mv = cur.chess.move(uciToMove(uci));
  board.set({ chess: cur.chess, lastMove: mv.lan, marks });
  return mv;
}

async function userMove(uci) {
  if (!cur || cur.done || !run || run.over) return;
  const { p } = cur;
  const expected = p.solution[cur.step];
  if (sameMove(uci, expected)) return advance(expected);
  const probe = new Chess(cur.chess.fen());
  const mv = probe.move(uciToMove(uci));
  if (probe.isCheckmate()) { play(uci, { [uci.slice(2, 4)]: 'good' }); return solved(mv.san, true); }
  // Another first move can be just as good: Stockfish decides.
  let left = null; // the chance your move leaves
  if (cur.step === 0) {
    const t = token;
    board.set({ chess: probe, lastMove: mv.lan, marks: {}, locked: true });
    setMsg('Checking your move…');
    try {
      const eng = await getEngine();
      const { lines } = await eng.analyse(probe.fen(), { depth: 12 });
      if (t !== token) return;
      const yours = left = lines[0] ? 100 - winPct(lines[0]) : 50;
      const need = p.bestWin != null ? Math.max(p.bestWin - 5, 60) : 80;
      if (yours >= need) { play(uci, { [uci.slice(2, 4)]: 'good' }); return solved(mv.san); }
    } catch (e) { console.warn(e); }
    if (t !== token) return;
  }
  missed(mv, probe, left);
}

function advance(uci) {
  const mv = play(uci, { [uci.slice(2, 4)]: 'good' });
  cur.step++;
  if (cur.step >= cur.p.solution.length) return solved(cur.step > 1 ? cur.p.bestSan || mv.san : mv.san, cur.chess.isCheckmate(), mv.san);
  setMsg(`${mv.san} is right.`, 'ok');
  board.set({ locked: true });
  const t = token;
  setTimeout(() => {
    if (t !== token) return;
    play(cur.p.solution[cur.step]);
    cur.step++;
    board.set({ locked: false });
  }, 450);
}

// san: the move the headline names; last: the move just played, which gave mate when `mate`.
function solved(san, mate = false, last = san) {
  Object.assign(cur, { done: true, up: true, alt: mate ? last : san, mate });
  if (mate) cur.best = 100;
  playSound('solved');
  $('sv-board').parentElement.dataset.won = ''; // the ring around the board (css/app.css)
  notePractice(cur.p);
  run = scoreRun(run, cur.p, true);
  saveBest();
  board.set({ locked: true });
  bar(cur.best);
  renderStats();
  setMsg(`Solved. That makes ${run.solved}.`, 'ok');
  const t = token;
  setTimeout(() => { if (t === token) next(); }, SOLVED_MS);
}

// A wrong move costs a life. It stays on the board for a moment while the bar falls to what it
// was worth; then the right move takes its place and the bar comes back up.
function missed(mv, after, left) {
  const mine = cur, t = token, before = new Chess(cur.chess.fen());
  const best = cur.p.solution[cur.step];
  let bestSan = best;
  const right = new Chess(before.fen());
  try { bestSan = right.move(uciToMove(best)).san; } catch {}
  Object.assign(cur, { done: true, up: false, tried: mv.san, alt: bestSan });
  notePractice(cur.p);
  run = scoreRun(run, cur.p, false, { tried: mv.san, best: bestSan, uci: best, at: before.fen(), color: cur.p.userColor });
  saveBest();
  board.set({ chess: after, locked: true, lastMove: mv.lan, marks: { [mv.to]: 'bad tried' } });
  const fall = (win) => swingWin('survival', mine.best ?? 50, win, { color: mine.p.userColor });
  bar(null);
  if (left != null) fall(left); else worth(after).then((win) => { if (win != null && t === token && !mine.up) fall(win); });
  renderStats();
  setMsg(livesLeft(run.lives), 'no');
  setTimeout(() => {
    if (t !== token) return;
    mine.up = true;
    board.set({ chess: right, lastMove: best, marks: { [best.slice(2, 4)]: 'good' } });
    bar(mine.best);
    setMsg(`${mv.san} was the mistake. ${livesLeft(run.lives)}`, 'no');
  }, TRIED_MS);
}

// What a position is worth to the player who just moved, or null when Stockfish can't say.
async function worth(chess) {
  if (chess.isGameOver()) return 50; // your own mate counts as solved, so this is a draw
  try {
    const { lines } = await (await getEngine()).analyse(chess.fen(), { depth: 12 });
    return lines[0] ? 100 - winPct(lines[0]) : null;
  } catch (e) { console.warn(e); return null; }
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
  const record = run.solved > toBeat;
  board.set({ locked: true });
  $('sv-stats').innerHTML = '';
  setWin('survival', 50, { hidden: true }); // back to the middle: words above the edge, what next below it
  $('sv-panel').innerHTML = `<div class="card sv-over">
    <div class="sv-top"><h2 class="say">${run.solved} solved</h2>
    <p class="status">${run.allPlayed ? 'You have played every puzzle there is. Come back when there are more.' : record ? 'The run is over, and it is a new best.' : top ? 'The run is over.' : 'The run is over. The first puzzles are the easiest, so try again.'}</p>
    ${run.history.length ? `<div class="ticks sv-runlog" role="img" aria-label="${run.solved} of ${run.history.length} solved">${run.history.map((h) => `<i class="${h.ok ? 'on' : 'no'}" title="Rated ${h.rating}, ${h.ok ? 'solved' : 'missed'}"></i>`).join('')}</div>` : ''}</div>
    <div class="sv-low"><div class="stats sv-nums">${nums([top && ['top', top, 'hardest solved'], ['total', b.score, 'best run']])}</div>
    <div class="acts"><button type="button" id="sv-again" class="btn primary">Play again</button><a class="txt" href="#train">Back to Train</a></div></div>
  </div>`;
  const wrong = run.history.filter((h) => h.miss);
  $('sv-missed').innerHTML = wrong.length ? `<h3 class="sr">The ones that got away</h3>${wrong.map(({ rating, miss: m }) => `<div class="sv-miss">${miniBoardHtml(m.at, m.color, m.uci)}
    <p><b>It was ${esc(m.best)}</b><span>You played ${esc(m.tried)}</span><span>Rated ${rating}</span></p></div>`).join('')}` : '';
  stage('over');
  scrollTo(0, 0);
  run = null;
  cur = null;
}
