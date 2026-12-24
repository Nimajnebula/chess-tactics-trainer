// The Endgames page: pick a position and play it out against Stockfish.
import { playSound } from './sound.js';
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { miniBoardHtml } from './lounge.js';
import {
  ENDGAMES, GROUPS, GOALS, LEVELS, HOLD_MOVES, STRENGTHS, REASONS, endgameById, sideToPlay, outcome,
  recordWin, resultOf, totals, strength, setStrength, searchFor, JUDGE, nextUp, movesText, goalText, warnText, hintFor,
} from './endgames.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sideName = (c) => (c === 'w' ? 'White' : 'Black');
const starRow = (n, of = 3) => `<span class="eg-stars" aria-label="${n} of ${of} stars">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(of - n)}</span>`;

let board = null;
let s = null; // { eg, chess, me, sans, myMoves, helps, ev, thinking, token, over, msg, cls, warn, win }

export function initEndgames() {
  board = new Board($('eg-board'), { onMove: (uci) => userMove(uci) });
  $('eg-panel').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!s || !id) return;
    if (id === 'eg-hint') hint();
    else if (id === 'eg-undo') takeBack();
    else if (id === 'eg-again') start(s.eg.id);
  });
  $('eg-panel').addEventListener('change', (e) => {
    if (e.target.id === 'eg-strength') { setStrength(e.target.value); render(); }
  });
}

// Called by the router with what follows "#endgames/".
export function showEndgames(arg) {
  const eg = arg && endgameById(decodeURIComponent(arg));
  $('eg-gallery').hidden = !!eg;
  $('eg-play').hidden = !eg;
  $('eg-lede').hidden = !!eg;
  renderStats();
  if (eg) { if (s?.eg.id !== eg.id) start(eg.id); else render(); }
  else { if (s) s.token++; s = null; renderGallery(); }
}

function renderStats() {
  const t = totals();
  const card = (key, num, label) => `<div class="stat ${key}"><span>${label}</span><b>${num}</b></div>`;
  $('eg-stats').innerHTML = card('solved', `${t.done}<small>/${t.total}</small>`, 'Endgames done') + card('streak', `${t.stars}<small>/${t.maxStars}</small>`, 'Stars');
}

/* ---------- Gallery ---------- */
function renderGallery() {
  const up = nextUp();
  $('eg-groups').innerHTML = (up ? `<p class="eg-next">Up next: <a href="#endgames/${up.id}">${esc(up.title)}</a></p>` : '<p class="eg-next">Every endgame done. Go back for three stars, or try them against the strong computer.</p>')
    + GROUPS.map((g) => {
      const list = ENDGAMES.filter((e) => e.group === g.id);
      return `<section class="eg-group" aria-label="${esc(g.name)}">
        <div class="eg-group-head"><h2>${esc(g.name)}</h2><p class="meta">${esc(g.blurb)}</p></div>
        <div class="mgrid">${list.map(cardHtml).join('')}</div>
      </section>`;
    }).join('');
}

function cardHtml(e) {
  const r = resultOf(e.id);
  const me = sideToPlay(e);
  return `<article class="mcard eg-card${r ? ' done' : ''}">
    <a href="#endgames/${e.id}" class="mcard-link" aria-label="Play ${esc(e.title)}">
      <div class="mboard" aria-hidden="true">${miniBoardHtml(e.fen, me)}</div>
      <div class="mcard-body">
        <h3>${esc(e.title)}</h3>
        <p class="meta">${esc(goalText(e))} · You play ${sideName(me)}</p>
        <p class="mcard-foot">${starRow(r?.stars || 0)}<span class="chip lvl lvl${e.level}">${LEVELS[e.level]}</span></p>
      </div>
    </a>
  </article>`;
}

/* ---------- Playing ---------- */
function start(id) {
  const eg = endgameById(id);
  const token = (s?.token || 0) + 1;
  s = { eg, chess: new Chess(eg.fen), me: sideToPlay(eg), sans: [], myMoves: 0, helps: 0, ev: null, thinking: false, token, over: null, msg: '', cls: '', warn: '', win: null };
  board.set({ chess: s.chess, orientation: s.me, lastMove: null, marks: {}, locked: false });
  render();
  getEngine().catch(() => {}); // warm Stockfish up while the player thinks
}

