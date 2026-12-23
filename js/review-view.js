// The Analysis page: pick one of your games (or paste a PGN), Stockfish checks every move,
// and you step through it with an evaluation bar, graded moves, best-move arrows and a graph.
// The missed wins and blunders it finds become puzzles you can solve right on the board;
// a puzzle solved here counts as solved everywhere (it leaves the Train queue).
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { uciToMove, winPct, confirmPuzzle, DEFAULTS } from './analyzer.js';
import { chessComGames, lichessGames, pgnGames, chessComAccuracies, lichessGameStats } from './importers.js';
import * as store from './store.js';
import { SITES, playerOn, agoText } from './accounts.js';
import { SITE_VIEWS, nameChoices, nameView } from './sites.js';
import { miniBoardHtml } from './lounge.js';
import { isSolved, playable } from './library.js';
import { titleBadge, playerTitle, versus, refreshTitled } from './titles.js';
import {
  GRADES, GRADE_ORDER, DEPTHS, gameMoves, reviewGame, gradeMoves, bookPlies, sideSummary, explain, reviewPuzzles,
  userColorOf, arrowCoords, shownAccuracy, gamePerformance, lichessCps, lichessAccuracy, lichessAcpl, graphPoints, curveArea, scoreText, whiteWin, lineSan, saveReview, findReview, loadReviews, puzzleStep,
} from './review.js';
import { setWin, waitWin, showWinBar, puzzleWin, winFor } from './winbar.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const CAT = { missed_win: 'Missed win', blunder: 'Blunder', positional: 'Critical positional move' };
const RESULT = { win: 'Won', loss: 'Lost', draw: 'Drew' };

let board = null;
let onPuzzles = () => {};
let moreOpen = false; // the Details under the move list stay open or closed while you step
let rv = null; // the open review
let picking = true;
let recent = []; // games listed in the picker: yours, or another player's from the form
let other = null; // another player's name while their games are listed
const latest = {}; // site -> { user, games, error, at, loading }: your latest games
const FETCH = 13; // games asked for from each site: your last one large, then full rows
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
  $('rv-panel').addEventListener('toggle', (e) => { if (e.target.matches('.rv-more')) moreOpen = e.target.open; }, true);
  $('rv-say').addEventListener('click', panelClick);
  $('rv-nav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]');
    if (b) nav(b.dataset.nav);
  });
  addEventListener('keydown', (e) => {
    if ($('view-analysis').hidden || !rv || picking || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key];
    if (k) { e.preventDefault(); nav(k); }
  });
}

// Called by the router whenever the Analysis page opens.
let titlesAsked = false;
export function showReview() {
  // Load Chess.com's titled-player lists once (saved for a week), then redraw with the badges.
  if (!titlesAsked) {
    titlesAsked = true;
    refreshTitled().then(() => { if ($('view-analysis').hidden) return; if (picking) renderPick(); else render(); }).catch(() => {});
  }
  $('rv-pick').hidden = !picking;
  $('rv-main').hidden = picking;
  if (picking) { showWinBar(null); renderPick(); } else { render(); showWinBar('analysis'); }
}

/* ---------- Picking a game ---------- */
let src = null;
let depthPick = 'standard';
let otherOpen = false;
const DEPTH_NAMES = [['quick', 'Quick'], ['standard', 'Standard'], ['deep', 'Deep, slower']];

