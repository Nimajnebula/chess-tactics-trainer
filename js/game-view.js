// A master game from the first move to the last, on this site: the board, the moves, and the page
// behind it as the evaluation bar. Any move of your own starts your line, checked by Stockfish.
// Addresses: #game/<round>/<game>/<ply> for Lichess broadcasts, #game/m/<id>/<ply> for the
// games of the Master games page. Reading a game: js/master-games.js.
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { Line } from './explore.js';
import { winPct } from './analyzer.js';
import { scoreText, finalEval, whiteWin } from './review.js';
import { graphHtml } from './game-graph.js';
import { movesText, lastMoves } from './openings.js';
import { loadBook, bookAt } from './opening-book.js';
import { resultText } from './study.js';
import * as masters from './masters-view.js'; // whole, so a fault there can't stop this page
import { readLearn } from './opening-lessons.js';
import { setWin, waitWin, showWinBar, winFor } from './winbar.js';
import { onSwipe } from './swipe.js';
import { readGameHref, readPgn, loadPgn, gameUrl, idIn, sayName, sayEvent } from './master-games.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const START = new Chess().fen();
const DEPTH = 14;
const FROM_KEY = 'tactics-trainer.gameFrom'; // where Back leads, kept for a reload

let board = null;
let s = null; // the game on the board, see open()
let token = 0;
let book = null;

/* ---------- Pure parts ---------- */
// { white, black, result, place, ... } from a PGN's tags, as the page says them.
export function aboutGame(tags) {
  const year = (tags.Date || tags.UTCDate || '').match(/^\d{4}/)?.[0] || '';
  const event = sayEvent(tags.BroadcastName || tags.Event, year);
  const round = String(tags.Round || '').match(/^\d+/)?.[0] || '';
  return { white: sayName(tags.White), black: sayName(tags.Black), result: tags.Result || '*',
    place: [event, round && `round ${round}`, year && !event.includes(year) && year].filter(Boolean).join(', ') };
}
// White's winning chance after every half-move, starting with the first position. null unless the
// whole game is scored, but for the last move of a mate or a draw.
export function chancesOf(scores, over = null) {
  const at = scores.map((x) => (x ? winPct(x) : null));
  if (over != null && at.length) at[at.length - 1] = over;
  return at.length > 1 && at.every((x) => x != null) ? [winPct({ cp: 20 }), ...at] : null;
}
// The moves as rows of a list: the number, White's move, Black's move.
export const listHtml = (sans, ply) => {
  const move = (i) => (i < sans.length ? `<button type="button" class="rv-mv${i + 1 === ply ? ' on" aria-current="true' : ''}" data-ply="${i + 1}">${esc(sans[i])}</button>` : '<span></span>');
  let out = '';
  for (let i = 0; i < sans.length; i += 2) out += `<span class="rv-no">${i / 2 + 1}.</span>${move(i)}${move(i + 1)}`;
  return out;
};

/* ---------- The page ---------- */
export function initGame() {
  board = new Board($('gm-board'), { onMove: play });
  $('view-game').addEventListener('click', (e) => {
    if (!s) return;
    const nav = e.target.closest('[data-go]');
    if (nav) return go(nav.dataset.go);
    const mv = e.target.closest('[data-ply]');
    if (mv) return go(+mv.dataset.ply);
    const g = e.target.closest('#gm-graph');
    if (g) { const r = g.getBoundingClientRect(); go(Math.round(((e.clientX - r.left) / r.width) * s.lans.length)); }
  });
  onSwipe($('gm-play'), go, () => !board.drag);
  addEventListener('keydown', (e) => {
    if (!s || $('view-game').hidden || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key];
    if (k) { e.preventDefault(); go(k); }
  });
}

