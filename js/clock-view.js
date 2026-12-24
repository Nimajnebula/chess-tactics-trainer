// Clock management, a tab of You (js/clock.js): how much time you had at each move, which big mistakes were
// rushed or came in time trouble, with those positions to practice, and slow easy moves.
import * as store from './store.js';
import { Chess } from './vendor/chess.js';
import { yourPlay } from './your-play.js';
import { fetchClocks } from './importers.js';
import { playerOn, linkedSites } from './accounts.js';
import { emptyHtml, markEmpty } from './empty.js';
import { siteKey } from './sites.js';
import { clockRecord, clockReport, clockTitle, clockLine, mainHabit, rateText, timeText, WHY, CLOCK } from './clock.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;
const moveText = (x) => `${x.moveNo}${x.color === 'b' ? '...' : '.'} ${x.san}`;
const GROUPS = {
  rushed: { title: 'Rushed', set: 'Rushed mistakes' },
  trouble: { title: 'In time trouble', set: 'Mistakes in time trouble' },
  time: { title: 'With time taken', set: 'Mistakes you took time for' },
};
let practice = () => {};
let report = null;

function view() {
  const { games: all, puzzles } = yourPlay();
  const tc = $('ck-tc').value;
  const games = tc === 'all' ? all : all.filter((g) => g.timeClass === tc);
  const ids = new Set(games.map((g) => g.id));
  return { games, r: clockReport(games, puzzles.filter((p) => ids.has(p.gameId))) };
}

export function renderClock(onPractice) {
  if (onPractice) practice = onPractice;
  draw();
  if (near) fill();
}

// Older games are looked up only once you get to this part of the page, not on every visit to it.
let near = false;
function watch() {
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) fill(); }).observe($('clock'));
}

function draw() {
  const { games, r } = view();
  report = r;
  $('ck-stats').innerHTML = '';
  const none = !yourPlay().games.length;
  markEmpty('clock', none);
  if (none) {
    $('ck-title').textContent = 'Clock';
    $('ck-sub').textContent = 'Where your time goes, and which mistakes were rushed.';
    $('ck-body').innerHTML = emptyHtml('clock', { linked: linkedSites(store.accounts()).length > 0 });
    return;
  }
  $('ck-title').textContent = r.n ? clockTitle(r) : 'Clock';
  if (!r.n) {
    $('ck-sub').textContent = !games.length ? 'You have no games at this time control.'
      : r.missing.length ? 'Your games were added before clock times were kept, so they are looked up here.'
      : r.daily === games.length ? 'All of these are daily games. With days for every move, there is no clock to manage.'
      : 'None of these games came with clock times. Games from Chess.com and Lichess have them; a pasted PGN often doesn\'t.';
    $('ck-body').innerHTML = games.length && !r.missing.length ? '<div class="acts"><a class="btn primary" href="#import">Add games</a></div>' : '';
    return;
  }
  $('ck-sub').textContent = clockLine(r);
  const tile = (label, v) => `<div class="stat"><span>${label}</span><b>${v}</b></div>`;
  $('ck-stats').innerHTML = (r.unused != null ? tile('of your time left when you lose', `${r.unused}%`) : '') + tile('lost on time', r.flagged);
  const main = mainHabit(r) || Object.keys(GROUPS).filter((k) => r.groups[k].ids.length).sort((a, b) => r.groups[b].n - r.groups[a].n)[0];
  const note = {
    rushed: () => 'Played in a third of the usual pace or less, such as 5 seconds in a 10-minute game.',
    trouble: () => 'With a tenth of your starting time left, or less.',
    time: () => 'You had the time and used it, so these are about the position, not the clock.',
  };
  const row = (k) => {
    const x = r.groups[k], rate = rateText(x);
    return `<li data-kind="${k}"><div class="wr-cost"><b><i class="ck-key ${k}" aria-hidden="true"></i>${GROUPS[k].title}</b><span>${x.n} of ${r.total}</span></div>
      <div class="wr-bar" aria-hidden="true"><i style="width:${Math.round((100 * x.n) / r.total)}%"></i></div>
      <p class="meta">${esc(note[k]())}${rate ? ` ${rate.replace(/ /g, '\u00a0')} of these moves went wrong.` : ''}</p>
      ${x.ids.length ? `<button type="button" class="${k === main ? 'primary' : ''}" data-set="${k}">Practice ${x.ids.length}</button>` : ''}</li>`;
  };
  const easy = r.easy.list.slice(0, 5);
  $('ck-body').innerHTML = `${chartHtml(r)}
    <div class="wr-two">
      <section id="ck-mistakes"><h2>When your big mistakes came</h2>${r.total ? `<ul class="wr-costs">${Object.keys(GROUPS).map(row).join('')}</ul>` : '<p>No big mistakes in these games.</p>'}</section>
      <section id="ck-easy"><h2>Time spent on easy moves</h2>${easy.length
        ? `<p>${plural(r.easy.n, 'easy move')} took you ${timeText(r.easy.spent)} in all.${easy.length > 1 ? ' These cost the biggest part of your clock.' : ''}</p>
          <ul class="ck-easy">${easy.map((x) => `<li><a href="#analysis/${encodeURIComponent(x.gameId)}"><b>${esc(moveText(x))}</b><span>${WHY[x.why]}, against ${esc(x.opponent || 'Unknown')}</span></a><b>${timeText(x.spent)}</b></li>`).join('')}</ul>`
        : '<p>None worth naming. You play recaptures, forced moves and won positions at a good pace.</p>'}</section>
    </div>
    ${r.daily || r.without ? `<p class="meta ck-left">Left out: ${[r.daily && plural(r.daily, 'daily game'), r.without && `${plural(r.without, 'game')} without clock times`].filter(Boolean).join(' and ')}.</p>` : ''}
    ${howHtml()}`;
  wireChart();
}

