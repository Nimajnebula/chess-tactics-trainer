// The Openings screen: results by opening, winning chances after move 15, and why.
import * as store from './store.js';
import { emptyHtml, markEmpty } from './empty.js';
import { linkedSites } from './accounts.js';
import { isOwn } from './basics.js';
import { yourPlay } from './your-play.js';
import { miniBoardHtml, positionAfter, tone } from './lounge.js';
import { versus, titleBadge, opponentTitle } from './titles.js';
import { AT_MOVE, openingStats, explain, highlights, repeatedMistakes, firstMistake, lossReason, movesText, userResult, openingInfo } from './openings.js';
import { ratings, pgnRatings } from './importers.js';
import { isSolved } from './library.js';
import { planFor, slipsFor, studyCredit } from './opening-theory.js';
import { isPlayable } from './analyzer.js';
import { loadMasters } from './master-moves.js';
import { loadBook } from './opening-book.js';
import { mastersHtml, creditHtml, askedPositions, isAsked } from './master-table.js';
import { startLine, lineHref, partsAt, partsText } from './opening-practice.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const sideName = (c) => (c === 'w' ? 'White' : 'Black');
const RESULT = { win: 'Won', loss: 'Lost', draw: 'Drew' };

// What is saved for each analyzed game.
// Ratings saved with a game: from the site's data, or else from the PGN's Elo tags.
export function gameRatings(g) {
  const r = ratings(g.myRating, g.oppRating);
  return Object.keys(r).length === 2 ? r : { ...pgnRatings(g.pgn, g.userColor), ...r };
}

export function gameRecord(g, summary) {
  return {
    site: g.site, url: g.url, date: g.date, timeClass: g.timeClass, ...(g.timeControl ? { timeControl: g.timeControl } : {}), userColor: g.userColor, ...(g.user ? { user: g.user } : {}), opponent: g.opponent, ...(g.opponentTitle ? { opponentTitle: g.opponentTitle } : {}),
    ...(g.userTitle ? { userTitle: g.userTitle } : {}), ...gameRatings(g), result: userResult(g), how: g.how || '', opening: openingInfo(g), ...summary,
  };
}

let practice = () => {};
let open = new Set();
let showAll = false; // the full list stays folded until asked for

export function renderOpenings(onPractice) {
  if (onPractice) practice = onPractice;
  // Only your own games and their puzzles: another player's imported games don't count.
  const { games, puzzles } = yourPlay();
  const opts = { color: $('o-color').value, level: $('o-level').value, timeClass: $('o-tc').value };
  const stats = openingStats(games, puzzles, opts);
  if (!stats.length) {
    $('op-high').innerHTML = '';
    const older = !games.length && store.all().some(isOwn);
    markEmpty('openings', !games.length && !older);
    if (!games.length && !older) { $('op-list').innerHTML = emptyHtml('openings', { linked: linkedSites(store.accounts()).length > 0 }); return; }
    $('op-list').innerHTML = `<p class="empty">${games.length
      ? 'No games match these filters.'
      : 'Your puzzles were made before the opening report existed. <a href="#import">Import your games again</a> (keep "Skip games already analyzed" on) and each game is checked once more to fill this page in.'}</p>`;
    return;
  }
  markEmpty('openings', false);
  renderHighlights(stats);
  if (!showAll) {
    $('op-list').innerHTML = `<div class="op-more"><button type="button" id="op-all">Show all ${stats.length} opening${stats.length === 1 ? '' : 's'}</button>
      <span class="meta">Every opening you've played, with your results, a chart of your winning chances, and the games.</span></div>`;
    return;
  }
  shown = stats;
  $('op-list').innerHTML = `<div class="op-list-head"><h2>All your openings <span class="meta">${stats.length}</span></h2><button type="button" class="ghost" id="op-fewer">Show fewer</button></div>${stats.map(renderOpening).join('')}`;
  for (const d of $('op-list').querySelectorAll('details')) {
    if (open.has(d.dataset.key)) d.open = true;
    d.addEventListener('toggle', () => { d.open ? open.add(d.dataset.key) : open.delete(d.dataset.key); if (d.open) opened(d); });
    if (d.open) opened(d);
  }
}

