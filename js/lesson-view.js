// The lessons in Opening practice: the page where you pick your setup, and the board where the other side
// plays a lesson and you find your moves from the idea behind them, then once more from memory. The text and
// rules: js/opening-lessons.js. It borrows the board and the panel of js/opening-practice-view.js.
import { Chess } from './vendor/chess.js';
import { getEngine } from './engine.js';
import { playSound } from './sound.js';
import { miniBoardHtml } from './lounge.js';
import { movesText } from './openings.js';
import { uciToMove, winPct } from './analyzer.js';
import { scoreText } from './review.js';
import { coachFor } from './coach.js';
import { coachWords, plainWords } from './coach-links.js';
import { bookBest } from './opening-book.js';
import { mastersAt, rankOf, percent } from './master-moves.js';
import { isAsked } from './master-table.js';
import { loadGames } from './master-games.js';
import { STUDIES } from './opening-theory.js';
import { setWin, waitWin, showWinBar } from './winbar.js';
import { followHtml, lineHref, costWords } from './opening-practice.js';
import { saveLast, dropLast } from './last.js';
import { LESSON_STUDIES, lessonAt, learnHref, yourMoves, allDone, saveLesson, doneText, setupOf, pickSetup, planOf, nextLesson, foeOf } from './opening-lessons.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DEPTH = 12;
const OTHER = { share: 0.02, games: 20 }; // a move masters choose this often is another way to play, not a mistake
const STEP_MS = 420; // between two moves that play themselves
const ROWS = 6; // moves in the list next to the board

let board = null;
let data = null; // { db, book }
// The lesson on the board: { it, step, phase, chess, play, tried, follow, win }.
// step: which of the lesson's moves you are at. phase: 'ask' (yours to find), 'said' (found), 'shown', 'told'
// (a move of theirs alone) or 'end'. play: the run from memory. tried: a move that wasn't it, still on the board.
let t = null;
let token = 0;

export const lessonActive = () => !!t;
export function closeLesson() { token++; t = null; delete $('ol-panel').dataset.clear; }

/* ---------- Picking a setup ---------- */
const lessonOf = (o, id) => lessonAt(`${o.id}.${id}`);
const pictureOf = (o, { id, look }) => { const st = lessonOf(o, id).steps[look]; return miniBoardHtml(st.fen, o.color, st.last); };

// The way in, at the top of Opening practice.
export function learnHtml(o) {
  const done = allDone(), setup = setupOf(o), plan = planOf(o, setup), n = plan.filter((x) => done[x.key]).length;
  return `<section class="es ll-in" aria-label="Learn the ${esc(o.name)}">
    <div class="es-head"><h2>Learn the ${esc(o.name)}</h2><p>Pick a setup. The other side plays, you find each move from the idea behind it, and you see which master games you are following.</p>
      <p class="acts"><a class="btn primary" href="${learnHref(o.id)}">${!n ? 'Start learning' : n < plan.length ? 'Go on learning' : 'See the lessons'}</a></p>${n ? `<p class="es-done">${n} of ${plan.length} done</p>` : ''}</div>
    <a class="es-board" href="${learnHref(o.id)}" tabindex="-1" aria-hidden="true">${pictureOf(o, setup)}</a></section>`;
}

