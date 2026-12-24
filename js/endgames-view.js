// The Endgames page: pick a position and play it out against Stockfish.
import { playSound } from './sound.js';
import { practicedToday } from './store.js';
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { miniBoardHtml } from './lounge.js';
import { winPct } from './analyzer.js';
import { scoreText } from './review.js';
import { saveLast, dropLast } from './last.js';
import { setWin, waitWin, showWinBar } from './winbar.js';
import {
  ENDGAMES, GROUPS, LEVELS, HOLD_MOVES, STRENGTHS, REASONS, endgameById, endgameWin, sideToPlay, outcome,
  recordWin, resultOf, featured, setProgress, goalShort, totals, strength, setStrength, searchFor, JUDGE, nextUp, movesText, goalText, warnText, hintFor,
} from './endgames.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sideName = (c) => (c === 'w' ? 'White' : 'Black');
const starRow = (n, of = 3) => `<span class="eg-stars" aria-label="${n} of ${of} stars">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(of - n)}</span>`;

let board = null;
let day = null; // today's session, from js/app.js: { at, mark, next, line }
let s = null; // { eg, chess, me, sans, myMoves, helps, ev, thinking, token, over, msg, cls, warn, win }

export function initEndgames({ session = null } = {}) {
  day = session;
  board = new Board($('eg-board'), { onMove: (uci) => userMove(uci) });
  $('eg-panel').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!s || !id) return;
    if (id === 'eg-hint') hint();
    else if (id === 'eg-undo') takeBack();
    else if (id === 'eg-again') start(s.eg.id, s.day);
  });
  for (const type of ['pointerover', 'focusin']) $('eg-groups').addEventListener(type, (e) => preview(e.target));
  $('eg-more').addEventListener('change', (e) => {
    if (e.target.id === 'eg-strength') { setStrength(e.target.value); render(); }
  });
}

// Called by the router with what follows "#endgames/".
export function showEndgames(arg) {
  const eg = arg && endgameById(decodeURIComponent(arg));
  $('eg-gallery').hidden = !!eg;
  $('eg-play').hidden = !eg;
  showWinBar(eg ? 'endgames' : null);
  const mine = !!eg && !!day?.at('endgame', eg.id);
  if (eg) { if (s?.eg.id !== eg.id || (mine && !s.day)) start(eg.id, mine); else render(); }
  else { if (s) s.token++; s = null; renderGallery(); }
}

/* ---------- The page: the next endgame on a big board, then the five sets ---------- */
const doneText = (n, of) => (n === of ? `All ${of} done` : `${n} of ${of} done`);
function renderGallery() {
  const t = totals();
  const e = featured();
  const all = t.done === t.total;
  $('eg-hero').innerHTML = `<a class="eh-board" href="#endgames/${e.id}" tabindex="-1" aria-hidden="true">${miniBoardHtml(e.fen, sideToPlay(e))}</a>
    <div class="eh-say">
      <h2>${esc(e.title)}</h2>
      <p>${esc(all ? (t.stars === t.maxStars ? 'You have every star there is. Play any of them again.' : 'Every endgame is done. This one is still short of three stars.') : e.intro)}</p>
      <div class="acts"><a class="btn primary" href="#endgames/${e.id}">${resultOf(e.id) ? 'Play it again' : 'Play it out'}</a></div>
      <p id="eg-stats">${doneText(t.done, t.total)}, ${t.stars} of ${t.maxStars} stars</p>
    </div>`;
  $('eg-groups').innerHTML = GROUPS.map(setHtml).join('');
}

// One set: what it is, a board, and a row for each endgame. The board shows the row you point at.
function setHtml(g) {
  const { list, done, show } = setProgress(g.id);
  return `<section class="es${list.length > 6 ? ' long' : ''}" aria-label="${esc(g.name)}">
    <div class="es-head"><h2>${esc(g.name)}</h2><p>${esc(g.blurb)}</p><p class="es-done">${doneText(done, list.length)}</p></div>
    <ul class="es-list">${list.map((e) => rowHtml(e, e === show)).join('')}</ul>
    <a class="es-board" href="#endgames/${show.id}" tabindex="-1" aria-hidden="true">${miniBoardHtml(show.fen, sideToPlay(show))}</a>
  </section>`;
}

function rowHtml(e, on) {
  const r = resultOf(e.id);
  return `<li class="es-row${on ? ' on' : ''}${r ? ' is-done' : ''}"><a href="#endgames/${e.id}"><b>${esc(e.title)}</b>${r ? starRow(r.stars) : `<span>${goalShort(e)}</span>`}</a></li>`;
}

function preview(target) {
  const row = target.closest?.('.es-row');
  if (!row || row.classList.contains('on')) return;
  const e = endgameById(row.firstElementChild.hash.split('/')[1]);
  const set = row.closest('.es');
  set.querySelector('.es-row.on')?.classList.remove('on');
  row.classList.add('on');
  const b = set.querySelector('.es-board');
  b.href = `#endgames/${e.id}`;
  b.innerHTML = miniBoardHtml(e.fen, sideToPlay(e));
}

