// The Opening practice page: pick an opening, play your side against the replies masters choose, and
// have the coach step in when you leave the book. Or just look around, move by move.
// The page behind the board is the evaluation bar, as on Train. Rules: js/opening-practice.js.
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { playSound } from './sound.js';
import { miniBoardHtml, positionAfter } from './lounge.js';
import { yourPlay } from './your-play.js';
import { openingStats, movesText } from './openings.js';
import { uciToMove, winPct } from './analyzer.js';
import { scoreText } from './review.js';
import { coachFor } from './coach.js';
import { coachWords } from './coach-links.js';
import { loadBook, bookAt, bookBest } from './opening-book.js';
import { openingPlan } from './opening-theory.js';
import { loadMasters, mastersAt } from './master-moves.js';
import { mastersHtml, creditHtml, isAsked } from './master-table.js';
import { loadGames } from './master-games.js';
import { setWin, waitWin, showWinBar } from './winbar.js';
import { openings, learnHref, readLearn } from './opening-lessons.js';
import { initLesson, openLesson, closeLesson, lessonActive, lessonMove, learnHtml, lessonsHtml, previewLesson } from './lesson-view.js';
import { yourLines, otherLines, lineHref, readHref, stateOf, replyIn, answerTo, costWords, followHtml, newRun, tally, endWords, runsOf, saveRun, runText } from './opening-practice.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SIDE = { w: 'White', b: 'Black' };
const DEPTH = 12;
const REPLY_MS = 350; // a moment to see your own move before the answer comes

let board = null;
let data = null; // { db, book }
let s = null; // the opening on the board, see start()
let left = null; // { s, at }: the practice someone left to look at a master game, and its address
let token = 0; // a newer position makes an older search's answer void

export function initLines() {
  board = new Board($('ol-board'), { onMove: (uci) => (lessonActive() ? lessonMove(uci) : userMove(uci)) });
  initLesson(board);
  for (const type of ['pointerover', 'focusin']) $('ol-gallery').addEventListener(type, (e) => previewLesson(e.target));
  $('ol-panel').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!s || !b) return;
    if (b.dataset.master) return pick(b.dataset.master);
    ({ 'ol-try': tryAgain, 'ol-show': show, 'ol-back': back, 'ol-again': () => start(s), 'ol-look': () => look(true), 'ol-from': () => look(false) }[b.id])?.();
  });
  $('ol-play').addEventListener('click', (e) => { if (e.target.closest('.ol-follow a')) left = { s, at: location.hash }; });
  addEventListener('keydown', (e) => {
    if (!s?.see || $('view-lines').hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.key !== 'ArrowLeft') return;
    e.preventDefault(); back();
  });
}

async function getData() {
  if (!data) {
    const [db, book] = await Promise.all([loadMasters(), loadBook()]);
    data = { db, book };
  }
  return data;
}

// Words in place of the page until the master games are here.
function fill(onBoard, html) {
  $('ol-about').innerHTML = '';
  $(onBoard ? 'ol-say' : 'ol-gallery').innerHTML = onBoard ? `<div class="card">${html}</div>` : html;
}

// Called by the router with what follows "#lines/".
export async function showLines(arg, rest) {
  const learn = readLearn(arg, rest); // the lessons of an opening, or one of them
  const want = learn?.lesson ? learn : readHref(arg, rest);
  const kept = left?.at === location.hash ? left.s : null;
  left = null;
  $('ol-gallery').hidden = !!want;
  $('ol-play').hidden = !want;
  if (want && kept && kept === s) { draw(s.tried ? { [last().to]: 'tried' } : {}); return render(); } // back from a game: go on where you were
  token++;
  $('ol-gallery').toggleAttribute('data-lessons', !!learn);
  if (!want || learn) s = null;
  if (!learn?.lesson) { closeLesson(); const back = $('ol-panel').querySelector('.back'); back.textContent = 'All openings'; back.setAttribute('href', '#lines'); }
  const mine = token;
  if (!data) fill(want, '<p class="mm-none">Getting the master games…</p>');
  try { await getData(); } catch (e) {
    console.warn(e);
    if (mine === token) fill(want, '<p class="status no">The master games did not load. Check your connection and open this page again.</p>');
    return;
  }
  if (mine !== token || $('view-lines').hidden) return;
  if (learn?.lesson) openLesson(learn, data.db);
  else if (learn) $('ol-gallery').innerHTML = lessonsHtml(learn.opening);
  else if (want) start(want); else renderGallery();
}

