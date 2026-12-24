// The You page: what costs you the most points, with the positions to fix it, then how your week went
// and your ratings. Habits (#weaknesses) is the next tab: what keeps happening in your games, and how
// you compare with players of your rating. Tactics, Openings and Clock are the others.
import * as store from './store.js';
import { yourPlay } from './your-play.js';
import { loadMotifs, saveMotifs, focusFor } from './weaknesses-view.js';
import { weekReport, weekRange, rangeText, pointsText, costs, fixes } from './week.js';
import { bandOf, pointsShare } from './profile.js';
import { coreWeaknesses } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { trendText, skillProfile, scaleText } from './skills.js';
import { plain, ratingsHtml, sourceText } from './profile-view.js';
import { ratingChartHtml, wireRatingChart } from './rating-view.js';
import { emptyHtml, markEmpty } from './empty.js';
import { linkedSites } from './accounts.js';
import { carryLine } from './carry-over-view.js';
import { isSolved } from './library.js';
import { miniBoardHtml } from './lounge.js';
import { rowsHtml } from './rows.js';
import { onSwipe } from './swipe.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TABS = [['profile', 'Overview'], ['weaknesses', 'Habits'], ['scorecard', 'Tactics'], ['openings', 'Openings'], ['clock', 'Clock']];
const WEEKS = 6;
let practice = () => {};
let sets = new Map();

// The five tabs of You, on each of their pages.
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

// The mistake behind most of the points you dropped: in the week shown, or in all your games when
// nothing in that week cost any. { cost, gone, when, fix } or null.
export function mostCostly(report, games, puzzles) {
  const from = (list, when, fix) => (list.length ? { cost: list[0], gone: list.reduce((s, c) => s + c.points, 0), when, fix } : null);
  const { back, range } = report;
  const week = from(report.costs, back ? `from ${rangeText(range)}` : 'this week', report.fix);
  if (week || back) return week;
  const all = costs(games, puzzles);
  return from(all, `in your last ${games.length} games`, fixes(all[0], { puzzles }, puzzles.filter((p) => p.gameId && !['master', 'basic'].includes(p.category))));
}
// "Every point you dropped this week.", "4 of the 7 points you dropped this week."
export const costText = ({ cost, gone, when }) => (cost.points === gone ? `Every point you dropped ${when}.` : `${pointsText(cost.points).replace(/ points?$/, '')} of the ${pointsText(gone)} you dropped ${when}.`);

export function renderYou(arg, onPractice) {
  if (onPractice) practice = onPractice;
  sets = new Map();
  const back = Math.max(0, parseInt(arg, 10) || 0);
  const { games, puzzles } = yourPlay();
  const rating = store.puzzleRating();
  const r = weekReport({ games, puzzles, rating, back });

  // The one message: what costs the most, and the button that works on it.
  const top = mostCostly(r, games, puzzles), share = pointsShare(games);
  if (top?.fix.length) sets.set('week', { title: top.cost.title, ids: top.fix.map((p) => p.id) });
  $('pf-name').textContent = top ? `${top.cost.title} cost you the most` : share == null ? 'You' : `You take ${share}% of the points`;
  $('pf-lede').textContent = top ? costText(top) : 'No single mistake decided your games.';
  $('pf-acts').innerHTML = top?.fix.length ? `<button type="button" class="btn primary" data-you="week">${top.fix.length === 1 ? 'Solve it' : `Solve these ${['', '', 'two', 'three'][top.fix.length]}`}</button>` : '<a class="btn primary" href="#practice">Practice</a>';
  $('pf-boards').innerHTML = (top?.fix || []).map((p) => `<button type="button" class="pc-board" data-you="week" data-first="${esc(p.id)}" aria-label="Play the position from your game against ${esc(p.opponent || 'your opponent')}">${miniBoardHtml(p.fen, p.userColor, p.lastMove)}<span>${esc(p.opponent || 'Your game')}</span></button>`).join('');

  const shares = weeklyShares(games);
  const chart = `<ol class="yo-weeks" aria-label="Share of the points, week by week">${shares.map((w) => `<li${w.back === back ? ' class="on"' : ''}><a href="#profile${w.back ? `/${w.back}` : ''}" aria-label="${esc(rangeText(w.range))}: ${w.share == null ? 'no games' : `${w.share}% from ${w.n} games`}"${w.back === back ? ' aria-current="true"' : ''}>
      <i>${w.share == null ? '' : `<em style="height:${w.share}%"></em>`}</i><span>${w.back ? new Date(w.range.from).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '<u class="wide">This week</u><u class="slim">Now</u>'}</span></a></li>`).join('')}</ol>`;
  const { win, loss, draw } = r.record;
  const line = !r.n ? (back ? 'No games that week.' : 'No games yet.') : `${win} won, ${loss} lost${draw ? `, ${draw} drawn` : ''}.${r.before == null ? '' : r.share > r.before ? ` Up from ${r.before}% in the month before.` : r.share < r.before ? ` Down from ${r.before}% in the month before.` : ' The same as the month before.'}`;
  const better = r.better.map((b) => `<li><b>${esc(b.title)}</b> ${esc(b.text)}</li>`).join('');
  $('yo-body').innerHTML = `
    <div class="yo-two yo-top">
      <section aria-labelledby="yo-week"><h2 id="yo-week">${back ? esc(rangeText(r.range)) : 'This week'}${r.share == null || !r.n ? '' : `<span class="sr">: </span><b class="yo-big">${r.share}%</b>`}</h2><p>${r.share == null || !r.n ? '' : 'of the points. '}${esc(line)}</p>${chart}${better ? `<ul class="yo-better">${better}</ul>` : ''}</section>
      <section aria-labelledby="yo-ratings"><h2 id="yo-ratings">Your ratings</h2><p id="pf-sub">${esc(sourceText())}</p><div id="pf-ratings" class="nums">${ratingsHtml()}</div><div id="pf-chart">${ratingChartHtml(rating)}</div></section>
    </div>`;
  wireRatingChart($('pf-chart'));
}

