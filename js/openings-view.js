// The Openings screen: results by opening, winning chances after move 15, and why.
import * as store from './store.js';
import { emptyHtml, markEmpty, NONE_PICKED } from './empty.js';
import { linkedSites } from './accounts.js';
import { isOwn } from './basics.js';
import { yourPlay } from './your-play.js';
import { miniBoardHtml, positionAfter, tone } from './lounge.js';
import { versus, titleBadge, opponentTitle } from './titles.js';
import { AT_MOVE, openingStats, explain, verdict, highlights, openingsAnswer, recordText, repeatedMistakes, firstMistake, lossReason, movesText, userResult, openingInfo } from './openings.js';
import { ratings, pgnRatings } from './importers.js';
import { isSolved } from './library.js';
import { planFor, slipsFor, studyCredit } from './opening-theory.js';
import { isPlayable } from './analyzer.js';
import { loadMasters } from './master-moves.js';
import { loadBook } from './opening-book.js';
import { mastersHtml, creditHtml, askedPositions, isAsked } from './master-table.js';
import { rowsHtml } from './rows.js';
import { wonText } from './results.js';
import { startLine, lineHref, openingHref, partsAt, partsText, runsOf, runText } from './opening-practice.js';
import { allDone, learnHref, lessonAt, loadLessons, openingOf, planOf, setupOf } from './opening-lessons.js';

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

// arg: 'w' or 'b' for one side, or the key of one opening, which gets a page of its own.
let one = null; // the key of the opening whose page is open
export function renderOpenings(onPractice, arg) {
  if (onPractice) practice = onPractice;
  if (arg !== undefined) one = arg && !['w', 'b'].includes(arg) ? arg : null;
  $('view-openings').toggleAttribute('data-one', !!one);
  $('op-one').hidden = !one;
  $('op-high').hidden = $('op-list').hidden = !!one;
  if (one) return renderOne();
  // Only your own games and their puzzles: another player's imported games don't count.
  const { mine, games, puzzles } = yourPlay();
  const opts = { color: $('o-color').value, level: $('o-level').value };
  const stats = openingStats(games, puzzles, opts);
  if (!stats.length) {
    $('op-high').innerHTML = '';
    tellPage('Openings', 'Which ones win, and which cost you.');
    const older = !games.length && store.all().some(isOwn);
    markEmpty('openings', !games.length && !older);
    if (!games.length && !older) { $('op-list').innerHTML = emptyHtml('openings', { picked: !!mine.length, linked: linkedSites(store.accounts()).length > 0 }); return; }
    $('op-list').innerHTML = `<p class="empty">${games.length
      ? 'No games match these filters.'
      : 'Your puzzles were made before the opening report existed. <a href="#import">Import your games again</a> (keep "Skip games already analyzed" on) and each game is checked once more to fill this page in.'}</p>`;
    return;
  }
  markEmpty('openings', false);
  renderHighlights(stats);
  $('op-list').innerHTML = `<h2>All your openings</h2>${rowsHtml(stats.map((s) => ({ title: s.name, text: `As ${sideName(s.color)}`, end: `${s.wins} of ${s.n} won`, lead: thumb(s), href: openingHref(s.key), cls: 'op-row' })))}`;
}

const tellPage = (title, text) => { $('op-title').textContent = title; $('op-sub').textContent = text; };

function wdl(s) {
  const seg = (k, n) => (n ? `<i class="${k}" style="flex-grow:${n}"></i>` : '');
  return `<span class="wdl" aria-hidden="true">${seg('w', s.wins)}${seg('d', s.draws)}${seg('l', s.losses)}</span>
    <span class="wdl-n">${recordText(s)}</span>`;
}

const thumb = (s) => { const { fen, lastMove } = positionAfter(s.line); return miniBoardHtml(fen, s.color, lastMove); };
const meter = (pct, lbl) => `<span class="meter ${tone(pct)}" title="${lbl}"><i style="width:${pct ?? 0}%"></i></span>`;

// The answer first, then the three openings it is about. A row opens that opening's page.
function renderHighlights(stats) {
  const h = highlights(stats), { title, text } = openingsAnswer(h);
  tellPage(title, text);
  if (stats.length < 4) { $('op-high').innerHTML = ''; return; } // the whole list is as short
  const rows = [['fav', 'You play it most', h.favorite], ['best', 'Your best results', h.best], ['worst', 'Your worst results', h.worst]]
    .filter(([kind, , s]) => s && (kind === 'fav' || s !== h.favorite));
  $('op-high').innerHTML = rowsHtml(rows.map(([kind, what, s]) => ({ title: s.name, text: `${what}. As ${sideName(s.color)}`, end: `${s.wins} of ${s.n} won`, lead: thumb(s), href: openingHref(s.key), cls: `hl ${kind}`, label: `${what}: ${s.name}, ${wonText(s)}. Open it` })));
}

