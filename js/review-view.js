// The Analysis page: pick one of your games (or paste a PGN), Stockfish checks every move,
// and you step through it with an evaluation bar, graded moves, best-move arrows and a graph.
// The missed wins and blunders it finds become puzzles you can solve right on the board;
// a puzzle solved here counts as solved everywhere (it leaves the Train queue).
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { uciToMove, winPct, confirmPuzzle, endgameStart, longLook, DEFAULTS } from './analyzer.js';
import { checkBrilliant } from './brilliant.js';
import { chessComGames, lichessGames, pgnGames, fetchGame, chessComAccuracies, lichessGameStats } from './importers.js';
import * as store from './store.js';
import { notePractice } from './carry-over-view.js';
import { SITES, playerOn, ownGames, displayName } from './accounts.js';
import { ownGamesOnly, importAccounts } from './connect.js';
import { SITE_VIEWS, nameChoices, nameView, bySite } from './sites.js';
import { dayText } from './lounge.js';
import { costly, costWords, dotAt, fromRecord, graphHtml } from './game-graph.js';
import { isSolved, playable } from './library.js';
import { titleBadge, playerTitle, versus, refreshTitled } from './titles.js';
import {
  GRADES, GRADE_ORDER, DEPTHS, gameMoves, reviewGame, gradeMoves, bookPlies, sideSummary, explain, reviewPuzzles,
  userColorOf, arrowCoords, shownAccuracy, gamePerformance, lichessCps, lichessAccuracy, lichessAcpl, scoreText, whiteWin, lineSan, saveReview, findReview, loadReviews, puzzleStep,
} from './review.js';
import { coachWords, coachTarget, arrowsAt } from './coach-links.js';
import { playSound } from './sound.js';
import { countSolve } from './community.js';
import { coachFor, puzzleQuestion, exchangeBefore } from './coach.js';
import { whatWorked, howLost, recordOf } from './what-worked.js';
import { slipAt, slipText, openingPlan } from './opening-theory.js';
import { loadBook, bookAt, bookBest, gameBook } from './opening-book.js';
import { loadMasters, mastersAt, moveWords } from './master-moves.js';
import { mastersHtml, isAsked } from './master-table.js';
import { setWin, swingWin, waitWin, showWinBar, puzzleWin, winFor } from './winbar.js';
import { onSwipe } from './swipe.js';
import { toTop } from './to-top.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const CAT = { missed_win: 'Missed win', blunder: 'Blunder', positional: 'Critical positional move' };
const RESULT = { win: 'Won', loss: 'Lost', draw: 'Drew' };

let board = null;
let onPuzzles = () => {};
let rv = null; // the open review
let picking = true;
let recent = []; // games listed on the page: yours, or another player's from the form
let showRows = 0; // how many of them are drawn
let opening = null; // id of a game being fetched to go through it
let openError = ''; // why it could not be opened
let other = null; // another player's name while their games are listed
const latest = {}; // site -> { user, games, error, at, loading }: your latest games
const FETCH = 13; // games asked for from each site
const STALE = 5 * 60000; // ask again after this long
let abort = null;

const names = () => [store.lastImport()?.user, ...Object.values(store.accounts()).map((a) => a?.user)].filter(Boolean);

export function initReview({ onChange } = {}) {
  if (onChange) onPuzzles = onChange;
  board = new Board($('rv-board'), { onMove: (uci) => boardMove(uci) });
  $('rv-pick').addEventListener('click', pickClick);
  $('rv-pick').addEventListener('submit', pickSubmit);
  $('rv-pick').addEventListener('change', (e) => {
    if (e.target.name === 'rv-src') renderPick();
    if (e.target.id === 'rv-depth') { depthPick = e.target.value; renderMine(); }
  });
  $('rv-pick').addEventListener('toggle', (e) => { if (e.target.id === 'rv-other') otherOpen = e.target.open; }, true);
  $('rv-panel').addEventListener('click', panelClick);
  for (const id of ['rv-say', 'rv-head', 'rv-graphbox', 'rv-report']) $(id).addEventListener('click', panelClick);
  for (const type of ['pointerdown', 'keydown']) $('rv-board').parentElement.addEventListener(type, () => settle(), true);
  for (const type of ['pointermove', 'pointerleave']) $('rv-graphbox').addEventListener(type, graphTip);
  $('rv-nav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]');
    if (b) nav(b.dataset.nav);
  });
  // A swipe steps too, unless a finger is on a piece it could move.
  onSwipe($('rv-main'), nav, () => !!rv && !picking && !rv.solving && !board.drag);
  addEventListener('keydown', (e) => {
    if ($('view-analysis').hidden || !rv || picking || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key];
    if (k) { e.preventDefault(); nav(k); }
  });
}

// Called by the router whenever the Analysis page opens.
let titlesAsked = false;
// ply: open it right after this move (from a puzzle), instead of at the start.
export function showReview(id = null, ply = null) {
  const at = /^\d+$/.test(ply ?? '') ? +ply : null;
  if (id) {
    history.replaceState(null, '', '#analysis');
    if (rv?.game.id !== id) { openStored(id, at); return; }
    picking = false;
    if (at != null) { if (rv.solving) stopSolving(); rv.explore = null; rv.ply = Math.min(rv.moves.length, at); }
  }
  // Load Chess.com's titled-player lists once (saved for a week), then redraw with the badges.
  if (!titlesAsked) {
    titlesAsked = true;
    // Titles only show in the list: drawing the form again could swallow a click on its button.
    refreshTitled().then(() => { if ($('view-analysis').hidden) return; if (picking) renderMine(); else render(); }).catch(() => {});
  }
  $('rv-pick').hidden = !picking;
  $('rv-main').hidden = picking;
  document.documentElement.toggleAttribute('data-reviewing', !picking);
  if (picking) { showWinBar(null); renderPick(); } else { render(); showWinBar('analysis'); }
}

/* ---------- Picking a game ---------- */
let src = null;
let depthPick = 'standard';
let otherOpen = false;
const DEPTH_NAMES = [['quick', 'Quick'], ['standard', 'Standard'], ['deep', 'Deep, slower']];

// Your usernames: linked accounts, else whoever played the first games you imported.
// With sign-in, only the accounts you have connected: new games are listed for nobody else.
const myNames = () => Object.fromEntries(Object.keys(SITES).map((site) => [site, ownGamesOnly() ? importAccounts()[site]?.user || '' : playerOn(site, store.accounts(), store.games(), store.analysedAt)]));

// Your latest games on one site, asked for once and kept for a few minutes.
async function loadMine(site, user, { force = false } = {}) {
  const had = latest[site];
  if (had?.user === user && (had.loading || (!force && Date.now() - had.at < STALE))) return;
  const entry = { user, games: had?.user === user ? had.games : [], error: '', at: Date.now(), loading: true };
  latest[site] = entry;
  try {
    entry.games = await download(site, user);
  } catch (err) {
    entry.error = err instanceof TypeError ? `Could not reach ${SITES[site].name}. Check your connection.` : `${SITES[site].name}: ${err.message}`;
    entry.at = 0; // try again next time the page opens
  }
  entry.loading = false;
  if (latest[site] === entry && picking && !$('view-analysis').hidden) renderMine();
}

async function download(site, user) {
  const fetchGames = site === 'lichess' ? lichessGames : chessComGames;
  // Chess.com games don't carry titles: look opponents up in its titled-player lists (at most 4s).
  const titled = site === 'chesscom' ? await Promise.race([refreshTitled().catch(() => new Map()), new Promise((r) => setTimeout(() => r(new Map()), 4000))]) : undefined;
  return fetchGames(user, { max: FETCH, ...(titled ? { titled } : {}) });
}