const shareText = (share) => percent(share).replace('under', 'Under');
function planRow({ key, share }, next, done) {
  const { lesson: l } = lessonAt(key), wide = share >= 0.15, w = (100 * share).toFixed(1);
  return `<li><a href="${learnHref(key)}"><span class="ll-what"><b>${esc(l.name)}</b><small>${esc(l.line)}</small></span>
      <span class="ll-bar"><i style="width:${w}%">${wide ? shareText(share) : ''}</i>${wide ? '' : `<em>${shareText(share)}</em>`}</span>
      <span class="ll-did">${doneText(done[key]) || (key === next ? '<u>Start</u>' : '')}</span></a></li>`;
}
// The page of one opening: its setups, and the lessons for the one you picked. The first setup is the one to
// start with: it is bigger than the others, because a beginner can't tell them apart yet.
export function showSetups(o, db) {
  const at = $('ol-gallery'), done = allDone(), setup = setupOf(o), plan = planOf(o, setup, db);
  const next = plan.find((x) => !done[x.key])?.key || null, l = lessonOf(o, setup.id).lesson, nextName = next && lessonAt(next).lesson.name;
  const practice = (cls) => `<a class="${cls}" href="${lineHref(o.color, o.line)}">Practice against masters' replies</a>`;
  const pick = (x) => {
    const { lesson } = lessonOf(o, x.id);
    return `<button type="button" data-setup="${x.id}" aria-pressed="${x === setup}"><span class="ll-pic" aria-hidden="true">${pictureOf(o, x)}</span><span class="ll-name">${x === o.setups[0] ? '<em>Start here</em>' : ''}<b>${esc(lesson.name)}</b><small>${esc(lesson.line)}</small></span></button>`;
  };
  at.innerHTML = `<header class="ll-hero"><a class="back" href="#lines">All openings</a><h1>${esc(o.name)}</h1>
      <p class="lede">You need one setup, and the lessons follow from it. If you can't choose, start with the big one.</p>
      <div class="ll-setups" role="group" aria-label="Setups">${pick(o.setups[0])}<div class="ll-rest">${o.setups.slice(1).map(pick).join('')}</div></div></header>
    <section class="ll-plan" aria-label="Your plan"><div><h2>Your plan with the ${esc(l.name)}</h2><p>${plan.length} short lessons. The bars show how many master games go that way when you play this.</p>
        ${next ? `<a class="btn primary" href="${learnHref(next)}">${next === plan[0].key ? 'Start with the first moves' : `Next: ${esc(nextName)}`}</a>${practice('txt')}` : practice('btn primary')}</div>
      <ul>${plan.map((x) => planRow(x, next, done)).join('')}</ul></section>`;
  at.querySelector('.ll-setups').onclick = (e) => {
    const id = e.target.closest('[data-setup]')?.dataset.setup;
    if (!id) return;
    pickSetup(o, id);
    showSetups(o, db);
    at.querySelector(`[data-setup="${id}"]`).focus({ preventScroll: true });
  };
}

/* ---------- On the board ---------- */
const foe = () => foeOf(t.it.opening);
const lastStep = () => t.it.steps.length - 1;
const stepNow = () => t.it.steps[t.step + 1]; // the first of the steps is only the start
const yours = () => !t.tried && t.chess.turn() === t.it.color && (t.play ? !t.play.over : t.phase === 'ask');

export function initLesson(theBoard) {
  board = theBoard;
  const next = () => { if (t.phase === 'said' || t.phase === 'shown' || t.phase === 'told') go(t.step + 1); };
  // Back over your answer first, then to the step before it.
  const prev = () => { if (t.tried) retry(); else if (t.phase === 'said' || t.phase === 'shown') go(t.step, { quiet: true }); else go(t.step - 1, { found: true }); };
  $('ol-panel').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!t || !id) return;
    ({ 'll-next': next, 'll-prev': prev, 'll-try': retry, 'll-hint': hint, 'll-play': play, 'll-show': show, 'll-read': () => { t.play = null; go(0); } }[id])?.();
  });
  addEventListener('keydown', (e) => {
    if (!t || t.play || $('view-lines').hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
    const by = { ArrowRight: next, ArrowLeft: prev }[e.key];
    if (by) { e.preventDefault(); by(); }
  });
}

// Called by the router. Coming back to where you were, from a master game for example, finds it as you left it.
export function openLesson({ lesson, step }, loaded) {
  data = loaded;
  const same = t?.it.key === lesson.key;
  if (!same) {
    token++;
    t = { it: lesson, step: -1, phase: '', chess: new Chess(), play: null, tried: null, follow: null, win: null };
    delete $('ol-board').parentElement.dataset.won;
    setWin('lines', null, { color: lesson.color });
  }
  $('ol-panel').dataset.clear = '';
  showWinBar('lines');
  if (same && (t.play || step === t.step)) { draw(); render(); rate(t.chess.fen()); return; }
  t.play = null;
  go(step, { quiet: !step ? false : true });
}

