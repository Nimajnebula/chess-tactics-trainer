// The Strengths and weaknesses screen: core strengths, core weaknesses, where mistakes happen,
// and tactic patterns found, missed and allowed.
import * as store from './store.js';
import { emptyHtml, markEmpty } from './empty.js';
import { linkedSites } from './accounts.js';
import { isOwn } from './basics.js';
import { coreWeaknesses, PATTERNS, RULES, savedMotifs, seedMotifCache } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { AT_MOVE } from './openings.js';
import { statBadge, phaseTip } from './lounge.js';
import { scorecard, rateText } from './scorecard.js';
import { skillProfile, scaleText, trainingPlan, moveChecklist, trendText, focusFinding } from './skills.js';
import { isSolved } from './library.js';
import { yourPlay } from './your-play.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let practice = () => {};
let sets = new Map(); // button key -> { title, ids, focus }

// The tactics in each puzzle are slow to work out, so they are kept between visits.
const MOTIF_KEY = 'tactics-trainer.motifs';
let seeded = false;
// What to tell the player on each puzzle of a tactic set: which tactic it is about.
const PAT = new Map(PATTERNS.map((p) => [p.key, p]));
export function focusFor(side, key) {
  const pat = PAT.get(key);
  if (!pat || !['missed', 'allowed'].includes(side)) return null;
  return { side, key, text: side === 'allowed' ? `It let your opponent ${pat.lets}.` : `There is ${pat.has} here.` };
}
export function loadMotifs() {
  if (seeded) return;
  seeded = true;
  try { seedMotifCache(JSON.parse(localStorage.getItem(MOTIF_KEY) || '{}')); } catch {}
}
export function saveMotifs(puzzles) {
  const out = savedMotifs(new Set(puzzles.map((p) => p.id)));
  if (!out) return;
  try { localStorage.setItem(MOTIF_KEY, JSON.stringify(out)); } catch {} // full storage: it is only a cache
}

