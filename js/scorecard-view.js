// The Tactics scorecard page (a tab of You): every named tactic found, missed and allowed,
// the ones to work on first, and buttons that practice exactly those puzzles.
import * as store from './store.js';
import { emptyHtml, markEmpty } from './empty.js';
import { linkedSites } from './accounts.js';
import { yourPlay } from './your-play.js';
import { coreWeaknesses, RULES } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { focusFor, loadMotifs, saveMotifs } from './weaknesses-view.js';
import { carryHtml } from './carry-over-view.js';
import { scorecard, tacticsAnswer, rowText } from './scorecard.js';
import { rowsHtml } from './rows.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let practice = () => {};
let sets = new Map(); // button key -> { title, ids, focus }

const meter = (r) => (r.rate == null ? '' : `<span class="item-bar" aria-hidden="true"><i style="width:${Math.round(r.rate * 100)}%"></i></span>`);
const tellPage = (title, text) => { $('sc-title').textContent = title; $('sc-sub').textContent = text; };

export function renderScorecard(onPractice) {
  if (onPractice) practice = onPractice;
  // Only your own games and their puzzles: another player's imported games don't count.
  const { games, puzzles: all } = yourPlay();
  const filters = { color: $('sc-color').value, timeClass: $('sc-tc').value };
  loadMotifs();
  const r = coreWeaknesses(games, all, filters);
  const st = coreStrengths(games, all, filters, undefined, r);
  saveMotifs(all);
  const sc = scorecard(r.patterns, st.tactics);
  sets = new Map();
  const box = $('sc-body');
  markEmpty('scorecard', !games.length);
  if (!r.n || !sc.rows.length) {
    tellPage('Tactics', 'The forks, pins and other tactics in your games.');
    if (!games.length) { box.innerHTML = emptyHtml('scorecard', { linked: linkedSites(store.accounts()).length > 0 }); return; }
    box.innerHTML = `<p class="empty">${!r.n ? 'No games match these filters.' : 'No forks, pins, skewers or other named tactics in these games yet.'}</p>`;
    return;
  }
  const { title, text } = tacticsAnswer(sc);
  tellPage(title, text);

  // Every tactic is one row, and the whole row practices it.
  const row = (x) => {
    const ids = [...new Set([...x.missedIds, ...x.allowedIds])];
    if (ids.length) sets.set(`focus:${x.key}`, { title: x.name, ids, focus: focusFor(x.missed >= x.allowed ? 'missed' : 'allowed', x.key) });
    return { title: x.name, text: rowText(x), under: meter(x), end: ids.length ? `Practice ${ids.length}` : '', data: ids.length ? { set: `focus:${x.key}` } : null };
  };
  const first = new Set(sc.focus.map((x) => x.key)), rest = sc.rows.filter((x) => !first.has(x.key));
  const number = (n, side, x) => {
    const ids = side === 'missed' ? x.missedIds : side === 'allowed' ? x.allowedIds : [];
    if (!n || !ids.length) return `${n}`;
    sets.set(`${side}:${x.key}:all`, { title: `${x.name} (${side === 'missed' ? 'you missed' : 'played on you'})`, ids, focus: focusFor(side, x.key) });
    return `<button type="button" class="sc-n ${side}" data-set="${side}:${x.key}:all" aria-label="Practice ${n} ${side === 'missed' ? 'you missed' : 'played on you'}">${n}</button>`;
  };
  box.innerHTML = `
    <div class="yo-two">
      ${sc.focus.length ? `<section id="sc-first"><h2>Work on these first</h2>${rowsHtml(sc.focus.map(row))}</section>` : ''}
      ${rest.length ? `<section id="sc-rest"><h2>${sc.focus.length ? 'The others' : 'Your tactics'}</h2>${rowsHtml(rest.map(row))}</section>` : ''}
    </div>
    ${carryHtml(games, all, filters)}
    <details class="how-calc" id="sc-numbers"><summary>All the numbers</summary>
      <table class="score sc-table"><thead><tr><th>Tactic</th><th>You found</th><th>You missed</th><th>Played on you</th></tr></thead>
      <tbody>${sc.rows.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.found}</td><td>${number(x.missed, 'missed', x)}</td><td>${number(x.allowed, 'allowed', x)}</td></tr>`).join('')}</tbody></table>
      <p class="meta">"You found" counts the times your opponent's mistake gave you this tactic and you played it. "You missed" and "Played on you" count games: the best line had this tactic and you played something else, or your move let the opponent use it. Choose a number to practice those puzzles.</p>
      <p class="meta">Each puzzle's best line and your opponent's best reply are checked for the tactic they contain. Patterns are clearest after at least ${RULES.minGames} games. See <a href="#how">how puzzles are chosen</a>.</p>
    </details>`;
}

export function wireScorecard() {
  for (const id of ['sc-color', 'sc-tc']) $(id).addEventListener('change', () => renderScorecard());
  $('sc-body').addEventListener('click', (e) => {
    const k = e.target.closest('[data-set]')?.dataset.set;
    if (k && sets.has(k)) practice(sets.get(k));
  });
}
