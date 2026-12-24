// Draws Your week (js/week.js): what got better, what cost the most, and three puzzles.
import * as store from './store.js';
import { yourPlay } from './your-play.js';
import { loadMotifs } from './weaknesses-view.js';
import { weekReport, weekTitle, weekLine, pointsText } from './week.js';
import { miniBoardHtml, dayText } from './lounge.js';
import { diffLabel } from './rating.js';
import { emptyHtml, markEmpty } from './empty.js';
import { linkedSites } from './accounts.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let report = null;
let practice = () => {};

export const backOf = (arg) => { const n = parseInt(arg, 10); return n > 0 && n < 520 ? n : 0; };

export function renderWeek(arg, onPractice) {
  if (onPractice) practice = onPractice;
  const { games, puzzles } = yourPlay();
  loadMotifs();
  const r = report = weekReport({ games, puzzles, rating: store.puzzleRating(), back: backOf(arg) });
  markEmpty('week', !games.length);
  $('wr-nav').innerHTML = !games.length ? '' : `${r.earlier ? `<a href="#week/${r.back + 1}">The week before</a>` : ''}${r.back ? `<a href="#week${r.back > 1 ? `/${r.back - 1}` : ''}">${r.back > 1 ? 'The week after' : 'This week'}</a>` : ''}`;
  if (!games.length) {
    $('wr-title').textContent = 'Your week';
    $('wr-sub').textContent = 'What got better, what cost you the most, and three puzzles against it.';
    $('wr-body').innerHTML = emptyHtml('week', { linked: linkedSites(store.accounts()).length > 0 });
    return;
  }
  $('wr-title').textContent = weekTitle(r);
  $('wr-sub').textContent = weekLine(r);
  const nums = [
    r.rating && [`${r.rating.to} <span>${diffLabel(r.rating.to - r.rating.from)}</span>`, 'puzzle rating'],
    r.solved && [r.solved, `puzzle${r.solved === 1 ? '' : 's'} solved`],
    r.playedOut && [r.playedOut, 'played out against Stockfish'],
  ].filter(Boolean);
  const numsHtml = nums.length ? `<div class="nums wr-nums">${nums.map(([n, l]) => `<p><b>${n}</b>${l}</p>`).join('')}</div>` : '';
  if (!r.n) {
    $('wr-body').innerHTML = `${numsHtml}<div class="acts"><a class="btn primary" href="#import">Add games</a></div>`;
    return;
  }
  const gone = r.costs.reduce((s, c) => s + c.points, 0);
  const link = (id) => { const g = store.game(id); return `<a href="#analysis/${encodeURIComponent(id)}">${esc(g?.opponent || 'Unknown')}</a>`; };
  const cost = r.costs.length ? `<p>${esc(r.costs[0].title)} cost you ${pointsText(r.costs[0].points)}${r.costs.length > 1 ? `, more than anything else` : ''}.</p>
      <ul class="wr-costs">${r.costs.slice(0, 4).map((c) => `<li><div class="wr-cost"><b>${esc(c.title)}</b><span>${pointsText(c.points)}</span></div>
        <div class="wr-bar" aria-hidden="true"><i style="width:${Math.round((100 * c.points) / gone)}%"></i></div>
        <p class="meta">Against ${c.games.slice(0, 4).map(link).join(', ')}${c.games.length > 4 ? ` and ${c.games.length - 4} more` : ''}</p></li>`).join('')}</ul>`
    : `<p>${r.record.win === r.n ? 'Nothing. You won every game.' : 'No single mistake decided the games you did not win.'}</p>`;
  const better = r.better.length ? `<dl class="wr-better">${r.better.map((b) => `<div><dt>${esc(b.title)}</dt><dd>${esc(b.text)}</dd></div>`).join('')}</dl>`
    : `<p>${r.compared ? 'Nothing stands out against the four weeks before. The numbers held steady or dipped a little.' : 'It takes three games this week and three in the weeks before to compare them.'}</p>`;
  $('wr-body').innerHTML = `${numsHtml}
    <div class="wr-two">
      <section id="wr-better"><h2>What got better</h2>${better}</section>
      <section id="wr-cost"><h2>What cost you the most</h2>${cost}</section>
    </div>
    ${r.fix.length ? `<section id="wr-fix"><h2>${r.fix.length === 1 ? 'One puzzle' : r.fix.length === 2 ? 'Two puzzles' : 'Three puzzles'} to fix it</h2>
      <div class="wr-boards">${r.fix.map((p) => `<button type="button" class="pc-board" data-fix="${esc(p.id)}" aria-label="Play the position from your game against ${esc(p.opponent || 'your opponent')}">${miniBoardHtml(p.fen, p.userColor, p.lastMove)}<span>${esc(p.opponent || 'Your game')}, ${esc(dayText(p.date))}</span></button>`).join('')}</div>
      <div class="acts"><button type="button" class="btn primary" data-fix="">${r.fix.length === 1 ? 'Solve it' : 'Solve them'}</button></div></section>` : ''}`;
}

export function wireWeek() {
  $('wr-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fix]');
    if (!b || !report) return;
    const ids = report.fix.map((p) => p.id);
    practice({ title: 'Your week', ids, first: b.dataset.fix || ids[0] });
  });
}
