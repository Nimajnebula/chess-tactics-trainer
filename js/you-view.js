// The You page: whether your games are getting better, the one thing to work on, and how you compare
// with players of your rating. Tactics, Openings and Clock are its other tabs.
import * as store from './store.js';
import { yourPlay } from './your-play.js';
import { loadMotifs, saveMotifs, focusFor } from './weaknesses-view.js';
import { weekReport, weekRange, rangeText, pointsText } from './week.js';
import { bandOf, pointsShare } from './profile.js';
import { coreWeaknesses } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { trendText, skillProfile, scaleText } from './skills.js';
import { plain } from './profile-view.js';
import { carryLine } from './carry-over-view.js';
import { isSolved } from './library.js';
import { miniBoardHtml } from './lounge.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TABS = [['profile', 'Overview'], ['scorecard', 'Tactics'], ['openings', 'Openings'], ['clock', 'Clock']];
const WEEKS = 6;
let practice = () => {};
let sets = new Map();

// The four tabs of You, on each of their pages.
export function youTabs(view) {
  const html = `<div class="you-tabs" role="navigation" aria-label="You">${TABS.map(([v, label]) => `<a href="#${v}"${v === view ? ' class="on" aria-current="page"' : ''}>${label}</a>`).join('')}</div>`;
  document.querySelectorAll('[data-you-tabs]').forEach((el) => { el.innerHTML = html; });
}

// The share of the points in each of the last weeks, oldest first: [{ back, share, n }].
export function weeklyShares(games, now = Date.now(), weeks = WEEKS) {
  return Array.from({ length: weeks }, (_, i) => {
    const back = weeks - 1 - i, { from, to } = weekRange(back, now);
    const gs = games.filter((g) => g.date >= from && g.date < to);
    return { back, n: gs.length, share: gs.length ? pointsShare(gs) : null, range: { from, to } };
  });
}

