// The Strengths and weaknesses screen: core strengths, core weaknesses, where mistakes happen,
// and tactic patterns found, missed and allowed.
import * as store from './store.js';
import { coreWeaknesses, RULES } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { AT_MOVE } from './openings.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let practise = () => {};
let sets = new Map(); // button key -> { title, ids }

export function renderWeaknesses(onPractise) {
  if (onPractise) practise = onPractise;
  const games = store.games();
  const filters = { color: $('w-color').value, timeClass: $('w-tc').value };
  const r = coreWeaknesses(games, store.all(), filters);
  const st = coreStrengths(games, store.all(), filters);
  sets = new Map();
  const box = $('wk-body');
  if (!r.n) {
    const older = !games.length && store.all().some((p) => p.category !== 'master');
    box.innerHTML = `<p class="empty">${games.length
      ? 'No games match these filters.'
      : older
        ? 'Your puzzles were made before this page existed. <a href="#import">Import your games again</a> (keep "Skip games already analyzed" on) and each game is checked once more to fill it in.'
        : '<a href="#import">Import your games</a> and this page shows what you do well and the patterns behind your mistakes.'}</p>`;
    return;
  }
  const card = (f, i, good = false) => {
    const ids = f.puzzles || [];
    if (ids.length) sets.set(f.key, { title: f.title, ids });
    return `<div class="wk${good ? ' good' : ''}${i != null ? ' core' : ''}">
      <h3>${i != null ? `<span class="rank">${i + 1}</span>` : ''}${esc(f.title)}</h3>
      <p class="wk-stat">${esc(f.stat)}</p>
      <p>${esc(f.detail)}</p>
      ${f.examples?.length ? `<p class="meta">For example: ${f.examples.map(esc).join(', ')}</p>` : ''}
      <p class="meta">${esc(f.advice)}</p>
      ${ids.length ? `<button type="button" data-set="${esc(f.key)}">Practise ${ids.length} puzzle${ids.length === 1 ? '' : 's'}</button>` : ''}
    </div>`;
  };
  const goodCard = (f, i) => card(f, i, true);
  const ph = r.phases;
  const total = ph.opening + ph.middlegame + ph.endgame;
  const seg = (k, label) => (ph[k] ? `<i class="${k}" style="flex-grow:${ph[k]}" title="${label}: ${ph[k]}"></i>` : '');
  const foundBy = new Map(st.tactics.map((t) => [t.key, t.found]));
  const patRows = r.patterns.filter((p) => p.missed || p.allowed || foundBy.get(p.key)).map((p) => {
    const btn = (side, ids, n) => {
      if (!n) return '0';
      sets.set(`${side}:${p.key}:all`, { title: `${p.name} (${side})`, ids });
      return `<button type="button" class="link" data-set="${side}:${p.key}:all">${n}</button>`;
    };
    return `<tr><td data-l="Pattern">${esc(p.name)}</td><td data-l="You found it">${foundBy.get(p.key) || 0}</td><td data-l="You missed it">${btn('missed', p.missedIds, p.missed)}</td><td data-l="You allowed it">${btn('allowed', p.allowedIds, p.allowed)}</td></tr>`;
  }).join('');

  const tile = (cls, label, value) => `<div class="stat ${cls}"><span>${label}</span><b>${value}</b></div>`;
  box.innerHTML = `
    <div class="stats wk-tiles">
      ${tile('total', 'Games analyzed', r.n)}
      ${tile('solved', 'Chances taken', st.chances ? `${Math.round((100 * st.found) / st.chances)}%` : '–')}
      ${tile('due', 'Big mistakes a game', (r.mistakes / r.n).toFixed(1))}
      ${tile('streak', 'Core strengths', st.core.length)}
    </div>
    ${st.missingData ? `<p class="meta">${st.missingData} of these games were analyzed before strengths were tracked. <a href="#import">Import your games again</a> (keep "Skip games already analyzed" on) and they are checked once more.</p>` : ''}
    ${r.enough ? '' : `<p class="meta">Patterns need at least ${RULES.minGames} games.</p>`}
    <div class="sw">
      <section>
        <h2>Your core strengths</h2>
        ${st.core.length ? `<div class="wks">${st.core.map(goodCard).join('')}</div>`
          : `<p class="empty">${st.enough ? 'Nothing stands out clearly yet. Import more games to sharpen the picture.' : 'Import a few more games to find patterns.'}</p>`}
      </section>
      <section>
        <h2>Your core weaknesses</h2>
        ${r.core.length ? `<div class="wks">${r.core.map((f, i) => card(f, i)).join('')}</div>`
          : `<p class="empty">${r.enough ? 'No pattern shows up often enough to call a weakness yet. Import more games to sharpen the picture.' : 'Import a few more games to find patterns.'}</p>`}
      </section>
    </div>
    ${st.more.length ? `<h2>Also going well</h2><div class="wks">${st.more.map((f) => goodCard(f)).join('')}</div>` : ''}
    ${r.more.length ? `<h2>Also worth watching</h2><div class="wks">${r.more.map((f) => card(f)).join('')}</div>` : ''}
    <h2>When your big mistakes happen</h2>
    ${total ? `<div class="phase" role="img" aria-label="Opening ${ph.opening}, middlegame ${ph.middlegame}, endgame ${ph.endgame}">${seg('opening', 'Opening')}${seg('middlegame', 'Middlegame')}${seg('endgame', 'Endgame')}</div>
      <p class="meta">Opening (moves 1 to ${AT_MOVE}): <b>${ph.opening}</b> · Middlegame: <b>${ph.middlegame}</b> · Endgame: <b>${ph.endgame}</b></p>`
      : '<p class="meta">No big mistakes in these games.</p>'}
    <h2>Tactics, game by game</h2>
    ${patRows ? `<table class="stack"><thead><tr><th>Pattern</th><th>You found it</th><th>You missed it</th><th>You allowed it</th></tr></thead><tbody>${patRows}</tbody></table>
      <p class="meta">"Found" counts the times your opponent's mistake gave you this tactic and you played it. "Missed" and "allowed" count games: "missed" means the best line had this tactic and you played something else; "allowed" means your move let the opponent use it. Click a number to practise those puzzles.</p>`
      : '<p class="meta">No forks, pins, skewers or other named tactics in these games yet.</p>'}
    <p class="meta">How this works: each puzzle's best line and your opponent's best reply are checked for the tactic they contain. A pattern counts as a weakness when it shows up in at least ${RULES.minCount} games and ${Math.round(RULES.minRate * 100)}% of them, and as a strength when you found it at least 3 times, and at least 3 times in 4. See <a href="#how">how puzzles are chosen</a>.</p>`;
}

export function wireWeaknesses() {
  for (const id of ['w-color', 'w-tc']) $(id).addEventListener('change', () => renderWeaknesses());
  $('wk-body').addEventListener('click', (e) => {
    const k = e.target.closest('[data-set]')?.dataset.set;
    if (k && sets.has(k)) practise(sets.get(k));
  });
}
