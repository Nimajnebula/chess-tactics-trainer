// The Masters page: play through famous games and find the moves the masters found.
// It has its own progress (which moments you found) and no review schedule.
import { playSound } from './sound.js';
import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine } from './engine.js';
import { analyzeMasterGame, MASTER_DEFAULTS } from './analyzer.js';
import { chessComGames, lichessGames, pgnGames } from './importers.js';
import { CLASSICS, TOP_PLAYERS, classicPgn } from './masters.js';
import { miniBoardHtml } from './lounge.js';
import { idIn, ownHref } from './master-games.js';
import { mountExplorer } from './explore.js';
import { setWin, waitWin, showWinBar, winFor } from './winbar.js';
import { libraryIndex, libraryGames, loadedGame, collectionOf, searchGames, PAGE_SIZE } from './master-library.js';
import {
  buildStudy, positionAt, judge, movesText, resultText, markFound, foundIn, progressOf, resetProgress,
  addStudyGames, addedGames, removeAdded, studyGameFrom, playerFilters, depthOf,
} from './study.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tag = (pgn, k) => (pgn.match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';
const winner = (pgn) => ({ '1-0': 'w', '0-1': 'b' })[tag(pgn, 'Result')] || 'both';
const yearOf = (pgn) => parseInt(tag(pgn, 'Date'), 10) || null;
const lastName = (n) => String(n || '').split(/[\s&]+/).filter(Boolean).pop() || n;
const allGames = () => [...CLASSICS, ...addedGames()];
const findGame = (id) => allGames().find((g) => g.id === id) || loadedGame(id);
// "Event, year" for the famous games; "Event, round 5" for games from the library
// (broadcasts number boards too, "5.2", which readers don't need).
const placeOf = (g) => (g.collection ? [g.event, g.round && `round ${String(g.round).split('.')[0]}`] : [g.event, g.year]).filter(Boolean).join(', ');

// A game by its id, for the page that plays through it (js/game-view.js). Null when there is none.
export async function masterGame(id) {
  if (!findGame(id) && (await libraryIndex()).some((e) => e.id === collectionOf(id))) await libraryGames(collectionOf(id));
  const g = findGame(id);
  return g ? { white: g.white, black: g.black, place: placeOf(g), url: g.url, pgn: g.pgn || classicPgn(g) } : null;
}

let filter = 'All';
let board = null;
let explorer = null; // the analysis board shown once a moment is over
let s = null; // { game, study, k, step, chess, clean, done, msg, cls, end }
const lib = { events: null, event: null, games: [], all: null, q: '', shown: PAGE_SIZE, error: '', gen: 0 };

export function initMasters() {
  board = new Board($('m-board'), { onMove: (uci) => (explorer.active ? explorer.move(uci) : userMove(uci)) });
  explorer = mountExplorer({ boardEl: $('m-board'), board, prefix: 'm-ex', getEngine, isShown: () => !$('view-masters').hidden && !$('m-study').hidden,
    onWin: (white, score) => s && (white == null ? waitWin('masters') : bar(white, score)) });
  $('m-about').after($('m-ex-tools')); // beside the board, under the words about the game
  $('m-games').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { removeAdded(del.dataset.del); renderGallery(); return; }
  });
  $('m-panel').addEventListener('click', (e) => {
    const id = e.target.closest('button')?.id;
    if (!s || !id) return;
    if (id === 'm-hint') hint();
    else if (id === 'm-show') showMe();
    else if (id === 'm-next') goMoment(s.k + 1);
    else if (id === 'm-end') playToEnd();
    else if (id === 'm-again') { resetProgress(s.game.id); openGame(s.game.id); }
    else if (id === 'm-skip') goMoment(s.k + 1);
  });
  wireAdd();
  wireLibrary();
}

