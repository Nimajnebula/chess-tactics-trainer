// The You page: how your week went, what costs you the most games with the positions to fix it, and the
// way to everything else about you. Habits (#weaknesses) is what keeps happening in your games, and how
// you compare with players of your rating. Tactics, Clock and Ratings come after it, one row or swipe away.
import * as store from './store.js';
import { yourPlay } from './your-play.js';
import { loadMotifs, saveMotifs, focusFor } from './weaknesses-view.js';
import { weekReport, weekRange, rangeText, costs, fixes } from './week.js';
import { bandOf } from './profile.js';
import { tally, winShare, wonText, notWonText } from './results.js';
import { coreWeaknesses } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { trendText, skillProfile, scaleText } from './skills.js';
import { plain, ratingsHtml } from './profile-view.js';
import { ratingSectionHtml, ratingChartHtml, wireRatingChart } from './rating-view.js';
import { isProvisional, ratingLabel } from './rating.js';
import { whichNow, whichText } from './which.js';
import { emptyHtml, markEmpty } from './empty.js';
import { linkedSites } from './accounts.js';
import { carryLine } from './carry-over-view.js';
import { isSolved } from './library.js';
import { miniBoardHtml } from './lounge.js';
import { rowsHtml } from './rows.js';
import { onSwipe } from './swipe.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const MORE = [['weaknesses', 'Habits'], ['scorecard', 'Tactics'], ['clock', 'Your clock'], ['ratings', 'Ratings']];
const WEEKS = 6;
const STEADY = 5; // percent of games won: less than this either way is the same as usual
let practice = () => {};
let sets = new Map();

// At the end of each page under You, a row to the next one.
export function nextPage(view) {
  const at = MORE.findIndex(([v]) => v === view), next = at >= 0 && MORE[at + 1];
  const box = $(`view-${view}`)?.querySelector('[data-you-next]');
  if (box && next) box.innerHTML = rowsHtml([{ title: `Next: ${next[1]}`, href: `#${next[0]}` }], 'you-next');
}

// Of 100 games, how many you won in each of the last weeks, oldest first: [{ back, share, n }].
export function weeklyShares(games, now = Date.now(), weeks = WEEKS) {
  return Array.from({ length: weeks }, (_, i) => {
    const back = weeks - 1 - i, { from, to } = weekRange(back, now);
    const gs = games.filter((g) => g.date >= from && g.date < to);
    return { back, n: gs.length, share: gs.length ? winShare(gs) : null, range: { from, to } };
  });
}

// The mistake that cost you the most games: in the week shown, or in all your games when
// nothing in that week cost any. { cost, record, when, fix } or null.
export function mostCostly(report, games, puzzles) {
  const from = (list, record, when, fix) => (list.length ? { cost: list[0], record, when, fix } : null);
  const { back, range } = report;
  const week = from(report.costs, report.record, back ? `from ${rangeText(range)}` : 'this week', report.fix);
  if (week || back) return week;
  const all = costs(games, puzzles);
  return from(all, tally(games), `out of your last ${games.length}`, fixes(all[0], { puzzles }, puzzles.filter((p) => p.gameId && !['master', 'basic'].includes(p.category))));
}
// "The main reason in 4 of the 7 games you lost this week."
export const costText = ({ cost, record, when }) => `The main reason in ${notWonText(cost.games.length, record)} ${when}.`;

export function renderYou(arg, onPractice) {
  if (onPractice) practice = onPractice;
  sets = new Map();
  const back = Math.max(0, parseInt(arg, 10) || 0);
  const { games, puzzles } = yourPlay();
  const rating = store.puzzleRating();
  const r = weekReport({ games, puzzles, rating, back });

  $('pf-name').textContent = weekAnswer(r);
  $('pf-lede').textContent = weekWords(r);
  const shares = weeklyShares(games);
  $('pf-weeks').innerHTML = `<ol class="yo-weeks" aria-label="How many of your games you won, week by week">${shares.map((w) => `<li${w.back === back ? ' class="on"' : ''}><a href="#profile${w.back ? `/${w.back}` : ''}" aria-label="${esc(rangeText(w.range))}: ${w.share == null ? 'no games' : `${w.share}% of ${w.n} game${w.n === 1 ? '' : 's'} won`}"${w.back === back ? ' aria-current="true"' : ''}>
      <i>${w.share == null ? '' : `<em style="height:${w.share}%"></em><b${w.share > 80 ? ' class="in"' : ''}>${w.share}%</b>`}</i><span>${w.back ? new Date(w.range.from).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '<u class="wide">This week</u><u class="slim">Now</u>'}</span></a></li>`).join('')}</ol><p class="yo-cap">Games you won each week</p>`;

  // The one thing to work on: what costs the most, and the button that works on it.
  const top = mostCostly(r, games, puzzles);
  if (top?.fix.length) sets.set('week', { title: top.cost.title, ids: top.fix.map((p) => p.id) });
  const boards = (top?.fix || []).map((p) => `<button type="button" class="pc-board" data-you="week" data-first="${esc(p.id)}" aria-label="Play the position from your game against ${esc(p.opponent || 'your opponent')}">${miniBoardHtml(p.fen, p.userColor, p.lastMove)}<span>${esc(p.opponent || 'Your game')}</span></button>`).join('');
  const better = r.better.filter((b) => b.key !== 'wins').map((b) => `<li><b>${esc(b.title)}</b> ${esc(b.text)}</li>`).join('');
  $('yo-body').innerHTML = `<section class="yo-work" aria-labelledby="yo-work"><h2 id="yo-work">${top ? `${esc(top.cost.title)} cost you the most` : 'Nothing stands out'}</h2>
      <p id="yo-cost">${esc(top ? costText(top) : 'No single mistake decided your games.')}</p>
      ${boards ? `<div class="pr-boards" id="pf-boards">${boards}</div>` : ''}
      <div class="acts" id="pf-acts">${top?.fix.length ? `<button type="button" class="btn primary" data-you="week">${top.fix.length === 1 ? 'Solve it' : `Solve these ${['', '', 'two', 'three'][top.fix.length]}`}</button>` : '<a class="btn primary" href="#practice">Practice</a>'}</div>
      ${better ? `<h3>What got better</h3><ul class="yo-better">${better}</ul>` : ''}</section>`;
  const habit = coreWeaknesses(games, puzzles, {}).core[0];
  renderMore({ habit: habit ? habit.title : '' });
}