const label = (s) => `${esc(s.name)} <span class="as">as ${sideName(s.color)}</span>`;
const at15Text = (s) => (s.at15 == null ? '<span class="meta">not reached</span>' : `${s.at15}%`);

function wdl(s) {
  const seg = (k, n) => (n ? `<i class="${k}" style="flex-grow:${n}"></i>` : '');
  return `<span class="wdl" role="img" aria-label="${s.wins} won, ${s.draws} drawn, ${s.losses} lost">${seg('w', s.wins)}${seg('d', s.draws)}${seg('l', s.losses)}</span>
    <span class="wdl-n">${s.wins}W ${s.draws}D ${s.losses}L</span>`;
}

const thumb = (s) => { const { fen, lastMove } = positionAfter(s.line); return miniBoardHtml(fen, s.color, lastMove); };
const meter = (pct, lbl) => `<span class="meter ${tone(pct)}" title="${lbl}"><i style="width:${pct ?? 0}%"></i></span>`;

function renderHighlights(stats) {
  const h = highlights(stats);
  const tile = (kind, title, s, note, sub = '') => (s ? `<div class="hl ${kind}" data-open="${esc(s.key)}" role="button" tabindex="0" aria-label="${esc(`${title}: ${s.name}. Show details`)}">
      <div class="hl-top">${thumb(s)}<div class="hl-name"><span class="hl-kind">${title}</span><b>${esc(s.name)}</b><span class="meta">as ${sideName(s.color)} · ${s.n} game${s.n === 1 ? '' : 's'}${sub ? ` · ${sub}` : ''}</span></div></div>
      <div class="hl-nums">
        <div><span class="big">${s.score}%</span><span class="meta">score</span></div>
        <div><span class="big ${tone(s.at15)}">${s.at15 == null ? '–' : `${s.at15}%`}</span><span class="meta">${s.at15 == null ? `no game reached move ${AT_MOVE}` : `winning chances after move ${AT_MOVE}`}</span></div>
      </div>
      ${wdl(s)}
      ${note ? `<span class="meta">${note}</span>` : ''}
    </div>` : '');
  const limit = `Among openings with ${h.minGames}+ games`;
  const same = (x) => x && x === h.favorite;
  const favNote = same(h.best) ? 'Also your best results' : same(h.worst) ? 'Also your worst results' : '';
  $('op-high').innerHTML = `<div class="hls">
    ${tile('fav', 'Your favorite', h.favorite, favNote, 'most played')}
    ${same(h.best) ? '' : tile('best', 'You do best with', h.best, limit)}
    ${same(h.worst) ? '' : tile('worst', 'You do worst with', h.worst, limit)}
  </div>
  <p class="meta">Click a card for the details. Score counts a win as 1 and a draw as ½. Winning chances come from Stockfish's evaluation after both sides have played ${AT_MOVE} moves, on the same scale Lichess uses: 50% is level.</p>`;
}

let shown = []; // the openings in the list, to fill in what masters play once one is open
function opened(d) {
  wireChart(d);
  const box = d.querySelector('.op-masters');
  const s = shown.find((x) => x.key === d.dataset.key);
  if (!box || !s || box.dataset.full) return;
  box.dataset.full = '1';
  Promise.all([loadMasters(), loadBook()]).then(([db, book]) => { box.innerHTML = opMastersHtml(db, book, s); })
    .catch((e) => { console.warn(e); delete box.dataset.full; box.innerHTML = '<p class="meta">The master games did not load. Close this opening and open it again.</p>'; });
}

