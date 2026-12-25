// The Puzzles page: your own missed moves behind one button, then every other kind of puzzle, from your
// games and from other people's. Practice leads here; js/practice-view.js has the boards and the words.
import { practiceRows } from './practice-view.js';
import { rowsHtml } from './rows.js';

const $ = (id) => document.getElementById(id);
const row = ({ key, title, text, href, board, data }) => ({ title, text, href, lead: board, cls: `pz-${key}`, data });

export function renderPuzzles(opts) {
  const { mine, games, others } = practiceRows(opts);
  $('pz-lede').textContent = mine.text;
  $('pz-start').textContent = mine.cta;
  $('pz-games').innerHTML = rowsHtml(games.map(row));
  $('pz-others').innerHTML = rowsHtml(others.map(row));
}
