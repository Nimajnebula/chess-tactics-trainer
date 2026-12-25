// The Practice page: one thing to work on, then every way to practice in three short lists.
import { miniBoardHtml, positionAfter } from './lounge.js';
import { isSolved, sortPuzzles } from './library.js';
import { isBasic } from './basics.js';
import { CLASSICS } from './masters.js';
import { thumb } from './masters-view.js';
import { progressOf } from './study.js';
import { nextUp, endgameById, resultOf, sideToPlay, ENDGAMES, totals } from './endgames.js';
import { BEST_KEY } from './survival-view.js';
import { openingStats } from './openings.js';
import { COMMON } from './opening-practice.js';
import { OPENER } from './survival.js';
import { weekReport } from './week.js';
import { notWonText } from './results.js';
import { missedPattern, patternText } from './set-end.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const THREAT = { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 4 4', side: 'b' };
const LEVEL = { fen: 'r2q1rk1/ppp2ppp/2n1bn2/3p4/3P4/2PB1N2/PP3PPP/RNBQR1K1 w - - 4 10', side: 'w' };
const UNFINISHED = { fen: '8/R7/3B2k1/1p5p/2p1r3/7P/6P1/5K2 w - - 0 39', color: 'w' };
const best = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY))?.score || 0; } catch { return 0; } };

// The master game to go on with: one you have started, else the first you haven't.
export function masterNext(games = CLASSICS, progress = progressOf) {
  const at = games.map((g) => ({ g, p: progress(g) }));
  const open = at.find(({ p }) => p.found > 0 && p.found < p.total);
  if (open) return { game: open.g, started: true };
  return { game: (at.find(({ p }) => !p.found) || at[0])?.g || null, started: false };
}

const last = (name) => name.split(' ').pop();
const board = (p) => miniBoardHtml(p.fen, p.userColor || p.color, p.lastMove);
const toFind = (n) => (n ? `${n} to find` : 'Every one found');

// What you were last in, when it isn't finished: the same shape as practiceTop, or null.
export function carryOn(last, { puzzles = [], won = (id) => !!resultOf(id) } = {}) {
  if (!last) return null;
  if (last.kind === 'set') {
    const left = last.ids.map((id) => puzzles.find((p) => p.id === id)).filter((p) => p && !isSolved(p));
    return left.length ? { title: last.title, text: `You left off with ${left.length} still to find.`, cta: 'Continue', set: { title: last.title, ids: last.ids, focus: last.focus || null }, boards: left.slice(0, 3) } : null;
  }
  if (last.kind === 'endgame' && won(last.href.split('/')[1])) return null;
  return { title: last.title, text: last.text || 'You left off here.', cta: 'Continue', href: last.href, boards: last.fen ? [{ fen: last.fen, userColor: last.color, lastMove: last.move || null }] : [] };
}

// One thing to work on, at the top: { title, text, cta, boards } with a set of puzzles to play or an
// address. What cost you most this week comes first, then a kind of move that keeps getting away.
export function practiceTop({ puzzles = [], games = [], waiting = null, now = Date.now() } = {}) {
  const own = puzzles.filter((p) => !isBasic(p));
  if (!own.length) {
    return { title: 'Your own games come next', text: `Winning Side finds the moves you missed and turns them into puzzles.${waiting ? ' Until then there is always one from Lichess.' : ''}`,
      cta: 'Find my moves', href: '#account/link', ...(waiting ? { more: ['#train', 'Play this one'] } : {}), boards: [waiting || puzzles[0]].filter(Boolean) };
  }
  const { costs, fix, record } = weekReport({ games, puzzles, now });
  if (costs[0] && fix.length) {
    const { title, games: hit } = costs[0];
    return { title: `Work on ${title.charAt(0).toLowerCase()}${title.slice(1)}`, text: `The main reason in ${notWonText(hit.length, record)} this week.`,
      cta: fix.length === 1 ? 'Solve it' : `Solve ${['', '', 'two', 'three'][fix.length] || 'them'}`, set: { title, ids: fix.map((p) => p.id) }, boards: fix };
  }
  const left = sortPuzzles(own.filter((p) => !isSolved(p)));
  const pattern = missedPattern(own);
  if (pattern) {
    return { title: `Work on ${pattern.name.toLowerCase()}`, text: patternText(pattern), cta: 'Practice them', set: { title: pattern.name, ids: pattern.ids },
      boards: pattern.ids.map((id) => own.find((p) => p.id === id)).slice(0, 3) };
  }
  if (left.length) return { title: `${left.length} move${left.length === 1 ? '' : 's'} still to find`, text: 'All from your own games.', cta: left.length === 1 ? 'Find it' : 'Find the next one', set: { title: 'Your games', ids: left.map((p) => p.id) }, boards: left.slice(0, 3) };
  const eg = nextUp() || endgameById(ENDGAMES[0].id);
  return { title: 'You found them all', text: `Every move from your games. An endgame is next: ${eg.title.charAt(0).toLowerCase()}${eg.title.slice(1)}.`, cta: 'Play the endgame', href: `#endgames/${eg.id}`,
    boards: [{ fen: eg.fen, userColor: sideToPlay(eg) }] };
}

