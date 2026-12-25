// The Spot the threat page: moments from your games where your opponent was threatening something
// and your move let it happen. You play the opponent's move first, then your answer to it. Which
// ones and the words are in js/threat.js. The page behind the board is the evaluation bar: it rests
// until your last move is played, so it never says who is better while you look.
import * as store from './store.js';
import { Board } from './board.js';
import { Chess } from './vendor/chess.js';
import { getEngine } from './engine.js';
import { uciToMove, sameMove, winPct } from './analyzer.js';
import { passMove, coachFor, puzzleQuestion } from './coach.js';
import { miniBoardHtml } from './lounge.js';
import { versus } from './titles.js';
import { emptyHtml, markEmpty } from './empty.js';
import { playSound } from './sound.js';
import { countSolve } from './community.js';
import { setWin, swingWin, showWinBar } from './winbar.js';
import { yourPlay } from './your-play.js';
import { findThreat, threatLook, threatList, toSpot, nextThreat, knownThreat, isThreatToo, holds, threatWords, wrongText, gameText, foeSide, mySide, overWin } from './threat.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (p) => `#threats/${encodeURIComponent(p.id)}`;
const dayText = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const NONE_KEY = 'tactics-trainer.no-threat'; // older puzzles that were looked at and have none
const TRY_MS = 900; // how long a wrong move stays on the board
const PAGE = 24; // boards per group before Show more
const DEPTH = 14;

let board = null;
let s = null; // { p, step: 'threat' | 'found' | 'answer' | 'done', shown, hint, busy, msg, words, line, more }
let run = 0; // a newer puzzle or move makes an older search's answer void
let shown = PAGE;
let day = null; // today's session, from js/app.js: { at, mark, next, line }

/* ---------- Which ones ---------- */
function noThreats() {
  try { const a = JSON.parse(localStorage.getItem(NONE_KEY)); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
}
function saveNone(none) { try { localStorage.setItem(NONE_KEY, JSON.stringify([...none])); } catch { /* looked at again next time */ } }
export function threatData() {
  const { puzzles, games } = yourPlay('all');
  return { games, ...threatList(puzzles, noThreats()) };
}
// For the square on Practice: how many are left, and the one to show.
export function threatsNow() {
  const { list } = threatData();
  return { left: toSpot(list), next: list[0] || null };
}

export function initThreats({ session = null } = {}) {
  day = session;
  board = new Board($('th-board'), { onMove: (uci) => tryMove(uci) });
  $('th-card').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!s || !id) return;
    ({ 'th-hint': hint, 'th-show': show, 'th-on': answer, 'th-again': () => begin(s.p, s.day) })[id]?.();
  });
  $('th-body').addEventListener('click', (e) => { if (e.target.closest('#th-more')) { shown += PAGE; renderList(threatData()); } });
  // The keys Train has: H for a hint, N or Enter to go on.
  document.addEventListener('keydown', (e) => {
    if ($('view-threats').hidden || !s || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('input, select, textarea, .promo')) return;
    const key = e.key.toLowerCase();
    if (key === 'enter' && e.target.closest?.('button, a, [data-sq]')) return;
    const btn = key === 'h' ? $('th-hint') : key === 'n' || key === 'enter' ? $('th-on') || $('th-next') : null;
    if (btn) { e.preventDefault(); btn.click(); }
  });
}

// Called by the router with what follows "#threats/".
export function showThreats(arg) {
  let id = '';
  try { id = arg ? decodeURIComponent(arg) : ''; } catch { /* the list */ }
  const data = threatData();
  const p = id && data.list.find((x) => x.id === id);
  $('th-list').hidden = !!p;
  $('th-play').hidden = !p;
  showWinBar(p ? 'threats' : null);
  if (!p) { run++; s = null; renderList(data); fill(data.unchecked); return; }
  markEmpty('threats', false);
  const mine = !!day?.at('threat', p.id);
  if (s?.p.id !== p.id || (mine && !s.day)) begin(p, mine);
}