const setUp = (moves) => { const c = new Chess(); moves.forEach((m) => c.move(m)); return c; };
const lastUci = () => t.chess.history({ verbose: true }).at(-1)?.lan ?? null;

// For Continue on Practice: this lesson, or the one after it once this one is done.
let kept = '';
function keep(step) {
  const { it } = t, over = step === lastStep(), main = it.side ? `${it.opening.id}.${it.lesson.id}` : null;
  const plan = planOf(it.opening, setupOf(it.opening), data.db), next = over ? main || nextLesson(it.key, plan, { ...allDone(), [it.key]: 1 }) : null;
  if (over && !next) return dropLast(kept);
  const l = over ? lessonAt(next) : it, st = l.steps[over ? 0 : step];
  kept = learnHref(l.key, over ? 0 : step);
  saveLast({ kind: 'lesson', title: `${it.opening.name}: ${l.name}`, text: over || !step ? 'This lesson is next.' : `You left this lesson at move ${step + 1} of ${lastStep()}.`, href: kept, fen: st.fen, color: l.color, move: st.last });
}

// To a move of the lesson. They play first, then it is up to you. quiet: their move is there already.
// found: with your answer on the board as well.
function go(step, { quiet = false, found = false } = {}) {
  const { it } = t;
  if (step < 0 || step > lastStep()) return;
  const mine = ++token;
  t.step = step; t.tried = null; t.win = null;
  history.replaceState(null, '', learnHref(it.key, step));
  keep(step);
  if (step === lastStep()) {
    t.phase = 'end';
    t.chess = setUp(it.moves);
    saveLesson(it.key);
    if (!quiet) playSound('solved');
    return stand();
  }
  const st = stepNow(), { ask } = st;
  t.phase = !ask ? 'told' : found ? 'said' : 'ask';
  const upTo = ask && !found ? ask.ply : st.ply;
  const whites = !quiet && !found && upTo > st.ply - st.sans.length; // a move of theirs to see first
  t.chess = setUp(it.moves.slice(0, whites ? upTo - 1 : upTo));
  if (!whites) return stand();
  draw(); render(); waitWin('lines');
  setTimeout(() => {
    if (mine !== token || !t) return;
    t.chess.move(it.moves[upTo - 1]);
    stand();
  }, STEP_MS);
}
// The position on the board is the one to look at now.
function stand() {
  token++;
  draw();
  follow(t.chess.fen());
  render();
  rate(t.chess.fen());
}

// The arrows and marks that belong to where you are.
function draw(marks = {}, arrows = null) {
  const st = stepNow();
  const own = t.play || t.tried || t.phase === 'end' ? [] : t.phase === 'ask' ? (t.chess.history().length === st.ask.ply ? st.ask.arrows : []) : st.arrows;
  if (t.tried) marks = { [t.tried.to]: 'tried', ...marks };
  board.set({ chess: t.chess, orientation: t.it.color, lastMove: lastUci(), marks, arrows: arrows || own, locked: !yours() });
}

// The master games that went through this position. Their names come a moment later.
function follow(fen) {
  const here = mastersAt(data.db, fen);
  const mine = (t.follow = { count: here?.games || 0, ply: t.chess.history().length, games: here ? t.follow?.games || [] : [], hide: isAsked(fen) });
  if (here) loadGames(fen).catch((e) => { console.warn(e); return []; }).then((games) => { mine.games = games; if (t?.follow === mine) render(); });
}
const followText = () => (!t.follow ? '' : t.follow.count ? followHtml(t.follow.hide ? { ...t.follow, games: [] } : t.follow, 'play') : '<section class="ol-follow"><h3>Too few master games went this way</h3></section>');

// Stockfish's number for the bar. Resolves to your winning chances, or null.
async function rate(fen) {
  const mine = token;
  waitWin('lines');
  try {
    const top = (await (await getEngine()).analyse(fen, { depth: DEPTH })).lines[0];
    if (!top || mine !== token || !t) return null;
    const turn = fen.split(' ')[1], { color } = t.it;
    const win = turn === color ? winPct(top) : 100 - winPct(top);
    if (!t.tried) t.win = win; else t.tried.reply = top.pv?.[0];
    setWin('lines', win, { color, score: scoreText({ lines: [top] }, turn) });
    return win;
  } catch (e) { console.warn(e); return null; }
}