export function renderYou(arg, onPractice) {
  if (onPractice) practice = onPractice;
  sets = new Map();
  const back = Math.max(0, parseInt(arg, 10) || 0);
  const { games, puzzles } = yourPlay();
  loadMotifs();
  const r = weekReport({ games, puzzles, rating: store.puzzleRating(), back });
  const weak = coreWeaknesses(games, puzzles, {});
  const strong = coreStrengths(games, puzzles, {}, undefined, weak);
  saveMotifs(puzzles);
  const prof = skillProfile(games, puzzles);
  const areas = [...prof.areas].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));

  const shares = weeklyShares(games);
  const chart = `<ol class="yo-weeks" aria-label="Share of the points, week by week">${shares.map((w) => `<li${w.back === back ? ' class="on"' : ''}><a href="#profile${w.back ? `/${w.back}` : ''}" aria-label="${esc(rangeText(w.range))}: ${w.share == null ? 'no games' : `${w.share}% from ${w.n} games`}"${w.back === back ? ' aria-current="true"' : ''}>
      <i>${w.share == null ? '' : `<em style="height:${w.share}%"></em>`}</i><b>${w.share == null ? '–' : `${w.share}%`}</b><span>${w.back ? new Date(w.range.from).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '<u class="wide">This week</u><u class="slim">Now</u>'}</span></a></li>`).join('')}</ol>`;
  const { win, loss, draw } = r.record;
  const line = !r.n ? 'No games that week.' : `${win} won, ${loss} lost${draw ? `, ${draw} drawn` : ''}.${r.before == null ? '' : r.share > r.before ? ` Up from ${r.before}% in the month before.` : r.share < r.before ? ` Down from ${r.before}% in the month before.` : ' The same as the month before.'}`;
  const better = r.better.map((b) => `<li><b>${esc(b.title)}</b> ${esc(b.text)}</li>`).join('');

  const top = r.costs[0];
  const gone = r.costs.reduce((s, c) => s + c.points, 0);
  if (r.fix.length) sets.set('week', { title: top?.title || 'Your week', ids: r.fix.map((p) => p.id) });
  const work = !top ? '<p>Nothing. No single mistake decided your games.</p>' : `<p>${top.points === gone ? 'They cost you every point you dropped.' : `They cost you ${pointsText(top.points)} of the ${pointsText(gone).replace(/ points?$/, '')} you dropped.`}</p>
      <div class="wr-boards">${r.fix.map((p) => `<button type="button" class="pc-board" data-you="week" data-first="${esc(p.id)}" aria-label="Play the position from your game against ${esc(p.opponent || 'your opponent')}">${miniBoardHtml(p.fen, p.userColor, p.lastMove)}<span>${esc(p.opponent || 'Your game')}</span></button>`).join('')}</div>
      <div class="acts"><button type="button" class="btn primary" data-you="week">${r.fix.length === 1 ? 'Solve it' : `Solve these ${['', '', 'two', 'three'][r.fix.length]}`}</button></div>`;

  // A row: what it is, how often, and a way to practice it. It opens to say what to do about it.
  const row = (f, good) => {
    const ids = f.puzzles || [], left = ids.filter((id) => { const p = store.get(id); return p && !isSolved(p); }).length;
    if (!good && ids.length) sets.set(f.key, { title: f.title, ids, focus: focusFor(...f.key.split(':')) });
    const tr = good ? null : trendText(f.trend);
    return `<li><details><summary><b>${esc(f.title)}</b><span>${esc(f.stat)}${tr && tr.dir !== 'same' && !/No clear/.test(tr.label) ? `, ${tr.label.toLowerCase()}` : ''}</span></summary><p>${esc(f.advice)}</p></details>${!good && ids.length ? `<button type="button" class="txt u" data-you="${esc(f.key)}">Practice ${left || ids.length}</button>` : ''}</li>`;
  };
  $('yo-body').innerHTML = `
    <div class="yo-two yo-top">
      <section aria-labelledby="yo-week"><h2 id="yo-week">${back ? esc(rangeText(r.range)) : 'This week'}${r.share == null || !r.n ? '' : `: ${r.share}%`}</h2><p>${esc(line)}</p>${chart}${better ? `<ul class="yo-better">${better}</ul>` : ''}</section>
      <section aria-labelledby="yo-work" class="yo-work"><h2 id="yo-work">${top ? `Work on: ${esc(top.title.charAt(0).toLowerCase() + top.title.slice(1))}` : 'Nothing to fix'}</h2>${work}</section>
    </div>
    <div class="yo-two">
      <section id="yo-areas"><h2>Against players of your rating</h2><p>50 is level.</p>
        <div class="bars">${areas.map((a) => { const v = a.rating, name = plain(a.name); return `<div class="split-bar ${bandOf(v)}" data-area="${a.key}"><span>${esc(name)}</span><div role="img" aria-label="${esc(name)}: ${v ?? 'too few games'}">${v == null ? '<em>Too few games</em>' : `<i style="width:${v}%"></i><b style="right:${100 - v}%">${v}</b>`}</div></div>`; }).join('')}</div>
        ${prof.rated ? `<details class="how-calc pf-behind"><summary>The numbers behind these</summary><p class="meta">${esc(scaleText(prof))}</p><dl>${prof.areas.map((a) => `<div data-area="${a.key}"><dt>${esc(plain(a.name))}</dt><dd>${esc(a.line)}${a.early ? ' Few games so far, so this is an early estimate.' : ''}</dd></div>`).join('')}</dl></details>` : ''}
        ${prof.older ? `<p class="meta pf-older">${prof.older === 1 ? '1 game was' : `${prof.older} games were`} analyzed before these numbers got more precise. <a href="#import">Import ${prof.older === 1 ? 'it' : 'them'} again</a> for sharper ones.</p>` : ''}</section>
      <section id="yo-habits"><h2>What keeps happening</h2><p>In your last ${games.length} games.</p>
        <h3>Costing you</h3><ul class="yo-rows">${weak.core.map((f) => row(f)).join('') || '<li>Nothing yet.</li>'}</ul>
        <h3>Working for you</h3><ul class="yo-rows">${strong.core.map((f) => row(f, true)).join('') || '<li>Nothing clear yet.</li>'}</ul>
        ${carryLine(games, puzzles, {})}</section>
    </div>`;
}

export function wireYou() {
  $('yo-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-you]');
    const set = b && sets.get(b.dataset.you);
    if (set) practice({ ...set, first: b.dataset.first || undefined });
  });
}