/* ---------- Picking an opening ---------- */
// The lessons of an opening from your side of it, or null.
const lessonsFor = (o) => openings.find((x) => x.color === o.color && o.name.split(':')[0] === x.name) || null;
function cardHtml(o) {
  const learn = lessonsFor(o);
  const { fen, lastMove } = positionAfter(o.line);
  const run = runsOf(o.color, o.line);
  return `<article class="mcard ol-card"><a href="${learn ? learnHref(learn.id) : lineHref(o.color, o.line)}" class="mcard-link" aria-label="${learn ? 'Learn and practice' : 'Practice'} the ${esc(o.name)} as ${SIDE[o.color]}">
      <div class="mboard" aria-hidden="true">${miniBoardHtml(fen, o.color, lastMove)}</div>
      <div class="mcard-body"><h3>${esc(o.name)}</h3>
        <p class="meta">As ${SIDE[o.color]}${o.games ? ` · ${o.games} game${o.games === 1 ? '' : 's'}, ${o.score}% score` : ''}</p>
        <p class="meta">${learn && !run ? 'Lessons and practice' : runText(run)}</p></div>
    </a></article>`;
}

function renderGallery() {
  const { games, puzzles } = yourPlay('all');
  const yours = yourLines(data.book, openingStats(games, puzzles));
  const others = otherLines(yours);
  const group = (title, list) => (list.length ? `<section class="eg-group" aria-label="${title}"><div class="eg-group-head"><h2>${title}</h2></div><div class="mgrid">${list.map(cardHtml).join('')}</div></section>` : '');
  $('ol-gallery').innerHTML = `${openings.map(learnHtml).join('')}${group('Your openings', yours)}${group(yours.length ? 'More to try' : 'Openings to start with', others)}
    <p class="ol-free"><a class="txt u" href="${lineHref('w', [], true)}">Look around from the first move</a></p>${creditHtml(data.db)}`;
}

/* ---------- On the board ---------- */
function start({ color, line, see = false }) {
  token++;
  const chess = new Chess();
  for (const san of line) chess.move(san);
  // say: { cls, text, coach } about your last move. tried: a move out of the book, still on the board.
  s = { color, line, see, chess, run: newRun(), say: null, tried: null, shown: false, over: false, win: null, saved: null, follow: null };
  delete $('ol-board').parentElement.dataset.won;
  setWin('lines', null, { color });
  showWinBar('lines');
  go();
}

const last = () => s.chess.history({ verbose: true }).at(-1);
const nameNow = () => { for (const m of s.chess.history({ verbose: true }).reverse()) { const b = bookAt(data.book, m.after); if (b) return b.name; } return s.line.length ? 'This opening' : 'The first move'; };

function draw(marks = {}) {
  const locked = !s.see && (s.over || !!s.tried || s.chess.turn() !== s.color);
  board.set({ chess: s.chess, orientation: s.color, lastMove: last()?.lan ?? null, marks, locked });
}

// A position to play from: the opponent answers first when it is their turn.
function go() {
  s.tried = null;
  s.shown = false;
  const fen = s.chess.fen();
  const state = s.see ? 'see' : stateOf(data.db, fen, s.color);
  if (state === 'end') return end();
  follow(fen);
  draw();
  render();
  rate(fen);
  if (state !== 'reply') return;
  const mine = token;
  setTimeout(() => {
    if (mine !== token || !s) return;
    const r = replyIn(data.db, fen);
    s.chess.move(uciToMove(r.uci));
    token++;
    go();
  }, REPLY_MS);
}

// The master games that went through this position: how many, and the names of a few. The names come
// a moment later; until then the ones from the move before stay.
function follow(fen) {
  const here = mastersAt(data.db, fen);
  const mine = (s.follow = { fen, count: here?.games || 0, ply: s.chess.history().length, games: here ? s.follow?.games || [] : [] });
  if (!here) return;
  loadGames(fen).catch((e) => { console.warn(e); return []; }).then((games) => { mine.games = games; if (s?.follow === mine) render(); });
}
// Where a game goes next would answer a puzzle you haven't solved, so then only the count is shown.
const following = (how) => followHtml(s.follow && isAsked(s.follow.fen) ? { ...s.follow, games: [] } : s.follow, how);