// Your usernames: linked accounts, else whoever played the first games you imported.
const myNames = () => Object.fromEntries(Object.keys(SITES).map((site) => [site, playerOn(site, store.accounts(), store.games(), store.analysedAt)]));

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
      <li><b>Your mistakes become puzzles</b><span>Solve them right there, or later on the Train page.</span></li>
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
    ${view ? '' : `<p class="rv-link">To see your own games here each time, <a href="#account/link">link Chess.com or Lichess</a>.</p>`}
    <div class="rv-pick${view ? ' known' : ''}"><details class="rv-other" id="rv-other"${!view || otherOpen ? ' open' : ''}>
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
    </details>
    ${view || loadReviews().length ? '' : introHtml}</div>
    <div id="rv-saved"></div>`;
  renderMine();
}

// The list of games: a switch for your accounts, your last game large, the rest as boards.
function renderMine() {
  const names = myNames();
  const accounts = store.accounts();
  const choices = nameChoices(names, accounts);
  const view = nameView(names, accounts);
  const box = $('rv-recent');
  if (!box) return;
  const sites = Object.keys(SITES).filter((s) => names[s] && (view === 'all' || view === s));
  const state = sites.map((s) => latest[s]).filter(Boolean);
  if (!other) recent = state.flatMap((m) => m.games).sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, FETCH);
  const loading = !other && state.some((m) => m.loading);
  const errors = other ? [] : state.map((m) => m.error).filter(Boolean);
  const focus = box.contains(document.activeElement) ? document.activeElement : null;
  const back = focus && ['data-site', 'data-recent', 'id'].map((a) => focus.getAttribute(a) && `[${a}="${CSS.escape(focus.getAttribute(a))}"]`).find(Boolean);
  if (!view && !other) box.innerHTML = '';
  else {
    const who = other ? `${esc(other)}'s recent games` : 'Your recent games';
    const seg = !other && choices.length > 1 ? `<div class="seg site-seg" id="rv-site" role="group" aria-label="Which account">${SITE_VIEWS.filter(([k]) => choices.includes(k)).map(([k, label]) => `<button type="button" data-site="${k}" aria-pressed="${k === view}">${label}</button>`).join('')}</div>` : '';
    const [last, ...rest] = recent;
    box.innerHTML = `<div class="rv-bar-top"><h2>${who}</h2>${seg}
        <div class="rv-tools">${view ? depthHtml() : ''}
          ${other ? '<button type="button" data-mine>Close</button>' : `<button type="button" data-refresh${loading ? ' disabled' : ''}>${loading ? 'Loading…' : 'Refresh'}</button>`}</div></div>
      ${errors.map((e) => `<p class="err" role="alert">${esc(e)}</p>`).join('')}
      ${last ? `${lastHtml(last)}${rest.length ? `<ul class="rv-cards">${rest.map((g, i) => cardHtml(g, i + 1)).join('')}</ul>` : ''}`
        : loading ? `<div class="rv-wait" role="status"><div class="mini mwait"></div><p>Getting your latest games from ${sites.map((s) => SITES[s].name).join(' and ')}…</p></div>`
        : errors.length ? '' : `<p class="empty">No standard chess games found for ${sites.map((s) => `${esc(names[s])} on ${SITES[s].name}`).join(' or ')} yet. Play one and it shows up here.</p>`}`;
    if (back) box.querySelector(back)?.focus();
  }
  // Games analyzed before that are not already on screen.
  const shown = new Set(recent.map((g) => g.id));
  const saved = loadReviews().filter((r) => !shown.has(r.id));
  if ($('rv-saved')) $('rv-saved').innerHTML = `${saved.length ? `<h2>Analyzed before</h2><ul class="rv-games">${saved.map((r) => gameRow(r.game, `data-saved="${esc(r.id)}"`)).join('')}</ul>` : ''}`;
}