export function renderWeaknesses(onPractice) {
  if (onPractice) practice = onPractice;
  // Only your own games and their puzzles: another player's imported games don't count.
  const { games, puzzles: all } = yourPlay();
  const filters = { color: $('w-color').value, timeClass: $('w-tc').value };
  loadMotifs();
  const r = coreWeaknesses(games, all, filters);
  const st = coreStrengths(games, all, filters, undefined, r);
  saveMotifs(all);
  sets = new Map();
  const box = $('wk-body');
  if (!r.n) {
    $('w-stats').innerHTML = '';
    const older = !games.length && store.all().some(isOwn);
    markEmpty('weaknesses', !games.length && !older);
    if (!games.length && !older) { box.innerHTML = emptyHtml('weaknesses', { linked: linkedSites(store.accounts()).length > 0 }); return; }
    box.innerHTML = `<p class="empty">${games.length
      ? 'No games match these filters.'
      : 'Your puzzles were made before this page existed. <a href="#import">Import your games again</a> (keep "Skip games already analyzed" on) and each game is checked once more to fill it in.'}</p>`;
    return;
  }
  markEmpty('weaknesses', false);
  const solvedIn = (ids) => ids.filter((id) => { const p = store.get(id); return p && isSolved(p); }).length;
  // One finding as a slim row: number, title, one line of detail; the tip folds out on click.
  const card = (f, i, good = false) => {
    const ids = f.puzzles || [];
    if (ids.length) sets.set(f.key, { title: f.title, ids, focus: focusFor(...f.key.split(':')) });
    const b = statBadge(f.stat);
    const tr = good ? null : trendText(f.trend);
    const done = ids.length ? solvedIn(ids) : 0;
    const left = ids.length - done;
    // The Practice button sits beside the row, not inside its <summary>: a button inside a
    // summary is invalid HTML (Chrome reports "interactive element with disallowed descendants").
    return `<div class="wk-item${ids.length ? ' has-go' : ''}"><details class="wk${good ? ' good' : ''}${i != null ? ' core' : ''}">
      <summary>
        <span class="wk-badge" title="${esc(f.stat)}"><b>${esc(b.big)}</b><span>${esc(b.small)}</span></span>
        <span class="wk-main"><h3>${esc(f.title)}${tr ? ` <span class="trend ${tr.dir}" title="${esc(tr.text)}">${tr.label}</span>` : ''}</h3><span class="wk-detail">${esc(f.detail)}</span></span>
        <span class="wk-chev" aria-hidden="true"></span>
      </summary>
      <div class="wk-more">
        <p class="sr">${esc(f.stat)}</p>
        ${f.examples?.length ? `<p class="meta">For example: ${f.examples.map(esc).join(', ')}</p>` : ''}
        ${tr ? `<p class="meta trend-line">${esc(tr.text)}</p>` : ''}
        ${!good && ids.length && done ? `<p class="meta">You have solved ${done} of these ${ids.length} positions.</p>` : ''}
        <p class="tip">${esc(f.advice)}</p>
      </div>
    </details>${ids.length ? `<button type="button" class="primary wk-go" data-set="${esc(f.key)}" title="${done ? `${done} of ${ids.length} solved` : `${ids.length} positions from your games`}">${left > 0 ? `Practice ${left}` : `Review ${ids.length}`}</button>` : ''}</div>`;
  };
  const ph = r.phases;
  const total = ph.opening + ph.middlegame + ph.endgame;
  const peak = Math.max(ph.opening, ph.middlegame, ph.endgame, 1);
  const PH = [['opening', 'Opening', `moves 1 to ${AT_MOVE}`], ['middlegame', 'Middlegame', `after move ${AT_MOVE}`], ['endgame', 'Endgame', 'few pieces left']];
  const tipPh = phaseTip(ph);
  const sc = scorecard(r.patterns, st.tactics);
  const tile = (cls, label, short, value) => `<div class="stat ${cls}"><span><em class="sx">${short}</em><em class="lx">${label}</em></span><b>${value}</b></div>`;
  $('w-stats').innerHTML = tile('total', 'Games analyzed', 'Games', r.n)
    + tile('solved', 'Chances taken', 'Chances', st.chances ? `${Math.round((100 * st.found) / st.chances)}%` : '–')
    + tile('fresh', 'Mistakes a game', 'Mistakes', (r.mistakes / r.n).toFixed(1))
    + tile('streak', 'Core strengths', 'Strengths', st.core.length);
  const col = (good, title, core, more, moreTitle, emptyText) => `<section class="sw-col ${good ? 'good' : 'bad'}">
      <header class="sw-head"><span class="sw-icon" aria-hidden="true">${good ? '✓' : '!'}</span><h2>${title}</h2><span class="meta">${core.length ? `${core.length} ${good ? (core.length === 1 ? 'strength' : 'strengths') : (core.length === 1 ? 'weakness' : 'weaknesses')}` : ''}</span></header>
      ${core.length ? `<div class="wks">${core.map((f, i) => card(f, i, good)).join('')}</div>` : `<p class="empty">${emptyText}</p>`}
      ${more.length ? `<details class="also"><summary>${moreTitle} <b>${more.length}</b></summary><div class="wks">${more.map((f) => card(f, null, good)).join('')}</div></details>` : ''}
    </section>`;
  const PH_SHORT = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };
  const prof = skillProfile(games, all, filters);
  const top = plan(focusFinding(r.core), solvedIn, r.core);
  const profile = profileHtml(prof);
  box.innerHTML = `
    ${st.missingData ? `<p class="meta note">${st.missingData} of these games were analyzed before strengths were tracked. <a href="#import">Import your games again</a> (keep "Skip games already analyzed" on) and they are checked once more.</p>` : ''}
    ${r.enough ? '' : `<p class="meta note">Patterns need at least ${RULES.minGames} games.</p>`}
    ${top || profile ? `<div class="wk-top${top ? '' : ' solo'}">${top}${profile}</div>` : ''}
    <div class="sw">
      ${col(true, "What's working", st.core, st.more, 'Also going well',
        st.enough ? 'Nothing stands out clearly yet. Import more games to sharpen the picture.' : 'Import a few more games to find patterns.')}
      ${col(false, 'What to fix', r.core, r.more, 'Also worth watching',
        r.enough ? 'No pattern shows up often enough to call a weakness yet. Import more games to sharpen the picture.' : 'Import a few more games to find patterns.')}
    </div>
    <div class="wk-lower">
      <section class="wpanel phases">
        <h2>When your big mistakes happen</h2>
        ${total ? `<div class="phase" role="img" aria-label="Opening ${ph.opening}, middlegame ${ph.middlegame}, endgame ${ph.endgame}">${PH.map(([k, label, range]) => `<div class="ph${tipPh.phase === k ? ' top' : ''}" style="flex-grow:${Math.max(ph[k], total * 0.3)}" title="${label}: ${range}">
            <i class="${k}"></i><span><b>${ph[k]}</b> ${PH_SHORT[k]}</span></div>`).join('')}</div>
          <p class="tip">${esc(tipPh.text)}</p>`
          : '<p class="meta">No big mistakes in these games.</p>'}
      </section>
      <section class="wpanel tactics-link">
        <h2>Tactics scorecard</h2>
        ${sc.rows.length ? `<p class="sc-mini"><b>${rateText(sc.totals)}</b><span>of the tactics you had, you found (${sc.totals.found} of ${sc.totals.found + sc.totals.missed})</span></p>
          ${sc.focus[0] ? `<p class="tip">Most costly: <b>${esc(sc.focus[0].name)}</b>, ${[sc.focus[0].missed ? `missed ${sc.focus[0].missed}` : '', sc.focus[0].allowed ? `allowed ${sc.focus[0].allowed}` : ''].filter(Boolean).join(' and ')}.</p>` : ''}`
          : '<p class="meta">No forks, pins, skewers or other named tactics in these games yet.</p>'}
        <a class="btn" href="#scorecard">Open the full scorecard</a>
      </section>
    </div>
    <details class="how-calc"><summary>How this is worked out</summary>
      <p class="meta">Each puzzle's best line and your opponent's best reply are checked for the tactic they contain. A pattern counts as a weakness when it shows up in at least ${RULES.minCount} games and ${Math.round(RULES.minRate * 100)}% of them, and as a strength when you found it at least 3 times, and at least 3 times in 4. Big mistakes are split by phase: the opening is moves 1 to ${AT_MOVE}. A weakness is "improving" when it showed up in a smaller share of your most recent third of games (at least 4) than in the games before. The skill profile compares each area of your play with players of your own rating: 50 is typical for them, under 40 needs work, 70 or more is a strength. See <a href="#how">how puzzles are chosen</a>.</p>
    </details>`;
}