// Every way to practice, with a board from it and where you are. three: what Practice offers.
// games and others: the Puzzles page, from your games and from other people's. mine: its button at the top.
export function practiceRows({ puzzles = [], games = [], unfinished = [], threats = {}, waiting = null, rating = null } = {}) {
  const own = puzzles.filter((p) => !isBasic(p));
  const left = own.filter((p) => !isSolved(p));
  const first = sortPuzzles(left.length ? left : own)[0] || puzzles[0] || waiting;
  const open = unfinished.filter((e) => !e.won);
  const m = masterNext();
  const eg = nextUp(), t = totals(), showEg = eg || endgameById(ENDGAMES[0].id);
  const top = openingStats(games).find((s) => s.line.length >= 2), opening = top || COMMON[0];
  const line = positionAfter(opening.line);
  const score = best();
  const find = own.length ? toFind(left.length) : puzzles.length ? 'Five basic ones for now' : waiting ? 'One from Lichess for now' : 'From your games';
  const firstBoard = first ? board(first) : miniBoardHtml('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  return {
    mine: own.length ? { text: left.length ? `${left.length} move${left.length === 1 ? '' : 's'} you missed in your own games, the ones that cost you most first.` : 'You found every move you missed in your own games. The ones to see again come first.', cta: 'Start' }
      : { text: puzzles.length ? 'Five basic ones, until the moves you miss in your own games come in.' : 'From Lichess for now. Once your games are in, the moves you missed come first.', cta: 'Start' },
    three: [
      { key: 'puzzles', title: 'Puzzles', text: find, href: '#puzzles', board: firstBoard },
      { key: 'openings', title: 'Openings', text: top ? `You play the ${opening.name} most` : 'Learn one move by move', href: '#lines', board: miniBoardHtml(line.fen, opening.color, line.lastMove) },
      { key: 'endgames', title: 'Endgames', text: eg ? `${eg.title} next` : `All ${t.total} done`, href: '#endgames', board: miniBoardHtml(showEg.fen, sideToPlay(showEg)) },
    ],
    games: [
      { key: 'threats', title: 'Spot the threat', text: threats.left ? toFind(threats.left) : threats.next ? 'Every one spotted' : 'What is your opponent up to?', href: threats.left ? `#threats/${encodeURIComponent(threats.next.id)}` : '#threats',
        board: threats.next ? board(threats.next) : miniBoardHtml(THREAT.fen, THREAT.side) },
      { key: 'finish', title: 'Unfinished wins', text: open.length ? `${open.length} to win` : unfinished.length ? 'Every one won' : 'Games you were winning', href: '#finish', board: board(open[0] || unfinished[0] || UNFINISHED) },
      { key: 'library', title: 'Find a puzzle', text: 'Search all of yours, or save them as a file', href: '#library', board: firstBoard },
    ],
    others: [
      { key: 'level', title: 'At your level', text: rating ? `Fresh ones near ${rating}` : 'Fresh ones from Lichess', href: '#train/level', board: miniBoardHtml(LEVEL.fen, LEVEL.side) },
      { key: 'masters', title: 'Master games', text: m.game ? m.game.name || `${last(m.game.white)} against ${last(m.game.black)}` : 'Famous games', href: '#masters', board: m.game ? thumb(m.game) : '' },
      { key: 'survival', title: 'Survival', text: score ? `Best run ${score}` : 'Three mistakes end it', href: '#survival', board: miniBoardHtml(OPENER) },
    ],
  };
}

export const rowHtml = (c) => `<a class="pr-row" data-quad="${c.key}" href="${c.href}">${c.board}<span><b>${esc(c.title)}</b><small>${esc(c.text)}</small></span></a>`;
let topSet = null; // the puzzles the button at the top plays
let otherSet = null; // and the one beside it
export function renderPractice(opts) {
  const best = practiceTop(opts), last = carryOn(opts.last, opts), rows = practiceRows(opts);
  // Going on with something, what costs you most is still one tap away.
  const top = last || best, other = last && (best.set || best.href) ? best : null;
  topSet = top.set || null;
  otherSet = other?.set || null;
  const label = (p) => `Play ${p.opponent ? `the position from your game against ${p.opponent}` : 'this position'}`;
  document.getElementById('pr-top').innerHTML = `<div><h1>${esc(top.title)}</h1><p>${esc(top.text)}</p>
      <div class="acts">${top.set ? `<button type="button" class="btn primary" data-top>${esc(top.cta)}</button>` : `<a class="btn primary" href="${top.href}">${esc(top.cta)}</a>`}${other ? (other.set ? `<button type="button" class="txt" data-other>${esc(other.title)}</button>` : `<a class="txt" href="${other.href}">${esc(other.cta)}</a>`) : top.more ? `<a class="txt" href="${top.more[0]}">${top.more[1]}</a>` : ''}</div></div>
    <div class="pr-boards">${top.boards.map((p) => (top.set ? `<button type="button" class="pc-board" data-top="${esc(p.id)}" aria-label="${esc(label(p))}">${board(p)}</button>` : board(p))).join('')}</div>`;
  document.getElementById('pr-three').innerHTML = rows.three.map(rowHtml).join('');
}
export function wirePractice(play) {
  document.getElementById('pr-top').addEventListener('click', (e) => {
    if (e.target.closest('[data-other]') && otherSet) return play(otherSet);
    const b = e.target.closest('[data-top]');
    if (b && topSet) play({ ...topSet, first: b.dataset.top || undefined });
  });
}