/* ---------- The list ---------- */
// Nothing on a card says how the position stands.
const cardHtml = (p) => `<article class="mcard fs-item${p.spotted ? ' done' : ''}"><a href="${link(p)}" class="mcard-link">
    <div class="mboard" aria-hidden="true">${miniBoardHtml(p.fen, p.userColor, p.lastMove)}</div>
    <div class="mcard-body"><h3>${versus(p, esc)}</h3><p class="meta">${esc([`Move ${p.moveNo}`, dayText(p.date)].filter(Boolean).join(', '))}</p></div></a></article>`;

function renderList({ games, list, unchecked }) {
  const left = toSpot(list);
  const bare = !games.length && !list.length && !unchecked.length;
  markEmpty('threats', bare);
  $('th-lede').innerHTML = list.length && !left ? 'You have spotted every threat you missed. New ones come with your next games.'
    : '<span class="wide">Your opponent was threatening something here, and your move let it happen. This time, find the threat before you move.</span><span class="slim">Threats your own move let happen.</span>';
  const start = $('th-start');
  start.hidden = !left;
  if (left) start.href = link(list[0]);
  if (bare) { $('th-body').innerHTML = emptyHtml('threats', { linked: Object.values(store.accounts()).some((a) => a?.user) }); return; }
  const group = (title, items) => (items.length ? `<section class="eg-group"><div class="eg-group-head"><h2>${title}</h2><p class="meta">${items.length} ${items.length === 1 ? 'position' : 'positions'}</p></div><div class="mgrid">${items.slice(0, shown).map(cardHtml).join('')}</div></section>` : '');
  const open = list.filter((p) => !p.spotted), done = list.filter((p) => p.spotted);
  $('th-body').innerHTML = list.length ? `${group('Still to spot', open)}${group('Spotted', done)}${Math.max(open.length, done.length) > shown ? '<button type="button" id="th-more">Show more</button>' : ''}`
    : unchecked.length ? '' : '<p class="fs-none">No missed threats in the games you have here. <a href="#library">Browse puzzles</a> has the other moments worth another look.</p>';
}

/* ---------- Puzzles saved before threats were looked for ---------- */
let filling = false, broken = false;
const say = (text) => { $('th-status').textContent = text; };
async function fill(unchecked) {
  if (filling) return;
  if (!unchecked.length) return say('');
  const open = () => !$('view-threats').hidden && !$('th-list').hidden;
  let n = 0;
  await lookIn(unchecked, open, {
    before: () => say(`Looking for threats in your puzzles, ${++n} of ${unchecked.length}…`),
    found: () => { if (open()) renderList(threatData()); },
  });
  if (!open()) return;
  if (broken) return say('Stockfish could not start. Open this page again to look for more threats.');
  say('');
  renderList(threatData());
}
// Looks at these puzzles one by one for as long as go() says so.
async function lookIn(unchecked, go, { before = () => {}, found = () => {} } = {}) {
  filling = true;
  broken = false;
  const none = noThreats();
  let n = 0;
  try {
    const look = threatLook(await getEngine());
    for (const old of unchecked) {
      if (!go()) break;
      before();
      let threat = null;
      try { threat = await findThreat(old, look); } catch (e) { console.warn(e); }
      if (threat) { store.updatePuzzle(old.id, { threat }); found(old); } else none.add(old.id);
      if (++n % 10 === 0) saveNone(none);
    }
  } catch (e) {
    console.warn(e);
    broken = true;
  } finally { filling = false; saveNone(none); }
}
// For today's session: looks for one threat in older puzzles while go() holds, then says so.
export async function findOne(go, { not = [], found }) {
  if (filling || broken) return;
  const unchecked = threatData().unchecked.filter((p) => !not.includes(p.id));
  if (!unchecked.length) return;
  let hit = false;
  await lookIn(unchecked, () => !hit && go(), { found: () => { hit = true; } });
  if (hit) found();
}