// Stockfish's number for the bar. Resolves to your winning chances, or null.
async function rate(fen) {
  const mine = token;
  waitWin('lines');
  try {
    const top = (await (await getEngine()).analyse(fen, { depth: DEPTH })).lines[0];
    if (!top) return null;
    const turn = fen.split(' ')[1];
    const win = turn === s?.color ? winPct(top) : 100 - winPct(top);
    if (mine === token && s) { s.win = win; setWin('lines', win, { color: s.color, score: scoreText({ lines: [top] }, turn) }); }
    return win;
  } catch (e) { console.warn(e); return null; }
}

function end() {
  s.over = true;
  draw();
  rate(s.chess.fen());
  s.saved = saveRun(s.color, s.line, s.run);
  if (s.run.asked) { playSound('solved'); if (s.run.first === s.run.asked) $('ol-board').parentElement.dataset.won = ''; }
  render();
}

function userMove(uci) {
  if (!s || s.over || s.tried) return;
  const fen = s.chess.fen();
  let m;
  try { m = s.chess.move(uciToMove(uci)); } catch { return; }
  token++;
  if (s.see) { s.say = null; return go(); }
  const a = answerTo(data.db, fen, { uci: m.lan, san: m.san });
  s.run = tally(s.run, a.kind);
  s.say = { cls: a.kind === 'new' ? 'no' : 'ok', text: a.text };
  if (a.kind !== 'new') return go();
  s.tried = { fen, uci: m.lan, san: m.san, before: s.win };
  s.shown = false;
  draw({ [m.to]: 'tried' });
  render();
  stepIn();
}

// The coach: what the move allows and what it costs. Which move masters choose is only said on request.
async function stepIn() {
  const mine = token, { tried, say } = s;
  const after = await rate(s.chess.fen());
  if (mine !== token || s?.tried !== tried) return;
  if (tried.before == null) tried.before = await chanceAt(tried.fen);
  say.cost = costWords(tried.before, after);
  if (mine === token) render();
  tried.words = await wordsFor(tried).catch((e) => { console.warn(e); return null; });
  if (mine === token && s?.tried === tried) render();
}
async function chanceAt(fen) {
  try { const top = (await (await getEngine()).analyse(fen, { depth: DEPTH })).lines[0]; return top ? winPct(top) : null; } catch { return null; }
}
async function wordsFor({ fen, uci, san, before }) {
  const top = mastersAt(data.db, fen)?.moves[0];
  if (!top) return null;
  return coachFor({ fen, best: top.uci, playedUci: uci, playedSan: san, by: 'You', foe: 'your opponent', bestWin: before, book: bookBest(data.book, fen, top.uci) }, await getEngine());
}

function tryAgain() {
  if (!s?.tried) return;
  token++;
  s.chess.undo();
  s.say = null;
  const was = s.tried.before;
  s.tried = null;
  s.shown = false;
  if (was != null) { s.win = was; setWin('lines', was, { color: s.color }); }
  draw();
  render();
  rate(s.chess.fen());
}

// "Show their moves": the position before your move, with what masters choose there.
function show() {
  if (!s || s.over) return;
  const { tried } = s;
  if (tried) { s.chess.undo(); s.tried = null; }
  token++;
  s.run = { ...s.run, tries: s.run.tries + 1 }; // no longer a first try
  s.shown = true;
  const fen = s.chess.fen();
  s.say = { cls: '', text: '' };
  const top = mastersAt(data.db, fen)?.moves[0];
  draw(top && !isAsked(fen) ? { [top.uci.slice(0, 2)]: 'hint', [top.uci.slice(2, 4)]: 'hint' } : {});
  render();
  rate(fen);
  if (isAsked(fen)) return;
  const mine = token;
  const words = tried?.words ? Promise.resolve(tried.words) : wordsFor({ fen, uci: null, san: null, before: s.win });
  words.then((w) => { if (mine === token && s?.shown) { s.say.words = w; render(); } }).catch((e) => console.warn(e));
}