// The final position of a game, worked out once.
const ends = new Map();
function endOf(g) {
  if (!ends.has(g.id)) {
    try {
      const { moves, fens } = gameMoves(g.pgn);
      ends.set(g.id, { fen: fens.at(-1), last: moves.at(-1)?.lan || null, moves });
    } catch { ends.set(g.id, null); }
  }
  return ends.get(g.id);
}
const endBoard = (g) => { const e = endOf(g); return e ? miniBoardHtml(e.fen, g.userColor, e.last) : '<div class="mini mwait"></div>'; };
// Analyzed at least as deeply as picked now: it opens without running again.
const analyzed = (g) => !!findReview(g.id, depthChoice());
const speed = (g) => (g.timeClass ? g.timeClass[0].toUpperCase() + g.timeClass.slice(1) : '');
const when = (g) => (g.date ? agoText(g.date) : '');
const openingName = (g) => g.opening?.name || decodeURIComponent((g.opening?.url || '').split('/').at(-1) || '').replace(/-?\d+\..*$/, '').replace(/-/g, ' ').trim();
// How it ended, in words: "by checkmate", "on time". Chess.com and Lichess name these differently.
const HOW = { checkmated: 'by checkmate', mate: 'by checkmate', resigned: 'by resignation', resign: 'by resignation', timeout: 'on time', outoftime: 'on time', abandoned: 'by abandonment', stalemate: 'by stalemate', repetition: 'by repetition', agreed: 'by agreement', insufficient: 'with too few pieces to win', '50move': 'by the 50-move rule', timevsinsufficient: 'on time, with too few pieces to win' };
const resultText = (g) => { const r = RESULT[resultOf(g)]; return r ? `${r}${HOW[g.how] ? ` ${HOW[g.how]}` : ''}` : 'Not finished'; };

// An analyzed game as black and white: the white side is your winning chance, move by move.
function curveHtml(g, cls) {
  const saved = findReview(g.id, 0);
  if (!saved) return '';
  try {
    const { fens } = gameMoves(g.pgn);
    const d = curveArea(saved.evals || [], fens, g.userColor || 'w');
    return d ? `<svg class="rv-curve ${cls}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/><line x1="0" y1="50" x2="100" y2="50"/></svg>` : '';
  } catch { return ''; }
}

function lastHtml(g) {
  const e = endOf(g);
  const n = e ? Math.ceil(e.moves.length / 2) : 0;
  const name = openingName(g);
  const sheet = e ? sheetHtml(e.moves) : '';
  const curve = curveHtml(g, 'big');
  return `<article class="rv-last ${resultOf(g) || ''}${curve ? ' has-curve' : ''}">
    ${curve ? `<div class="rv-hero">${curve}<p>Your winning chance, move by move</p></div>` : ''}
    <button type="button" class="rv-last-board" data-recent="0" tabindex="-1" aria-hidden="true">${endBoard(g)}</button>
    <div class="rv-last-body">
      <h3>${resultText(g)} against ${versusName(g)}</h3>
      <dl><div><dt>Played</dt><dd>${esc(when(g) || 'Unknown')}</dd></div><div><dt>Speed</dt><dd>${esc(speed(g) || 'Unknown')}</dd></div><div><dt>Length</dt><dd>${n} move${n === 1 ? '' : 's'}</dd></div><div><dt>Site</dt><dd>${esc(g.site)}</dd></div></dl>
      ${name ? `<p class="rv-open">${esc(name)}</p>` : ''}
      <button type="button" class="primary" data-recent="0">${analyzed(g) ? 'Open the analysis' : 'Analyze this game'}</button>
    </div>
    ${sheet}
  </article>`;
}

// The last moves of a game as on a score sheet: number, White, Black.
function sheetHtml(moves) {
  const rows = [];
  for (const m of moves) {
    const no = +m.before.split(' ')[5];
    if (m.color === 'w' || !rows.length) rows.push({ no, w: m.color === 'w' ? m.san : '…', b: '' });
    if (m.color === 'b') rows.at(-1).b = m.san;
  }
  return `<table class="rv-sheet"><caption class="sr">The last moves</caption><thead><tr><th><span class="sr">Move</span></th><th>White</th><th>Black</th></tr></thead>
    <tbody>${rows.slice(-8).map((r) => `<tr><th>${r.no}</th><td>${esc(r.w)}</td><td>${esc(r.b)}</td></tr>`).join('')}</tbody></table>`;
}
const versusName = (g) => versus(g, esc).replace(/^vs\s+/, '');