const depthHtml = () => `<label>Analysis <select id="rv-depth">${DEPTH_NAMES.map(([k, label]) => `<option value="${k}"${k === depthPick ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;

// For someone new, beside the form: what an analysis gives you.
const introHtml = `<section class="how rv-intro" aria-labelledby="rv-intro-h">
    <h2 id="rv-intro-h">What you'll get</h2>
    <ol>
      <li><b>Every move graded</b><span><i class="rv-mark g-best">★</i> <i class="rv-mark g-inaccuracy">?!</i> <i class="rv-mark g-mistake">?</i> <i class="rv-mark g-blunder">??</i> Best, inaccuracy, mistake and blunder, with an evaluation bar.</span></li>
      <li><b>The better move on the board</b><span>A green arrow shows what Stockfish preferred; a red one shows what was played.</span></li>
      <li><b>Accuracy for both players</b><span>And a graph of the whole game you can click through.</span></li>
      <li><b>Your mistakes become puzzles</b><span>Solve them right there, or later on Today.</span></li>
    </ol>
  </section>`;

function renderPick() {
  const names = myNames();
  const view = nameView(names, store.accounts());
  if (view && !other) for (const site of Object.keys(SITES)) if (names[site] && (view === 'all' || view === site)) loadMine(site, names[site]);
  const typed = Object.fromEntries(['rv-user', 'rv-me', 'rv-pgn'].map((id) => [id, $(id)?.value]));
  const chosen = document.querySelector('input[name=rv-src]:checked')?.value || src || (view === 'lichess' ? 'lichess' : 'chesscom');
  const changed = chosen !== src;
  src = chosen;
  $('rv-pick').innerHTML = `<div id="rv-recent"></div>
    ${ownGamesOnly() ? view ? '' : '<p class="rv-link">To see your own games here each time, <a href="#account/link">connect Chess.com or Lichess</a>.</p>'
      : view || store.games().length ? '' : `<p class="rv-link">To see your own games here each time, <a href="#account/link">link Chess.com or Lichess</a>.</p>`}
    <div class="rv-pick${view ? ' known' : ''}">${ownGamesOnly() ? '' : `<details class="rv-other" id="rv-other"${!view || otherOpen ? ' open' : ''}>
      <summary>${view ? 'Analyze another player\'s game or a PGN' : 'Find a game'}</summary>
      <form class="form" id="rv-form">
        <fieldset class="sites">
          <legend>Where is the game?</legend>
          <label><input type="radio" name="rv-src" value="chesscom" ${chosen === 'chesscom' ? 'checked' : ''}> Chess.com</label>
          <label><input type="radio" name="rv-src" value="lichess" ${chosen === 'lichess' ? 'checked' : ''}> Lichess</label>
          <label><input type="radio" name="rv-src" value="pgn" ${chosen === 'pgn' ? 'checked' : ''}> Paste PGN</label>
        </fieldset>
        ${chosen === 'pgn'
          ? `<label>PGN of one game <textarea id="rv-pgn" rows="8" spellcheck="false">${esc(typed['rv-pgn'] || '')}</textarea></label>
             <label>Your name in the PGN (optional) <input id="rv-me" autocomplete="off" spellcheck="false" value="${esc(typed['rv-me'] ?? names.chesscom ?? '')}"></label>`
          : `<label>Username <input id="rv-user" autocomplete="off" spellcheck="false" placeholder="Any player's username" value="${esc((!changed && typed['rv-user']) || '')}"></label>`}
        <div class="row">${view ? '' : depthHtml()}<button type="submit"${view ? '' : ' class="primary"'} id="rv-load">${chosen === 'pgn' ? 'Analyze this game' : 'Show recent games'}</button></div>
        <p class="meta" id="rv-msg" aria-live="polite"></p>
      </form>
    </details>`}
    ${view || loadReviews().length ? '' : introHtml}</div>
    <div id="rv-saved"></div>`;
  renderMine();
}

// Your games, newest first: the analyzed ones as saved, and any newer ones from the sites that
// have not been analyzed yet. A downloaded game brings its moves, so it is preferred for opening.
const ROWS = 12;
function myGames(view) {
  const mine = ownGames(store.games().filter((g) => !String(g.id).startsWith('master:')), store.accounts(), store.analysedAt);
  const saved = bySite(mine, view || 'all');
  const names = myNames();
  const fresh = Object.keys(SITES).filter((x) => names[x] && (view === 'all' || view === x)).flatMap((x) => latest[x]?.games || []);
  const by = new Map(saved.map((g) => [g.id, g]));
  for (const g of fresh) by.set(g.id, by.has(g.id) ? { ...by.get(g.id), ...g } : g);
  return [...by.values()].sort((a, b) => (b.date || 0) - (a.date || 0));
}

// The list of games: a switch for your accounts, then a row for each game with its graph.
function renderMine() {
  const names = myNames();
  const accounts = store.accounts();
  const choices = nameChoices(names, accounts);
  const view = nameView(names, accounts);
  const box = $('rv-recent');
  if (!box) return;
  const sites = Object.keys(SITES).filter((s) => names[s] && (view === 'all' || view === s));
  const state = sites.map((s) => latest[s]).filter(Boolean);
  if (!other) recent = myGames(view);
  const loading = !other && state.some((m) => m.loading);
  const errors = [...(openError ? [openError] : []), ...(other ? [] : state.map((m) => m.error).filter(Boolean))];
  const focus = box.contains(document.activeElement) ? document.activeElement : null;
  const back = focus && ['data-site', 'data-recent', 'id'].map((a) => focus.getAttribute(a) && `[${a}="${CSS.escape(focus.getAttribute(a))}"]`).find(Boolean);
  if (!view && !other && !recent.length) box.innerHTML = '';
  else {
    const seg = !other && choices.length > 1 ? `<div class="seg site-seg" id="rv-site" role="group" aria-label="Which account">${SITE_VIEWS.filter(([k]) => choices.includes(k)).map(([k, label]) => `<button type="button" data-site="${k}" aria-pressed="${k === view}">${label}</button>`).join('')}</div>` : '';
    const rows = recent.slice(0, Math.max(ROWS, showRows));
    box.innerHTML = `${other || seg ? `<div class="rv-bar-top">${other ? `<h2>${esc(other)}'s recent games</h2><button type="button" class="txt" data-mine>Back to your games</button>` : seg}</div>` : ''}
      ${errors.map((e) => `<p class="err" role="alert">${esc(e)}</p>`).join('')}
      ${rows.length ? `<ul class="gl">${rows.map((g, i) => rowHtml(g, i)).join('')}</ul>${recent.length > rows.length ? `<p class="gl-more"><button type="button" class="txt" data-more>Show more games</button> <span class="meta">${rows.length} of ${recent.length}</span></p>` : ''}`
        : loading ? `<p class="rv-wait" role="status">Getting your latest games from ${sites.map((s) => SITES[s].name).join(' and ')}…</p>`
        : errors.length ? '' : `<p class="empty">No standard chess games found for ${sites.map((s) => `${esc(names[s])} on ${SITES[s].name}`).join(' or ')} yet. Play one and it shows up here.</p>`}
      ${view && !other && (rows.length || !loading) ? `<div class="rv-tools">${depthHtml()}<button type="button" class="txt" data-refresh${loading ? ' disabled' : ''}>${loading ? 'Checking for new games…' : 'Check for new games'}</button></div>` : ''}`;
    if (back) box.querySelector(back)?.focus();
  }
  // Games analyzed before that are not already on screen.
  const shown = new Set(recent.map((g) => g.id));
  const saved = loadReviews().filter((r) => !shown.has(r.id));
  if ($('rv-saved')) $('rv-saved').innerHTML = `${saved.length ? `<h2>Also analyzed</h2><ul class="rv-games">${saved.map((r) => gameRow(r.game, `data-saved="${esc(r.id)}"`)).join('')}</ul>` : ''}`;
}

// Analyzed at least as deeply as picked now: it opens without running again.
const analyzed = (g) => !!findReview(g.id, depthChoice());
const speed = (g) => (g.timeClass ? g.timeClass[0].toUpperCase() + g.timeClass.slice(1) : '');
const whenText = (g) => [speed(g), dayText(g.date)].filter(Boolean).join(', ');
const sideText = (g) => (g.userColor ? `As ${g.userColor === 'b' ? 'Black' : 'White'}` : '');
const openingName = (g) => g.opening?.name || decodeURIComponent((g.opening?.url || '').split('/').at(-1) || '').replace(/-?\d+\..*$/, '').replace(/-/g, ' ').trim();
// How it ended, in words: "by checkmate", "on time". Chess.com and Lichess name these differently.
const HOW = { checkmated: 'by checkmate', mate: 'by checkmate', timeout: 'on time', outoftime: 'on time', stalemate: 'by stalemate', repetition: 'by repetition', agreed: 'by agreement', insufficient: 'with too few pieces to win', '50move': 'by the 50-move rule', timevsinsufficient: 'on time, with too few pieces to win' };
const versusName = (g) => versus(g, esc).replace(/^vs\s+/, '');
const moveText = (p) => `${p.moveNo}${p.userColor === 'b' ? '\u2026' : '.'} ${p.playedSan}`;

// A game's graph: every move of it if it was gone through here, else your moves, which the import kept.
function graphOf(g, p) {
  const saved = findReview(g.id, 0);
  const pgn = saved && (g.pgn || saved.game?.pgn);
  if (pgn) {
    try {
      const all = reviewValues(saved.evals || [], gameMoves(pgn).fens, p?.ply);
      if (all.values.length > 1) return all;
    } catch (e) { console.warn(e); }
  }
  return fromRecord({ userColor: g.userColor, ...(store.game(g.id) || g) }, p);
}
// Every position of a reviewed game as White's chances; the costly move is the one at `ply`.
function reviewValues(evals, fens, ply = null) {
  const values = [];
  let turn = null;
  fens.forEach((fen, k) => {
    if (!evals[k]) return;
    if (k === ply) turn = values.length;
    values.push(whiteWin(evals[k], fen.split(' ')[1]));
  });
  return { values, turn: turn != null && turn < values.length - 1 ? turn : null };
}

// What worked in a game you won, from what the import kept, else from the analysis saved here.
function workedIn(g) {
  const kept = store.game(g.id);
  const saved = findReview(g.id, 0), pgn = saved && (g.pgn || saved.game?.pgn);
  if (kept?.curve?.length || !pgn) return whatWorked({ ...g, ...kept, result: resultOf(g) });
  try { const { moves, fens } = gameMoves(pgn); return workedOut(g, moves, fens, saved.evals || []); } catch (e) { console.warn(e); return []; }
}
function workedOut(g, moves, fens, evals, puzzles = []) {
  const kept = store.game(g.id); // what the import saw, so the list and the board say the same
  if (kept?.curve?.length) return whatWorked({ ...kept, result: resultOf(g) });
  const wins = fens.map((fen, k) => (evals[k] ? (g.userColor === 'b' ? 100 : 0) + (g.userColor === 'b' ? -1 : 1) * whiteWin(evals[k], fen.split(' ')[1]) : null));
  const rec = recordOf({ ...g, result: resultOf(g) }, moves, wins, { puzzles });
  return whatWorked({ ...rec, endgameAt: endgameStart(fens) });
}
const workedText = (w, color) => (w.san ? `<b>${esc(`${w.no}${color === 'b' ? '\u2026' : '.'} ${w.san}`)}</b> ${esc(w.text)}` : esc(w.text));

function rowHtml(g, i) {
  const known = !!store.game(g.id) || !!findReview(g.id, 0);
  const p = costly(playable(store.all().filter((x) => x.gameId === g.id)));
  const { values, turn } = graphOf(g, p);
  const graph = graphHtml({ values, turn, color: g.userColor });
  const res = { win: 'Won', loss: 'Lost', draw: 'Drew' }[resultOf(g)];
  const cost = opening === g.id ? '<b>Opening…</b>' : !known ? 'Not analyzed yet'
    : resultOf(g) === 'win' ? `<span class="gl-good">${workedText(workedIn(g)[0], g.userColor)}</span>${p ? ` <small>But ${esc(moveText(p))} ${costWords(p)}</small>` : ''}`
    : p ? `<b>${esc(moveText(p))}</b> ${costWords(p)}`
    : resultOf(g) === 'loss' ? howLost(store.game(g.id) || g) : 'No single move cost you much';
  return `<li><button type="button" class="gl-row ${resultOf(g) || ''}" data-recent="${i}">
    <span class="gl-res">${res || 'Open'}</span>
    <span class="gl-who"><b><span class="sr">against </span>${versusName(g)}</b>${esc([sideText(g), whenText(g)].filter(Boolean).join('. '))}</span>
    ${graph || `<span class="gg none">${known ? '' : '<span class="wide">Analyze this game</span><span class="slim">Analyze</span>'}</span>`}
    <span class="gl-cost${known || opening === g.id ? '' : ' gl-new'}">${cost}</span>
  </button></li>`;
}

// Opening a game that is saved without its moves: they are asked for from its site first.
async function openStored(id, ply = null) {
  const g = recent.find((x) => x.id === id) || store.game(id);
  const kept = loadReviews().find((r) => r.id === id);
  if (kept) return openGame(kept.game, kept, { atTurn: true, ply });
  picking = true;
  opening = id;
  openError = '';
  showReview();
  try {
    if (!g) throw new Error('That game is no longer saved here.');
    const names = myNames();
    const full = g.pgn ? g : { ...g, ...await fetchGame({ ...g, id }, { user: g.user || names[/lichess/i.test(g.site) ? 'lichess' : 'chesscom'] }) };
    if (opening !== id) return;
    opening = null;
    if ($('view-analysis').hidden) return;
    openGame(full, null, { atTurn: true, ply });
  } catch (err) {
    if (opening !== id) return;
    opening = null;
    openError = err instanceof TypeError ? 'Could not reach the site this game was played on. Check your connection.' : err.message;
    if (!$('view-analysis').hidden) showReview();
  }
}

function gameRow(g, attr) {
  const res = RESULT[resultOf(g)] || '';
  return `<li><button type="button" class="rv-game" ${attr}>
    <span class="rv-g-main"><b>${versus(g, esc)}</b><small>${[res, speed(g), g.site, fmtDate(g.date)].filter(Boolean).map(esc).join(', ')}</small></span>
    <span class="rv-g-go">Open</span>
  </button></li>`;
}

function resultOf(g) {
  if (g.result === 'win' || g.result === 'loss' || g.result === 'draw') return g.result;
  const tag = (g.pgn?.match(/\[Result "([^"]*)"\]/) || [])[1];
  if (tag === '1/2-1/2') return 'draw';
  if (tag === '1-0') return g.userColor === 'w' ? 'win' : 'loss';
  if (tag === '0-1') return g.userColor === 'b' ? 'win' : 'loss';
  return g.result ? 'loss' : null;
}

async function pickSubmit(e) {
  e.preventDefault();
  const msg = $('rv-msg');
  if (src === 'pgn') {
    const text = $('rv-pgn').value.trim();
    if (!text) { $('rv-pgn').focus(); return; }
    const g = pgnGames(text, $('rv-me').value.trim())[0];
    try { gameMoves(g.pgn); } catch { msg.textContent = 'That PGN could not be read. Check that it is one complete game.'; return; }
    if (!$('rv-me').value.trim()) g.userColor = userColorOf(gameMoves(g.pgn).headers, names());
    openGame(g);
    return;
  }
  const user = $('rv-user').value.trim();
  if (!user) { $('rv-user').focus(); return; }
  msg.textContent = 'Downloading the latest games…';
  $('rv-load').disabled = true;
  try {
    const games = await download(src, user);
    msg.textContent = games.length ? '' : 'No standard chess games were found for that username.';
    if (games.length) {
      other = user;
      recent = games;
      renderMine();
      $('rv-recent').scrollIntoView({ block: 'start' });
    }
  } catch (err) {
    msg.textContent = err instanceof TypeError ? 'Could not reach the site. Check your connection.' : err.message;
  } finally {
    $('rv-load').disabled = false;
  }
}

function pickClick(e) {
  const r = e.target.closest('[data-recent]');
  const s = e.target.closest('[data-saved]');
  if (e.target.closest('[data-mine]')) { other = null; recent = []; renderPick(); return; }
  if (e.target.closest('[data-refresh]')) {
    const names = myNames(), view = nameView(names, store.accounts());
    for (const site of Object.keys(SITES)) if (names[site] && (view === 'all' || view === site)) loadMine(site, names[site], { force: true });
    renderMine();
    return;
  }
  if (e.target.closest('[data-more]')) { showRows = Math.max(ROWS, showRows) + 24; renderMine(); return; }
  if (r) { const g = recent[+r.dataset.recent]; openError = ''; if (g?.pgn) openGame(g, null, { atTurn: true }); else if (g) openStored(g.id); }
  if (s) {
    const saved = loadReviews().find((x) => x.id === s.dataset.saved);
    if (saved) openGame(saved.game, saved, { atTurn: true });
  }
}

/* ---------- One game ---------- */
function depthChoice() { return DEPTHS[depthPick] || DEPTHS.standard; }

// atTurn: once the grades are in, go to the move that cost the most (from the games list).
export async function openGame(game, saved = null, { atTurn = false, ply = null } = {}) {
  abort?.abort();
  const depth = saved?.depth || depthChoice();
  const { moves, fens, headers } = gameMoves(game.pgn);
  const cached = saved || findReview(game.id, depth);
  rv = {
    game, moves, fens, headers, depth,
    evals: cached ? cached.evals : [],
    graded: [], puzzles: [], ply: Math.min(moves.length, ply || 0), orient: game.userColor, showBest: true,
    explore: null, solving: null, running: !cached, atTurn, coach: new Map(), openings: [], lines: null,
  };
  picking = false;
  setWin('analysis', null);
  regrade();
  nameOpening(rv);
  showReview();
  // The game list can be long: open the review at the top, with the board in view.
  toTop();
  if (!game.accuracies) lookUpSiteAccuracy(rv);
  // Chess.com's titled-player lists (refreshed weekly), so title badges can show.
  if (/chess\.com/i.test(`${game.site} ${game.url} ${headers.Site}`)) refreshTitled().then(() => { if (rv?.game === game || rv?.game.id === game.id) render(); }).catch(() => {});
  if (cached) { finishReview(); return; }
  abort = new AbortController();
  const mine = rv;
  try {
    const engine = await getEngine();
    await reviewGame(fens, engine, {
      depth, signal: abort.signal,
      onEval: (k, ev) => {
        if (rv !== mine) return;
        rv.evals[k] = ev;
        regrade();
        if (k === rv.ply || k === rv.ply + 1 || k % 4 === 0) render();
      },
    });
    if (rv !== mine) return;
    rv.running = false;
    saveReview({ id: game.id, game: rv.game, depth, evals: rv.evals, at: Date.now() });
    finishReview();
  } catch (err) {
    if (rv !== mine) return;
    rv.running = false;
    rv.error = err.name === 'AbortError' ? null : err.message || 'The engine stopped.';
    render();
  }
}

// Chess.com and Lichess add their own accuracy once a game has been analyzed there: look for it.
async function lookUpSiteAccuracy(mine) {
  try {
    const g = mine.game;
    let found = null;
    if (/chess\.com\//.test(g.url || '')) { const a = await chessComAccuracies(g); if (a) found = { accuracies: a }; }
    else if (g.id?.startsWith('lichess:') || /lichess\.org\//.test(g.url || '')) found = await lichessGameStats(g);
    if (!found || rv !== mine) return;
    mine.game = { ...g, ...found };
    const saved = findReview(g.id, 0);
    if (saved) saveReview({ ...saved, game: mine.game });
    render();
  } catch (e) { console.warn(e); }
}

// The opening book, once it is loaded: which moves it knows, and what to say about them.
async function nameOpening(mine) {
  try {
    mine.lines = await loadBook();
    mine.openings = gameBook(mine.lines, mine.moves);
    if (rv !== mine) return;
    regrade();
    if (!mine.solving && !$('view-analysis').hidden) renderPanel(current());
  } catch (e) { console.warn(e); } // the game still opens, with the site's own opening name
  try {
    mine.masters = await loadMasters();
    if (rv === mine && !mine.solving && !$('view-analysis').hidden) renderPanel(current());
  } catch (e) { console.warn(e); } // without the master games, the rest is still there
}
// What masters play from the position on the board, folded until asked for. While the game's puzzles
// are being found, and for a position you still have to solve, it stays away.
function mastersBox(fen, next) {
  if (!rv.masters || rv.running || rv.checking || spoils(next) || isAsked(fen) || !mastersAt(rv.masters, fen)) return '';
  return `<details class="mm-box"${rv.mmOpen ? ' open' : ''}><summary>What masters play here</summary>${mastersHtml(rv.masters, fen)}<p class="mm-n">From <a href="#lines">Lichess broadcasts</a>, players rated ${rv.masters.rating} or higher.</p></details>`;
}
// What the book says about the move you are on. The named moves stay back while they could give
// away a puzzle you haven't solved.
function openingHtml(g, pz) {
  const o = rv.openings[g.i];
  const m = rv.moves[g.i];
  // A known mistake is explained with the reply that punishes it, and a plan can name the next move. So both
  // wait for the game's puzzles to be known, and for one on this move or the next to be solved.
  const free = !rv.running && !rv.checking && !spoils(pz) && !spoils(rv.puzzles.find((p) => p.ply === g.i + 1));
  const slip = free && slipAt(m.before, m.lan);
  const said = free && !slip ? moveWords(mastersAt(rv.masters, m.before), m.lan, { free: !isAsked(m.before) }) : '';
  const known = slip ? `<p class="opening slip">${esc(slipText(slip))}</p>` : said ? `<p class="opening masters">${esc(said)}</p>` : '';
  if (!o?.text) return known;
  return `<p class="opening">${esc([o.text, spoils(pz) ? '' : o.left].filter(Boolean).join(' '))}</p>${known}${!o.book && free ? planHtml(o.name) : ''}`;
}
// Out of the book: what to play for from here, for your side (or both, when neither player is you).
function planHtml(name) {
  const plan = openingPlan(name);
  if (!plan) return '';
  const me = rv.game.userColor;
  const rows = [['w', 'White'], ['b', 'Black']].filter(([c]) => (!me || c === me) && plan[c]);
  return rows.map(([c, side]) => `<p class="opening plan"><b>${me ? 'Your plan' : `${side}'s plan`}:</b> ${esc(plan[c])}</p>`).join('');
}
const spoils = (pz) => pz && !rv.showPlayed && !isSolved(store.get(pz.id) || {});

function regrade() {
  if (rv.book == null) rv.book = bookPlies(rv.headers, rv.moves.map((m) => m.san), rv.game.opening?.ply);
  rv.graded = gradeMoves(rv.moves, rv.evals, { book: rv.book, known: rv.openings.map((o) => o.book) });
}

// Analysis done: turn the user's mistakes into puzzles (kept with the rest of the collection).
// Each new one gets a second, longer look first.
async function finishReview() {
  const mine = rv;
  regrade();
  mine.checking = true;
  render();
  const kept = [];
  for (const p of reviewPuzzles(mine.game, mine.moves, mine.evals, DEFAULTS)) {
    let sure = store.get(p.id);
    if (!sure) {
      try { sure = await confirmPuzzle(p, mine.game, mine.moves, await getEngine()); } catch (e) { console.warn(e); }
      if (rv !== mine) return;
      if (sure) sure = store.addPuzzle(sure);
    }
    if (sure) kept.push(sure);
  }
  await keepBrilliancies(mine);
  if (rv !== mine) return;
  mine.checking = false;
  mine.puzzles = playable(kept);
  if (mine.puzzles.length) onPuzzles();
  const turn = costly(mine.puzzles);
  if (mine.atTurn && turn && resultOf(mine.game) !== 'win' && !mine.ply && !mine.explore && !mine.solving) mine.ply = turn.ply + 1;
  render();
}

// A brilliant move of yours that the import passed over is kept with the game too, for your friends.
async function keepBrilliancies(mine) {
  const saved = store.game(mine.game.id);
  if (!saved || saved.userColor !== mine.game.userColor) return;
  const have = Array.isArray(saved.brilliant) ? saved.brilliant : [];
  const more = [];
  for (const g of mine.graded) {
    if (g.grade !== 'brilliant' || g.color !== saved.userColor || have.some((b) => b.ply === g.i)) continue;
    try { const b = await checkBrilliant(mine.moves, g.i, longLook(await getEngine())); if (b) more.push(b); } catch (e) { console.warn(e); }
  }
  if (more.length) store.updateGame(saved.id, { brilliant: store.keepBrilliant(have, more) });
}

function nav(where) {
  if (!rv) return;
  if (rv.solving) stopSolving();
  rv.explore = null;
  const n = rv.moves.length;
  rv.ply = where === 'first' ? 0 : where === 'last' ? n : where === 'prev' ? Math.max(0, rv.ply - 1) : where === 'next' ? Math.min(n, rv.ply + 1) : rv.ply;
  if (where === 'flip') rv.orient = rv.orient === 'w' ? 'b' : 'w';
  render();
}

function goPly(k) {
  if (rv.solving) stopSolving();
  rv.explore = null;
  rv.ply = Math.max(0, Math.min(rv.moves.length, k));
  render();
}

/* ---------- Trying your own moves (exploring) ---------- */
async function boardMove(uci) {
  if (!rv) return;
  // A solved puzzle: carry on from its final position as your own line.
  if (rv.solving?.done) {
    const chess = new Chess(rv.solving.chess.fen());
    stopSolving();
    rv.explore = { chess, from: rv.ply, sans: [], ev: null, last: null };
  }
  if (rv.solving) return solveMove(uci);
  // Playing the game's own next move just steps forward.
  if (!rv.explore && rv.moves[rv.ply]?.lan === uci) return nav('next');
  const fen = rv.explore ? rv.explore.chess.fen() : rv.fens[rv.ply];
  const chess = rv.explore ? rv.explore.chess : new Chess(fen);
  if (!rv.explore) rv.explore = { chess, from: rv.ply, sans: [], ev: null, last: null };
  const mv = chess.move(uciToMove(uci));
  rv.explore.sans.push(mv.san);
  rv.explore.last = mv.lan;
  rv.explore.ev = null;
  if (rv.explore.coach) rv.explore.coach.at = null; // your own move from here
  render();
  evalExplore(rv.explore);
}

// A move in the coach's words: the board goes there, and the words stay beside it.
function showCoachMove(el) {
  const s = rv.solving?.done ? rv.solving : null;
  const kept = rv.explore?.coach;
  const g = rv.ply ? rv.graded[rv.ply - 1] : null;
  const from = kept || (s ? { c: rv.coach.get(s.p.id)?.text, fen: s.p.fen, words: {} }
    : g && { c: rv.coach.get(g.i)?.text, fen: rv.moves[g.i].before, words: wordsFor(g) });
  const to = from?.c && coachTarget(el, from.c);
  if (!to) return;
  if (s) stopSolving();
  const chess = new Chess(from.fen), sans = [];
  let last = null;
  for (const u of to.line.slice(0, to.ply)) { const mv = chess.move(uciToMove(u)); sans.push(mv.san); last = mv.lan; }
  rv.explore = { chess, from: rv.ply, sans, ev: null, last, coach: { ...from, at: to } };
  render();
  const top = $('rv-board').getBoundingClientRect().top;
  if (top < 0) scrollBy({ top: top - 60, behavior: 'smooth' });
  evalExplore(rv.explore);
}

async function evalExplore(ex) {
  const chess = ex.chess;
  const here = chess.fen();
  try {
    const engine = await getEngine();
    const c = new Chess(here);
    let ev;
    if (c.isCheckmate()) ev = { win: 0, lines: [], over: 'mate' };
    else if (c.isDraw()) ev = { win: 50, lines: [], over: 'draw' };
    else {
      const { lines } = await engine.analyse(here, { depth: Math.max(rv.depth, 14), multipv: 1 });
      ev = { win: lines[0] ? winPct(lines[0]) : 50, lines };
    }
    if (rv?.explore === ex && ex.chess.fen() === here) { ex.ev = ev; render(); }
  } catch (e) { console.warn(e); }
}

/* ---------- Solving a puzzle found in this game ---------- */
function startSolving(id) {
  const p = store.get(id);
  if (!p) return;
  rv.explore = null;
  if ($('rv-main').getBoundingClientRect().top < 0) toTop(); // from the report, back up to the board
  rv.ply = p.ply;
  rv.solving = { p, chess: new Chess(p.fen), step: 0, clean: true, done: false, msg: 'Find the better move.', cls: '', last: p.lastMove, marks: {} };
  render();
}
function stopSolving() { rv.solving = null; }

function solveMove(uci) {
  const s = rv.solving;
  if (s.done) return;
  const r = puzzleStep(s.p.solution, s.step, uci);
  if (r === 'wrong') {
    const probe = new Chess(s.chess.fen());
    const mv = probe.move(uciToMove(uci));
    if (probe.isCheckmate()) return solved(uci, `${mv.san} is checkmate. Solved!`);
    s.clean = false;
    s.marks = { [uci.slice(0, 2)]: 'bad', [uci.slice(2, 4)]: 'bad' };
    s.msg = `${mv.san} isn't it. Try again.`;
    s.cls = 'no';
    return tryOut(s, probe, mv);
  }
  const expected = s.p.solution[s.step];
  const mv = s.chess.move(uciToMove(expected));
  s.last = mv.lan;
  s.marks = { [mv.to]: 'good' };
  s.step++;
  if (r === 'done') return solved(null, `${mv.san} is right. Solved!`);
  s.msg = `${mv.san} is right. Keep going.`;
  s.cls = 'ok';
  render();
  setTimeout(() => {
    if (rv?.solving !== s) return;
    const reply = s.chess.move(uciToMove(s.p.solution[s.step++]));
    s.last = reply.lan;
    s.marks = {};
    render();
  }, 500);
}

// A wrong move stays on the board for a moment while the bar goes to what it was worth. Then the
// piece goes back, at once if you reach for the board again.
const TRY_MS = 2200;
async function tryOut(s, chess, mv) {
  const t = s.tried = { chess, last: mv.lan, timer: 0 };
  render();
  t.timer = setTimeout(() => settle(t), TRY_MS);
  try {
    const { lines } = await (await getEngine()).analyse(chess.fen(), { depth: 12 });
    if (!lines[0] || rv?.solving !== s || s.tried !== t) return;
    const from = puzzleWin(s.p), win = Math.round(100 - winPct(lines[0]));
    t.shown = true;
    s.low = win;
    if (from - win >= 5) s.msg = `${mv.san} isn't it: your chances dropped. Try again.`;
    render();
    swingWin('analysis', from, win, { color: s.p.userColor });
    clearTimeout(t.timer);
    t.timer = setTimeout(() => settle(t), TRY_MS);
  } catch (e) { console.warn(e); }
}
function settle(t = rv?.solving?.tried) {
  if (!t || rv?.solving?.tried !== t) return;
  clearTimeout(t.timer);
  rv.solving.tried = null;
  render();
}

function solved(uci, msg) {
  const s = rv.solving;
  if (uci) { const mv = s.chess.move(uciToMove(uci)); s.last = mv.lan; s.marks = { [mv.to]: 'good' }; }
  s.done = true;
  playSound('solved');
  const win = puzzleWin(s.p, { mate: s.chess.isCheckmate() }), low = s.low ?? s.p.playedWin;
  if (win != null && low != null && low < win) swingWin('analysis', low, win, { color: s.p.userColor });
  notePractice(s.p);
  store.record(s.p.id, s.clean);
  if (s.clean) countSolve();
  s.msg = s.clean ? `${msg} It rests for a week now.` : `${msg} Not on the first try, so it comes back soon.`;
  s.cls = 'ok';
  onPuzzles();
  render();
  evalSolved(s);
}

// The evaluation bar for a finished puzzle's final position.
async function evalSolved(s) {
  try {
    const c = new Chess(s.chess.fen());
    let ev;
    if (c.isCheckmate()) ev = { win: 0, lines: [], over: 'mate' };
    else if (c.isDraw()) ev = { win: 50, lines: [], over: 'draw' };
    else {
      const { lines } = await (await getEngine()).analyse(c.fen(), { depth: Math.max(rv.depth, 14), multipv: 1 });
      ev = { win: lines[0] ? winPct(lines[0]) : 50, lines };
    }
    if (rv?.solving === s) { s.ev = ev; render(); }
  } catch (e) { console.warn(e); }
}

function showAnswer() {
  const s = rv.solving;
  s.clean = false;
  s.done = true;
  s.tried = null;
  s.chess = new Chess(s.p.fen);
  for (const u of s.p.solution) { const mv = s.chess.move(uciToMove(u)); s.last = mv.lan; }
  s.marks = {};
  notePractice(s.p);
  store.record(s.p.id, false);
  s.msg = `The answer: ${lineSan(s.p.fen, s.p.solution, 10).join(' ')}. It comes back soon so you can try it again.`;
  s.cls = 'no';
  onPuzzles();
  render();
  evalSolved(s);
}

/* ---------- Drawing ---------- */
function current() {
  if (rv.solving) {
    const s = rv.solving;
    if (s.tried) return { chess: s.tried.chess, last: s.tried.last, marks: { ...s.marks, [s.tried.last.slice(2, 4)]: 'bad tried' }, ev: null, locked: true };
    const c = s.done ? rv.coach.get(s.p.id)?.text : null;
    const arrows = c?.show && s.last === c.show.line[c.show.ply - 1] && s.chess.history().length === c.show.ply ? c.show.arrows : [];
    return { arrows, chess: s.chess, last: s.last, marks: s.marks, ev: s.done ? s.ev || null : null, locked: false };
  }
  if (rv.explore) {
    const ex = rv.explore;
    return { arrows: ex.coach?.at ? arrowsAt(ex.coach.c, ex.coach.at.part, ex.coach.at.ply) : [], chess: ex.chess, last: ex.last, marks: {}, ev: ex.ev, locked: false };
  }
  const chess = new Chess(rv.fens[rv.ply]);
  return { chess, last: rv.ply ? rv.moves[rv.ply - 1].lan : null, marks: {}, ev: rv.evals[rv.ply], locked: false };
}

function render() {
  if (!rv || picking) return;
  const cur = current();
  board.set({ chess: cur.chess, orientation: rv.orient, lastMove: cur.last, marks: cur.marks, locked: cur.locked, arrows: cur.arrows || [] });
  const turn = cur.chess.turn();
  // Evaluation bar: White's share of the winning chances.
  const bar = $('rv-bar');
  bar.classList.toggle('flip', rv.orient === 'b');
  bar.classList.toggle('wait', !cur.ev);
  const w = cur.ev ? whiteWin(cur.ev, turn) : 50;
  $('rv-bar-fill').style.height = `${w}%`;
  $('rv-bar-score').textContent = cur.ev ? scoreText(cur.ev, turn) : '…';
  bar.setAttribute('aria-label', cur.ev ? `Evaluation ${scoreText(cur.ev, turn)}, White's winning chances ${Math.round(w)}%` : 'Evaluating');
  bar.classList.toggle('bdown', w < 50);
  pageBar(w, cur.ev, turn);
  // Arrows: the best move here (green) and, on a graded game move, the move played (red).
  let arrows = '';
  if (!rv.solving && rv.showBest && !cur.arrows?.length && cur.ev?.lines?.[0]) arrows += arrowSvg(cur.ev.lines[0].pv[0], 'best');
  $('rv-arrows').innerHTML = `<defs>${['best', 'played'].map((k) => `<marker id="rv-head-${k}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="2.6" markerHeight="2.6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="rv-head ${k}"/></marker>`).join('')}</defs>${arrows}`;
  $('rv-nav').querySelectorAll('[data-nav]').forEach((b) => {
    const k = b.dataset.nav;
    if (k === 'first' || k === 'prev') b.disabled = rv.ply === 0 && !rv.explore && !rv.solving;
    if (k === 'next' || k === 'last') b.disabled = rv.ply >= rv.moves.length && !rv.explore && !rv.solving;
  });
  renderPanel(cur);
}

// The page behind the board is the same evaluation; the words give your chance (White's in a
// game that isn't yours).
function pageBar(white, known, turn) {
  const { solving: s, game } = rv;
  const side = game.userColor || 'w';
  const opts = { color: side };
  // Solving: the bar rests in the middle until the puzzle is over, so it doesn't give away how the
  // position stands. A wrong move swings it for a moment (tryOut).
  if (s && !s.done) { if (!s.tried?.shown) setWin('analysis', null, { ...opts, hidden: true }); return; }
  if (s && !known) return setWin('analysis', puzzleWin(s.p), opts);
  if (known) setWin('analysis', winFor(side, white), { ...opts, score: scoreText(known, turn) });
  else waitWin('analysis');
}

function arrowSvg(uci, kind) {
  if (!uci) return '';
  const { x1, y1, x2, y2 } = arrowCoords(uci, rv.orient);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const cut = 0.32 / len; // stop short so the head sits on the square
  return `<line class="rv-arrow ${kind}" x1="${x1}" y1="${y1}" x2="${x2 - (x2 - x1) * cut}" y2="${y2 - (y2 - y1) * cut}" marker-end="url(#rv-head-${kind})" data-uci="${uci}"/>`;
}

// How a move is spoken of in the headline: "13… Ba6, a blunder".
const GRADE_WORDS = { brilliant: 'brilliant', great: 'a great move', best: 'the best move', excellent: 'an excellent move', good: 'a good move', book: 'a book move', forced: 'the only move', inaccuracy: 'an inaccuracy', mistake: 'a mistake', miss: 'a missed chance', blunder: 'a blunder' };

// A player's name: the PGN's, else the one saved with the game.
function nameOf(color) {
  const tag = rv.headers[color === 'w' ? 'White' : 'Black'];
  return (tag && tag !== '?' && tag) || (color === rv.game.userColor ? rv.game.user : rv.game.opponent) || (color === 'w' ? 'White' : 'Black');
}
// What the headline doesn't say already.
function why(g) {
  if (g.grade === 'book' && rv.openings[g.i]?.text) return ''; // the opening's own words follow
  const text = explain(g, who(g.color)).replace(/^\S+ \S+ is (an? (mistake|inaccuracy|blunder)|the best move)\. ?/, '');
  return text ? `<p>${esc(text)}</p>` : '';
}
// The coach's words on a graded move: why the best move is best, and what a bad one allowed.
// Asked for once the game is analyzed and you stop on a move, then kept while the game is open.
const BAD = ['inaccuracy', 'mistake', 'blunder', 'miss'];
function coachHtml(g, pz) {
  if (!g.bestUci || g.grade === 'book' || g.grade === 'forced') return '';
  const c = rv.coach.get(g.i);
  if (!c) askCoach(g.i, () => moveQuestion(g), () => rv.ply === g.i + 1 && !rv.solving && !rv.explore);
  const said = coachWords(c?.text, rv.moves[g.i].before, wordsFor(g, pz));
  return said ? `<p class="coach">${said}</p>` : '';
}
// A move that is a puzzle you haven't solved: its answer isn't explained yet.
const wordsFor = (g, pz = rv.puzzles.find((p) => p.ply === g.i)) => ({ best: !spoils(pz), played: BAD.includes(g.grade) });
function moveQuestion(g) {
  const { moves, evals } = rv;
  const m = moves[g.i], [best, second] = evals[g.i].lines, reply = evals[g.i + 1].lines[0];
  const foe = who(g.color === 'w' ? 'b' : 'w');
  const same = { fen: m.before, prior: exchangeBefore(moves, g.i), bestWin: g.bestWin };
  // As good as Stockfish's choice: the move that was played is the one to explain.
  if (g.grade === 'best' || g.grade === 'great' || g.grade === 'brilliant') {
    if (m.lan !== best.pv[0]) return { ...same, best: m.lan, line: [m.lan, ...(reply?.pv || [])], mate: reply?.mate < 0 ? 1 - reply.mate : null };
    return { ...same, best: m.lan, line: best.pv, mate: best.mate, secondWin: second?.win };
  }
  // When the move left the book, the named moves are listed beside this already.
  const book = rv.openings[g.i]?.left ? null : bookBest(rv.lines, m.before, best.pv[0]);
  return { ...same, book, best: best.pv[0], line: best.pv, mate: best.mate, secondWin: second?.win,
    playedUci: m.lan, playedSan: m.san, playedPrior: exchangeBefore(moves, g.i + 1), reply: { line: reply?.pv || [], mate: reply?.mate },
    by: who(g.color), foe: foe === 'You' ? 'you' : foe };
}
async function askCoach(key, question, wanted) {
  const mine = rv;
  if (mine.running || mine.checking || mine.coach.has(key)) return;
  mine.coach.set(key, {});
  try {
    // Stepping quickly through a game doesn't ask about every move on the way.
    await new Promise((r) => setTimeout(r, 120));
    if (rv !== mine || !wanted()) { mine.coach.delete(key); return; }
    const text = await coachFor(question(), await getEngine());
    mine.coach.set(key, { text });
    // Only the words are drawn again: redrawing the board would drop a piece you just picked up.
    if (rv === mine && wanted() && (!rv.solving || rv.solving.done)) { const now = current(); renderPanel(now); if (now.arrows) board.point(now.arrows); }
  } catch (e) { console.warn(e); }
}
function who(color) {
  if (color === rv.game.userColor) return 'You';
  return rv.game.opponent || (color === 'w' ? rv.headers.White : rv.headers.Black) || (color === 'w' ? 'White' : 'Black');
}

function renderPanel(cur) {
  const { game, graded, moves } = rv;
  const done = rv.evals.filter(Boolean).length;
  const total = rv.fens.length;
  const white = { name: nameOf('w'), s: sideSummary(graded, 'w') };
  const black = { name: nameOf('b'), s: sideSummary(graded, 'b') };
  // A player's name as HTML, with a title badge (GM, IM, NM...) when they have one.
  const named = (p, c) => `${titleBadge(playerTitle(game, rv.headers, c))}${esc(p.name)}`;
  // Accuracy: Chess.com's or Lichess's own number when the game has one, else Lichess's formula
  // on our analysis. Average centipawn loss (Lichess's method) for every game.
  const cps = lichessCps(rv.evals, rv.fens);
  const start = rv.fens[0].split(' ')[1];
  const formula = lichessAccuracy(cps, start);
  const ourAcpl = lichessAcpl(cps, start);
  const SOURCE = { chesscom: "Accuracy, from Chess.com", lichess: 'Accuracy, from Lichess', formula: "Accuracy, by Lichess's formula" };
  const accs = { w: shownAccuracy(formula.w, game.accuracies, 'w'), b: shownAccuracy(formula.b, game.accuracies, 'b') };
  const acc = (p, c) => `<div class="rv-acc ${c}" data-source="${accs[c].source}"><span title="${esc(p.name)}">${named(p, c)}</span><b>${accs[c].value == null ? '–' : accs[c].value.toFixed(1)}</b></div>`;
  const status = rv.running
    ? `<div class="rv-progress"><p class="meta">Stockfish is checking every move… ${done} of ${total}</p><div class="bar"><i style="width:${Math.round((done / total) * 100)}%"></i></div></div>`
    : rv.error ? `<p class="status no">${esc(rv.error)}</p>` : '';

  // What worked in a game you won, best first: each line goes to its place in the game.
  const over = !rv.running && !rv.error && done === total && game.userColor && resultOf(game) === 'win';
  const worked = over ? workedOut(game, moves, rv.fens, rv.evals, rv.puzzles) : [];
  const plyOf = (w) => (w.ply != null ? w.ply + 1 : w.no == null ? null : moves.findIndex((m) => m.color === game.userColor && +m.before.split(' ')[5] === w.no));
  const workedList = `<ul class="rv-worked">${worked.map((w) => { const k = plyOf(w); return `<li>${k > 0 ? `<button type="button" class="txt" data-ply="${k}">${workedText(w, game.userColor)}</button>` : workedText(w, game.userColor)}</li>`; }).join('')}</ul>`;

  // The move being looked at.
  const g = rv.ply ? graded[rv.ply - 1] : null;
  let focus, nextBest = '';
  if (rv.solving) {
    const s = rv.solving;
    askCoach(s.p.id, () => puzzleQuestion(s.p, { moves: rv.moves }), () => rv.solving === s);
    const c = rv.coach.get(s.p.id)?.text;
    const said = coachWords(c, s.p.fen);
    focus = `<div class="rv-solve cat-${s.p.category}"><div class="card-top">${s.done ? `<span class="chip ${s.p.category}">${CAT[s.p.category]}</span>` : ''}<span class="meta">Move ${s.p.moveNo}</span></div>
      <h2><span class="turn ${s.p.userColor}"></span>${s.p.userColor === 'w' ? 'White' : 'Black'} to move</h2>
      <p class="meta">In the game you played ${esc(s.p.playedSan)}. ${s.p.solution.length > 1 ? `Find the line (${Math.ceil(s.p.solution.length / 2)} moves).` : ''}</p>
      <p class="status ${s.cls}" aria-live="polite">${esc(s.msg)}</p>
      ${s.done && said ? `<p class="coach">${said}</p>` : ''}
      ${s.done ? '<p class="meta rv-play-on">Play any move on the board to keep analyzing from here.</p>' : ''}
      <div class="row">${s.done ? '<button type="button" data-act="unsolve" class="primary">Back to the game</button>'
        : '<button type="button" data-act="hint">Hint</button><button type="button" data-act="answer">Show answer</button><button type="button" data-act="unsolve" class="ghost">Back to the game</button>'}</div></div>`;
  } else if (rv.explore) {
    const ex = rv.explore;
    const ev = ex.ev;
    const best = ev?.lines?.[0] ? lineSan(ex.chess.fen(), ev.lines[0].pv, 6).join(' ') : '';
    focus = `<div class="rv-move">${ex.coach ? `<p class="coach">${coachWords(ex.coach.c, ex.coach.fen, ex.coach.words)}</p>` : ''}
      <p><b>${ex.coach?.at ? 'On the board:' : 'Your line:'}</b> ${esc(ex.sans.join(' '))}</p>
      ${bookAt(rv.lines, ex.chess.fen()) ? `<p class="opening">Book: the ${esc(bookAt(rv.lines, ex.chess.fen()).name)}.</p>` : ''}
      <p class="meta">${ev ? `Evaluation ${esc(scoreText(ev, ex.chess.turn()))}${best ? ` · best line ${esc(best)}` : ''}` : 'Stockfish is thinking…'}</p>
      ${mastersBox(ex.chess.fen())}<div class="row"><button type="button" data-act="back">Back to the game</button></div></div>`;
  } else if (g?.grade) {
    const ev = rv.evals[rv.ply];
    nextBest = ev?.lines?.[0] ? lineSan(rv.fens[rv.ply], ev.lines[0].pv, 6).join(' ') : '';
    const bad = ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(g.grade);
    const pz = rv.puzzles.find((p) => p.ply === g.i);
    focus = `<div class="rv-move g-${g.grade}"><p class="rv-grade" data-grade="${g.grade}"><b>${esc(`${g.moveNo}${g.color === 'b' ? '\u2026' : '.'} ${g.san}`)}, ${GRADE_WORDS[g.grade]}</b></p>
      ${why(g)}
      ${openingHtml(g, pz)}
      ${coachHtml(g, pz)}
      ${bad && g.bestUci && (!pz || rv.showPlayed) ? `<p class="meta">Best line: ${esc(lineSan(moves[g.i].before, rv.evals[g.i]?.lines[0]?.pv, 6).join(' '))}</p>` : ''}
      ${pz ? `<div class="row"><button type="button" class="primary" data-solve="${esc(pz.id)}">${isSolved(store.get(pz.id) || {}) ? 'Solve it again' : 'Try it yourself'}</button></div>` : ''}
      ${bad && g.bestUci ? `<p class="row"><button type="button" class="link" data-act="show-played">${rv.showPlayed ? 'Hide the comparison' : 'Compare with the best move'}</button></p>` : ''}
      ${mastersBox(rv.fens[rv.ply], rv.puzzles.find((p) => p.ply === rv.ply))}</div>`;
  } else if (rv.ply === 0 && worked.length) {
    const cost = costly(rv.puzzles);
    focus = `<div class="rv-move rv-won"><h2>What worked</h2>${workedList}
      ${cost ? `<p>One to fix: ${esc(moveText(cost))} ${costWords(cost)}.</p><div class="row"><button type="button" class="primary" data-solve="${esc(cost.id)}">Try it yourself</button></div>` : ''}</div>`;
  } else if (rv.ply === 0) {
    focus = `<div class="rv-move"><p>${rv.running ? 'Step through the moves while Stockfish works, or wait for the full report.' : 'Step through it with the arrows, or pick a move or a point on the graph. Move a piece yourself to try another line.'}</p></div>`;
  } else {
    focus = `<div class="rv-move"><p class="meta">Checking this move…</p></div>`;
  }

  // Move list, two moves to a row.
  let list = '';
  for (let i = 0; i < moves.length; i += 2) {
    const cell = (j) => {
      const m = graded[j];
      if (!m) return '<span></span>';
      const mark = m.grade && !['best', 'excellent', 'good'].includes(m.grade) ? `<i class="rv-mark g-${m.grade}" title="${GRADES[m.grade].label}">${GRADES[m.grade].mark}</i>` : '';
      return `<button type="button" class="rv-mv${rv.ply === j + 1 && !rv.explore ? ' on' : ''}${m.grade ? ` g-${m.grade}` : ''}" data-ply="${j + 1}">${esc(m.san)}${mark}</button>`;
    };
    const no = graded[i]?.moveNo ?? '';
    list += `<span class="rv-no">${no}${graded[i]?.color === 'b' ? '...' : '.'}</span>${graded[i]?.color === 'b' ? `${cell(i)}<span></span>` : `${cell(i)}${cell(i + 1)}`}`;
    if (graded[i]?.color === 'b') i--; // a game starting with Black to move
  }

  // Under the player names: centipawn loss (Lichess's own number when the game has one, else
  // Lichess's method), then how many moves of each kind each player made.
  const cpl = (c) => (Number.isFinite(game.acpl?.[c]) ? game.acpl[c] : ourAcpl[c]);
  const cplFrom = game.acpl?.site === 'Lichess' && Number.isFinite(game.acpl.w) ? 'Average centipawn loss, from Lichess' : 'Average centipawn loss per move (Lichess\'s method)';
  const shown = GRADE_ORDER.filter((k) => k !== 'forced' && (white.s.counts[k] || black.s.counts[k]));
  const hasCpl = cpl('w') != null || cpl('b') != null;
  // Lichess's performance rating: the opponent's rating, +500 for a win, -500 for a loss.
  const perf = gamePerformance(rv.headers, game);
  const hasPerf = perf.w != null || perf.b != null;
  // The other way of counting accuracy waits with the other numbers, so a game has one score.
  const one = (v) => (v == null ? '–' : v.toFixed(1));
  const byLichess = ['w', 'b'].some((c) => accs[c].source !== 'formula' && accs[c].lichess != null);
  const byChesscom = ['w', 'b'].some((c) => accs[c].source === 'formula' && accs[c].value != null) && [white, black].some((p) => p.s.accuracy != null);
  const head = `<thead><tr><th></th><th>${named(white, 'w')}</th><th>${named(black, 'b')}</th></tr></thead>`;
  const table = shown.length ? `<table class="rv-counts">${head}<tbody>${
    shown.map((k) => `<tr><th><span class="rv-mark g-${k}">${GRADES[k].mark}</span>${GRADES[k].label}</th><td>${white.s.counts[k]}</td><td>${black.s.counts[k]}</td></tr>`).join('')}</tbody></table>` : '';
  const more = hasCpl || hasPerf || byLichess || byChesscom ? `<details class="rv-more"${rv.moreOpen ? ' open' : ''}><summary>More numbers</summary><table class="rv-counts">${head}<tbody>${
    hasCpl ? `<tr class="rv-cpl" title="${cplFrom}"><th>Centipawn loss</th><td>${cpl('w') ?? '–'}</td><td>${cpl('b') ?? '–'}</td></tr>` : ''}${
    hasPerf ? `<tr class="rv-cpl rv-perf" title="Lichess's performance rating for one game: the opponent's rating, plus 500 for a win, minus 500 for a loss, the same for a draw"><th>Performance rating</th><td>${perf.w ?? '–'}</td><td>${perf.b ?? '–'}</td></tr>` : ''}${
    byLichess ? `<tr class="rv-cpl"><th>Accuracy by Lichess's formula</th><td>${one(accs.w.lichess)}</td><td>${one(accs.b.lichess)}</td></tr>` : ''}${
    byChesscom ? `<tr class="rv-cpl"><th>Chess.com-style accuracy estimate</th><td>${one(white.s.accuracy)}</td><td>${one(black.s.accuracy)}</td></tr>` : ''}</tbody></table></details>` : '';

  const puzzles = rv.puzzles.length ? `<div class="rv-puzzles"><h2>Puzzles from this game</h2><ul>${rv.puzzles.map((p) => {
    const st = store.get(p.id);
    const done = st && isSolved(st);
    return `<li><p><b>${esc(moveText(p))}</b>${CAT[p.category]}${done ? ', solved' : ''}</p><button type="button" data-solve="${esc(p.id)}">${done ? 'Solve again' : 'Solve'}</button></li>`;
  }).join('')}</ul></div>`
    : rv.checking ? '<h2>Puzzles from this game</h2><p class="rv-none">Double-checking the puzzles from this game…</p>'
    : !rv.running && !rv.error ? `<h2>Puzzles from this game</h2><p class="rv-none">None of your moves in this game became a puzzle. Moves before move ${DEFAULTS.skipMoves} count as the opening and are left out.</p>` : '';

  const res = rv.headers.Result && rv.headers.Result !== '*' ? rv.headers.Result.replace('1/2-1/2', '½-½') : '';
  $('rv-say').innerHTML = `${status}${focus}`;
  const mine = game.userColor;
  const n = Math.ceil(moves.length / 2);
  const result = { win: 'Won', loss: 'Lost', draw: 'Drew' }[resultOf(game)];
  const name = openingName(game) || (rv.openings.some((o) => o.book) ? rv.openings.at(-1).name : '');
  $('rv-head').innerHTML = `<button type="button" class="txt back" data-act="pick">All games</button>
    <h1 class="rv-title">${mine ? `${mine === 'w' ? 'White' : 'Black'}, against ${versusName(game)}` : `${named(white, 'w')} against ${named(black, 'b')}`}</h1>
    <p>${mine && result ? `${result} in ${n} move${n === 1 ? '' : 's'}${HOW[game.how] ? `, ${HOW[game.how]}` : ''}.` : `${n} move${n === 1 ? '' : 's'}${res ? `, ${esc(res)}` : ''}.`}${name ? ` ${esc(name)}.` : ''}</p>`;
  $('rv-panel').innerHTML = `<div class="rv-card">
      <div class="rv-accs">${acc(white, 'w')}${acc(black, 'b')}<p>${SOURCE[accs[mine || 'w'].source]}</p></div>
      <div class="rv-list" role="list" aria-label="Moves">${list}</div>
    </div>`;
  // The report has the width of the page, under the graph. It waits while a puzzle is being solved.
  const from = [whenText(game), game.site === 'PGN' ? '' : game.site].filter(Boolean).map(esc).join(', on ') || 'A pasted game';
  $('rv-report').hidden = rv.running || !!rv.error || !!(rv.solving && !rv.solving.done);
  $('rv-report').innerHTML = `<section>${worked.length && rv.ply ? `<div class="rv-won"><h2>What worked</h2>${workedList}</div>` : ''}${puzzles}
      <div class="rv-extra">
        <label class="check rv-opt"><input type="checkbox" id="rv-best" ${rv.showBest ? 'checked' : ''}> Show the best move as an arrow</label>
        ${nextBest ? `<p>Engine line from here: ${esc(nextBest)}</p>` : ''}
        <p>${from}.${game.url ? ` <a href="${esc(game.url)}" target="_blank" rel="noopener">Open it there</a>` : ''}</p>
      </div></section>
    ${table || more ? `<section><h2>Move by move</h2>${table}${more}</section>` : ''}`;
  $('rv-graphbox').innerHTML = reviewGraph();
  // Played-vs-best arrows for a graded mistake, when asked.
  if (rv.showPlayed && g?.bestUci && !rv.explore && !rv.solving) {
    const svg = $('rv-arrows');
    svg.innerHTML += arrowSvg(g.lan, 'played') + arrowSvg(g.bestUci, 'best prev');
  }
  // Keep the current move in view in the list, without moving the page.
  const box = $('rv-panel').querySelector('.rv-list'), on = box?.querySelector('.rv-mv.on');
  if (on) box.scrollTop += on.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
}

// The whole game under the board, from your side: click it to jump to a move.
function reviewGraph() {
  if (rv.solving && !rv.solving.done) return ''; // it would show how the position stands
  if (rv.evals.filter(Boolean).length < rv.fens.length) return '';
  const p = costly(rv.puzzles);
  const { values, turn } = reviewValues(rv.evals, rv.fens, p?.ply);
  return graphHtml({ values, turn, id: 'rv-graph', now: rv.ply / Math.max(1, rv.fens.length - 1), color: rv.game.userColor, label: `${rv.game.userColor ? 'Your' : "White's"} winning chances through the game. Click to jump to a move.` });
}

// Under the mouse, as on Lichess: the move, how it was graded and Stockfish's score after it.
function graphTip(e) {
  const graph = $('rv-graph');
  if (!graph || !rv) return;
  const at = graph.querySelector('.gg-at'), tip = graph.querySelector('.gg-tip');
  const over = e.type === 'pointermove' && e.pointerType !== 'touch' && graph.contains(e.target);
  at.hidden = tip.hidden = !over;
  if (!over) return;
  const r = graph.getBoundingClientRect();
  const last = rv.fens.length - 1;
  const k = Math.max(0, Math.min(last, Math.round(((e.clientX - r.left) / r.width) * last)));
  const ev = rv.evals[k], turn = rv.fens[k].split(' ')[1], g = k ? rv.graded[k - 1] : null;
  const dot = dotAt([0, winFor(rv.game.userColor, whiteWin(ev, turn))], 0);
  at.style.left = `${(k / last) * 100}%`;
  at.style.top = `${dot.y}%`;
  const name = g ? `${g.moveNo}${g.color === 'b' ? '\u2026' : '.'} ${g.san}` : 'Start';
  const grade = ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(g?.grade) ? `, ${GRADE_WORDS[g.grade]}` : '';
  tip.innerHTML = `<b>${esc(name + grade)}</b> ${esc(scoreText(ev, turn))}`;
  const half = tip.offsetWidth / 2;
  tip.style.left = `${Math.max(half, Math.min(r.width - half, (k / last) * r.width))}px`;
}

function panelClick(e) {
  const t = e.target;
  if (t.closest('.cm')) return showCoachMove(t);
  const master = t.closest('[data-master]');
  if (master) return boardMove(master.dataset.master);
  // The fold with the masters' moves stays the way you left it from move to move.
  if (t.closest('.rv-more > summary')) { rv.moreOpen = !t.closest('.rv-more').open; return; }
  if (t.closest('.mm-box > summary')) { rv.mmOpen = !t.closest('.mm-box').open; return; }
  const ply = t.closest('[data-ply]');
  if (ply) return goPly(+ply.dataset.ply);
  const sv = t.closest('[data-solve]');
  if (sv) return startSolving(sv.dataset.solve);
  if (t.id === 'rv-best') { rv.showBest = t.checked; return render(); }
  const graph = t.closest('#rv-graph');
  if (graph) {
    const r = graph.getBoundingClientRect();
    return goPly(Math.round(((e.clientX - r.left) / r.width) * (rv.fens.length - 1)));
  }
  const act = t.closest('[data-act]')?.dataset.act;
  if (act === 'pick') { abort?.abort(); picking = true; showReview(); toTop(); }
  else if (act === 'back') { rv.explore = null; render(); }
  else if (act === 'unsolve') { stopSolving(); render(); }
  else if (act === 'answer') showAnswer();
  else if (act === 'show-played') { rv.showPlayed = !rv.showPlayed; render(); }
  else if (act === 'hint') {
    const s = rv.solving;
    s.clean = false;
    s.marks = { [s.p.solution[s.step].slice(0, 2)]: 'hint' };
    s.msg = 'Hint: move the highlighted piece.';
    render();
  }
}

// For tests and the console.
export const _state = () => rv;