// from: the address of the page you were on, to go back to.
export async function showGame(hash, from) {
  if (from != null && !/^#game\//.test(from)) { try { sessionStorage.setItem(FROM_KEY, from); } catch { /* private mode */ } }
  let back = '';
  try { back = sessionStorage.getItem(FROM_KEY) || ''; } catch { /* private mode */ }
  $('gm-back').setAttribute('href', back || '#masters');
  const want = readGameHref(hash);
  if (want && s?.key === (want.id || want.own)) { showWinBar('game'); return go(want.ply); }
  s = null;
  const mine = ++token;
  setWin('game', null);
  showWinBar('game');
  $('gm-about').innerHTML = ''; $('gm-moves').hidden = true;
  board.set({ chess: new Chess(), orientation: 'w', lastMove: null, marks: {}, locked: true });
  say('Getting the game…');
  try {
    if (!want) throw new Error('No such game.');
    const own = want.own != null ? await masters.masterGame(want.own) : null;
    if (want.own != null && !own) throw new Error('No such game.');
    const id = want.id || idIn(own.url);
    // Lichess's copy has a score after every move. A game of the library is also on this site.
    const pgn = own ? (id && await loadPgn(id).catch(() => null)) || own.pgn : await loadPgn(id);
    if (!book) book = await loadBook().catch(() => null); // only for the opening's name
    if (mine !== token || $('view-game').hidden) return;
    open(want, own, readPgn(pgn), sideOf(back));
  } catch (e) {
    console.warn(e);
    if (mine !== token) return;
    say('The game did not load', e.status === 429 ? 'Lichess asks for a short break. Try again in a minute.' : want ? 'Check your connection and try again.' : 'There is no game at this address.',
      want?.id ? `<a class="btn primary" href="${gameUrl(want, want.ply)}" target="_blank" rel="noopener">Open it on Lichess</a>` : '');
  }
}

// The board is seen from the side you were learning or practicing.
function sideOf(back) {
  const [view, arg, rest] = back.slice(1).split('/');
  if (view !== 'lines') return 'w';
  const learn = readLearn(arg, rest);
  return (learn?.lesson || learn?.opening)?.color || (/^(?:see-)?b$/.test(arg) ? 'b' : 'w');
}

// name: the opening, on a line of its own that is there with or without one, so no step moves anything.
function say(head, text = '', acts = '', name = null) {
  $('gm-say').innerHTML = `<div class="card"><h2 class="say prompt" aria-live="polite">${esc(head)}</h2>${name == null ? text && `<p>${esc(text)}</p>` : `<div class="gm-words">${name && `<p class="gm-name" title="${esc(name)}">${esc(name)}</p>`}${text && `<p>${esc(text)}</p>`}</div>`}${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
}

function open(want, own, { tags, sans, scores }, color) {
  const c = new Chess(), lans = [];
  for (const san of sans) { try { lans.push(c.move(san).lan); } catch { break; } }
  if (!lans.length) throw new Error('A game without moves.');
  const over = c.isCheckmate() ? (c.turn() === 'w' ? 0 : 100) : c.isDraw() ? 50 : null;
  const about = own ? { white: own.white, black: own.black, result: tags.Result || '*', place: own.place } : aboutGame(tags);
  s = { key: want.id || want.own, want, about, lans, sans: c.history(), scores, color, url: want.id ? gameUrl(want) : idIn(own.url) ? own.url : '',
    chances: chancesOf(scores.slice(0, lans.length), over), line: new Line(START, lans, want.ply) };
  $('gm-moves').hidden = false;
  render();
}

// Where your own line left the game, or null while you are in it.
const strayed = () => { const i = s.line.moves.findIndex((m, k) => m.lan !== s.lans[k]); return i < 0 ? null : i; };

function go(where) {
  if (!s) return;
  if (where === 'flip') s.color = s.color === 'w' ? 'b' : 'w';
  else if (where === 'game') s.line = new Line(START, s.lans, strayed() ?? s.line.ply);
  else { if (Number.isInteger(where) && strayed() != null) s.line = new Line(START, s.lans); s.line.go(where); }
  render();
}

function play(uci) {
  if (!s) return;
  const { ply } = s.line;
  // The game's own move, or a move after it: the rest of the game stays in the list.
  if (!s.line.play(uci)) return;
  if (strayed() == null && s.line.length < s.lans.length) s.line = new Line(START, s.lans, ply + 1);
  render();
}

function render() {
  const { line, about, color } = s;
  const fen = line.fen(), { ply } = line, off = strayed();
  // The address keeps the place, for a reload and for coming back.
  const at = `#game/${s.want.id || `m/${encodeURIComponent(s.want.own)}`}${off == null && ply ? `/${ply}` : ''}`;
  if (location.hash !== at) history.replaceState(history.state, '', at);
  board.set({ chess: new Chess(fen), orientation: color, lastMove: line.last(), marks: {}, locked: false });
  rate(fen, ply, off);

  $('gm-about').innerHTML = `<h2>${esc(about.white)} – ${esc(about.black)}</h2>
    <p>${about.result === '*' ? '' : `${esc(about.result.replace('1/2-1/2', '½-½'))}, `}${esc(about.place)}</p>`;
  const last = off == null && ply === s.lans.length;
  const text = off != null ? `Your line: ${lastMoves(line.moves.slice(off).map((m) => m.san), off, 6)}`
    : last ? resultText(about.result, about.white, about.black) : ply ? '' : 'Go through the game, or play a move of your own.';
  const next = off != null ? '<button type="button" class="btn primary" data-go="game">Back to the game</button>'
    : `<button type="button" class="btn primary" data-go="${last ? 'first' : 'next'}">${last ? 'From the start' : 'Next move'}</button>`;
  // Drawn over, a button would lose the keyboard: it gets it back.
  const had = $('gm-say').contains(document.activeElement) ? document.activeElement.dataset.go : null;
  say(ply ? movesText([line.moves[ply - 1].san], ply - 1) : 'The first move', text, `${next}<button type="button" class="txt" data-go="prev"${ply ? '' : ' disabled'}>Previous</button><button type="button" class="txt" data-go="flip">Flip board</button>`, nameAt());
  if (had) ($('gm-say').querySelector(`[data-go="${had}"]:not(:disabled)`) || $('gm-say').querySelector('.btn')).focus();

  $('gm-graph').innerHTML = s.chances ? graphHtml({ values: s.chances, now: (off ?? ply) / s.lans.length, label: "White's winning chances through the game. Click to jump to a move." }) : '';
  const list = $('gm-list');
  list.innerHTML = listHtml(s.sans, off == null ? ply : off);
  $('gm-from').innerHTML = s.url ? `From <a href="${esc(s.url)}${ply && off == null ? `#${ply}` : ''}" target="_blank" rel="noopener">Lichess broadcasts</a>, CC BY-SA 4.0.` : '';
  // The current move stays in view in the list, without moving the page.
  const on = list.querySelector('.on');
  list.scrollTop = on ? list.scrollTop + on.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 2 : 0;
}

const nameAt = () => { for (let i = s.line.ply; i > 0; i--) { const b = book && bookAt(book, s.line.fens[i]); if (b) return b.name; } return ''; };

// The bar: the score that came with the game, else Stockfish's.
async function rate(fen, ply, off) {
  const mine = ++token, turn = fen.split(' ')[1];
  const show = (ev) => setWin('game', winFor(s.color, whiteWin(ev, turn)), { color: s.color, score: scoreText(ev, turn) });
  const done = finalEval(fen);
  if (done) return show(done);
  const known = off == null && ply ? s.scores[ply - 1] : null;
  if (known) {
    const l = turn === 'w' ? known : known.mate != null ? { mate: -known.mate } : { cp: -known.cp };
    return show({ win: winPct(l), lines: [l] });
  }
  waitWin('game');
  try {
    const { lines } = await (await getEngine()).analyse(fen, { depth: DEPTH });
    if (mine === token && s && lines[0]) show({ win: winPct(lines[0]), lines });
  } catch (e) { console.warn(e); }
}
