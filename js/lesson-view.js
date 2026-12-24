// The lessons in Opening practice: the list for one opening, and the board that walks through a
// lesson move by move, then has you play it from memory. The text and rules: js/opening-lessons.js.
// It borrows the board and the panel of js/opening-practice-view.js.
import { Chess } from './vendor/chess.js';
import { getEngine } from './engine.js';
import { playSound } from './sound.js';
import { miniBoardHtml, positionAfter } from './lounge.js';
import { movesText } from './openings.js';
import { uciToMove, winPct } from './analyzer.js';
import { scoreText } from './review.js';
import { mastersAt, rankOf, percent } from './master-moves.js';
import { isAsked } from './master-table.js';
import { loadGames } from './master-games.js';
import { STUDIES } from './opening-theory.js';
import { setWin, waitWin, showWinBar } from './winbar.js';
import { followHtml, lineHref } from './opening-practice.js';
import { LESSON_STUDIES, lessonAt, lessonsOf, nextLesson, learnHref, yourMoves, allDone, saveLesson, doneText } from './opening-lessons.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DEPTH = 12;
const OTHER = { share: 0.02, games: 20 }; // a move masters choose this often is another way to play, not a mistake
const STEP_MS = 420; // between White's move and your answer to it

let board = null;
let db = null;
let t = null; // the lesson on the board: { it, step, chess, play, follow, token }
let token = 0;

export const lessonActive = () => !!t;
export function closeLesson() { token++; t = null; }

/* ---------- The list of lessons ---------- */
const byKey = (o, key) => o.lessons[lessonsOf(o).indexOf(key)];
// The first lesson you haven't been through.
export const lessonToDo = (o, done = allDone()) => lessonsOf(o).find((k) => !done[k]) || null;
const readCount = (o, done) => lessonsOf(o).filter((k) => done[k]).length;
const endBoard = (key, color) => { const { fen, lastMove } = positionAfter(lessonAt(key).moves); return miniBoardHtml(fen, color, lastMove); };

// The way in, at the top of Opening practice.
export function learnHtml(o) {
  const done = allDone(), next = lessonToDo(o, done), n = readCount(o, done), all = o.lessons.length;
  return `<section class="es ll-in" aria-label="Learn the ${esc(o.name)}">
    <div class="es-head"><h2>Learn the ${esc(o.name)}</h2><p>${all} short lessons: what each move is for, the setups to choose from, and the master games you are following.</p>
      <p class="acts"><a class="btn primary" href="${learnHref(o.id)}">${!n ? 'Start learning' : next ? 'Go on learning' : 'See the lessons'}</a></p>${n ? `<p class="es-done">${n} of ${all} done</p>` : ''}</div>
    <a class="es-board" href="${learnHref(o.id)}" tabindex="-1" aria-hidden="true">${endBoard(`${o.id}.najdorf`, o.color)}</a></section>`;
}

const rowHtml = (key, l, done, on) => `<li class="es-row${on ? ' on' : ''}${done[key] ? ' is-done' : ''}"><a href="${learnHref(key)}"><b>${esc(l.name)}<small>${esc(l.line)}</small></b><span>${doneText(done[key]) || (l.sides?.length ? `${l.sides.length} sideline${l.sides.length === 1 ? '' : 's'}` : '')}</span></a></li>`;
export function lessonsHtml(o) {
  const done = allDone(), next = lessonToDo(o, done), hero = next || lessonsOf(o).at(-1), l = byKey(o, hero), n = readCount(o, done);
  const groups = o.groups.slice(1).map(([id, name, blurb]) => {
    const list = o.lessons.filter((x) => x.group === id).map((x) => [`${o.id}.${x.id}`, x]);
    const show = (list.find(([k]) => !done[k]) || list[0])[0];
    return `<section class="es long" aria-label="${esc(name)}"><div class="es-head"><h2>${esc(name)}</h2><p>${esc(blurb)}</p><p class="es-done">${list.filter(([k]) => done[k]).length} of ${list.length} done</p></div>
      <ul class="es-list">${list.map(([k, x]) => rowHtml(k, x, done, k === show)).join('')}</ul>
      <a class="es-board" href="${learnHref(show)}" tabindex="-1" aria-hidden="true">${endBoard(show, o.color)}</a></section>`;
  }).join('');
  return `<header class="ll-hero"><div class="ll-title"><a class="back" href="#lines">All openings</a><h1>${esc(o.name)}</h1></div>
      <a class="eh-board" href="${learnHref(hero)}" tabindex="-1" aria-hidden="true">${endBoard(hero, o.color)}</a>
      <div class="eh-say"><h2>${esc(l.name)}</h2><p>${esc(n ? `${l.line}.` : o.lede)}</p>
        <div class="acts"><a class="btn primary" href="${learnHref(hero)}">${!n ? 'Start with the first moves' : next ? 'Next lesson' : 'Go through it again'}</a><a class="txt" href="${lineHref(o.color, o.line)}">Practice against masters' replies</a></div></div></header>${groups}`;
}
// The board next to a list shows the lesson you point at.
export function previewLesson(target) {
  const row = target.closest?.('.es-row');
  if (!row || row.classList.contains('on')) return;
  const href = row.firstElementChild.getAttribute('href'), it = lessonAt(href.split('/').pop());
  if (!it) return;
  const set = row.closest('.es'), b = set.querySelector('.es-board');
  set.querySelector('.es-row.on')?.classList.remove('on');
  row.classList.add('on');
  b.setAttribute('href', href);
  b.innerHTML = endBoard(it.key, it.color);
}