function render() {
  if (!s) return;
  const { eg, over, win } = s;
  const r = resultOf(eg.id);
  const turn = s.thinking ? 'The computer is thinking…' : over ? '' : `${sideName(s.me)} to move`;
  const goalLine = eg.goal === 'draw' && !over ? `${GOALS.draw} (${Math.min(s.myMoves, HOLD_MOVES)} of ${HOLD_MOVES} so far)`
    : eg.mateIn > 1 && !over ? `${goalText(eg)} (${s.myMoves} of ${eg.mateIn} played)` : goalText(eg);
  let body;
  if (over?.state === 'won') {
    body = `<p class="prompt eg-win">${esc(REASONS[over.reason] || 'Done!')}</p>
      <p class="eg-earned">${starRow(win.stars)} ${win.stars === 3 ? 'Three stars, no help needed.' : win.stars === 2 ? 'Two stars. Try it without help for three.' : 'One star. Try it with less help for more.'}</p>
      <p class="meta">Done in ${s.myMoves} move${s.myMoves === 1 ? '' : 's'}.${win.newBest && win.wins > 1 ? ' Your best yet!' : win.best < s.myMoves ? ` Your best: ${win.best}.` : ''}</p>
      <div class="row"><button type="button" id="eg-again">Play it again</button>${next() ? `<a class="btn primary" href="#endgames/${next().id}">Next: ${esc(next().title)}</a>` : '<a class="btn primary" href="#endgames">All endgames</a>'}</div>`;
  } else if (over) {
    body = `<p class="prompt">${esc(REASONS[over.reason] || 'Game over.')}</p>
      <p class="status no">${eg.goal === 'draw' ? 'The draw got away this time.' : eg.mateIn ? 'The mate got away this time.' : 'The win got away this time.'} Take back a move or start over.</p>
      <div class="row"><button type="button" id="eg-undo" class="primary">Take back</button><button type="button" id="eg-again">Start over</button></div>`;
  } else {
    body = `<p class="status ${s.cls}" aria-live="polite">${esc(s.msg)}</p>
      ${s.warn ? `<p class="status no eg-warn">${esc(s.warn)}</p>` : ''}
      <div class="row"><button type="button" id="eg-hint"${s.thinking ? ' disabled' : ''}>Hint</button><button type="button" id="eg-undo"${s.thinking || !s.myMoves ? ' disabled' : ''}>Take back</button><button type="button" id="eg-again">Start over</button></div>`;
  }
  $('eg-panel').innerHTML = `<div class="card mstudy eg-play-card">
      <div class="card-top"><a href="#endgames" class="back">All endgames</a>${starRow(r?.stars || 0)}</div>
      <div><p class="eyebrow">${esc(GROUPS.find((g) => g.id === eg.group).name)} · ${LEVELS[eg.level]}</p><h2>${esc(eg.title)}</h2></div>
      <p class="eg-goal"><b>Goal:</b> ${esc(goalLine)}. You play ${sideName(s.me)}.</p>
      ${!s.myMoves && !over ? `<p class="story-text">${esc(eg.intro)}</p>` : ''}
      ${!over ? `<p class="eg-turn">${esc(turn)}</p>` : ''}
      ${body}
      <details class="mlist"><summary>The idea</summary><p>${esc(eg.hint)}</p></details>
      <details class="mlist"><summary>Moves so far</summary><p>${esc(movesText(eg.fen, s.sans)) || 'None yet.'}</p></details>
      <label class="eg-strength">Computer <select id="eg-strength">${Object.entries(STRENGTHS).map(([k, v]) => `<option value="${k}"${k === strength() ? ' selected' : ''}>${v.label}</option>`).join('')}</select></label>
    </div>`;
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
  board.set({ locked: true });
  if (o.state === 'won') playSound('solved');
  if (o.state === 'won') s.win = recordWin(s.eg.id, { helps: s.helps, moves: s.myMoves });
  renderStats();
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
    s.msg = 'The computer could not move. Try Start over.'; s.cls = 'no';
    console.warn(e);
    return render();
  }
  s.thinking = false;
  board.set({ locked: false });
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
  Object.assign(s, { over: null, win: null, warn: '', msg: 'Move taken back.', cls: '' });
  const last = s.chess.history({ verbose: true }).at(-1);
  board.set({ chess: s.chess, lastMove: last ? last.lan : null, marks: {}, locked: false });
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
