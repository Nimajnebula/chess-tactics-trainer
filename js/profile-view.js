// The Profile page: your player card. A portrait plate with your style, your name and ratings,
// a headline row of numbers, the eight skill areas as wedges around your overall rating, where
// to start, each area as a bar, and the players to learn from.
import * as store from './store.js';
import { isBasic } from './basics.js';
import { bySite } from './sites.js';
import { displayName } from './accounts.js';
import { yourPlay } from './your-play.js';
import { coreWeaknesses } from './weaknesses.js';
import { coreStrengths } from './strengths.js';
import { skillProfile, scaleText, area } from './skills.js';
import { loadMotifs } from './weaknesses-view.js';
import { BEST_KEY } from './survival-view.js';
import { ratingSectionHtml, wireRatingChart } from './rating-view.js';
import { overallOf, wedges, BANDS, bandOf, styleOf, headline, latestRatings, learnFrom, styleMatches } from './profile.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SITE = { chesscom: 'Chess.com', lichess: 'Lichess' };
const LEVEL = { strong: 'Strong', solid: 'Solid', weak: 'Needs work' };

function survivalBest() {
  try { return JSON.parse(localStorage.getItem(BEST_KEY))?.score || 0; } catch { return 0; }
}

// The wedge chart as SVG. small: the version on Home, without labels.
export function chartSvg(prof, { small = false } = {}) {
  const inner = small ? 30 : 48, outer = small ? 92 : 150;
  const ws = wedges(prof.areas, { inner, outer });
  const ov = overallOf(prof);
  const rings = [25, 50, 75, 100].map((g) => `<circle class="pf-ring${g === 100 ? ' out' : ''}" r="${inner + ((outer - inner) * g) / 100}"/>`).join('');
  const hatch = `pf-hatch${small ? '-s' : ''}`;
  const paths = ws.map((w) => `<path class="pf-w ${w.band}${w.empty ? ' empty' : ''}"${w.band === 'weak' ? ` fill="url(#${hatch})"` : ''} d="${w.d}"><title>${esc(w.name)}: ${w.rating ?? 'not enough games yet'}</title></path>`).join('');
  const labels = small ? '' : ws.map((w) => {
    const num = `<tspan class="v">${w.rating ?? '–'}</tspan>`, name = `<tspan class="n">${esc(short(w.name))}</tspan>`;
    return `<text x="${w.label.x}" y="${w.label.y + 5}" text-anchor="${w.label.anchor}">${w.label.anchor === 'end' ? `${name} ${num}` : `${num} ${name}`}</text>`;
  }).join('');
  const box = small ? '-100 -100 200 200' : '-250 -185 500 370';
  return `<svg class="pf-chart" viewBox="${box}" role="img" aria-label="${esc(prof.areas.map((a) => `${a.name} ${a.rating ?? 'not rated'}`).join(', '))}${ov != null ? `; overall ${ov}` : ''}">
    <defs><pattern id="${hatch}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" class="pf-hatch-bg"/><line x1="0" y1="0" x2="0" y2="6" class="pf-hatch-ln"/></pattern></defs>
    ${rings}${paths}${labels}
    <circle class="pf-core" r="${inner - 3}"/><circle class="pf-core-in" r="${inner - 7}"/>
    <text class="pf-ov" text-anchor="middle" y="${small ? 8 : 10}">${ov ?? '–'}</text>${small ? '' : '<text class="pf-ovl" text-anchor="middle" y="28">OVERALL</text>'}
  </svg>`;
}
const short = (name) => name.replace(/\s*\(.*\)$/, '').replace('Tactical vision', 'Tactics').replace('Clock management', 'Clock').replace('Positional play', 'Positional');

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

