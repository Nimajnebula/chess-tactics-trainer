// The Tactics scorecard page (under Puzzles): every named tactic found, missed and allowed,
// the ones to work on first, and buttons that practice exactly those puzzles.
import * as store from './store.js';
import { emptyHtml, markEmpty } from './empty.js';
import { linkedSites } from './accounts.js';
import { yourPlay } from './your-play.js';
import { coreWeaknesses, RULES } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { focusFor, loadMotifs, saveMotifs } from './weaknesses-view.js';
import { carryHtml } from './carry-over-view.js';
import { scorecard, rateText } from './scorecard.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let practice = () => {};
let sets = new Map(); // button key -> { title, ids, focus }

const meter = (r) => `<span class="sc-meter${r.rate == null ? ' none' : r.rate >= 0.67 ? ' good' : r.rate >= 0.4 ? ' even' : ' bad'}" title="Spot rate">
  <i style="width:${Math.round((r.rate ?? 0) * 100)}%"></i></span>`;

export function renderScorecard(onPractice) {
  if (onPractice) practice = onPractice;
  // Only your own games and their puzzles: another player's imported games don't count.
  const { games, puzzles: all } = yourPlay('all');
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
    $('sc-stats').innerHTML = '';
    if (!games.length) { box.innerHTML = emptyHtml('scorecard', { linked: linkedSites(store.accounts()).length > 0 }); return; }
    box.innerHTML = `<p class="empty">${!r.n ? 'No games match these filters.' : 'No forks, pins, skewers or other named tactics in these games yet.'}</p>`;
    return;
  }
  const tile = (cls, label, short, value) => `<div class="stat ${cls}"><span><em class="sx">${short}</em><em class="lx">${label}</em></span><b>${value}</b></div>`;
  $('sc-stats').innerHTML = tile('solved', 'Spot rate', 'Spot rate', rateText(sc.totals))
    + tile('total', 'Tactics found', 'Found', sc.totals.found)
    + tile('streak', 'Tactics missed', 'Missed', sc.totals.missed)
    + tile('allowed', 'Tactics allowed', 'Allowed', sc.totals.allowed);

  const pill = (cls, n, side, row) => {
    if (!n) return `<span class="pill ${cls} zero">0</span>`;
    const ids = side === 'missed' ? row.missedIds : side === 'allowed' ? row.allowedIds : null;
    if (!ids?.length) return `<span class="pill ${cls}">${n}</span>`;
    sets.set(`${side}:${row.key}:all`, { title: `${row.name} (${side})`, ids, focus: focusFor(side, row.key) });
    return `<button type="button" class="pill ${cls}" data-set="${side}:${row.key}:all" aria-label="Practice ${n} ${side}">${n}</button>`;
  };
  const focusCard = (row, i) => {
    const ids = [...new Set([...row.missedIds, ...row.allowedIds])];
    if (ids.length) sets.set(`focus:${row.key}`, { title: row.name, ids, focus: focusFor(row.missed >= row.allowed ? 'missed' : 'allowed', row.key) });
    const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
    const parts = [row.missed ? `you missed ${row.has || 'it'} ${times(row.missed)}` : '',
      row.allowed ? `you let your opponent ${row.lets || 'use it'} ${times(row.allowed)}` : ''].filter(Boolean);
    const said = parts.join(', and ');
    return `<article class="sc-focus">
      <span class="sc-rank">${i + 1}</span>
      <div class="sc-focus-main">
        <h3>${esc(row.name)}</h3>
        <p class="meta">${esc(said.charAt(0).toUpperCase() + said.slice(1))}.</p>
        <div class="sc-focus-rate">${meter(row)}<span class="meta">Spotted ${row.found} of ${row.found + row.missed}${row.rate != null ? ` (${rateText(row)})` : ''}</span></div>
      </div>
      ${ids.length ? `<button type="button" class="primary" data-set="focus:${row.key}">Practice ${ids.length}</button>` : ''}
    </article>`;
  };
  box.innerHTML = `
    ${sc.focus.length ? `<section class="sc-focuses" aria-label="Work on these first">
      <header class="sc-head"><h2>Work on these first</h2>${sc.best ? `<span class="meta">Your best: <b>${esc(sc.best.name)}</b>, spotted ${rateText(sc.best)} of the time</span>` : ''}</header>
      <div class="sc-focus-list">${sc.focus.map(focusCard).join('')}</div>
    </section>` : ''}
    ${carryHtml(games, all, filters)}
    <section class="wpanel tactics">
      <table class="stack score sc-table"><thead><tr><th><h2>Every tactic</h2></th><th>You found it</th><th>You missed it</th><th>You allowed it</th><th>Spot rate</th></tr></thead>
      <tbody>${sc.rows.map((row) => `<tr><td data-l="Tactic">${esc(row.name)}</td>
        <td data-l="You found it">${pill('found', row.found)}</td><td data-l="You missed it">${pill('missed', row.missed, 'missed', row)}</td>
        <td data-l="You allowed it">${pill('allowed', row.allowed, 'allowed', row)}</td>
        <td data-l="Spot rate" class="sc-rate">${meter(row)}<b>${rateText(row)}</b></td></tr>`).join('')}</tbody></table>
      <p class="meta">Click a missed or allowed number to practice those puzzles.</p>
    </section>
    <details class="how-calc"><summary>How this is worked out</summary>
      <p class="meta">"Found" counts the times your opponent's mistake gave you this tactic and you played it. "Missed" and "allowed" count games: "missed" means the best line had this tactic and you played something else; "allowed" means your move let the opponent use it. The spot rate is found out of found plus missed.</p>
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