/* ---------- One position ---------- */
const passed = () => new Chess(passMove(s.p.fen));
function put(chess, { lastMove = s.p.lastMove, marks = {}, locked = false, arrows = [] } = {}) {
  board.set({ chess, orientation: s.p.userColor, lastMove, marks, locked, arrows });
}

// ofDay: this is the threat of today's session, so the way on leads there.
function begin(p, ofDay = false) {
  run++;
  s = { p, day: ofDay, step: 'threat', shown: false, msg: '', words: null, line: '', more: '' };
  delete board.el.parentElement.dataset.won;
  setWin('threats', null, { color: p.userColor, hidden: true });
  put(passed());
  render();
}

const button = (id, text, main = false, key = '') => `<button type="button" id="${id}" class="${main ? 'btn primary' : 'txt'}"${key ? ` aria-keyshortcuts="${key}" title="Shortcut: ${key}"` : ''}>${text}</button>`;
function render() {
  const { p, step } = s;
  const foe = foeSide(p), me = mySide(p);
  const help = button('th-hint', 'Hint', false, 'H') + button('th-show', 'Show me');
  const next = step === 'done' && nextThreat(threatData().list, p.id);
  const [head, line, acts] = {
    threat: [`What is ${foe} threatening?`, `Play the move ${foe} would make if it were ${foe}'s turn.`, help],
    found: [s.shown ? 'This is the threat' : 'That\'s the threat', s.words?.text, button('th-on', 'Now stop it', true, 'N')],
    answer: [`Now your move, ${me}`, `${s.words?.san} is coming. Find the best way to deal with it.`, help],
    done: [s.shown ? 'That deals with it' : 'You saw it coming', s.line, `${s.day ? `<a class="btn primary" id="th-next" href="${day.next().href}" aria-keyshortcuts="N" title="Shortcut: N">${day.next().label}</a>` : next ? `<a class="btn primary" id="th-next" href="${link(next)}" aria-keyshortcuts="N" title="Shortcut: N">Next threat</a>` : '<a class="btn primary" id="th-next" href="#threats">All threats</a>'}${button('th-again', 'Play it again')}`],
  }[step];
  $('th-card').innerHTML = `<div class="card${step === 'done' ? ' over ok' : ''}" data-id="${esc(p.id)}" data-step="${step}">
    <h2 class="say">${esc(head)}</h2><p class="status">${step === 'threat' ? '<b class="th-step">First, their move.</b> ' : ''}${esc(line)}</p>
    ${step === 'done' ? (s.more ? `<p>${esc(s.more)}</p>` : '') : step === 'found' ? '' : `<p class="th-msg">${esc(s.msg)}</p>`}
    <div class="acts">${acts}</div></div>`;
  $('th-play').toggleAttribute('data-session', s.day);
  $('th-day').innerHTML = s.day ? day.line('threat') : '';
  $('th-about').innerHTML = `<h2>${versus(p, esc)}</h2><p>${esc([`Move ${p.moveNo}`, p.timeClass && p.timeClass[0].toUpperCase() + p.timeClass.slice(1), dayText(p.date)].filter(Boolean).join(', '))}</p>
    ${step === 'done' ? `<p>${esc(gameText(p))}</p>${store.game(p.gameId) ? `<p><a href="#analysis/${encodeURIComponent(p.gameId)}">Go through the game</a></p>` : ''}` : ''}`;
}

// Stockfish on the position after a move: your chances, seen from your side, and its line.
async function weigh(fen, mine) {
  const over = overWin(fen);
  if (over != null) return { yours: mine ? over : 100 - over, line: null };
  try {
    const line = (await (await getEngine()).analyse(fen, { depth: DEPTH })).lines[0];
    return line ? { yours: mine ? 100 - winPct(line) : winPct(line), line } : null;
  } catch (e) { console.warn(e); return null; }
}

