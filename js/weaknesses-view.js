// The Strengths and weaknesses screen: core strengths, core weaknesses, where mistakes happen,
// and tactic patterns found, missed and allowed.
import * as store from './store.js';
import { coreWeaknesses, RULES } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { AT_MOVE } from './openings.js';
import { statBadge, phaseTip } from './lounge.js';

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
    $('w-stats').innerHTML = '';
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
    const b = statBadge(f.stat);
    return `<div class="wk${good ? ' good' : ''}${i != null ? ' core' : ''}">
      <div class="wk-badge" title="${esc(f.stat)}"><b>${esc(b.big)}</b><span>${esc(b.small)}</span></div>
      <div class="wk-main">
        <h3>${i != null ? `<span class="rank">${i + 1}</span>` : ''}${esc(f.title)}</h3>
        <p class="sr">${esc(f.stat)}</p>
        <p>${esc(f.detail)}</p>
        ${f.examples?.length ? `<p class="meta">For example: ${f.examples.map(esc).join(', ')}</p>` : ''}
        <p class="tip">${esc(f.advice)}</p>
        ${ids.length ? `<button type="button" class="primary" data-set="${esc(f.key)}">Practise ${ids.length} puzzle${ids.length === 1 ? '' : 's'}</button>` : ''}
      </div>
    </div>`;
  };
  const ph = r.phases;
  const total = ph.opening + ph.middlegame + ph.endgame;
  const peak = Math.max(ph.opening, ph.middlegame, ph.endgame, 1);
  const PH = [['opening', 'Opening', `moves 1 to ${AT_MOVE}`], ['middlegame', 'Middlegame', `after move ${AT_MOVE}`], ['endgame', 'Endgame', 'few pieces left']];
  const tipPh = phaseTip(ph);
  const foundBy = new Map(st.tactics.map((t) => [t.key, t.found]));
  const pill = (cls, n, side, p, ids) => {
    if (!n) return `<span class="pill ${cls} zero">0</span>`;
    if (!ids) return `<span class="pill ${cls}">${n}</span>`;
    sets.set(`${side}:${p.key}:all`, { title: `${p.name} (${side})`, ids });
    return `<button type="button" class="pill ${cls}" data-set="${side}:${p.key}:all" aria-label="Practise ${n} ${side}">${n}</button>`;
  };
  const patRows = r.patterns.filter((p) => p.missed || p.allowed || foundBy.get(p.key)).map((p) => {
    const f = foundBy.get(p.key) || 0;
    const sum = f + p.missed + p.allowed || 1;
    const seg = (cls, n) => (n ? `<i class="${cls}" style="flex-grow:${n}"></i>` : '');
    return `<tr><td data-l="Pattern">${esc(p.name)}</td>
      <td class="share" aria-hidden="true"><span class="split" title="${f} found, ${p.missed} missed, ${p.allowed} allowed of ${sum}">${seg('found', f)}${seg('missed', p.missed)}${seg('allowed', p.allowed)}</span></td>
      <td data-l="You found it">${pill('found', f)}</td><td data-l="You missed it">${pill('missed', p.missed, 'missed', p, p.missedIds)}</td><td data-l="You allowed it">${pill('allowed', p.allowed, 'allowed', p, p.allowedIds)}</td></tr>`;
  }).join('');

  const tile = (cls, label, short, value) => `<div class="stat ${cls}"><span><em class="sx">${short}</em><em class="lx">${label}</em></span><b>${value}</b></div>`;
  $('w-stats').innerHTML = tile('total', 'Games analyzed', 'Games', r.n)
    + tile('solved', 'Chances taken', 'Chances', st.chances ? `${Math.round((100 * st.found) / st.chances)}%` : '–')
    + tile('fresh', 'Mistakes a game', 'Mistakes', (r.mistakes / r.n).toFixed(1))
    + tile('streak', 'Core strengths', 'Strengths', st.core.length);
  const col = (good, title, sub, core, more, moreTitle, emptyText) => `<section class="sw-col ${good ? 'good' : 'bad'}">
      <header class="sw-head"><span class="sw-icon" aria-hidden="true">${good ? '✓' : '!'}</span><div><h2>${title}</h2><p class="meta">${sub}</p></div></header>
      ${core.length ? `<div class="wks">${core.map((f, i) => card(f, i, good)).join('')}</div>` : `<p class="empty">${emptyText}</p>`}
      ${more.length ? `<h3 class="sw-more">${moreTitle}</h3><div class="wks">${more.map((f) => card(f, null, good)).join('')}</div>` : ''}
    </section>`;
  box.innerHTML = `
    ${st.missingData ? `<p class="meta note">${st.missingData} of these games were analyzed before strengths were tracked. <a href="#import">Import your games again</a> (keep "Skip games already analyzed" on) and they are checked once more.</p>` : ''}
    ${r.enough ? '' : `<p class="meta note">Patterns need at least ${RULES.minGames} games.</p>`}
    <div class="sw">
      ${col(true, "What's working", 'Your core strengths, best first', st.core, st.more, 'Also going well',
        st.enough ? 'Nothing stands out clearly yet. Import more games to sharpen the picture.' : 'Import a few more games to find patterns.')}
      ${col(false, 'What to fix', 'Your core weaknesses, biggest first', r.core, r.more, 'Also worth watching',
        r.enough ? 'No pattern shows up often enough to call a weakness yet. Import more games to sharpen the picture.' : 'Import a few more games to find patterns.')}
    </div>
    <div class="wk-lower">
      <section class="wpanel phases">
        <h2>When your big mistakes happen</h2>
        ${total ? `<div class="phase" role="img" aria-label="Opening ${ph.opening}, middlegame ${ph.middlegame}, endgame ${ph.endgame}">${PH.map(([k, label, range]) => `<div class="ph${tipPh.phase === k ? ' top' : ''}">
            <span class="ph-bar"><i class="${k}" style="height:${Math.max(4, Math.round((100 * ph[k]) / peak))}%"></i></span>
            <b>${ph[k]}</b><span class="ph-name">${label}</span><span class="meta">${range}</span></div>`).join('')}</div>
          <p class="tip">${esc(tipPh.text)}</p>`
          : '<p class="meta">No big mistakes in these games.</p>'}
      </section>
      <section class="wpanel tactics">
        <h2>Tactics scorecard <span class="meta">Click a number to practise those puzzles</span></h2>
        ${patRows ? `<table class="stack score"><thead><tr><th>Pattern</th><th class="share"><span class="sr">Share</span></th><th>You found it</th><th>You missed it</th><th>You allowed it</th></tr></thead><tbody>${patRows}</tbody></table>`
          : '<p class="meta">No forks, pins, skewers or other named tactics in these games yet.</p>'}
      </section>
    </div>
    <details class="wpanel how-calc"><summary>How this is worked out</summary>
      <p class="meta">"Found" counts the times your opponent's mistake gave you this tactic and you played it. "Missed" and "allowed" count games: "missed" means the best line had this tactic and you played something else; "allowed" means your move let the opponent use it.</p>
      <p class="meta">Each puzzle's best line and your opponent's best reply are checked for the tactic they contain. A pattern counts as a weakness when it shows up in at least ${RULES.minCount} games and ${Math.round(RULES.minRate * 100)}% of them, and as a strength when you found it at least 3 times, and at least 3 times in 4. Big mistakes are split by phase: the opening is moves 1 to ${AT_MOVE}. See <a href="#how">how puzzles are chosen</a>.</p>
    </details>`;
}

export function wireWeaknesses() {
  for (const id of ['w-color', 'w-tc']) $(id).addEventListener('change', () => renderWeaknesses());
  $('wk-body').addEventListener('click', (e) => {
    const k = e.target.closest('[data-set]')?.dataset.set;
    if (k && sets.has(k)) practise(sets.get(k));
  });
}