/* ---------- Your move ---------- */
const wanted = () => (t.play ? t.play.asked[t.play.at] : stepNow()?.ask);

export function lessonMove(uci) {
  if (!t || !yours()) return;
  const want = wanted();
  if (uci !== want.uci) return miss(want, uci);
  if (t.play) {
    const { play: p } = t;
    if (!p.missed) p.first++;
    p.at++;
    t.chess.move(uciToMove(uci));
    p.say = `${want.san}. ${t.it.steps.find((st) => st.ask?.ply === want.ply)?.text || ''}`;
    return turn();
  }
  found('said');
}
function found(phase) {
  t.phase = phase; t.tried = null;
  t.chess = setUp(t.it.moves.slice(0, stepNow().ply));
  stand();
}

// Not the move of the lesson. Another good one isn't a mistake; for the rest the coach says what is wrong.
function miss(want, uci) {
  const m = t.chess.move(uciToMove(uci)), here = mastersAt(data.db, want.fen), theirs = here?.moves.find((x) => x.uci === m.lan);
  const good = rankOf(here, m.lan) === 'main' || (theirs?.share >= OTHER.share && theirs.games >= OTHER.games);
  t.tried = { want, uci: m.lan, san: m.san, to: m.to, before: t.win, good, share: theirs?.share, words: null, cost: '' };
  if (t.play && !good) t.play.missed = true;
  token++;
  draw();
  render();
  weigh(t.tried);
}
async function weigh(tried) {
  const { want, uci, san, good } = tried;
  const after = await rate(t.chess.fen());
  if (t?.tried !== tried || good) return;
  const before = tried.before ?? await chanceAt(want.fen); // played before Stockfish was done
  if (t?.tried !== tried) return;
  tried.cost = costWords(before, after) || ' ';
  if (tried.reply) { // and why: what they do about it
    tried.answer = new Chess(t.chess.fen()).move(uciToMove(tried.reply)).san;
    draw({}, [[tried.reply.slice(0, 2), tried.reply.slice(2, 4)]]);
  }
  render();
  try {
    tried.words = await coachFor({ fen: want.fen, best: want.uci, playedUci: uci, playedSan: san, by: 'You', foe: 'your opponent', bestWin: before, book: bookBest(data.book, want.fen, want.uci) }, await getEngine());
  } catch (e) { console.warn(e); }
  if (t?.tried === tried) render();
}
async function chanceAt(fen) {
  try { const top = (await (await getEngine()).analyse(fen, { depth: DEPTH })).lines[0]; return top ? winPct(top) : null; } catch { return null; }
}
function retry() {
  if (!t?.tried) return;
  t.chess.undo();
  if (t.win != null) setWin('lines', t.win, { color: t.it.color });
  t.tried = null;
  stand();
}
// Which piece it is, without saying where it goes.
function hint() {
  if (!t || !yours()) return;
  if (t.play) t.play.missed = true;
  draw({ [wanted().uci.slice(0, 2)]: 'hint' });
}
function show() {
  if (!t || t.play?.over) return;
  if (t.tried) { t.chess.undo(); t.tried = null; }
  if (!t.play) return found('shown');
  const want = wanted(), { play: p } = t;
  p.missed = p.shown = true;
  p.say = `The move is ${want.san}. Play it on the board.`;
  stand();
  draw({}, [[want.uci.slice(0, 2), want.uci.slice(2, 4)]]);
}

/* ---------- From memory ---------- */
function play() {
  const { it } = t;
  t.play = { asked: yourMoves(it), at: 0, first: 0, missed: false, shown: false, say: null, over: false };
  t.phase = ''; t.tried = null;
  t.chess = setUp(it.moves.slice(0, it.steps[0].ply));
  delete $('ol-board').parentElement.dataset.won;
  turn();
}
// Their move from the lesson, if it is their turn; then it is up to you.
function turn() {
  const { it, play: p } = t;
  const ply = t.chess.history().length;
  p.over = p.at === p.asked.length;
  p.missed = p.shown = false;
  if (p.over) {
    saveLesson(it.key, { first: p.first, asked: p.asked.length });
    playSound('solved');
    if (p.first === p.asked.length) $('ol-board').parentElement.dataset.won = '';
  }
  stand();
  if (p.over || t.chess.turn() === it.color) return;
  const mine = token;
  setTimeout(() => {
    if (mine !== token || !t?.play) return;
    t.chess.move(it.moves[ply]);
    turn();
  }, STEP_MS);
}