async function tryMove(uci) {
  if (!s || s.busy || !['threat', 'answer'].includes(s.step)) return;
  const token = ++run;
  const { p } = s;
  const first = s.step === 'threat';
  const c = first ? passed() : new Chess(p.fen);
  const mv = c.move(uciToMove(uci));
  if (first) { const t = knownThreat(p, uci); if (t) return found(t); }
  else if (sameMove(uci, p.solution[0]) || c.isCheckmate()) return finish(c, mv, sameMove(uci, p.solution[0]) ? `${mv.san} is right.` : `${mv.san} is checkmate.`);

  s.busy = true;
  put(c, { lastMove: mv.lan, locked: true });
  s.msg = 'Checking your move…';
  render();
  const w = await weigh(c.fen(), !first);
  if (!s || run !== token) return;
  s.busy = false;
  if (w && first && isThreatToo(p, w.yours)) return found({ uci: mv.lan, pv: [mv.lan, ...(w.line?.pv || [])], mate: w.line?.mate < 0 ? 1 - w.line.mate : c.isCheckmate() ? 1 : null });
  if (w && !first && holds(p, w.yours)) return finish(c, mv, `${mv.san} works too. Stockfish likes ${p.bestSan} best.`);
  s.msg = first ? `${mv.san} isn't what to worry about. Look again.` : wrongText(p, mv.san, w?.line?.pv[0]);
  board.set({ marks: { [mv.from]: 'bad', [mv.to]: 'bad tried' } });
  render();
  setTimeout(() => { if (s && run === token) put(first ? passed() : new Chess(p.fen)); }, TRY_MS);
}

function found(t) {
  run++;
  const c = passed();
  const mv = c.move(uciToMove(t.uci));
  const words = threatWords(s.p, t);
  Object.assign(s, { step: 'found', busy: false, msg: '', words });
  put(c, { lastMove: mv.lan, marks: { [mv.to]: 'good' }, locked: true, arrows: words.arrows });
  render();
}

function answer() {
  if (s?.step !== 'found') return;
  run++;
  Object.assign(s, { step: 'answer', msg: '' });
  put(new Chess(s.p.fen));
  render();
}

function finish(c, mv, line) {
  const { p } = s;
  const token = ++run;
  Object.assign(s, { step: 'done', busy: false, line: s.shown && !p.spotted ? `${line} This one stays on your list.` : line });
  put(c, { lastMove: mv.lan, marks: { [mv.to]: 'good' }, locked: true });
  if (!s.shown) {
    playSound('solved');
    board.el.parentElement.dataset.won = '';
    if (!p.spotted || s.day) store.updatePuzzle(p.id, { spotted: Date.now() });
    store.practicedToday();
    countSolve();
  }
  if (s.day || !s.shown) day?.mark('threat', p.id, s.shown ? 0 : 1);
  swingWin('threats', p.playedWin, p.bestWin, { color: p.userColor });
  render();
  // Why the best move is best, once Stockfish has looked at it.
  if (sameMove(mv.lan, p.solution[0])) getEngine().then((e) => coachFor({ ...puzzleQuestion(p), playedUci: null }, e)).then((text) => {
    if (!s || run !== token || !text?.short?.best) return;
    s.more = text.short.best;
    render();
  }).catch((e) => console.warn(e));
}

function hint() {
  if (s.busy) return;
  const uci = s.step === 'threat' ? s.p.threat.uci : s.p.solution[0];
  run++;
  put(s.step === 'threat' ? passed() : new Chess(s.p.fen), { marks: { [uci.slice(0, 2)]: 'hint' } });
  s.msg = 'Move the highlighted piece.';
  render();
}

// Shown, it stays on the list of threats still to spot.
function show() {
  if (s.busy) return;
  s.shown = true;
  if (s.step === 'threat') return found(s.p.threat);
  const c = new Chess(s.p.fen);
  finish(c, c.move(uciToMove(s.p.solution[0])), `The move was ${s.p.bestSan}.`);
}
