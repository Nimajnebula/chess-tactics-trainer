// "What masters play here" as a table: each move, how often it is chosen, and how those games ended.
import * as store from './store.js';
import { isSolved } from './library.js';
import { positionKey } from './opening-book.js';
import { mastersAt, percent } from './master-moves.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (a, b) => Math.round((100 * a) / b);

// The positions of puzzles you haven't solved. Masters' moves there would give the answer away.
export const askedPositions = (puzzles = store.all()) => new Set(puzzles.filter((p) => !isSolved(p)).map((p) => positionKey(p.fen)));
export const isAsked = (fen, asked = askedPositions()) => asked.has(positionKey(fen));

export const HIDDEN = 'You have an unsolved puzzle in this position. Solve it first, then see what masters play.';

// play: each move is a button (data-master) that puts it on the board. max: rows to show.
export function mastersHtml(db, fen, { play = true, max = 6, asked = askedPositions() } = {}) {
  if (isAsked(fen, asked)) return `<p class="mm-none">${HIDDEN}</p>`;
  const here = mastersAt(db, fen);
  if (!here) return '<p class="mm-none">Too few master games reached this position.</p>';
  const rows = here.moves.slice(0, max).map((m) => {
    const [w, d] = [pct(m.white, m.games), pct(m.draw, m.games)];
    const b = Math.max(0, 100 - w - d);
    const name = play ? `<button type="button" class="mm-san" data-master="${m.uci}" title="Play ${esc(m.san)}">${esc(m.san)}</button>` : `<b class="mm-san">${esc(m.san)}</b>`;
    const seg = (cls, v) => (v ? `<i class="${cls}" style="flex-grow:${v}">${v >= 18 ? `${v}%` : ''}</i>` : '');
    return `<tr><th scope="row">${name}</th><td>${percent(m.share)}</td><td><span class="mm-bar" role="img" aria-label="White won ${w}%, ${d}% drawn, Black won ${b}%">${seg('w', w)}${seg('d', d)}${seg('b', b)}</span></td></tr>`;
  }).join('');
  return `<table class="mm"><thead><tr><th scope="col">Move</th><th scope="col">Played</th><th scope="col">White, draw, Black</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="mm-n">${here.games.toLocaleString('en-US')} master game${here.games === 1 ? '' : 's'} from this position.</p>`;
}

// Where the numbers come from, who counts as a master, and the license Lichess asks for.
export const creditHtml = (db) => `<p class="meta mm-credit">From ${db.games.toLocaleString('en-US')} games (${db.from} to ${db.to}) in <a href="https://lichess.org/broadcast" target="_blank" rel="noopener">Lichess broadcasts</a>. A master here is a player rated ${db.rating} or higher, and both had to be. Blitz doesn't count. Lichess shares the games under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>, and <a href="data/openings/masters.json" download>our table made from them</a> is shared the same way.</p>`;