/* ---------- On the board ---------- */
export function initLesson(theBoard) {
  board = theBoard;
  $('ol-panel').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!t || !id) return;
    ({ 'll-next': () => go(t.step + 1), 'll-prev': () => go(t.step - 1), 'll-play': play, 'll-show': show, 'll-read': () => { t.play = null; go(0); } }[id])?.();
  });
  addEventListener('keydown', (e) => {
    if (!t || t.play || $('view-lines').hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (by) { e.preventDefault(); go(t.step + by); }
  });
}

// Called by the router. Coming back to a lesson you were playing from memory finds it as you left it.
export function openLesson({ lesson, step }, masters) {
  db = masters;
  const same = t?.it.key === lesson.key;
  if (!same) {
    token++;
    t = { it: lesson, step: -1, chess: new Chess(), play: null, follow: null };
    delete $('ol-board').parentElement.dataset.won;
    setWin('lines', null, { color: lesson.color });
  }
  showWinBar('lines');
  if (same && t.play) { draw(); render(); rate(t.chess.fen()); return; }
  go(step, { quiet: true });
}

const setUp = (moves) => { const c = new Chess(); moves.forEach((m) => c.move(m)); return c; };
const lastUci = () => t.chess.history({ verbose: true }).at(-1)?.lan ?? null;
const atEnd = () => t.step === t.it.steps.length;

// To a step of the lesson. One step forward plays its moves one after the other; any other way is just there.
function go(step, { quiet = false } = {}) {
  const { it } = t, was = t.step;
  if (step < 0 || step > it.steps.length) return;
  const mine = ++token;
  t.step = step;
  history.replaceState(null, '', learnHref(it.key, step));
  const st = it.steps[Math.min(step, it.steps.length - 1)];
  const before = st.sans.length > 1 && step === was + 1 && !quiet && !atEnd();
  t.chess = setUp(it.moves.slice(0, before ? st.ply - 1 : st.ply));
  if (atEnd()) saveLesson(it.key);
  draw(before ? [] : st.arrows);
  follow(st.fen);
  render();
  rate(st.fen);
  if (before) setTimeout(() => {
    if (mine !== token || !t) return;
    t.chess.move(st.sans.at(-1));
    draw(st.arrows);
  }, STEP_MS);
}

function draw(arrows = [], marks = {}) {
  board.set({ chess: t.chess, orientation: t.it.color, lastMove: lastUci(), marks, arrows, locked: !t.play || t.play.over || t.chess.turn() !== t.it.color });
}

// The master games that went through this position. Their names come a moment later.
function follow(fen) {
  const here = mastersAt(db, fen);
  const mine = (t.follow = { count: here?.games || 0, ply: t.it.steps[0].ply, games: here ? t.follow?.games || [] : [], hide: isAsked(fen) });
  const c = new Chess(fen);
  mine.ply = 2 * (c.moveNumber() - 1) + (c.turn() === 'b' ? 1 : 0);
  if (here) loadGames(fen).catch((e) => { console.warn(e); return []; }).then((games) => { mine.games = games; if (t?.follow === mine) render(); });
}
const followText = () => (!t.follow ? '' : t.follow.count ? followHtml(t.follow.hide ? { ...t.follow, games: [] } : t.follow, 'play') : '<section class="ol-follow"><h3>Too few master games went this way</h3></section>');