/* ---------- The words ---------- */
const p = (html, cls = '') => (html ? `<p${cls && ` class="${cls}"`}>${html}</p>` : '');
const button = (id, text, { main = false, off = false } = {}) => `<button type="button" id="${id}" class="${main ? 'btn primary' : 'txt'}"${off ? ' disabled' : ''}>${text}</button>`;
const creditHtml = ({ studies, wiki }) => {
  const all = [...studies.map((id) => { const [title, by, about] = LESSON_STUDIES[id] || STUDIES[id]; return `<a href="https://lichess.org/study/${id}" target="_blank" rel="noopener">${esc(`${title} ${by} on ${about}`)}</a>`; }),
    ...wiki.map((w) => `<a href="${w.url}" target="_blank" rel="noopener">Wikipedia on ${esc(w.about)}</a>`)];
  return all.length ? `<p class="ll-src">Learn more: ${all.join(', ')}.</p>` : '';
};
// Other tries for them at this move, with how often masters choose them.
function forksHtml(list) {
  const done = allDone();
  return `<div class="ll-forks"><p>${foe()} also plays:</p><ul>${list.map((f) => {
    const before = t.it.steps[f.step].fen, san = f.side.name.split(' ').pop();
    const m = isAsked(before) ? null : mastersAt(data.db, before)?.moves.find((x) => x.san === san);
    return `<li><a href="${learnHref(f.key)}"><b>${esc(f.side.name)}</b> <span>${esc(f.side.line)}${m ? `, ${percent(m.share)}` : ''}${done[f.key] ? '. Done' : ''}</span></a></li>`;
  }).join('')}</ul></div>`;
}
// The last moves in two columns, with an empty box where yours goes.
const BOX = '<i aria-label="Your move"></i>';
function listHtml(sans, ask) {
  const rows = [];
  for (let i = 0; i < sans.length + (ask ? 1 : 0); i += 2) rows.push([i / 2 + 1, sans[i], sans[i + 1]]);
  if (!rows.length) return '';
  return `<ol class="ll-moves" start="${Math.max(1, rows.length - ROWS + 1)}">${rows.slice(-ROWS).map(([n, w, b], i, r) => `<li><span>${n}.</span>${w ? `<b>${esc(w)}</b>` : BOX}${b ? `<b>${esc(b)}</b>` : ask && w && i === r.length - 1 ? BOX : ''}</li>`).join('')}</ol>`;
}