// Called by the router with what follows "#masters/".
export async function showMasters(arg) {
  const id = arg && decodeURIComponent(arg);
  showWinBar(null);
  let game = id && findGame(id);
  if (id && !game) {
    // A link straight to a library game: download its event first.
    try {
      const events = await libraryIndex();
      if (events.some((e) => e.id === collectionOf(id))) { await libraryGames(collectionOf(id)); game = findGame(id); }
    } catch (err) { console.warn(err); }
    if (decodeURIComponent(location.hash.replace(/^#masters\/?/, '')) !== id) return; // the reader moved on meanwhile
  }
  $('m-gallery').hidden = !!game;
  $('m-study').hidden = !game;
  $('m-lede').hidden = !!game;
  if (game) showWinBar('masters');
  if (game) { if (s?.game.id !== game.id) openGame(game.id); else render(); }
  else { renderGallery(); loadLibrary(); }
}

/* ---------- Gallery ---------- */
// Each game's first turning point as a small board. Reading the game takes a while on a phone,
// so each board is drawn once and kept for the next visit.
const thumbs = new Map();
const thumbKey = (g) => `${g.id}|${(g.pgn || '').length}|${(g.keys || []).map((k) => k.at).join()}`;
export function thumb(g) {
  const key = thumbKey(g);
  let html = thumbs.get(key);
  if (!html) {
    const st = buildStudy(g);
    const first = st.moments[0];
    const pos = first ? positionAt(st, first.ply) : positionAt(st, st.moves.length);
    html = miniBoardHtml(pos.fen(), first?.color || 'w', first ? st.moves[first.ply - 1]?.lan : null);
    thumbs.set(key, html);
  }
  return html;
}
function renderGallery() {
  const games = allGames();
  const players = playerFilters(games);
  if (filter !== 'All' && !players.some((p) => p.name === filter)) filter = 'All';
  const shown = games.filter((g) => filter === 'All' || (g.stars || ['Others']).includes(filter));
  // The first few boards are drawn now; the rest fill in over the next frames, so the page opens at once.
  const gen = ++galleryGen;
  const later = [];
  $('m-games').innerHTML = shown.map((g, i) => cardHtml(g, i, later)).join('') || '<p class="empty">No games here yet.</p>';
  fillThumbs(later, () => gen === galleryGen, '#m-games');
  renderShelves(); // the famous games count includes added ones
}

// later: games whose board is drawn after the page is up (all but the first few).
function cardHtml(g, i, later) {
  const board = i < THUMBS_NOW || thumbs.has(thumbKey(g)) ? thumb(g) : (later.push(g), '<div class="mini mwait"></div>');
  const pr = progressOf(g);
  const dots = (g.keys || []).map((k) => `<i class="${foundIn(g.id)[k.at] || ''}"></i>`).join('');
  return `<article class="mcard">
    <a href="#masters/${encodeURIComponent(g.id)}" class="mcard-link" aria-label="Play ${esc(g.title)}">
      <div class="mboard" aria-hidden="true" data-g="${esc(g.id)}">${board}</div>
      <div class="mcard-body">
        <h3>${esc(g.title)}</h3>
        <p class="meta">${esc(g.white)} vs ${esc(g.black)}<br>${esc(placeOf(g))}</p>
        <p class="mcard-foot"><span class="found" aria-label="${pr.found} of ${pr.total} moves found">${dots}</span>
          <span class="meta">${pr.total ? (pr.found === pr.total ? 'All found' : `${pr.found} of ${pr.total} found`) : 'No moments'}</span></p>
      </div>
    </a>
    ${(g.stars || []).includes('Added') ? `<button type="button" class="mcard-del" data-del="${esc(g.id)}" aria-label="Remove ${esc(g.title)}">Remove</button>` : ''}
  </article>`;
}

const THUMBS_NOW = 4;
let galleryGen = 0;
// Two boards per frame; a newer gallery (a filter click) stops an older fill: current() turns false.
function fillThumbs(games, current, sel) {
  if (!games.length || !current()) return;
  requestAnimationFrame(() => setTimeout(() => {
    // Left the page: stop here; the next visit draws what is still missing.
    if (!current() || $('m-gallery').hidden || $('view-masters').hidden) return;
    for (const g of games.splice(0, 2)) {
      const box = [...document.querySelectorAll(`${sel} .mboard[data-g]`)].find((b) => b.dataset.g === g.id);
      if (box) box.innerHTML = thumb(g);
    }
    fillThumbs(games, current, sel);
  }));
}

/* ---------- Collections: the famous games, or one top event at a time ---------- */
function wireLibrary() {
  $('m-shelves').addEventListener('change', (e) => {
    const { player, event } = shelfOf(e.target.value);
    if (lib.q.trim()) { lib.q = ''; $('m-lib-q').value = ''; }
    filter = player;
    if (event === FAMOUS) renderGallery();
    pickShelf(event);
  });
  $('m-lib-q').addEventListener('input', () => { lib.q = $('m-lib-q').value; lib.shown = PAGE_SIZE; search(); });
  $('m-lib-more').addEventListener('click', () => { lib.shown += PAGE_SIZE; renderLibrary(); });
}

const FAMOUS = 'famous';
// The one menu of the page: every famous game, one player's famous games ("by:Tal") or an event.
export const shelfOf = (value) => (value.startsWith('by:') ? { event: FAMOUS, player: value.slice(3) } : { event: value, player: 'All' });
export function shelvesHtml({ total, players = [], events = [], value = FAMOUS, searching = false }) {
  const opt = (v, text) => `<option value="${esc(v)}"${!searching && v === value ? ' selected' : ''}>${esc(text)}</option>`;
  const group = (label, list) => (list.length ? `<optgroup label="${label}">${list.join('')}</optgroup>` : '');
  return (searching ? '<option value="" selected hidden>Every game</option>' : '')
    + opt(FAMOUS, `Famous games (${total})`)
    + group('Famous games by player', players.map((p) => opt(`by:${p.name}`, `${p.name} (${p.count})`)))
    + group('Top events', events.map((e) => opt(e.id, `${e.name} (${e.count})`)));
}
async function loadLibrary() {
  if (!lib.events) {
    lib.event ??= FAMOUS;
    renderShelves();
    try {
      lib.events = await libraryIndex();
      lib.error = '';
    } catch (err) {
      lib.error = 'The games from top events could not be loaded. Check your connection and open this page again.';
      console.warn(err);
    }
  }
  renderShelves();
  if (!lib.events) return;
  if (lib.q.trim()) search();
  else if (lib.event !== FAMOUS) pickShelf(lib.event);
}

// id: FAMOUS or an event id.
async function pickShelf(id) {
  Object.assign(lib, { event: id, shown: PAGE_SIZE, games: [], error: '' });
  renderShelves();
  if (id === FAMOUS) return;
  renderLibrary(true);
  try {
    const games = await libraryGames(id);
    if (lib.event === id) lib.games = games;
    lib.error = '';
  } catch (err) {
    lib.error = 'These games could not be loaded. Check your connection and try again.';
    console.warn(err);
  }
  if (lib.event === id && !lib.q.trim()) renderLibrary();
}

// A search looks through every game: the famous ones and every event (downloaded once).
async function search() {
  const q = lib.q.trim();
  renderShelves();
  if (!q) return lib.event === FAMOUS ? undefined : pickShelf(lib.event);
  if (!lib.all) {
    renderLibrary(true);
    try {
      lib.all = (await Promise.all((lib.events || []).map((e) => libraryGames(e.id)))).flat();
    } catch (err) { console.warn(err); }
  }
  if (lib.q.trim() === q) renderLibrary();
}

const searching = () => !!lib.q.trim();
function renderShelves() {
  const events = lib.events || [];
  const games = allGames();
  const famousCount = games.length;
  const at = lib.event || FAMOUS;
  $('m-shelves').innerHTML = shelvesHtml({ total: famousCount, players: playerFilters(games), events, value: at === FAMOUS && filter !== 'All' ? `by:${filter}` : at, searching: searching() });
  const total = events.reduce((n, e) => n + e.count, 0);
  const ev = events.find((e) => e.id === lib.event);
  $('m-shelf-sub').textContent = !lib.events && lib.error ? lib.error
    : searching() ? `Searching all ${famousCount + total} games.`
    : ev ? `${ev.name}: decisive classical games. Stockfish has already found the moments, so they open right away.`
      : total ? `Classics from Morphy to Kasparov, and ${total} games from today's top events in the menu.` : 'Classics from Morphy to Kasparov.';
  const famous = at === FAMOUS && !searching();
  $('m-famous').hidden = !famous;
  $('m-lib').hidden = famous;
}

function renderLibrary(loading = false) {
  const gen = ++lib.gen;
  const q = lib.q.trim();
  const pool = q ? [...searchGames(allGames(), q), ...searchGames(lib.all || [], q)] : lib.games;
  const shown = pool.slice(0, lib.shown);
  const later = [];
  $('m-lib-games').innerHTML = lib.error && !q ? `<p class="empty">${esc(lib.error)}</p>`
    : loading ? '<p class="empty">Loading games…</p>'
      : shown.map((g, i) => cardHtml(g, i, later)).join('') || `<p class="empty">${q ? `No games with "${esc(q)}".` : 'No games here yet.'}</p>`;
  fillThumbs(later, () => gen === lib.gen, '#m-lib-games');
  const more = pool.length - shown.length;
  $('m-lib-more').hidden = loading || more <= 0;
  $('m-lib-more').textContent = `Show more games (${more} left)`;
}

/* ---------- Study ---------- */
function openGame(id) {
  const game = findGame(id);
  const study = buildStudy(game);
  s = { game, study, k: 0, step: 0, chess: null, clean: true, done: false, msg: '', cls: '', end: false };
  const found = foundIn(id);
  const next = study.moments.findIndex((m) => !found[m.at]);
  goMoment(next < 0 ? 0 : next);
}

function goMoment(k) {
  explorer.close();
  const m = s.study.moments[k];
  if (!m) return playToEnd();
  Object.assign(s, { k, step: 0, clean: true, done: false, end: false, msg: '', cls: '' });
  s.chess = positionAt(s.study, m.ply);
  board.set({ chess: s.chess, orientation: m.color, lastMove: s.study.moves[m.ply - 1]?.lan || null, marks: {}, locked: false });
  delete board.el.parentElement.dataset.won;
  bar(null);
  render();
}

// The bar rests in the middle until the moment is over, so it never says how good the position is.
const side = () => (s.study.moments[s.k] || s.study.moments[0])?.color || 'w';
function bar(white, score = null) {
  setWin('masters', winFor(side(), white), { color: side(), score, hidden: !s.done || white == null });
}

function playToEnd() {
  explorer.close();
  const st = s.study;
  s.end = true; s.done = true;
  bar({ '1-0': 100, '0-1': 0 }[st.result] ?? 50);
  s.chess = positionAt(st, st.moves.length);
  board.set({ chess: s.chess, orientation: st.moments[0]?.color || 'w', lastMove: st.moves.at(-1)?.lan || null, marks: {}, locked: true });
  render();
}

function mover(m) {
  const g = s.game;
  return m.color === 'w' ? g.wShort || lastName(g.white) : g.bShort || lastName(g.black);
}

function render() {
  const { game, study, k, done, end } = s;
  const m = study.moments[k];
  const pr = progressOf(game);
  const nMoves = m ? Math.ceil(m.solution.length / 2) : 0;
  const shownPly = end ? study.moves.length : m ? m.ply + s.step : 0;
  let body;
  if (end) {
    body = `<h2 class="say prompt">${esc(resultText(study.result, game.white, game.black))}</h2>
      <p>You found ${pr.found} of ${pr.total} moments${pr.clean ? `, ${pr.clean} without help` : ''}.</p>
      <div class="acts"><a class="btn primary" href="#masters">More games</a><button type="button" id="m-again" class="txt">Play it again</button></div>`;
  } else {
    const turn = `${m.color === 'w' ? 'White' : 'Black'} to move`;
    body = `<h2 class="say prompt">${done ? `${esc(mover(m))} played ${esc(m.at.replace(/^(\d+\.+)/, '$1 '))}` : `Find the move ${esc(mover(m))} played`}</h2>
      <p class="status ${s.cls}" aria-live="polite">${esc(s.msg || (done ? '' : `${turn}.${nMoves > 1 ? ` It takes ${nMoves} moves.` : ''}`))}</p>
      <div class="acts">${done
        ? (k + 1 < study.moments.length ? '<button type="button" id="m-next" class="btn primary">Next moment</button>' : '<button type="button" id="m-end" class="btn primary">See how it ended</button>')
        : `<button type="button" id="m-hint" class="txt">Hint</button><button type="button" id="m-show" class="txt">Show me</button>${k + 1 < study.moments.length ? '<button type="button" id="m-skip" class="txt">Skip</button>' : ''}`}</div>
      ${done && m.note ? `<div class="explain"><p>${esc(m.note)}</p>${m.sans.length > 1 ? `<p>In the game: ${esc(m.sans.join(' '))}</p>` : ''}</div>` : ''}`;
  }
  $('m-say').innerHTML = `<div class="card">${body}</div>`;
  const open = $('m-about').dataset.id === game.id && !!$('m-about').querySelector('details')?.open;
  $('m-about').dataset.id = game.id;
  $('m-about').innerHTML = `<div class="desk-top${s.done ? '' : ' rest'}"><h2>${esc(game.title)}</h2>
      <p>${esc(game.white)} vs ${esc(game.black)}, ${esc(placeOf(game))}</p>
      <p><a href="${ownHref(game.id)}">Play through the whole game</a>${game.url && !idIn(game.url) ? ` <a href="${esc(game.url)}" target="_blank" rel="noopener">Open it where it was played</a>` : ''}</p>
      <p><span class="found" role="img" aria-label="${pr.found} of ${pr.total} found">${(game.keys || []).map((x) => `<i class="${foundIn(game.id)[x.at] || ''}"></i>`).join('')}</span></p>
      ${end ? '' : `<p class="eyebrow">Moment ${k + 1} of ${study.moments.length}, move ${m.at.match(/^\d+/)[0]}</p>`}</div>
      ${game.story && !s.done && s.k === 0 ? `<p class="story-text">${esc(game.story)}</p>` : ''}
      <details class="mlist"${open ? ' open' : ''}><summary>Moves so far</summary><p>${esc(movesText(study.moves, shownPly)) || 'None yet.'}</p></details>`;
}

function setMsg(msg, cls = '') { s.msg = msg; s.cls = cls; render(); }

function play(uci, marks = {}) {
  const mv = s.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  board.set({ lastMove: mv.lan, marks });
  return mv;
}

function userMove(uci) {
  if (!s || s.done) return;
  const m = s.study.moments[s.k];
  const expected = m.solution[s.step];
  const verdict = judge(s.chess.fen(), uci, expected);
  if (verdict === 'wrong' || verdict === 'illegal') {
    s.clean = false;
    board.set({ marks: { [uci.slice(0, 2)]: 'bad', [uci.slice(2, 4)]: 'bad' } });
    const san = (() => { try { return new Chess(s.chess.fen()).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: 'q' }).san; } catch { return 'That'; } })();
    return setMsg(`${san} isn't what ${mover(m)} played. Try again.`, 'no');
  }
  const mv = play(verdict === 'right' ? expected : uci, { [uci.slice(2, 4)]: 'good' });
  s.step++;
  if (verdict === 'mate' || s.step >= m.solution.length) return finish(verdict === 'mate' ? `${mv.san} is checkmate too!` : `${mv.san}! That's it.`);
  setMsg(`${mv.san}! Keep going.`, 'ok');
  board.set({ locked: true });
  setTimeout(() => {
    if (!s || s.done) return;
    play(m.solution[s.step]);
    s.step++;
    board.set({ locked: false });
    render();
  }, 550);
}

function finish(msg) {
  const m = s.study.moments[s.k];
  s.done = true;
  if (s.clean) { playSound('solved'); board.el.parentElement.dataset.won = ''; }
  markFound(s.game.id, m.at, s.clean);
  board.set({ locked: true });
  setMsg(s.clean ? msg : `${msg} Found with a little help.`, 'ok');
  // An analysis board from the moment's position, with the moves just played.
  const played = s.chess.history({ verbose: true }).slice(-s.step).map((x) => x.lan);
  explorer.open(positionAt(s.study, m.ply).fen(), s.step ? played : [], { orientation: m.color });
}

function hint() {
  const m = s.study.moments[s.k];
  s.clean = false;
  board.set({ marks: { [m.solution[s.step].slice(0, 2)]: 'hint' } });
  setMsg(`Hint: ${mover(m)} moved the highlighted piece.`);
}

function showMe() {
  const m = s.study.moments[s.k];
  s.clean = false;
  board.set({ locked: true });
  const run = () => {
    if (!s || s.study.moments[s.k] !== m || s.done) return;
    if (s.step >= m.solution.length) return finish('Here is what happened.');
    const u = m.solution[s.step++];
    play(u, { [u.slice(2, 4)]: 'good' });
    render();
    setTimeout(run, 700);
  };
  run();
}

/* ---------- Add more games (analysed with Stockfish) ---------- */
function wireAdd() {
  const src = () => document.querySelector('input[name=m-src]:checked').value;
  $('m-presets').innerHTML = TOP_PLAYERS.map((p, i) => `<button type="button" class="preset" data-i="${i}">${esc(p.name)}</button>`).join('');
  $('m-presets').addEventListener('click', (e) => {
    const p = TOP_PLAYERS[e.target.dataset.i];
    if (!p) return;
    $('m-site').value = p.site;
    $('m-user').value = p.user;
  });
  const sync = () => {
    $('m-online').hidden = src() !== 'online';
    $('m-pgn-box').hidden = src() !== 'pgn';
    $('m-side-box').hidden = src() === 'online';
  };
  document.querySelectorAll('input[name=m-src]').forEach((r) => r.addEventListener('change', sync));
  sync();

  let abort = null;
  $('m-cancel').addEventListener('click', () => abort?.abort());
  $('m-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const depth = depthOf($('m-depth').value);
    const side = $('m-side').value;
    const st = $('m-status');
    st.innerHTML = '<p id="m-head"></p><div class="bar"><i id="m-bar" style="width:0%"></i></div><div class="log" id="m-log"></div>';
    const head = (t) => ($('m-head').textContent = t);
    const bar = (f) => ($('m-bar').style.width = `${Math.round(f * 100)}%`);
    const log = (t, cls = '') => { const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls; $('m-log').prepend(d); };
    abort = new AbortController();
    const signal = abort.signal;
    $('m-go').disabled = true;
    $('m-cancel').hidden = false;
    let added = 0;
    try {
      let games;
      if (src() === 'online') {
        const user = $('m-user').value.trim();
        if (!user) { $('m-user').focus(); throw new Error('Enter a player\'s username, or pick one of the suggestions.'); }
        const site = $('m-site').value;
        head(`Downloading ${user}'s games from ${site === 'lichess' ? 'Lichess' : 'Chess.com'}…`);
        const opts = { max: +$('m-max').value, timeClass: $('m-tc').value, signal };
        const raw = site === 'lichess' ? await lichessGames(user, opts) : await chessComGames(user, opts);
        games = raw.map((g) => ({ ...g, id: `master:${g.id}`, white: tag(g.pgn, 'White'), black: tag(g.pgn, 'Black'), event: tag(g.pgn, 'Event'), studyColor: g.userColor }));
      } else {
        games = pgnGames($('m-pgn').value, '').map((g) => ({
          ...g, id: `master:${g.id}`, white: tag(g.pgn, 'White'), black: tag(g.pgn, 'Black'),
          event: tag(g.pgn, 'Event'), year: yearOf(g.pgn), studyColor: side === 'both' ? 'both' : winner(g.pgn),
        }));
      }
      if (!games.length) throw new Error('No standard chess games were found.');
      head('Loading Stockfish…');
      const engine = await getEngine();
      for (let i = 0; i < games.length; i++) {
        const g = games[i];
        const name = `${g.white || 'White'} vs ${g.black || 'Black'}`;
        head(`Looking through game ${i + 1} of ${games.length}: ${name}…`);
        try {
          const puzzles = await analyzeMasterGame(g, engine, { cfg: { ...MASTER_DEFAULTS, depth }, signal, onProgress: (f) => bar((i + f) / games.length) });
          if (puzzles.length) { addStudyGames([studyGameFrom(g, puzzles)]); added++; }
          log(`${name}: ${puzzles.length ? `${puzzles.length} moment${puzzles.length === 1 ? '' : 's'} to find` : 'no clear tactics, not added'}`);
        } catch (err) {
          if (err.name === 'AbortError') throw err;
          log(`Couldn't read ${name}: ${err.message}`, 'err');
        }
      }
      bar(1);
      head(`Done. ${added} game${added === 1 ? '' : 's'} added under "Added".`);
      if (added) { filter = 'Added'; lib.event = FAMOUS; renderGallery(); }
    } catch (err) {
      if (err.name === 'AbortError') { head(`Stopped. ${added} game${added === 1 ? '' : 's'} added.`); if (added) renderGallery(); }
      else { head(''); log(err instanceof TypeError && /fetch/i.test(err.message) ? 'Could not reach the site. Check your connection.' : err.message, 'err'); }
    } finally {
      $('m-go').disabled = false;
      $('m-cancel').hidden = true;
      abort = null;
    }
  });
}
