// Your puzzle rating on the You page: a line chart of it over time at the top, and below the number
// and how settled it is. The chart has one point a day, with a crosshair and the rating under the pointer.
import { chartPoints, ratingLabel, isProvisional, PROVISIONAL_RD } from './rating.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const W = 600, H = 170;

export const dayText = (day) => {
  if (day === 'start') return 'Start';
  const d = new Date(`${day}T12:00:00`);
  return Number.isNaN(+d) ? day : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// The chart, in the open space at the top of You. '' before the first rated puzzle.
export function ratingChartHtml(rating) {
  if (!rating || !rating.n) return '';
  const c = chartPoints(rating.hist, { width: W, height: H, pad: 10 });
  const first = rating.hist.find((h) => h[0] !== 'start') || rating.hist[0];
  const last = c.pts.at(-1);
  const grid = c.ticks.map((t) => `<line class="rt-grid" x1="0" x2="${W}" y1="${t.y}" y2="${t.y}"/><text class="rt-tick" x="-8" y="${t.y + 4}" text-anchor="end">${t.v}</text>`).join('');
  const table = rating.hist.map((h) => `<tr><td>${esc(dayText(h[0]))}</td><td class="num">${h[1]}</td></tr>`).join('');
  return `<figure class="rt-chart">
        <svg viewBox="-44 -4 ${W + 52} ${H + 8}" role="img" aria-label="Puzzle rating from ${first[1]} on ${esc(dayText(first[0]))} to ${last.r} on ${esc(dayText(last.day))}" data-pts='${JSON.stringify(c.pts.map((p) => [p.x, p.y, p.day, p.r]))}'>
          ${grid}
          <path class="rt-line" d="${c.line}"/>
          <circle class="rt-end" cx="${last.x}" cy="${last.y}" r="4"/>
          <g class="rt-hover" hidden><line class="rt-cross" y1="0" y2="${H}"/><circle class="rt-dot" r="5"/></g>
          <rect class="rt-hit" x="0" y="0" width="${W}" height="${H}"/>
        </svg>
        <div class="rt-tip" hidden></div>
        <details class="rt-table"><summary>Show as a table</summary><table><thead><tr><th>Day</th><th class="num">Rating</th></tr></thead><tbody>${table}</tbody></table></details>
      </figure>`;
}

// The section's HTML. rating: the saved rating (js/rating.js), or null before the first puzzle.
export function ratingSectionHtml(rating) {
  if (!rating || !rating.n) {
    return `<section class="pf-rating"><h3 class="pf-h">Puzzle rating</h3>
      <p class="meta">Your puzzle rating starts at 1500 and moves with every new puzzle you try on <a href="#train">Puzzles</a>: solve it cleanly and it goes up, by more for a harder puzzle. The quickest way to find your level is <b>My level</b>, in the list of puzzles on Puzzles.</p></section>`;
  }
  const peak = Math.max(...rating.hist.map((h) => h[1]));
  const share = Math.round((100 * rating.wins) / rating.n);
  return `<section class="pf-rating">
    <h3 class="pf-h">Puzzle rating</h3>
    <div class="rt-hero">
      <b>${ratingLabel(rating)}</b>
      <p class="meta">${isProvisional(rating) ? `Still settling: it moves a lot over the first puzzles (the "?" goes once it is within ${PROVISIONAL_RD} points).` : 'Settled: each puzzle moves it a little.'}</p>
      <dl class="rt-facts"><div><dt>Puzzles rated</dt><dd>${rating.n}</dd></div><div><dt>Solved first try</dt><dd>${share}%</dd></div><div><dt>Highest</dt><dd>${peak}</dd></div></dl>
    </div>
  </section>`;
}

// The hover layer: the crosshair snaps to the nearest day and a tip shows its rating.
export function wireRatingChart(root) {
  const svg = root?.querySelector('.rt-chart svg');
  if (!svg || svg.dataset.wired) return;
  svg.dataset.wired = '1';
  const pts = JSON.parse(svg.dataset.pts || '[]');
  const hover = svg.querySelector('.rt-hover'), cross = svg.querySelector('.rt-cross'), dot = svg.querySelector('.rt-dot');
  const tip = root.querySelector('.rt-tip');
  const show = (e) => {
    const m = svg.getScreenCTM();
    if (!m || !pts.length) return;
    const x = (e.clientX - m.e) / m.a;
    let best = pts[0];
    for (const p of pts) if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p;
    cross.setAttribute('x1', best[0]); cross.setAttribute('x2', best[0]);
    dot.setAttribute('cx', best[0]); dot.setAttribute('cy', best[1]);
    hover.removeAttribute('hidden');
    tip.hidden = false;
    tip.innerHTML = `<b>${best[3]}</b> ${esc(dayText(best[2]))}`;
    const fig = tip.parentElement.getBoundingClientRect();
    tip.style.left = `${m.a * best[0] + m.e - fig.left}px`;
    // Near an edge the tip leans inward, so it never runs off the chart.
    const side = best[0] > W * 0.8 ? 'end' : best[0] < W * 0.2 ? 'start' : '';
    tip.className = `rt-tip${side ? ` ${side}` : ''}`;
    tip.style.top = `${m.d * best[1] + m.f - fig.top}px`;
  };
  const hide = () => { hover.setAttribute('hidden', ''); tip.hidden = true; };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', hide);
}