const pick = (uci) => { if (s.see || s.shown) userMove(uci); };

function back() {
  if (!s?.see || !s.chess.history().length) return;
  token++;
  s.chess.undo();
  go();
}
// From practice to looking around, and back to playing from this position on.
function look(on) {
  const line = s.chess.history();
  if (!on) { location.hash = lineHref(s.color, line); return; }
  if (s.tried) line.pop();
  location.hash = lineHref(s.color, line, true);
}

// Which opening this is on the left of the board, what to do on the right, as on every page with a board.
function render() {
  if (!s) return;
  const fen = s.chess.fen();
  const moves = movesText(s.chess.history(), 0);
  const name = nameNow();
  const plan = openingPlan(name)?.[s.color];
  const table = () => `<div class="mm-sheet">${mastersHtml(data.db, fen)}</div>`;
  const text = (html, cls = '') => (html ? `<p${cls && ` class="${cls}"`}>${html}</p>` : '');
  let head, body, acts, follows = 'play';
  if (s.see) {
    head = 'What masters play here';
    body = table();
    acts = `<button type="button" id="ol-from" class="btn primary">Practice from here</button><button type="button" id="ol-back" class="txt"${s.chess.history().length ? '' : ' disabled'}>Take back</button>`;
    follows = 'see';
  } else if (s.over) {
    const [title, line] = endWords(s.run);
    const now = last();
    const were = now && mastersAt(data.db, now.before)?.moves.find((m) => m.uci === now.lan);
    head = title;
    body = text(line) + text(were ? `Masters scored ${s.color === now.color ? were.points : 100 - were.points}% from here with your side.` : '')
      + text(plan ? `<b>What to play for:</b> ${esc(plan)}` : '') + text(s.saved ? `${runText(s.saved)}.` : '');
    acts = '<button type="button" id="ol-again" class="btn primary">Play it again</button><button type="button" id="ol-look" class="txt">Look around</button>';
    follows = now && { until: movesText([now.san], s.follow?.ply) };
  } else if (s.tried) {
    const said = s.tried.words && coachWords(s.tried.words, s.tried.fen, { best: false });
    head = 'Out of the book';
    body = text(esc(s.say.text), 'status no') + text(said ? plain(said) : '') + text(esc(s.say.cost || 'Stockfish is checking what it costs…'));
    acts = '<button type="button" id="ol-try" class="btn primary">Try again</button><button type="button" id="ol-show" class="txt">Show their moves</button>';
    follows = null;
  } else {
    const yours = s.chess.turn() === s.color;
    const said = s.shown && s.say?.words ? coachWords(s.say.words, fen, { played: false }) : '';
    head = yours ? 'Your move' : 'Their move…';
    body = text(esc(s.say?.text), 'status ok') + text(!s.run.asked && !s.run.tries && yours ? 'Play what you would play in a game.' : '')
      + (s.shown ? table() + text(said ? plain(said) : '', 'coach') : '');
    acts = `${s.shown ? '' : `<button type="button" id="ol-show" class="txt"${yours ? '' : ' disabled'}>Show their moves</button>`}<button type="button" id="ol-again" class="txt">Start over</button><button type="button" id="ol-look" class="txt">Look around</button>`;
  }
  $('ol-about').innerHTML = `<div class="desk-top rest"><h2>${esc(name)}</h2>${moves ? `<p class="ol-moves">${esc(moves).replace(/O-O(-O)?/g, '<span class="nb">$&</span>')}</p>` : ''}
      <p>${s.see ? 'Looking around' : `You play ${SIDE[s.color]}`}</p></div>${follows ? following(follows) : ''}`;
  $('ol-say').innerHTML = `<div class="card${s.over ? ' over ok' : ''}" aria-live="polite"><h2 class="say">${esc(head)}</h2>${body}<div class="acts">${acts}</div></div>`;
}
// The coach's words name moves as buttons that step through a line. There is no line to step through here.
const plain = (html) => html.replace(/<button[^>]*class="cm show"[^>]*>.*?<\/button>/g, '').replace(/<\/?button[^>]*>/g, '');

export const linesActive = () => !!s || lessonActive();