function cardHtml(g, i) {
  return `<li><button type="button" class="rv-card-btn ${resultOf(g) || ''}" data-recent="${i}">
    ${endBoard(g)}${curveHtml(g, 'strip')}
    <span class="rv-c-res">${resultText(g)}</span>
    <b>${versus(g, esc)}</b>
    <small>${esc([speed(g), when(g)].filter(Boolean).join(', '))}${analyzed(g) ? '<em>Analyzed</em>' : ''}</small>
  </button></li>`;
}

function gameRow(g, attr) {
  const res = RESULT[resultOf(g)] || '';
  return `<li><button type="button" class="rv-game" ${attr}>
    <span class="turn ${g.userColor}"></span>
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
  if (r) openGame(recent[+r.dataset.recent]);
  if (s) {
    const saved = loadReviews().find((x) => x.id === s.dataset.saved);
    if (saved) openGame(saved.game, saved);
  }
}

/* ---------- One game ---------- */
function depthChoice() { return DEPTHS[depthPick] || DEPTHS.standard; }

export async function openGame(game, saved = null) {
  abort?.abort();
  const depth = saved?.depth || depthChoice();
  const { moves, fens, headers } = gameMoves(game.pgn);
  const cached = saved || findReview(game.id, depth);
  rv = {
    game, moves, fens, headers, depth,
    evals: cached ? cached.evals : [],
    graded: [], puzzles: [], ply: 0, orient: game.userColor, showBest: true,
    explore: null, solving: null, running: !cached,
  };
  picking = false;
  setWin('analysis', null);
  regrade();
  showReview();
  // The game list can be long: open the review at the top, with the board in view.
  scrollTo(0, 0);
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

function regrade() {
  if (rv.book == null) rv.book = bookPlies(rv.headers, rv.moves.map((m) => m.san), rv.game.opening?.ply);
  rv.graded = gradeMoves(rv.moves, rv.evals, { book: rv.book });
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
  mine.checking = false;
  mine.puzzles = playable(kept);
  if (mine.puzzles.length) onPuzzles();
  render();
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
  render();
  const ex = rv.explore;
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
    return render();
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

function solved(uci, msg) {
  const s = rv.solving;
  if (uci) { const mv = s.chess.move(uciToMove(uci)); s.last = mv.lan; s.marks = { [mv.to]: 'good' }; }
  s.done = true;
  store.record(s.p.id, s.clean);
  s.msg = s.clean ? `${msg} It moves to your solved puzzles, so you won't see it in Train again.` : `${msg} You used a hint or a wrong try, so it stays in Train for now.`;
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
  s.chess = new Chess(s.p.fen);
  for (const u of s.p.solution) { const mv = s.chess.move(uciToMove(u)); s.last = mv.lan; }
  s.marks = {};
  store.record(s.p.id, false);
  s.msg = `The answer: ${lineSan(s.p.fen, s.p.solution, 10).join(' ')}. It stays in Train so you can try it again.`;
  s.cls = 'no';
  onPuzzles();
  render();
  evalSolved(s);
}

/* ---------- Drawing ---------- */
function current() {
  if (rv.solving) {
    const s = rv.solving;
    return { chess: s.chess, last: s.last, marks: s.marks, ev: s.done ? s.ev || null : null, locked: false };
  }
  if (rv.explore) {
    const ex = rv.explore;
    return { chess: ex.chess, last: ex.last, marks: {}, ev: ex.ev, locked: false };
  }
  const chess = new Chess(rv.fens[rv.ply]);
  return { chess, last: rv.ply ? rv.moves[rv.ply - 1].lan : null, marks: {}, ev: rv.evals[rv.ply], locked: false };
}