// What to say about a move that wasn't it.
function triedWords({ san, good, share, words, cost, want, answer }, task) {
  if (good) return { head: `${san} is good too`, body: p(`Masters play it in ${percent(share)} of games here. This lesson goes another way.`) + p(task && `<b>${esc(task)}</b>`) };
  const said = words && coachWords(words, want.fen, { best: false });
  return { head: `Not ${san}`, body: p(said ? plainWords(said) : '') + p(esc(cost ? `${cost}${answer ? ` ${foe()}'s best answer is ${answer}.` : ''}`.trim() : 'Stockfish is checking what it costs…')) + p(task && `<b>${esc(task)}</b>`) };
}

function render() {
  if (!t) return;
  const { it, play: q, step, phase, tried } = t;
  const back = $('ol-panel').querySelector('.back');
  back.textContent = it.opening.name;
  back.setAttribute('href', learnHref(it.opening.id));
  const st = stepNow(), main = it.side ? `${it.opening.id}.${it.lesson.id}` : null;
  const next = main ? null : nextLesson(it.key, planOf(it.opening, setupOf(it.opening), data.db), allDone());
  const onward = main ? `<a class="txt" href="${learnHref(main, lessonAt(main).forks.find((f) => f.key === it.key).step)}">Back to the main line</a>` : next ? `<a class="txt" href="${learnHref(next)}">Next: ${esc(lessonAt(next).name)}</a>` : `<a class="txt" href="${learnHref(it.opening.id)}">All lessons</a>`;
  const waiting = t.chess.turn() !== it.color; // their move is on its way
  let head, body, acts, place, forks = [];
  if (q?.over) {
    const all = q.asked.length;
    place = 'From memory';
    head = q.first === all ? 'You know it by heart' : `${q.first} of ${all} from memory`;
    body = p(q.first === all ? `All ${all} moves at the first try.` : 'Play it once more, and the rest will stick.') + p(`<b>What to play for:</b> ${esc(it.end)}`);
    acts = q.first === all ? `<a class="btn primary" href="${lineHref(it.color, it.moves.slice(0, it.steps[0].ply || 2))}">Practice this opening</a>${onward}` : `${button('ll-play', 'Play it once more', { main: true })}${onward}`;
  } else if (tried) {
    place = q ? `From memory: move ${q.at + 1} of ${q.asked.length}` : `Move ${step + 1} of ${lastStep()}`;
    ({ head, body } = triedWords(tried, q ? '' : st.ask.task));
    acts = button('ll-try', 'Try again', { main: true }) + button('ll-show', 'Show me');
  } else if (q) {
    place = `From memory: move ${Math.min(q.at + 1, q.asked.length)} of ${q.asked.length}`;
    head = waiting ? `${foe()}'s move…` : 'Your move';
    body = p(esc(q.say || 'Play the moves from the lesson.'), q.say && !q.shown ? 'status ok' : '');
    acts = button('ll-hint', 'Hint', { off: waiting || q.shown }) + button('ll-show', 'Show me', { off: waiting || q.shown }) + button('ll-read', 'Back to the lesson');
  } else if (phase === 'end') {
    place = 'The end of the lesson';
    head = 'What to play for';
    body = p(esc(it.end));
    acts = button('ll-play', 'Play it from memory', { main: true }) + onward;
    forks = it.forks;
  } else {
    place = `Move ${step + 1} of ${lastStep()}`;
    forks = it.forks.filter((f) => f.step === step);
    if (phase === 'ask') {
      head = waiting ? `${foe()}'s move…` : 'Your move';
      body = p(esc([step ? '' : it.steps[0].text, st.ask.theirs].filter(Boolean).join(' '))) + p(`<b>${esc(st.ask.task)}</b>`);
      acts = button('ll-hint', 'Hint', { off: waiting }) + button('ll-show', 'Show me', { off: waiting }) + (step ? button('ll-prev', 'Back') : '');
    } else {
      const yoursNow = st.ask && movesText([st.ask.san], st.ask.ply);
      head = !st.ask ? movesText(st.sans, st.ply - st.sans.length) : phase === 'said' ? `Yes, ${yoursNow}` : yoursNow;
      body = p(esc(st.text));
      acts = button('ll-next', 'Next', { main: true }) + button('ll-prev', 'Back');
    }
  }
  const had = document.activeElement?.id;
  // Above the words what this is; the moves, the other tries and the master games go under the buttons.
  $('ol-about').innerHTML = `<div class="desk-top rest"><h2>${esc(it.name)}</h2><p class="ll-place">${place}</p></div>`;
  $('ol-more').innerHTML = `<div class="ll-more">${listHtml(t.chess.history(), !tried && !waiting && (phase === 'ask' || (q && !q.over)))}${forks.length ? forksHtml(forks) : ''}${followText()}${(q ? q.over : phase === 'end') ? creditHtml(it) : ''}</div>`;
  $('ol-say').innerHTML = `<div class="card${q?.over ? ' over ok' : ''}" aria-live="polite"><h2 class="say">${esc(head)}</h2>${body}<div class="acts">${acts}</div></div>`;
  // Drawn over, a button would lose the keyboard: it stays with the same one, or goes to the main one.
  if (had?.startsWith('ll-')) ($(had) && !$(had).disabled ? $(had) : $('ol-say').querySelector('.btn.primary'))?.focus({ preventScroll: true });
}
