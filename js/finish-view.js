// The Unfinished wins page: every game you were winning and didn't win, and a board to play each
// one against Stockfish until you win it. The rules are in js/finish.js, the game itself is
// Play it out (js/playout-view.js), and the page behind the board is the evaluation bar.
import * as store from './store.js';
import { Board } from './board.js';
import { Chess } from './vendor/chess.js';
import { getEngine } from './engine.js';
import { winPct, DEFAULTS } from './analyzer.js';
import { fetchGame } from './importers.js';
import { playerOn } from './accounts.js';
import { siteKey } from './sites.js';
import { miniBoardHtml } from './lounge.js';
import { versus } from './titles.js';
import { emptyHtml, markEmpty } from './empty.js';
import { mountPlayout } from './playout-view.js';
import { setWin, showWinBar } from './winbar.js';
import { yourPlay } from './your-play.js';
import { unfinished, openCount, nextOpen, findLead, trackOf, cardText, beforeText, afterText, wonText } from './finish.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (e) => `#finish/${encodeURIComponent(e.id)}`;
const dayText = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const LOOKUPS = 20; // games asked for from Chess.com or Lichess in one visit

let board = null;
let play = null;
let on = null; // the entry on the board

export function finishList() {
  const { games, puzzles } = yourPlay('all');
  return { games, ...unfinished(games, puzzles) };
}

export function initFinish() {
  board = new Board($('fs-board'), { onMove: (uci) => play.move(uci) });
  play = mountPlayout({ board, card: $('fs-card'), getEngine,
    onWin: (win, score) => on && setWin('finish', win ?? on.win, { color: on.color, score }),
    onWon: (_, moves) => {
      const g = store.game(on.id);
      if (g) store.updateGame(on.id, { wonOut: g.wonOut || Date.now(), wonOutMoves: Math.min(moves, g.wonOutMoves || Infinity) });
      on.won = Date.now();
      about();
    },
    nextHtml: () => {
      const next = nextOpen(finishList().list, on.id);
      return next ? `<a class="btn primary" id="fs-next" href="${link(next)}">Next position</a>` : '<a class="btn primary" id="fs-next" href="#finish">All positions</a>';
    },
    stopText: () => '' });
}

// Called by the router with what follows "#finish/".
export function showFinish(arg) {
  let id = '';
  try { id = arg ? decodeURIComponent(arg) : ''; } catch {}
  const data = finishList();
  const e = id && data.list.find((x) => x.id === id);
  $('fs-list').hidden = !!e;
  $('fs-play').hidden = !e;
  showWinBar(e ? 'finish' : null);
  if (!e) { on = null; play.stop(); renderList(data); fill(data.missing); return; }
  markEmpty('finish', false);
  if (on?.id === e.id && play.active) return;
  on = e;
  setWin('finish', e.win, { color: e.color });
  about();
  play.begin({ id: e.id, fen: e.fen, userColor: e.color, bestWin: e.win, lastMove: e.lastMove }, []);
}

// Whose game it was. The move you played stays out of it until you have won.
function about() {
  $('fs-about').innerHTML = `<h2>${versus(on.game, esc)}</h2><p>${esc([on.game.timeClass && on.game.timeClass[0].toUpperCase() + on.game.timeClass.slice(1), dayText(on.game.date)].filter(Boolean).join(', '))}</p>
    <p>${esc(on.won ? afterText(on) : beforeText(on))}</p>`;
}

const cardHtml = (e) => `<article class="mcard fs-item${e.won ? ' done' : ''}"><a href="${link(e)}" class="mcard-link">
    <div class="mboard" aria-hidden="true">${miniBoardHtml(e.fen, e.color, e.lastMove)}</div>
    <div class="mcard-body"><h3>${versus(e.game, esc)}</h3><p class="meta">${esc(cardText(e))}</p><p class="meta">${esc(e.won ? wonText(e) : dayText(e.game.date))}</p></div></a></article>`;

function renderList({ games, list, missing }) {
  const left = openCount(list);
  const bare = !games.length;
  markEmpty('finish', bare);
  $('fs-lede').textContent = list.length && !left ? 'You have won every one of these against Stockfish.'
    : 'You were winning these games but didn\'t win them. Play each one against Stockfish until you do.';
  if (bare) { $('fs-body').innerHTML = emptyHtml('finish', { linked: Object.values(store.accounts()).some((a) => a?.user) }); return; }
  const group = (title, items) => (items.length ? `<section class="eg-group"><div class="eg-group-head"><h2>${title}</h2><p class="meta">${items.length} ${items.length === 1 ? 'game' : 'games'}</p></div><div class="mgrid">${items.map(cardHtml).join('')}</div></section>` : '');
  $('fs-body').innerHTML = list.length ? group('Still to win', list.filter((e) => !e.won)) + group('Won', list.filter((e) => e.won))
    : missing.length ? '' : '<p class="fs-none">No winning positions got away in the games you have here. <a href="#endgames">Play an endgame</a> to keep it that way.</p>';
}

/* ---------- Games imported before the position was saved ---------- */
const failed = new Set();
let filling = false;
const say = (text) => { $('fs-status').textContent = text; };

// Their moves are asked for from the site they were played on, newest first, and the position is
// kept with the game, so this happens once.
async function fill(missing) {
  const games = missing.filter((g) => !failed.has(g.id));
  const lost = missing.length - games.length;
  if (filling) return;
  if (!games.length) return say(lost ? `${lost} more ${lost === 1 ? 'game' : 'games'} could not be looked up.` : '');
  filling = true;
  const open = () => !$('view-finish').hidden && !$('fs-list').hidden;
  const answers = new Map(); // one month of Chess.com games answers for every game in it
  const fetchFn = (url, opts) => {
    if (!answers.has(url)) answers.set(url, fetch(url, opts).then(async (r) => ({ ok: r.ok, status: r.status, body: r.ok ? await r.json() : null })));
    return answers.get(url).then((r) => ({ ok: r.ok, status: r.status, json: async () => r.body }));
  };
  try {
    let n = 0;
    for (const g of games.slice(0, LOOKUPS)) {
      if (!open()) break;
      say(`Looking up older games, ${++n} of ${Math.min(games.length, LOOKUPS)}…`);
      try {
        const user = g.user || playerOn(siteKey(g), store.accounts(), store.games(), store.analysedAt);
        const chess = new Chess();
        chess.loadPgn((await fetchGame(g, { user, fetchFn })).pgn);
        const moves = chess.history({ verbose: true });
        const engine = await getEngine();
        const lead = await findLead(moves, trackOf(moves, g.curve, g.userColor), async (fen) => {
          const top = (await engine.analyse(fen, { nodes: DEFAULTS.confirmNodes })).lines[0];
          return top ? winPct(top) : null;
        });
        store.updateGame(g.id, { lead: lead || false });
        if (open()) renderList(finishList());
      } catch (err) {
        console.warn(err);
        failed.add(g.id);
      }
    }
  } finally { filling = false; }
  if (!open()) return;
  const data = finishList();
  renderList(data);
  const rest = data.missing.length, stuck = data.missing.filter((g) => failed.has(g.id)).length;
  say(!rest ? '' : stuck === rest ? `${rest} more ${rest === 1 ? 'game' : 'games'} could not be looked up.` : `${rest} older games are left. They are looked up the next time you open this page.`);
}