function render() {
  if (!rv || picking) return;
  const cur = current();
  board.set({ chess: cur.chess, orientation: rv.orient, lastMove: cur.last, marks: cur.marks, locked: cur.locked });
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
  if (!rv.solving && rv.showBest && cur.ev?.lines?.[0]) arrows += arrowSvg(cur.ev.lines[0].pv[0], 'best');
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
  const opts = { who: game.userColor ? 'your' : 'White\'s', color: side };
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

function who(color) {
  if (color === rv.game.userColor) return 'You';
  return rv.game.opponent || (color === 'w' ? rv.headers.White : rv.headers.Black) || (color === 'w' ? 'White' : 'Black');
}

function renderPanel(cur) {
  const { game, graded, moves } = rv;
  const done = rv.evals.filter(Boolean).length;
  const total = rv.fens.length;
  const white = { name: rv.headers.White || 'White', s: sideSummary(graded, 'w') };
  const black = { name: rv.headers.Black || 'Black', s: sideSummary(graded, 'b') };
  // A player's name as HTML, with a title badge (GM, IM, NM...) when they have one.
  const named = (p, c) => `${titleBadge(playerTitle(game, rv.headers, c))}${esc(p.name)}`;
  // Accuracy: Chess.com's or Lichess's own number when the game has one, else Lichess's formula
  // on our analysis. Average centipawn loss (Lichess's method) for every game.
  const cps = lichessCps(rv.evals, rv.fens);
  const start = rv.fens[0].split(' ')[1];
  const formula = lichessAccuracy(cps, start);
  const ourAcpl = lichessAcpl(cps, start);
  const SOURCE = { chesscom: 'Chess.com accuracy', lichess: 'Lichess accuracy', formula: 'accuracy (Lichess formula)' };
  const acc = (p, c) => {
    const a = shownAccuracy(formula[c], game.accuracies, c);
    const extra = [
      a.source === 'formula' && p.s.accuracy != null ? `<span>Chess.com-style estimate ${p.s.accuracy.toFixed(1)}</span>` : '',
      a.source !== 'formula' && a.lichess != null ? `<span>Lichess formula ${a.lichess.toFixed(1)}</span>` : '',
    ].filter(Boolean).join(' · ');
    return `<div class="rv-acc ${c}${c === game.userColor ? ' me' : ''}" data-source="${a.source}"><span><i class="turn ${c}"></i>${named(p, c)}${c === game.userColor ? ' <em>(you)</em>' : ''}</span><b>${a.value == null ? '–' : a.value.toFixed(1)}</b><small>${SOURCE[a.source]}</small>${extra ? `<small class="rv-acc-more">${extra}</small>` : ''}</div>`;
  };
  const status = rv.running
    ? `<div class="rv-progress"><p class="meta">Stockfish is checking every move… ${done} of ${total} positions</p><div class="bar"><i style="width:${Math.round((done / total) * 100)}%"></i></div></div>`
    : rv.error ? `<p class="status no">${esc(rv.error)}</p>` : '';

  // The move being looked at.
  const g = rv.ply ? graded[rv.ply - 1] : null;
  let focus;
  if (rv.solving) {
    const s = rv.solving;
    focus = `<div class="rv-solve cat-${s.p.category}"><div class="card-top"><span class="chip ${s.p.category}">${CAT[s.p.category]}</span><span class="meta">Move ${s.p.moveNo}</span></div>
      <h2><span class="turn ${s.p.userColor}"></span>${s.p.userColor === 'w' ? 'White' : 'Black'} to play</h2>
      <p class="meta">In the game you played ${esc(s.p.playedSan)}. ${s.p.solution.length > 1 ? `Find the line (${Math.ceil(s.p.solution.length / 2)} moves).` : 'Find a better move.'}</p>
      <p class="status ${s.cls}" aria-live="polite">${esc(s.msg)}</p>
      ${s.done ? '<p class="meta rv-play-on">Play any move on the board to keep analyzing from here.</p>' : ''}
      <div class="row">${s.done ? '<button type="button" data-act="unsolve" class="primary">Back to the game</button>'
        : '<button type="button" data-act="hint">Hint</button><button type="button" data-act="answer">Show answer</button><button type="button" data-act="unsolve" class="ghost">Back to the game</button>'}</div></div>`;
  } else if (rv.explore) {
    const ex = rv.explore;
    const ev = ex.ev;
    const best = ev?.lines?.[0] ? lineSan(ex.chess.fen(), ev.lines[0].pv, 6).join(' ') : '';
    focus = `<div class="rv-move"><p><b>Your line:</b> ${esc(ex.sans.join(' '))}</p>
      <p class="meta">${ev ? `Evaluation ${esc(scoreText(ev, ex.chess.turn()))}${best ? ` · best line ${esc(best)}` : ''}` : 'Stockfish is thinking…'}</p>
      <div class="row"><button type="button" data-act="back">Back to the game</button></div></div>`;
  } else if (g?.grade) {
    const ev = rv.evals[rv.ply];
    const nextBest = ev?.lines?.[0] ? lineSan(rv.fens[rv.ply], ev.lines[0].pv, 6).join(' ') : '';
    const bad = ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(g.grade);
    const pz = rv.puzzles.find((p) => p.ply === g.i);
    focus = `<div class="rv-move g-${g.grade}"><p class="rv-grade"><span class="rv-mark g-${g.grade}">${GRADES[g.grade].mark}</span><b>${GRADES[g.grade].label}</b></p>
      <p>${esc(explain(g, who(g.color)))}</p>
      ${bad && g.bestUci ? `<p class="meta">Best line: ${esc(lineSan(moves[g.i].before, rv.evals[g.i]?.lines[0]?.pv, 6).join(' '))}</p>` : ''}
      ${nextBest ? `<p class="meta">Engine line from here: ${esc(nextBest)}</p>` : ''}
      ${pz ? `<div class="row"><button type="button" class="primary" data-solve="${esc(pz.id)}">${isSolved(store.get(pz.id) || {}) ? 'Solve it again' : 'Solve this as a puzzle'}</button></div>` : ''}
      ${bad && g.bestUci ? `<p class="row"><button type="button" class="link" data-act="show-played">${rv.showPlayed ? 'Hide' : 'Show'} the move played vs the best move</button></p>` : ''}</div>`;
  } else if (rv.ply === 0) {
    focus = `<div class="rv-move"><p>${rv.running ? 'Step through the moves while Stockfish works, or wait for the full report.' : 'Step through the game with the arrows below the board, the arrow keys, or by clicking a move or the graph. Move a piece yourself to try another line.'}</p></div>`;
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
  const table = shown.length || hasCpl || hasPerf ? `<table class="rv-counts"><thead><tr><th></th><th>${named(white, 'w')}</th><th>${named(black, 'b')}</th></tr></thead><tbody>${
    hasCpl ? `<tr class="rv-cpl" title="${cplFrom}"><th>Centipawn Loss</th><td>${cpl('w') ?? '–'}</td><td>${cpl('b') ?? '–'}</td></tr>` : ''}${
    hasPerf ? `<tr class="rv-cpl rv-perf" title="Lichess's performance rating for one game: the opponent's rating, plus 500 for a win, minus 500 for a loss, the same for a draw"><th>Performance rating</th><td>${perf.w ?? '–'}</td><td>${perf.b ?? '–'}</td></tr>` : ''}${
    shown.map((k) => `<tr><th><span class="rv-mark g-${k}">${GRADES[k].mark}</span>${GRADES[k].label}</th><td>${white.s.counts[k]}</td><td>${black.s.counts[k]}</td></tr>`).join('')}</tbody></table>` : '';

  const puzzles = rv.puzzles.length ? `<div class="rv-puzzles"><h3>Puzzles from this game</h3><ul>${rv.puzzles.map((p) => {
    const st = store.get(p.id);
    return `<li><span class="chip ${p.category}">${CAT[p.category].replace('Critical positional move', 'Positional')}</span><span>Move ${p.moveNo}: you played ${esc(p.playedSan)}</span>
      ${st && isSolved(st) ? '<span class="rv-done">Solved</span>' : `<button type="button" class="primary" data-solve="${esc(p.id)}">Solve</button>`}</li>`;
  }).join('')}</ul><p class="meta">Solved puzzles leave the Train queue. You can still find them on the Puzzles page.</p></div>`
    : rv.checking ? '<p class="meta rv-none">Double-checking the puzzles from this game…</p>'
    : !rv.running && !rv.error ? `<p class="meta rv-none">No puzzles from your moves in this game. (Moves before move ${DEFAULTS.skipMoves} count as the opening and don't become puzzles.)</p>` : '';

  const res = rv.headers.Result && rv.headers.Result !== '*' ? rv.headers.Result.replace('1/2-1/2', '½-½') : '';
  $('rv-say').innerHTML = `${status}${focus}`;
  $('rv-panel').innerHTML = `<div class="card rv-card">
      <div class="card-top"><span class="meta">${[game.site, game.timeClass, fmtDate(game.date)].filter(Boolean).map(esc).join(' · ')}${game.url ? ` · <a href="${esc(game.url)}" target="_blank" rel="noopener">open game</a>` : ''}</span>
        <button type="button" class="link" data-act="pick">Analyze another game</button></div>
      <h2 class="rv-title">${named(white, 'w')} vs ${named(black, 'b')}${res ? ` <span class="meta">${esc(res)}</span>` : ''}</h2>
      <div class="rv-accs">${acc(white, 'w')}${acc(black, 'b')}</div>
      ${graphSvg()}
      <div class="rv-list" role="list" aria-label="Moves">${list}</div>
      ${puzzles}
      <details class="rv-more"${moreOpen ? ' open' : ''}><summary>Details</summary>
        <label class="check rv-opt"><input type="checkbox" id="rv-best" ${rv.showBest ? 'checked' : ''}> Show the best move as an arrow</label>
        ${table}</details>
    </div>`;
  // Played-vs-best arrows for a graded mistake, when asked.
  if (rv.showPlayed && g?.bestUci && !rv.explore && !rv.solving) {
    const svg = $('rv-arrows');
    svg.innerHTML += arrowSvg(g.lan, 'played') + arrowSvg(g.bestUci, 'best prev');
  }
  $('rv-panel').querySelector('.rv-mv.on')?.scrollIntoView({ block: 'nearest' });
}

function graphSvg() {
  const W = 300, H = 70;
  const pts = graphPoints(rv.evals, rv.fens, W, H);
  const known = pts.map((p, k) => (p ? [k, p] : null)).filter(Boolean);
  if (!known.length) return '';
  const path = known.map(([, [x, y]], j) => `${j ? 'L' : 'M'}${x} ${y}`).join(' ');
  const lastX = known[known.length - 1][1][0];
  const area = `${path} L${lastX} ${H} L0 ${H} Z`;
  const n = Math.max(rv.fens.length - 1, 1);
  const x = (k) => Math.round((k / n) * W * 100) / 100;
  const dots = rv.graded.filter((g) => ['mistake', 'blunder', 'miss'].includes(g.grade) && pts[g.i + 1])
    .map((g) => `<circle class="rv-dot g-${g.grade}" cx="${pts[g.i + 1][0]}" cy="${pts[g.i + 1][1]}" r="3"/>`).join('');
  return `<svg class="rv-graph" id="rv-graph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="White's winning chances through the game. Click to jump to a move.">
    <rect class="rv-g-bg" x="0" y="0" width="${W}" height="${H}"/>
    <path class="rv-g-area" d="${area}"/>
    <line class="rv-g-mid" x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}"/>
    <line class="rv-g-now" x1="${x(rv.ply)}" y1="0" x2="${x(rv.ply)}" y2="${H}"/>
    ${dots}
  </svg>`;
}

function panelClick(e) {
  const t = e.target;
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
  if (act === 'pick') { abort?.abort(); picking = true; showReview(); scrollTo(0, 0); }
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
