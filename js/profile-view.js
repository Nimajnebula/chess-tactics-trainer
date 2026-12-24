// The Your play page: the share of the points you take as the page itself, your ratings, the eight
// skill areas and your openings as bars split between you and your opponents. Strengths and weaknesses
// (js/weaknesses-view.js) and Clock management (js/clock-view.js) follow, then your puzzle rating.
import * as store from './store.js';
import { isBasic } from './basics.js';
import { bySite, siteKey } from './sites.js';
import { displayName } from './accounts.js';
import { yourPlay } from './your-play.js';
import { coreWeaknesses } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { skillProfile, scaleText, area, AREAS } from './skills.js';
import { loadMotifs } from './weaknesses-view.js';
import { BEST_KEY } from './survival-view.js';
import { ratingLabel } from './rating.js';
import { ratingSectionHtml, ratingChartHtml, wireRatingChart } from './rating-view.js';
import { bandOf, overallOf, headline, latestRatings, pointsShare } from './profile.js';
import { linkedSites } from './accounts.js';
import { openingStats } from './openings.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SITE = { chesscom: 'Chess.com', lichess: 'Lichess' };

function survivalBest() {
  try { return JSON.parse(localStorage.getItem(BEST_KEY))?.score || 0; } catch { return 0; }
}

// An area's full name without its explanation in brackets.
const plain = (name) => name.replace(/\s*\(.*\)$/, '');

// Everything the page shows, worked out from your saved games and puzzles.
export function profileData() {
  // Only your own games and their puzzles: another player's imported games don't count.
  const { site, mine, games, puzzles: all } = yourPlay();
  loadMotifs();
  const r = coreWeaknesses(games, all, {});
  const st = coreStrengths(games, all, {}, undefined, r);
  const prof = skillProfile(games, all);
  return { site, games, mine, prof, head: headline(games, [...all.filter((p) => !isBasic(p)), ...store.all().filter(isBasic)], st, survivalBest()), ratings: latestRatings(games) };
}

// One bar: your part of it from the left, the rest is what the others take.
const bar = (name, v, { key = '', note = '', empty = 'Too few games', go = '' } = {}) => `<div class="split-bar ${bandOf(v)}"${key ? ` data-area="${key}"` : ''}><span>${esc(name)}</span><div role="img" aria-label="${esc(name)}: ${v ?? empty}"${note ? ` title="${esc(note)}"` : ''}>${v == null ? `<em>${empty}</em>` : `<i style="width:${v}%"></i><b style="${v < 14 ? `left:${v}%` : `right:${100 - v}%`}" class="${v < 14 ? 'out' : ''}">${v}</b>`}</div>${go}</div>`;