// "Start here": the top weakness as a short plan, in the order a coach would set it.
function plan(f, solvedIn, core) {
  if (!f) return '';
  const ids = f.puzzles || [];
  if (ids.length) sets.set(f.key, { title: f.title, ids, focus: focusFor(...f.key.split(':')) });
  const done = ids.length ? solvedIn(ids) : 0;
  const pl = trainingPlan(f, { solved: done });
  const a = pl.area;
  const step = (s) => {
    const act = s.action?.set ? `<button type="button" class="primary" data-set="${esc(s.action.set)}">${esc(s.action.label)}</button>`
      : s.action?.href ? `<a class="btn" href="${esc(s.action.href)}">${esc(s.action.label)}</a>` : '';
    const bar = s.key === 'practice' && done ? `<span class="pl-bar" role="img" aria-label="${done} of ${ids.length} solved"><i style="width:${Math.round((100 * done) / ids.length)}%"></i></span>` : '';
    return `<li class="pl-${s.key}${s.done ? ' done' : ''}"><div><p>${esc(s.text)}</p>${bar}</div>${act}</li>`;
  };
  const checks = moveChecklist(core);
  return `<section class="wpanel plan" aria-labelledby="plan-title">
      <p class="eyebrow">Start here${a ? ` · ${esc(a.name)}` : ''}</p>
      <h2 id="plan-title">${esc(f.title)}${pl.trend ? ` <span class="trend ${pl.trend.dir}">${pl.trend.label}</span>` : ''}</h2>
      <p class="meta">${esc(f.detail)}${pl.trend ? ` ${esc(pl.trend.text)}` : ''}</p>
      <ol class="pl-steps">${pl.steps.map(step).join('')}</ol>
      ${a ? `<p class="pl-model"><b>Learn from ${esc(a.model)}</b>, who ${esc(a.known)}.</p>` : ''}
      ${checks.length ? `<div class="pl-checks"><h3>Before every move</h3><ul>${checks.map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul></div>` : ''}
    </section>`;
}

// The skill profile: each area a coach would look at, rated against players of your strength (50 is typical).
function profileHtml(prof) {
  if (!prof.rated) return '';
  const word = { strong: 'Strong', solid: 'Solid', weak: 'Needs work' };
  const row = (x) => `<details class="sk ${x.level || 'none'}" data-area="${x.key}">
      <summary><span class="sk-name">${esc(x.name)}</span><span class="sk-bar" aria-hidden="true"><i style="width:${x.rating ?? 0}%"></i></span>
        <b>${x.rating ?? '–'}</b><span class="sk-lvl">${x.early ? 'Early' : x.level ? word[x.level] : 'Too few'}</span></summary>
      <p class="meta">${esc(x.line)}${x.early ? ' Few games so far, so this is an early estimate.' : ''}</p>
      <p class="meta">Model: <b>${esc(x.model)}</b>, who ${esc(x.known)}.</p>
    </details>`;
  return `<section class="wpanel profile" aria-labelledby="sk-title">
      <h2 id="sk-title">Your skill profile</h2>
      <div class="sks">${prof.areas.map(row).join('')}</div>
      <p class="meta sk-note">${esc(scaleText(prof))} Open one to see the numbers behind it.</p>
    </section>`;
}

export function wireWeaknesses() {
  for (const id of ['w-color', 'w-tc']) $(id).addEventListener('change', () => renderWeaknesses());
  $('wk-body').addEventListener('click', (e) => {
    const k = e.target.closest('[data-set]')?.dataset.set;
    if (k && sets.has(k)) practice(sets.get(k));
  });
}