// "Missing knight forks" -> "You keep missing knight forks". The others are a headline as they are.
export const habitTitle = (t) => (/^(Missing|Walking|Getting|Allowing|Leaving|Letting|Losing) /.test(t) ? `You keep ${t[0].toLowerCase()}${t.slice(1)}` : t);

// Habits: what keeps happening across all your games, and how you compare with players of your rating.
export function renderHabits(onPractice) {
  if (onPractice) practice = onPractice;
  sets = new Map();
  const { games, puzzles } = yourPlay();
  markEmpty('weaknesses', !games.length);
  if (!games.length) { $('ha-title').textContent = 'Habits'; $('ha-body').innerHTML = emptyHtml('weaknesses', { linked: linkedSites(store.accounts()).length > 0 }); return; }
  loadMotifs();
  const weak = coreWeaknesses(games, puzzles, {});
  const strong = coreStrengths(games, puzzles, {}, undefined, weak);
  saveMotifs(puzzles);
  const prof = skillProfile(games, puzzles);
  const areas = [...prof.areas].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  // A row: what it is and how often. One that costs you is a button that practices it.
  const row = (f, good) => {
    const ids = (!good && f.puzzles) || [], left = ids.filter((id) => { const p = store.get(id); return p && !isSolved(p); }).length;
    if (ids.length) sets.set(f.key, { title: f.title, ids, focus: focusFor(...f.key.split(':')) });
    const tr = good ? null : trendText(f.trend);
    return { title: f.title, text: `${f.stat}${tr && tr.dir !== 'same' && !/No clear/.test(tr.label) ? `, ${tr.label.toLowerCase()}` : ''}`,
      end: ids.length ? `Practice ${left || ids.length}` : '', data: ids.length ? { you: f.key } : null };
  };
  const list = (found, good, none) => (found.length ? rowsHtml(found.map((f) => row(f, good))) : `<p>${none}</p>`);
  $('ha-title').textContent = weak.core[0] ? habitTitle(weak.core[0].title) : 'Nothing keeps costing you';
  $('ha-sub').textContent = `In your last ${games.length} games.`;
  $('ha-body').innerHTML = `
    <div class="yo-two">
      <section id="yo-habits"><h2>Costing you</h2>${list(weak.core, false, 'Nothing yet.')}
        ${weak.core.length ? `<details class="how-calc" id="ha-advice"><summary>What to do about them</summary><dl>${weak.core.map((f) => `<dt>${esc(f.title)}</dt><dd>${esc(f.advice)}</dd>`).join('')}</dl></details>` : ''}
        <h2>Working for you</h2>${list(strong.core, true, 'Nothing clear yet.')}
        ${carryLine(games, puzzles, {})}</section>
      <section id="yo-areas"><h2>Against players of your rating</h2><p>50 is level.</p>
        <div class="bars">${areas.map((a) => { const v = a.rating, name = plain(a.name); return `<div class="split-bar ${bandOf(v)}" data-area="${a.key}"><span>${esc(name)}</span><div role="img" aria-label="${esc(name)}: ${v ?? 'too few games'}">${v == null ? '<em>Too few games</em>' : `<i style="width:${v}%"></i><b style="right:${100 - v}%">${v}</b>`}</div></div>`; }).join('')}</div>
        ${prof.rated ? `<details class="how-calc pf-behind"><summary>The numbers behind these</summary><p class="meta">${esc(scaleText(prof))}</p><dl>${prof.areas.map((a) => `<div data-area="${a.key}"><dt>${esc(plain(a.name))}</dt><dd>${esc(a.line)}${a.early ? ' Few games so far, so this is an early estimate.' : ''}</dd></div>`).join('')}</dl></details>` : ''}
        ${prof.older ? `<p class="meta pf-older">${prof.older === 1 ? '1 game was' : `${prof.older} games were`} analyzed before these numbers got more precise. <a href="#import">Import ${prof.older === 1 ? 'it' : 'them'} again</a> for sharper ones.</p>` : ''}</section>
    </div>`;
}

export function wireYou() {
  // Swipe to the next or the last of the five.
  for (const [k, [view]] of TABS.entries()) onSwipe($(`view-${view}`), (way) => { const to = TABS[k + (way === 'next' ? 1 : -1)]; if (to) location.hash = `#${to[0]}`; });
  for (const id of ['view-profile', 'view-weaknesses']) $(id).addEventListener('click', (e) => {
    const b = e.target.closest('[data-you]');
    const set = b && sets.get(b.dataset.you);
    if (set) practice({ ...set, first: b.dataset.first || undefined });
  });
}