// Says whether there are games to look at.
export function renderProfile() {
  const body = $('pf-body'), end = $('pf-end');
  const { site, games, mine, prof, head, ratings } = profileData();
  const mineRating = store.puzzleRating();
  // Your name: your linked Chess.com account, else Lichess (never just the last import).
  const user = displayName(store.accounts(), store.games(), store.analysedAt);
  const rates = [...ratings.map((x) => [x.rating, [x.timeClass, SITE[siteKey(x)] || x.site].filter(Boolean).join(', ')]), ...(mineRating ? [[ratingLabel(mineRating), 'puzzles']] : [])];
  $('pf-ratings').innerHTML = rates.map(([n, label]) => `<p><b>${esc(n)}</b>${esc(label)}</p>`).join('');
  $('pf-chart').innerHTML = ratingChartHtml(mineRating);
  wireRatingChart($('pf-chart'));
  const share = pointsShare(games);
  document.documentElement.style.setProperty('--share', share ?? 50);
  if (!games.length) {
    $('pf-name').textContent = 'See how you really play';
    $('pf-sub').textContent = 'Eight areas of your play, each measured against players of your rating.';
    body.innerHTML = `<section class="empty-page areas"><div><h2>Five games are enough to start</h2><p>Each area gets a number from 0 to 100, where 50 is level with your opponents. The lowest one is where practice pays most.</p>
        <div class="acts"><a class="btn primary" href="${linkedSites(store.accounts()).length ? '#import' : '#account/link'}">Add my games</a></div></div>
      <dl>${AREAS.map((a) => `<div><dt>${esc(plain(a.name))}</dt><dd>${esc(a.check)}</dd></div>`).join('')}</dl></section>`;
    end.innerHTML = mineRating ? ratingSectionHtml(mineRating) : '';
    return false;
  }
  $('pf-name').textContent = share == null ? 'Your play' : `You take ${share}% of the points`;
  const where = site === 'all' ? [...new Set(games.map((g) => SITE[siteKey(g)] || g.site))].filter(Boolean) : [SITE[site]];
  $('pf-sub').textContent = `${games.length === 1 ? 'From one game' : `Your last ${games.length} games`}, ${where.join(' and ')}${where.length > 1 ? ' together' : ''}.`;
  // With no account linked, whose games are yours is a guess: say so when there was a choice.
  const guesses = Object.entries(SITE).filter(([key]) => ['all', key].includes(site) && !store.accounts()[key]?.user).map(([key, name]) => {
    const here = bySite(store.games().filter((g) => !String(g.id).startsWith('master:')), key), own = bySite(mine, key);
    const who = own.find((g) => g.user)?.user;
    return who && (own.length < here.length || own.some((g) => !g.user)) ? `${who}'s ${name} games` : '';
  }).filter(Boolean);
  const low = prof.weakest;
  const lowArea = low ? area(low.key) : null;
  const drill = lowArea?.drill;
  const bars = [...prof.areas].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1)).map((a) => bar(plain(a.name), a.rating, { key: a.key, note: `${a.line}${a.early ? ' Few games so far, so this is an early estimate.' : ''}`, go: drill && a.key === low.key ? `<a class="btn primary" href="${esc(drill.href)}">${low.key === 'time' ? 'See your clock' : 'Practice this'}</a>` : '' })).join('');
  const ops = openingStats(games, []).filter((o) => o.name).slice(0, 8);
  body.innerHTML = `
    ${guesses.length ? `<p class="meta pf-guess">Counting ${esc(guesses.join(' and '))} as yours because they were imported first. Not you? <a href="#account/link">Link your account</a>.</p>` : ''}
    <p class="pf-jump"><a href="#weaknesses">Strengths and weaknesses</a><a href="#clock">Clock management</a></p>
    <div class="pf-two">
      <section id="pf-areas"><h2>Against players of your rating</h2>
        <p>${low ? `50 is level. ${esc(plain(low.name))} is where you lose the most.` : 'Each area gets a number once a few more games are in.'}</p>
        <div class="bars">${bars}</div>
        ${prof.rated ? `<details class="how-calc pf-behind"><summary>The numbers behind these</summary><p class="meta">${esc(scaleText(prof))}</p><dl>${prof.areas.map((a) => `<div data-area="${a.key}"><dt>${esc(plain(a.name))}</dt><dd>${esc(a.line)}${a.early ? ' Few games so far, so this is an early estimate.' : ''}</dd></div>`).join('')}</dl></details>` : ''}
        ${prof.older ? `<p class="meta pf-older">${prof.older === 1 ? '1 game was' : `${prof.older} games were`} analyzed before these numbers got more precise, so ${prof.older === 1 ? 'it counts' : 'they count'} only in part. <a href="#import">Import ${prof.older === 1 ? 'it' : 'them'} again</a> for sharper ones.</p>` : ''}</section>
      <section id="pf-ops"><h2>Your score by opening</h2>
        <p>Wins count one, draws a half.</p>
        <div class="bars">${ops.map((o) => bar(`${o.name}${ops.some((x) => x !== o && x.name === o.name) ? (o.color === 'w' ? ', White' : ', Black') : ''}`, o.score, { note: `${o.n} game${o.n === 1 ? '' : 's'} as ${o.color === 'w' ? 'White' : 'Black'}` })).join('') || '<p class="meta">Your openings show up here with your games.</p>'}</div>
        <div class="acts"><a class="txt" href="#openings">All your openings</a></div></section>
    </div>`;
  end.innerHTML = `
    <dl class="pf-facts" aria-label="More numbers">
      ${[[`${head.record.win}-${head.record.loss}-${head.record.draw}`, 'won, lost, drawn'], overallOf(prof) != null && [overallOf(prof), 'the eight areas on average'], head.chances != null && [`${head.chances}%`, 'of your chances taken'], [head.solved, 'puzzles solved'], head.survival && [head.survival, 'best Survival run']].filter(Boolean).map(([n, l]) => `<div><dd>${esc(n)}</dd><dt>${l}</dt></div>`).join('')}
    </dl>
    ${ratingSectionHtml(mineRating)}`;
  wireRatingChart(end);
  return true;
}