// The rules, in the numbers js/clock.js uses.
export const howHtml = (R = CLOCK) => `<details class="how-calc ck-how"><summary>How this is worked out</summary>
      <p class="meta">A game's usual pace is its starting time, plus ${R.moves} increments, shared out over ${R.moves} moves: ${600 / R.moves} seconds a move in a 10-minute game. A big mistake played in a third of that or less was rushed. One played with ${Math.round(100 * R.trouble)}% of your starting time left, or less, came in time trouble. An easy move is a recapture, the only legal move, or any move when you already had a ${R.won}% chance of winning or better. It is listed when it took at least ${R.slow} times the usual pace and was not a mistake. Daily games are left out.</p></details>`;

/* ---------- The chart: time left by move, and the mistakes on it ---------- */
const pct = (x) => `${Math.round(x * 1000) / 10}%`;
function chartHtml(r) {
  // As long as the average line, so one very long game doesn't squeeze the rest.
  const last = Math.max(20, r.line.length);
  const x = (no) => (no - 1) / (last - 1);
  const dots = r.dots.filter((d) => d.moveNo <= last);
  const path = r.line.map((v, j) => `${j ? 'L' : 'M'}${Math.round(x(j + 1) * 10000) / 10} ${Math.round((1 - v) * 10000) / 100}`).join('');
  const marks = Array.from({ length: Math.floor(last / 10) }, (_, k) => 10 * (k + 1));
  const kinds = Object.keys(GROUPS).filter((k) => dots.some((d) => d.kind === k));
  return `<figure class="ck-chart">
      <figcaption><b>Your time left, move by move</b><span class="ck-legend"><span><i class="ck-key line"></i>Your average</span>${kinds.map((k) => `<span><i class="ck-key ${k}"></i>${{ rushed: 'Rushed mistake', trouble: 'Mistake in time trouble', time: 'Other big mistake' }[k]}</span>`).join('')}</span></figcaption>
      <div class="ck-plot" role="img" aria-label="Your average time left: ${marks.filter((m) => r.line[m - 1] != null).map((m) => `${Math.round(100 * r.line[m - 1])}% after move ${m}`).join(', ')}">
        ${[100, 50].map((v) => `<i class="ck-grid" style="top:${100 - v}%"></i><span class="ck-y" style="top:${100 - v}%">${v}%</span>`).join('')}
        <div class="ck-low"><span>Time trouble</span></div>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"/></svg>
        ${dots.map((d, i) => `<i class="ck-dot ${d.kind}" data-dot="${i}" style="left:${pct(x(d.moveNo))};top:${pct(1 - d.share)}"></i>`).join('')}
        <div class="ck-tip" hidden></div>
      </div>
      <div class="ck-x" aria-hidden="true">${marks.map((m) => `<span style="left:${pct(x(m))}">${m === 10 ? 'Move 10' : m}</span>`).join('')}</div>
    </figure>`;
}