/* ---------- Playing ---------- */
// ofDay: this is the endgame of today's session, so the way on leads there.
function start(id, ofDay = false) {
  const eg = endgameById(id);
  const token = (s?.token || 0) + 1;
  if (!ofDay) saveLast({ kind: 'endgame', title: eg.title, text: `${goalText(eg)}.`, href: `#endgames/${eg.id}`, fen: eg.fen, color: sideToPlay(eg) });
  s = { eg, day: ofDay, chess: new Chess(eg.fen), me: sideToPlay(eg), sans: [], myMoves: 0, helps: 0, ev: null, thinking: false, token, over: null, msg: '', cls: '', warn: '', win: null };
  board.set({ chess: s.chess, orientation: s.me, lastMove: null, marks: {}, locked: false });
  delete board.el.parentElement.dataset.won;
  bar();
  render();
  getEngine().catch(() => {}); // warm Stockfish up while the player thinks
}

function render() {
  if (!s) return;
  const { eg, over, win } = s;
  const r = resultOf(eg.id);
  const side = sideName(s.me);
  const count = eg.goal === 'draw' ? `${Math.min(s.myMoves, HOLD_MOVES)} of ${HOLD_MOVES} so far` : eg.mateIn > 1 ? `${s.myMoves} of ${eg.mateIn} played` : '';
  const turn = s.thinking ? 'The computer is thinking…' : `${side} to move`;
  let body;
  if (over?.state === 'won') {
    body = `<h2 class="say prompt eg-win">${esc(REASONS[over.reason] || 'Done!')}</h2>
      <p class="eg-earned">${starRow(win.stars)}</p>
      <p>${win.stars === 3 ? 'Three stars, no help needed.' : win.stars === 2 ? 'Two stars. Try it without help for three.' : 'One star. Try it with less help for more.'}</p>
      <p>Done in ${s.myMoves} move${s.myMoves === 1 ? '' : 's'}.${win.newBest && win.wins > 1 ? ' Your best yet!' : win.best < s.myMoves ? ` Your best: ${win.best}.` : ''}</p>
      <div class="acts">${s.day ? `<a class="btn primary" href="${day.next().href}">${day.next().label}</a>` : next() ? `<a class="btn primary" href="#endgames/${next().id}">Next: ${esc(next().title)}</a>` : '<a class="btn primary" href="#endgames">All endgames</a>'}<button type="button" id="eg-again" class="txt">Play it again</button></div>`;
  } else if (over) {
    body = `<h2 class="say prompt">${esc(REASONS[over.reason] || 'Game over.')}</h2>
      <p class="status no">${eg.goal === 'draw' ? 'The draw got away this time.' : eg.mateIn ? 'The mate got away this time.' : 'The win got away this time.'} Take back a move or start over.</p>
      <div class="acts"><button type="button" id="eg-undo" class="btn primary">Take back</button><button type="button" id="eg-again" class="txt">Start over</button></div>`;
  } else {
    body = `<h2 class="say eg-goal">${esc(goalText(eg))}</h2>
      <p class="eg-turn" aria-live="polite">${esc([turn, count].filter(Boolean).join(', '))}</p>
      ${s.msg ? `<p class="status ${s.cls}" aria-live="polite">${esc(s.msg)}</p>` : ''}
      ${s.warn ? `<p class="status no eg-warn">${esc(s.warn)}</p>` : ''}
      <div class="acts"><button type="button" id="eg-hint" class="txt"${s.thinking ? ' disabled' : ''}>Hint</button><button type="button" id="eg-undo" class="txt"${s.thinking || !s.myMoves ? ' disabled' : ''}>Take back</button><button type="button" id="eg-again" class="txt">Start over</button></div>`;
  }
  $('eg-say').innerHTML = `<div class="card eg-play-card">${body}</div>`;
  $('eg-play').toggleAttribute('data-session', s.day);
  $('eg-day').innerHTML = s.day ? day.line('endgame') : '';
  // The words under the buttons stay as they are while you play, so an open list stays open.
  const open = [...$('eg-more').querySelectorAll('details')].map((d) => d.open && $('eg-more').dataset.id === eg.id);
  $('eg-more').dataset.id = eg.id;
  $('eg-about').innerHTML = `<h2>${esc(eg.title)}</h2>
      <p class="eyebrow">${esc(GROUPS.find((g) => g.id === eg.group).name)}, ${LEVELS[eg.level].toLowerCase()}. You play ${side}.</p>
      ${r ? `<p>${starRow(r.stars)}</p>` : ''}
      <p class="story-text">${esc(eg.intro)}</p>`;
  $('eg-more').innerHTML = `<details class="mlist"><summary>The idea</summary><p>${esc(eg.hint)}</p></details>
      <details class="mlist"><summary>Moves so far</summary><p>${esc(movesText(eg.fen, s.sans)) || 'None yet.'}</p></details>
      <label class="eg-strength"><span>Computer</span> <select id="eg-strength">${Object.entries(STRENGTHS).map(([k, v]) => `<option value="${k}"${k === strength() ? ' selected' : ''}>${v.label}</option>`).join('')}</select></label>`;
  open.forEach((o, i) => { $('eg-more').querySelectorAll('details')[i].open = o; });
}