// "You're holding steady", "You're winning more than usual"; without a month to compare, just the wins.
export function weekAnswer(r) {
  if (!r.n) return r.back ? 'No games that week' : 'No games this week';
  if (!r.compared || r.before == null) return `You ${wonText(r.record, true)}`;
  const by = r.share - r.before;
  return r.back ? (by >= STEADY ? 'You won more than usual' : by <= -STEADY ? 'You won less than usual' : 'You held steady')
    : by >= STEADY ? "You're winning more than usual" : by <= -STEADY ? "You're winning less than usual" : "You're holding steady";
}
// "You won 10 of 20 games this week, lost 8 and drew 2. That's 50%, and it was 51% in the month before."
export function weekWords(r) {
  const when = r.back ? `from ${rangeText(r.range)}` : 'this week';
  if (!r.n) return r.back ? `Nothing ${when}.` : 'Your next games turn up here.';
  const { wins, losses, draws } = r.record;
  return `You won ${wins} of ${r.n} game${r.n === 1 ? '' : 's'} ${when}, ${losses ? `lost ${losses}` : 'lost none'}${draws ? ` and drew ${draws}` : ''}.${r.before == null ? '' : ` That's ${r.share}%, ${r.share === r.before ? 'the same as in the month before' : `and it was ${r.before}% in the month before`}.`}`;
}

// Everything else about you, one tap away. It is there without games too, because Settings is one of them.
export function renderMore({ habit = '' } = {}) {
  const rating = store.puzzleRating(), games = yourPlay().mine.length > 0, { site, time } = whichNow();
  $('yo-more').innerHTML = `${games ? `<section aria-labelledby="yo-see"><h2 id="yo-see">See more</h2>${rowsHtml([
      { title: 'Habits', text: habit || 'What keeps happening in your games', href: '#weaknesses' },
      { title: 'Tactics', text: 'Forks, pins and mates: what you find and what you miss', href: '#scorecard' },
      { title: 'Your clock', text: 'Where your time goes', href: '#clock' },
      { title: 'Ratings', text: rating ? `Puzzle rating ${ratingLabel(rating)}` : 'Your games and your puzzles', href: '#ratings' }])}</section>` : ''}
    <section aria-labelledby="yo-yours"><h2 id="yo-yours">Friends and settings</h2>${rowsHtml([
      { title: 'Friends', text: 'Solve their best moves, and share yours', href: '#friends' },
      ...(games ? [{ title: 'Which games count', text: whichText({ site, time }), href: '#which' }] : [{ title: 'Ratings', text: rating ? `Puzzle rating ${ratingLabel(rating)}` : 'Your games and your puzzles', href: '#ratings' }]),
      { title: 'Settings', text: 'Account, sounds, board and pieces, feedback', href: '#settings' }])}</section>`;
}

// Ratings: your puzzle rating and how it moved, next to the ones the sites give you.
export function renderRatings() {
  const rating = store.puzzleRating(), html = ratingsHtml();
  $('ra-title').textContent = rating ? `Your puzzle rating is ${ratingLabel(rating)}` : 'Ratings';
  $('ra-sub').textContent = rating ? (isProvisional(rating) ? 'It is still settling, so expect it to move.' : 'It goes by your first try at each puzzle.') : 'Solve a few puzzles, and your rating starts here.';
  $('pf-ratings').innerHTML = html;
  $('pf-chart').innerHTML = rating ? `${ratingSectionHtml(rating)}${ratingChartHtml(rating)}` : `<div class="acts"><a class="btn primary" href="#puzzles">Practice puzzles</a></div>`;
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
  if (!games.length) { $('ha-title').textContent = 'Habits'; $('ha-body').innerHTML = emptyHtml('weaknesses', { picked: !!yourPlay().mine.length, linked: linkedSites(store.accounts()).length > 0 }); return; }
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
  // Swipe to the next of these pages, or back to the one before.
  for (const [k, [view]] of MORE.entries()) onSwipe($(`view-${view}`), (way) => { const to = MORE[k + (way === 'next' ? 1 : -1)]; if (to) location.hash = `#${to[0]}`; });
  for (const id of ['view-profile', 'view-weaknesses']) $(id).addEventListener('click', (e) => {
    const b = e.target.closest('[data-you]');
    const set = b && sets.get(b.dataset.you);
    if (set) practice({ ...set, first: b.dataset.first || undefined });
  });
}