// The nearest mistake to the pointer says which move it was and how long it took.
function wireChart() {
  const plot = document.querySelector('.ck-plot');
  if (!plot) return;
  const tip = plot.querySelector('.ck-tip'), dots = [...plot.querySelectorAll('.ck-dot')];
  const shown = report.dots.filter((d) => d.moveNo <= Math.max(20, report.line.length));
  const show = (e) => {
    const box = plot.getBoundingClientRect();
    const px = e.clientX - box.left, py = e.clientY - box.top;
    let near = -1, best = 28;
    dots.forEach((d, i) => { const l = Math.hypot(d.offsetLeft - px, d.offsetTop - py); if (l < best) { best = l; near = i; } });
    dots.forEach((d, i) => d.classList.toggle('on', i === near));
    tip.hidden = near < 0;
    if (near < 0) return;
    const d = shown[near], at = dots[near];
    tip.innerHTML = `<b>${esc(moveText(d))}</b> against ${esc(d.opponent || 'Unknown')}<br>${timeText(d.spent)} spent, ${timeText(d.left)} on the clock`;
    tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, at.offsetLeft - tip.offsetWidth / 2))}px`;
    tip.style.top = `${at.offsetTop - tip.offsetHeight - 14 < 0 ? at.offsetTop + 14 : at.offsetTop - tip.offsetHeight - 14}px`;
  };
  plot.addEventListener('pointermove', show);
  plot.addEventListener('pointerdown', show);
  plot.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return; // a tap ends right away; what it showed stays
    tip.hidden = true;
    dots.forEach((d) => d.classList.remove('on'));
  });
}

/* ---------- Games imported before clock times were kept ---------- */
const failed = new Set();
let filling = false;
const say = (text) => { $('ck-status').textContent = text; };

// Their clock times are asked for from the site they were played on and kept with the game, so this
// happens once. No analysis is needed.
async function fill() {
  if (filling) return;
  const missing = view().r.missing;
  const games = missing.filter((g) => !failed.has(g.id));
  if (!games.length) return say(missing.length ? lost(missing.length) : '');
  filling = true;
  const open = () => !$('view-clock').hidden;
  const hold = store.holdSaves();
  let n = 0;
  const step = () => {
    n++;
    if (n % 25 === 0 && open()) { say(`Looking up clock times, ${n} of ${games.length} games…`); draw(); }
  };
  say(`Looking up clock times for ${plural(games.length, 'game')}…`);
  try {
    await fetchClocks(games, {
      userOf: (g) => g.user || playerOn(siteKey(g), store.accounts(), store.games(), store.analysedAt),
      keepGoing: open,
      onGame: (g, x) => {
        try {
          const chess = new Chess();
          chess.loadPgn(x.pgn);
          store.updateGame(g.id, { tm: clockRecord({ ...g, pgn: x.pgn, timeControl: x.timeControl || g.timeControl }, chess.history({ verbose: true }), g.curve) });
        } catch (err) { console.warn(err); failed.add(g.id); }
        step();
      },
      onMiss: (g) => { failed.add(g.id); step(); },
    });
  } finally { hold.release(); filling = false; }
  if (!open()) return;
  draw();
  const left = view().r.missing.filter((g) => failed.has(g.id)).length;
  say(left ? lost(left) : '');
  if (view().r.missing.some((g) => !failed.has(g.id))) fill(); // another account or time control was picked meanwhile
}
const lost = (n) => `The clock times of ${plural(n, 'game')} could not be looked up. They are tried again the next time you open the site.`;

export function wireClock() {
  watch();
  $('ck-tc').addEventListener('change', () => renderClock());
  $('ck-body').addEventListener('click', (e) => {
    const k = e.target.closest('[data-set]')?.dataset.set;
    if (k && report?.groups[k].ids.length) practice({ title: GROUPS[k].set, ids: report.groups[k].ids });
  });
}