async function rate(fen) {
  const mine = token;
  waitWin('lines');
  try {
    const top = (await (await getEngine()).analyse(fen, { depth: DEPTH })).lines[0];
    if (!top || mine !== token || !t) return;
    const turn = fen.split(' ')[1], { color } = t.it;
    setWin('lines', turn === color ? winPct(top) : 100 - winPct(top), { color, score: scoreText({ lines: [top] }, turn) });
  } catch (e) { console.warn(e); }
}

/* ---------- From memory ---------- */
function play() {
  const { it } = t;
  t.play = { asked: yourMoves(it), at: 0, first: 0, missed: false, shown: false, say: null, over: false };
  t.chess = setUp(it.moves.slice(0, it.steps[0].ply));
  delete $('ol-board').parentElement.dataset.won;
  turn();
}
// White's move from the lesson, if it is White's turn; then it is up to you.
function turn() {
  const { it, play: p } = t;
  const mine = ++token;
  const ply = t.chess.history().length;
  p.over = p.at === p.asked.length;
  p.missed = p.shown = false;
  draw();
  follow(t.chess.fen());
  if (p.over) {
    p.saved = saveLesson(it.key, { first: p.first, asked: p.asked.length });
    playSound('solved');
    if (p.first === p.asked.length) $('ol-board').parentElement.dataset.won = '';
  }
  render();
  rate(t.chess.fen());
  if (p.over || t.chess.turn() === it.color) return;
  setTimeout(() => {
    if (mine !== token || !t?.play) return;
    t.chess.move(it.moves[ply]);
    turn();
  }, STEP_MS);
}
// What the lesson said about the move that was just played.
const said = (ply) => t.it.steps.find((st, i) => i && ply <= st.ply && ply > st.ply - st.sans.length)?.text || '';

export function lessonMove(uci) {
  const p = t?.play;
  if (!p || p.over || t.chess.turn() !== t.it.color) return;
  const want = p.asked[p.at];
  if (uci === want.uci) {
    if (!p.missed) p.first++;
    p.at++;
    t.chess.move(uciToMove(uci));
    p.say = { cls: 'ok', text: `${want.san}. ${said(want.ply + 1)}` };
    return turn();
  }
  const san = new Chess(want.fen).move(uciToMove(uci)).san;
  const here = mastersAt(db, want.fen), m = here?.moves.find((x) => x.uci === uci);
  // Another good move isn't a mistake: it only isn't this lesson.
  if (rankOf(here, uci) === 'main' || (m?.share >= OTHER.share && m.games >= OTHER.games)) p.say = { cls: '', text: `Masters play ${san} here too, in ${percent(m.share)} of games. This lesson goes another way.` };
  else { p.missed = true; p.say = { cls: 'no', text: `${san} is not the move here. Try again.` }; }
  draw([], { [uci.slice(2, 4)]: 'tried' });
  render();
}
function show() {
  const p = t?.play;
  if (!p || p.over) return;
  const want = p.asked[p.at];
  p.missed = p.shown = true;
  p.say = { cls: '', text: `The move is ${want.san}. Play it on the board.` };
  draw([[want.uci.slice(0, 2), want.uci.slice(2, 4)]]);
  render();
}

/* ---------- The words ---------- */
const p = (html, cls = '') => (html ? `<p${cls && ` class="${cls}"`}>${html}</p>` : '');
const creditHtml = ({ studies, wiki }) => {
  const all = [...studies.map((id) => { const [title, by, about] = LESSON_STUDIES[id] || STUDIES[id]; return `<a href="https://lichess.org/study/${id}" target="_blank" rel="noopener">${esc(`${title} ${by} on ${about}`)}</a>`; }),
    ...wiki.map((w) => `<a href="${w.url}" target="_blank" rel="noopener">Wikipedia on ${esc(w.about)}</a>`)];
  return all.length ? `<p class="ll-src">Learn more: ${all.join(', ')}.</p>` : '';
};
// Other tries for White from the position before this step, with how often masters choose them.
function forksHtml(list) {
  const done = allDone();
  return `<ul class="ll-forks">${list.map((f) => {
    const before = t.it.steps[f.step].fen, san = f.side.name.split(' ').pop();
    const m = isAsked(before) ? null : mastersAt(db, before)?.moves.find((x) => x.san === san);
    return `<li><a href="${learnHref(f.key)}"><b>${esc(f.side.name)}</b> <span>${esc(f.side.line)}${m ? `, ${percent(m.share)}` : ''}${done[f.key] ? '. Done' : ''}</span></a></li>`;
  }).join('')}</ul>`;
}