// Your usual line next to what masters play: where you part from them, else where the opening begins.
export function opMastersHtml(db, book, s, asked = askedPositions()) {
  const start = startLine(book, s.name, s.line);
  const off = partsAt(db, s.line, s.color);
  const parts = off && !isAsked(off.fen, asked) ? off : null;
  const line = parts ? s.line.slice(0, parts.ply) : start;
  return `<h3>What masters play here</h3>
        <p>${parts ? esc(partsText(parts)) : off ? '' : 'Your usual moves are ones masters play too.'} <span class="meta">${line.length ? `After <span class="line">${esc(movesText(line, 0))}</span>:` : 'On the first move:'}</span></p>
        ${mastersHtml(db, positionAfter(line).fen, { play: false, asked })}
        <div class="acts"><a class="btn" href="${lineHref(s.color, start)}">Practice this opening</a><a class="txt u" href="${lineHref(s.color, line, true)}">Look around</a></div>
        ${creditHtml(db)}`;
}

function renderOpening(s) {
  const why = explain(s).map((t) => `<li>${esc(t)}</li>`).join('');
  const repeats = repeatedMistakes(s.games).filter((ps) => isPlayable(ps[0]));
  const firsts = s.games.map(firstMistake).filter(Boolean).filter((p) => p.moveNo <= 20 && isPlayable(p));
  const shown = new Set();
  const mistakes = [...repeats.map((ps) => ps[0]), ...firsts].filter((p) => !shown.has(p.id) && shown.add(p.id)).slice(0, 5);
  const startPly = 0;
  return `<details class="op" data-key="${esc(s.key)}">
    <summary>
      <span class="op-name">${thumb(s)}<span><b>${esc(s.name)}</b> <span class="as">as ${sideName(s.color)}</span><span class="op-line meta">${s.line.length >= 2 ? esc(movesText(s.line.slice(0, 6), 0)) : ''}</span></span></span>
      <span class="op-n"><b>${s.n}</b> game${s.n === 1 ? '' : 's'}</span>
      <span class="op-wdl">${wdl(s)}</span>
      <span class="op-score"><span class="meta">Score</span> <b>${s.score}%</b></span>
      <span class="op-15"><span class="meta">After move ${AT_MOVE}</span> <b class="${tone(s.at15)}">${at15Text(s)}</b>${s.at15 == null ? '' : meter(s.at15, `Winning chances after move ${AT_MOVE}`)}</span>
    </summary>
    <div class="op-body">
      <div>
        <div class="op-why"><h3>Why</h3>
        <ul class="why">${why}</ul></div>
        ${s.line.length >= 2 ? `<p class="meta">Your usual line: <span class="line">${esc(movesText(s.line, startPly))}</span></p>` : ''}
        ${repeats.length ? `<p class="repeat">${repeats.slice(0, 2).map((ps) => `You played <b>${esc(moveLabel(ps[0], ps[0].playedSan))}</b> in ${ps.length} games here and it was a mistake each time. Practice it below to find the better move.`).join(' ')}</p>` : ''}
        ${mistakes.length ? `<h3>Mistakes to practice</h3><ul class="mist">${mistakes.map((p) => `<li>
          <span><b>${esc(moveLabel(p, p.playedSan))}</b> ${versus(p, esc)} <span class="meta">${p.bestWin}% → ${p.playedWin}%</span></span>
          <button type="button" data-go="${esc(p.id)}">Practice</button></li>`).join('')}</ul>` : ''}
      </div>
      <div>
        <h3>Your winning chances, move by move</h3>
        ${chart(s)}
      </div>
      ${s.line.length >= 2 ? '<div class="op-masters"><p class="meta">Getting the master games…</p></div>' : ''}
      ${theoryHtml(s)}
      <div class="op-games">
        <h3>Games</h3>
        <table class="stack"><thead><tr><th>Date</th><th>Opponent</th><th>Result</th><th>After move ${AT_MOVE}</th><th>What decided it</th></tr></thead><tbody>
        ${s.games.map((g) => `<tr>
          <td data-l="Date">${fmtDate(g.date)}</td>
          <td data-l="Opponent">${titleBadge(opponentTitle(g))}${g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noopener">${esc(g.opponent || 'opponent')}</a>` : esc(g.opponent || 'opponent')}</td>
          <td data-l="Result"><span class="res ${g.result}">${RESULT[g.result]}</span></td>
          <td data-l="After move ${AT_MOVE}">${g.at15 == null ? '<span class="meta">ended before</span>' : `${g.at15}%`}</td>
          <td data-l="What decided it">${esc(decided(g))}</td>
        </tr>`).join('')}</tbody></table>
      </div>
    </div>
  </details>`;
}

// What strong players teach about this opening: your plan, the well-known mistakes, and whose studies it is from.
function theoryHtml(s) {
  const plan = planFor(s.name, s.games.map((g) => g.opening?.name));
  const slips = slipsFor(s.name, s.color, s.line, { asked: store.all().filter((p) => !isSolved(p)).map((p) => p.fen) });
  const todo = plan?.[s.color];
  if (!todo && !slips.length) return '';
  const from = [...new Set([...(todo ? plan.studies : []), ...slips.map((x) => x.study)])].map(studyCredit);
  return `<div class="op-theory">
        ${todo ? `<h3>What to play for as ${sideName(s.color)}${plan.key !== s.name ? ` <span class="meta">${esc(plan.key)}</span>` : ''}</h3><p>${esc(todo)}</p>` : ''}
        ${slips.length ? `<h3>Well-known mistakes</h3><ul class="slips">${slips.map((x) => {
          const n = x.moves.length - 1;
          return `<li><span class="slip-who">${x.color === s.color ? 'Avoid' : 'Punish'}</span> <b>${Math.floor(n / 2) + 1}${n % 2 ? '...' : '.'} ${esc(x.san)}</b> <span class="line">after ${esc(movesText(x.moves.slice(0, -1), 0))}</span><br>${esc(x.why)} ${x.color === s.color ? `${esc(x.better)} is better.` : `${sideName(x.color)} should play ${esc(x.better)}.`}</li>`;
        }).join('')}</ul>` : ''}
        <p class="meta">Drawn from Lichess studies, in our own words: ${from.map((c) => `<a href="${c.url}" target="_blank" rel="noopener">${esc(c.about)}</a> by ${titleBadge(c.title)}${esc(c.by)}`).join(', ')}.</p>
      </div>`;
}

const moveLabel = (p, san) => `${p.moveNo}${p.userColor === 'w' ? '.' : '...'} ${san}`;

function decided(g) {
  const m = firstMistake(g);
  if (g.result === 'loss') {
    const r = lossReason(g);
    if (r.kind === 'opening') return `Worse out of the opening${r.move ? `, then ${moveLabel(r.move, r.move.playedSan)}` : ''}`;
    if (r.kind === 'early' || r.kind === 'later') return `${r.move.category === 'missed_win' ? 'Missed a win with' : 'Mistake:'} ${moveLabel(r.move, r.move.playedSan)}`;
    if (r.kind === 'clock') return 'Lost on time';
    return 'Slow slide, no single blunder';
  }
  if (g.result === 'win') {
    if (g.at15 != null && g.at15 >= 60) return 'Ahead after the opening and converted';
    return m ? `Came back after ${moveLabel(m, m.playedSan)}` : 'Won it later in the game';
  }
  return m ? `Draw; first slip ${moveLabel(m, m.playedSan)}` : 'Draw';
}

/* ---------- Chart: average winning chances by move ---------- */
const W = 560, H = 200, PAD = { l: 40, r: 12, t: 12, b: 28 };

function chart(s) {
  const pts = s.curve;
  if (pts.length < 2) return '<p class="meta">Not enough moves analyzed to draw this yet.</p>';
  const x0 = pts[0].move, x1 = Math.max(pts.at(-1).move, x0 + 1);
  const X = (m) => PAD.l + ((m - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const Y = (w) => PAD.t + (1 - w / 100) * (H - PAD.t - PAD.b);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.move).toFixed(1)},${Y(p.win).toFixed(1)}`).join('');
  const ticks = [0, 25, 50, 75, 100];
  const step = Math.max(5, Math.ceil((x1 - x0) / 6 / 5) * 5);
  const xt = [];
  for (let m = Math.ceil(x0 / step) * step; m <= x1; m += step) xt.push(m);
  const mark = AT_MOVE >= x0 && AT_MOVE <= x1;
  const data = esc(JSON.stringify(pts.map((p) => [p.move, p.win, p.n, +X(p.move).toFixed(1), +Y(p.win).toFixed(1)])));
  return `<div class="chart" data-pts="${data}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Average winning chances by move number, from move ${x0} to ${pts.at(-1).move}">
      ${ticks.map((t) => `<line class="grid${t === 50 ? ' mid' : ''}" x1="${PAD.l}" x2="${W - PAD.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="ax" x="${PAD.l - 6}" y="${Y(t) + 4}" text-anchor="end">${t}%</text>`).join('')}
      ${xt.map((m) => `<text class="ax" x="${X(m)}" y="${H - 8}" text-anchor="middle">${m}</text>`).join('')}
      ${mark ? `<line class="at" x1="${X(AT_MOVE)}" x2="${X(AT_MOVE)}" y1="${PAD.t}" y2="${H - PAD.b}"/><text class="ax" x="${X(AT_MOVE) + 4}" y="${PAD.t + 10}">move ${AT_MOVE}</text>` : ''}
      <path class="area" d="${path}L${X(pts.at(-1).move).toFixed(1)},${Y(0)}L${X(pts[0].move).toFixed(1)},${Y(0)}Z"/>
      <path class="ln" d="${path}"/>
      <line class="cross" y1="${PAD.t}" y2="${H - PAD.b}" hidden/>
      <circle class="dot" r="5" hidden/>
      <rect class="hit" x="${PAD.l}" y="0" width="${W - PAD.l - PAD.r}" height="${H}"/>
    </svg>
    <div class="tip" hidden></div>
    <p class="meta">Average over your games in this opening at each of your moves (from move ${x0}); 50% is a level game. Move number along the bottom.</p>
  </div>`;
}

function wireChart(d) {
  const c = d.querySelector('.chart');
  if (!c || c.dataset.wired) return;
  c.dataset.wired = '1';
  const pts = JSON.parse(c.dataset.pts);
  const svg = c.querySelector('svg');
  const cross = svg.querySelector('.cross'), dot = svg.querySelector('.dot'), tip = c.querySelector('.tip');
  const hide = () => { cross.setAttribute('hidden', ''); dot.setAttribute('hidden', ''); tip.hidden = true; };
  svg.querySelector('.hit').addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const p = pts.reduce((a, b) => (Math.abs(b[3] - x) < Math.abs(a[3] - x) ? b : a));
    cross.setAttribute('x1', p[3]); cross.setAttribute('x2', p[3]); cross.removeAttribute('hidden');
    dot.setAttribute('cx', p[3]); dot.setAttribute('cy', p[4]); dot.removeAttribute('hidden');
    tip.innerHTML = `<b>Move ${p[0]}</b><br>${p[1]}% winning chances<br><span class="meta">${p[2]} game${p[2] === 1 ? '' : 's'}</span>`;
    tip.hidden = false;
    const left = (p[3] / W) * r.width;
    tip.style.left = `${Math.min(left + 12, r.width - tip.offsetWidth - 4)}px`;
    tip.style.top = `${(p[4] / H) * r.height - tip.offsetHeight - 10 < 0 ? (p[4] / H) * r.height + 12 : (p[4] / H) * r.height - tip.offsetHeight - 10}px`;
  });
  svg.querySelector('.hit').addEventListener('pointerleave', hide);
}

export function wireOpenings() {
  for (const id of ['o-color', 'o-level', 'o-tc']) $(id).addEventListener('change', () => renderOpenings());
  $('op-list').addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]')?.dataset.go;
    if (go) practice(go);
    if (e.target.closest('#op-all')) { showAll = true; renderOpenings(); }
    if (e.target.closest('#op-fewer')) { showAll = false; renderOpenings(); $('view-openings').scrollIntoView({ block: 'start' }); }
  });
  // A highlight card opens that opening's details in the full list.
  const openTile = (e) => {
    const key = e.target.closest('[data-open]')?.dataset.open;
    if (!key || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    showAll = true; open.add(key); renderOpenings();
    [...$('op-list').querySelectorAll('details.op')].find((d) => d.dataset.key === key)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  $('op-high').addEventListener('click', openTile);
  $('op-high').addEventListener('keydown', openTile);
}