// The chart, and what masters play, which is only fetched here.
function opened(d, s) {
  wireChart(d);
  const box = d.querySelector('.op-masters');
  if (!box || !s || box.dataset.full) return;
  box.dataset.full = '1';
  Promise.all([loadMasters(), loadBook()]).then(([db, book]) => { box.innerHTML = opMastersHtml(db, book, s); })
    .catch((e) => { console.warn(e); delete box.dataset.full; box.innerHTML = '<p class="meta">The master games did not load. Open this page again.</p>'; });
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

// How it goes in your games: the results, why, the mistakes, what masters play and every game.
function reportHtml(s) {
  const why = explain(s).map((t) => `<li>${esc(t)}</li>`).join('');
  const repeats = repeatedMistakes(s.games).filter((ps) => isPlayable(ps[0]));
  const firsts = s.games.map(firstMistake).filter(Boolean).filter((p) => p.moveNo <= 20 && isPlayable(p));
  const shown = new Set();
  const mistakes = [...repeats.map((ps) => ps[0]), ...firsts].filter((p) => !shown.has(p.id) && shown.add(p.id)).slice(0, 5);
  return `<div class="op-body">
      <p class="op-say">${esc(verdict(s))}</p>
      <div class="op-facts">
        <div class="op-wdl"><p>Your results</p>${wdl(s)}</div>
        <div class="op-15"><p>${s.at15 == null ? `No game reached move ${AT_MOVE}` : `Winning chances after move ${AT_MOVE}: <b class="${tone(s.at15)}">${s.at15}%</b>`}</p>${s.at15 == null ? '' : meter(s.at15, `Winning chances after move ${AT_MOVE}`)}</div>
      </div>
      <div>
        <div class="op-why"><h3>What decides it</h3>
        <ul class="why">${why}</ul></div>
        ${s.line.length >= 2 ? `<p class="meta">Your usual line: <span class="line">${esc(movesText(s.line, 0))}</span></p>` : ''}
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
    </div>`;
}

// The page of one opening you play: the next lesson or a way to play it, then how it goes in your games.
function renderOne() {
  const { mine, games, puzzles } = yourPlay();
  const find = (gs) => ['family', 'variation'].map((level) => openingStats(gs, puzzles, { level }).find((x) => x.key === one)).find(Boolean);
  const s = find(games), [color, name] = one.split('|');
  markEmpty('openings', false);
  tellPage(s?.name || name || 'Openings', '');
  $('op-one').innerHTML = '';
  if (!s) {
    $('op-one').innerHTML = find(mine) ? NONE_PICKED : `<p class="empty">You have no games with this opening${color === 'b' ? ' as Black' : color === 'w' ? ' as White' : ''}. <a href="#lines">All openings</a></p>`;
    return;
  }
  document.title = `${s.name} | Winning Side`;
  $('op-sub').textContent = `You ${wonText(s, true)} with it as ${sideName(s.color)}.${s.at15 == null ? '' : s.at15 < 45 ? ' You are often behind by move 15.' : s.at15 >= 55 ? ' You usually come out of the opening better.' : ''}`;
  $('op-one').innerHTML = `<div class="op-ways"><div>${thumb(s)}</div><div id="op-ways"></div></div><h2>How it goes in your games</h2><div class="op">${reportHtml(s)}</div>`;
  opened($('op-one').querySelector('.op'), s);
  ways(s);
}
// The lessons and the lines come in after the page: their files are only fetched here.
async function ways(s) {
  const key = one;
  let book = null, learn = null;
  try { [book] = await Promise.all([loadBook(), loadLessons()]); learn = openingOf(s); } catch (e) { console.warn(e); }
  const box = $('op-ways');
  if (one !== key || !box) return;
  const start = book ? startLine(book, s.name, s.line) : s.line.slice(0, 6), rows = [];
  let go = ['Practice it', lineHref(s.color, start)];
  if (learn) {
    const done = allDone(), plan = planOf(learn, setupOf(learn)), n = plan.filter((x) => done[x.key]).length, next = plan.find((x) => !done[x.key]);
    if (next) go = [`${n ? 'Next' : 'First'} lesson: ${lessonAt(next.key).lesson.name}`, learnHref(next.key)];
    rows.push({ title: 'Lessons', text: n ? `${n} of ${plan.length} done` : `${plan.length} short ones`, href: learnHref(learn.id) });
  }
  const run = runsOf(s.color, start);
  rows.push({ title: 'Play it against master replies', text: run ? runText(run) : 'You play your side, they answer like masters do', href: lineHref(s.color, start) },
    { title: 'Look around', text: 'Try any move, and see what masters play and in which games', href: lineHref(s.color, start, true) });
  box.innerHTML = `<p class="acts"><a class="btn primary" href="${go[1]}">${esc(go[0])}</a></p>${rowsHtml(rows)}`;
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
  for (const id of ['o-color', 'o-level']) $(id).addEventListener('change', () => renderOpenings());
  $('op-one').addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]')?.dataset.go;
    if (go) practice(go);
  });
}