function render() {
  if (!t) return;
  const { it, play: q, step } = t;
  const back = $('ol-panel').querySelector('.back');
  back.textContent = `${it.opening.name} lessons`;
  back.setAttribute('href', learnHref(it.opening.id));
  const st = it.steps[Math.min(step, it.steps.length - 1)];
  const moves = movesText(q ? t.chess.history() : it.moves.slice(0, st.ply), 0);
  const main = it.side ? `${it.opening.id}.${it.lesson.id}` : null, next = nextLesson(it.key);
  const onward = main ? `<a class="txt" href="${learnHref(main, it.lesson && lessonAt(main).forks.find((f) => f.key === it.key).step + 1)}">Back to the main line</a>` : next ? `<a class="txt" href="${learnHref(next)}">Next: ${esc(lessonAt(next).name)}</a>` : `<a class="txt" href="${learnHref(it.opening.id)}">All lessons</a>`;
  let head, body, acts, place;
  if (q?.over) {
    const all = q.asked.length;
    place = 'From memory';
    head = q.first === all ? 'You know it by heart' : `${q.first} of ${all} from memory`;
    body = p(q.first === all ? `All ${all} moves at the first try.` : 'Play it once more, and the rest will stick.') + p(`<b>What to play for:</b> ${esc(it.end)}`);
    acts = q.first === all ? `<a class="btn primary" href="${lineHref(it.color, it.moves.slice(0, it.steps[0].ply || 2))}">Practice against masters' replies</a>${onward}` : `<button type="button" id="ll-play" class="btn primary">Play it once more</button>${onward}`;
  } else if (q) {
    const yours = t.chess.turn() === it.color;
    place = `From memory: move ${Math.min(q.at + 1, q.asked.length)} of ${q.asked.length}`;
    head = yours ? 'Your move' : 'White\'s move…';
    body = p(esc(q.say?.text || 'Play the moves from the lesson.'), q.say ? `status ${q.say.cls}` : '');
    acts = `<button type="button" id="ll-show" class="txt"${yours && !q.shown ? '' : ' disabled'}>Show the move</button><button type="button" id="ll-read" class="txt">Read it again</button>`;
  } else if (atEnd()) {
    place = 'The end of the lesson';
    head = 'What to play for';
    body = p(esc(it.end));
    acts = `<button type="button" id="ll-play" class="btn primary">Play it from memory</button>${onward}`;
  } else {
    const forks = it.forks.filter((f) => f.step === step - 1);
    place = `Step ${step + 1} of ${it.steps.length + 1}`;
    head = step ? movesText(st.sans, st.ply - st.sans.length) : it.side ? it.side.name : it.lesson.id === 'basics' ? it.lesson.name : `The ${it.lesson.name}`.replace(/^The (?=\d|Bb5)/, '');
    body = p(esc(st.text)) + (forks.length ? p('White also plays:', 'll-also') + forksHtml(forks) : '');
    acts = `<button type="button" id="ll-next" class="btn primary">Next</button><button type="button" id="ll-prev" class="txt"${step ? '' : ' disabled'}>Back</button>`;
  }
  $('ol-about').innerHTML = `<div class="desk-top rest"><h2>${esc(it.name)}</h2>${moves ? `<p class="ol-moves">${esc(moves).replace(/O-O(-O)?/g, '<span class="nb">$&</span>')}</p>` : ''}
      <p>${place}</p>${!q && atEnd() && it.forks.length ? `<p>Sidelines: ${it.forks.map((f) => `<a class="nb" href="${learnHref(f.key)}">${esc(f.side.name)}</a>`).join(', ')}</p>` : ''}</div>${followText()}${(q ? q.over : atEnd()) ? creditHtml(it) : ''}`;
  $('ol-say').innerHTML = `<div class="card${q?.over ? ' over ok' : ''}" aria-live="polite"><h2 class="say">${esc(head)}</h2>${body}<div class="acts">${acts}</div></div>`;
}