// The page behind the board: your chances, from the computer's own search. The goal says from the
// start whether the position is won or level, so the bar gives nothing away.
function bar() {
  const win = endgameWin(s.eg, s.chess, s.me, s.ev ? 100 - winPct(s.ev) : null);
  setWin('endgames', win, { color: s.me, score: s.ev && !s.chess.isGameOver() ? scoreText({ lines: [s.ev] }, s.me === 'w' ? 'b' : 'w') : null });
}

function next() {
  const i = ENDGAMES.findIndex((e) => e.id === s.eg.id);
  return ENDGAMES.slice(i + 1).find((e) => !resultOf(e.id) || resultOf(e.id).stars < 3) || nextUp();
}

function play(uci) {
  const mv = s.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  s.sans.push(mv.san);
  board.set({ lastMove: mv.lan, marks: {} });
  return mv;
}

function check() {
  const o = outcome(s.eg, s.chess, s.me, s.myMoves, s.ev);
  if (o.state === 'playing') return false;
  s.over = o;
  bar();
  board.set({ locked: true });
  if (o.state === 'won') { playSound('solved'); board.el.parentElement.dataset.won = ''; }
  if (o.state === 'won') {
    s.win = recordWin(s.eg.id, { helps: s.helps, moves: s.myMoves });
    dropLast(`#endgames/${s.eg.id}`);
    practicedToday();
    day?.mark('endgame', s.eg.id, 1);
  }
  render();
  return true;
}

async function userMove(uci) {
  if (!s || s.over || s.thinking || s.chess.turn() !== s.me) return;
  try { play(uci); } catch { return; }
  s.myMoves++;
  s.msg = ''; s.cls = '';
  if (check()) return;
  await reply();
}

async function reply() {
  const token = s.token;
  s.thinking = true;
  waitWin('endgames');
  board.set({ locked: true });
  render();
  try {
    const engine = await getEngine();
    const fen = s.chess.fen();
    const res = await engine.analyse(fen, searchFor(strength()));
    // A relaxed computer searches too little to judge the position: judge it at full strength.
    const judge = strength() === 'strong' ? res : await engine.analyse(fen, JUDGE);
    if (!s || s.token !== token) return;
    const top = res.lines[0];
    if (!top?.pv[0]) throw new Error('no move');
    const j = judge.lines[0] || top;
    s.ev = j.mate != null ? { mate: j.mate } : { cp: j.cp };
    play(top.pv[0]);
  } catch (e) {
    if (!s || s.token !== token) return;
    s.thinking = false;
    board.set({ locked: false });
    bar();
    s.msg = 'The computer could not move. Try Start over.'; s.cls = 'no';
    console.warn(e);
    return render();
  }
  s.thinking = false;
  board.set({ locked: false });
  bar();
  s.warn = warnText(s.eg, s.ev, s.sans.at(-2));
  if (check()) return;
  render();
}

function takeBack() {
  if (!s || s.thinking || !s.myMoves) return;
  s.token++;
  // Undo back to your last move, and that move too.
  while (s.sans.length && s.chess.turn() === s.me) { s.chess.undo(); s.sans.pop(); }
  if (s.sans.length) { s.chess.undo(); s.sans.pop(); }
  s.myMoves--;
  s.helps++;
  Object.assign(s, { over: null, win: null, ev: null, warn: '', msg: 'Move taken back.', cls: '' });
  const last = s.chess.history({ verbose: true }).at(-1);
  board.set({ chess: s.chess, lastMove: last ? last.lan : null, marks: {}, locked: false });
  delete board.el.parentElement.dataset.won;
  bar();
  render();
}

async function hint() {
  if (!s || s.over || s.thinking) return;
  const token = s.token;
  s.helps++;
  s.msg = 'Looking for a good move…'; s.cls = '';
  render();
  try {
    const engine = await getEngine();
    const res = await engine.analyse(s.chess.fen(), { depth: 16 });
    if (!s || s.token !== token || s.thinking) return;
    const h = hintFor(s.eg, s.chess, res.lines[0]);
    board.set({ marks: h.from ? { [h.from]: 'hint', [h.to]: 'hint' } : {} });
    s.msg = h.msg;
  } catch {
    s.msg = 'No hint right now.';
  }
  render();
}