export function renderProfile() {
  const body = $('pf-body');
  if (!body) return;
  const { site, games, mine, prof, head, ratings } = profileData();
  // Your name: your linked Chess.com account, else Lichess (never just the last import).
  const user = displayName(store.accounts(), store.games(), store.analysedAt);
  $('pf-name').textContent = user || 'Your chess profile';
  if (!games.length) {
    body.innerHTML = `<p class="empty">Your profile is built from your own games. <a href="#import">Import your games</a> and this page rates eight areas of your play, from tactics to the clock.</p>${store.puzzleRating() ? ratingSectionHtml(store.puzzleRating()) : ''}`;
    wireRatingChart(body);
    return;
  }
  const style = styleOf(prof);
  const rec = head.record;
  const stat = (big, label) => `<div><b>${esc(big)}</b>${esc(label)}</div>`;
  const rateLine = ratings.map((x) => `<b>${x.rating}</b> ${SITE[x.site] || esc(x.site)}${x.timeClass ? ` ${esc(x.timeClass)}` : ''}`).join(' · ');
  // With no account linked, whose games are yours is a guess: say so when there was a choice.
  const guesses = Object.entries(SITE).filter(([key]) => ['all', key].includes(site) && !store.accounts()[key]?.user).map(([key, name]) => {
    const here = bySite(store.games().filter((g) => !String(g.id).startsWith('master:')), key), own = bySite(mine, key);
    const who = own.find((g) => g.user)?.user;
    return who && (own.length < here.length || own.some((g) => !g.user)) ? `${who}'s ${name} games` : '';
  }).filter(Boolean);
  const low = prof.weakest;
  const lowArea = low ? area(low.key) : null;
  const bars = [...prof.areas].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1)).map((a) => `<div class="pf-bar ${bandOf(a.rating)}" data-area="${a.key}" style="--score:${a.rating ?? 0}%">
      <span class="pf-bn">${esc(short(a.name))}</span><span class="pf-bt" aria-hidden="true"><i style="width:${a.rating ?? 0}%"></i></span>
      <b>${a.rating ?? '–'}</b><em>${a.early ? 'Early estimate' : a.level ? LEVEL[a.level] : 'Too few games'}</em><small>${esc(a.line)}${a.early ? ' Few games so far, so this is an early estimate.' : ''}</small></div>`).join('');
  const learn = learnFrom(prof);
  const matches = styleMatches(games, prof);
  body.innerHTML = `
    <div class="pf-plate">
      <div class="pf-who">
        <div class="pf-portrait"><img src="img/pieces/wN.svg" alt="">${style ? `<span>${esc(style)}</span>` : ''}</div>
        <div class="pf-id">
          <p class="meta">${rateLine || 'Ratings show once your games carry them.'}</p>
          <p class="meta">Rated from ${games.length} game${games.length === 1 ? '' : 's'}${prof.rated < prof.areas.length ? ` · ${prof.rated} of ${prof.areas.length} areas have enough games so far` : ''}</p>
          ${prof.older ? `<p class="meta pf-older">${prof.older === 1 ? '1 game was' : `${prof.older} games were`} analyzed before these ratings got more precise, so ${prof.older === 1 ? 'it counts' : 'they count'} only in part. <a href="#import">Import again</a> (keep "Skip games already analyzed" on) to count them fully.</p>` : ''}
          ${guesses.length ? `<p class="meta pf-guess">Counting ${esc(guesses.join(' and '))} as yours because they were imported first. Not you? <a href="#account/link">Link your account</a>.</p>` : ''}
        </div>
      </div>
      <div class="pf-head" aria-label="Headline numbers">
        ${stat(`${rec.win}-${rec.loss}${rec.draw ? `-${rec.draw}` : ''}`, rec.draw ? 'Wins-Losses-Draws' : 'Wins-Losses')}
        ${stat(head.games, 'Games')}
        ${head.chances != null ? stat(`${head.chances}%`, 'Chances taken') : ''}
        ${stat(head.solved, 'Puzzles solved')}
        ${head.survival ? stat(head.survival, 'Survival best') : ''}
        ${head.opening ? stat(head.opening.name, `Best opening, ${head.opening.score}%`) : ''}
      </div>
      <div class="pf-radial">${chartSvg(prof)}
        <p class="pf-legend">${BANDS.map((b) => `<span><i class="${b.key}"></i>${b.label}</span>`).join('')}</p></div>
      ${low ? `<section class="pf-start">
        <p class="eyebrow">Start here</p>
        <h2>${esc(short(low.name))} is your lowest area (${low.rating})</h2>
        <p class="pf-drop">${esc(low.line)} ${esc(lowArea.check)} ${esc(low.model)} ${esc(low.known)}.</p>
        <div class="row">${lowArea.drill ? `<a class="btn primary" href="${esc(lowArea.drill.href)}">Practice with ${esc(lowArea.drill.label)}</a>` : ''}<a class="btn" href="#weaknesses">See the full report</a></div>
      </section>` : `<p class="meta pf-start">Import a few more games and every area gets a rating.</p>`}
    </div>
    <section class="pf-stairs"><h2>The eight areas</h2><p class="pf-mid" aria-hidden="true">50 is typical</p><div class="pf-bars">${bars}</div>
      <p class="meta">${esc(scaleText(prof))} The overall rating is their average.</p></section>
    ${ratingSectionHtml(store.puzzleRating())}
    <div class="pf-lower">
      <section><h3 class="pf-h">Modern players with a style like yours</h3>
        ${matches.length ? `<table class="pf-match"><thead><tr><th>Player</th><th>Style</th><th class="num">Match</th></tr></thead><tbody>
        ${matches.map((m) => `<tr data-trait="${m.trait}"><td class="nm">${esc(m.player)}<small>${esc(m.short)} ${esc(m.known)}</small></td><td>${esc(m.why)}</td><td class="num"><span class="grade">${m.grade}</span></td></tr>`).join('')}
        </tbody></table>
        <p class="meta">Matched on what stands out in your games, not on strength: A is a strong match, C a light one.</p>`
        : '<p class="meta">No area stands out clearly yet. Import more games and the players whose style is closest to yours show up here.</p>'}</section>
      ${learn.length ? `<section><h3 class="pf-h">Players to learn from</h3>
        <table class="pf-learn"><thead><tr><th>Player</th><th>Why</th><th class="num">You</th></tr></thead><tbody>
        ${learn.map((x) => `<tr class="${x.why}"><td class="nm">${esc(x.model)}<small>${esc(x.model.split(' ').at(-1))} ${esc(x.known)}</small></td><td>${x.why === 'strength' ? 'Shares your strength' : 'For your weakest area'}: ${esc(short(x.name))}</td><td class="num">${x.rating}</td></tr>`).join('')}
        </tbody></table></section>` : ''}
    </div>`;
  wireRatingChart(body);
}
