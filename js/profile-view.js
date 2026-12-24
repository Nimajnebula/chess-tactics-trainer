// The top of the You page: the share of the points you take as the page itself, your ratings, and the
// chart of your puzzle rating. Without games, what the page will show. js/you-view.js draws the rest.
import * as store from './store.js';
import { bySite, siteKey } from './sites.js';
import { yourPlay } from './your-play.js';
import { AREAS } from './skills.js';
import { ratingLabel } from './rating.js';
import { ratingSectionHtml, ratingChartHtml, wireRatingChart } from './rating-view.js';
import { latestRatings, pointsShare } from './profile.js';
import { linkedSites } from './accounts.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SITE = { chesscom: 'Chess.com', lichess: 'Lichess' };

// An area's full name without its explanation in brackets.
export const plain = (name) => name.replace(/\s*\(.*\)$/, '');

// Says whether there are games to look at.
export function renderProfile() {
  const body = $('pf-body'), end = $('pf-end');
  body.innerHTML = end.innerHTML = '';
  // Only your own games: another player's imported games don't count.
  const { site, mine, games } = yourPlay();
  const ratings = latestRatings(games);
  const mineRating = store.puzzleRating();
  const rates = [...ratings.map((x) => [x.rating, [x.timeClass, SITE[siteKey(x)] || x.site].filter(Boolean).join(', ')]), ...(mineRating ? [[ratingLabel(mineRating), 'puzzles']] : [])];
  $('pf-ratings').innerHTML = rates.map(([n, label]) => `<p><b>${esc(n)}</b>${esc(label)}</p>`).join('');
  $('pf-chart').innerHTML = ratingChartHtml(mineRating);
  wireRatingChart($('pf-chart'));
  const share = pointsShare(games);
  document.documentElement.style.setProperty('--share', share ?? 50);
  if (!games.length) {
    $('yo-body').innerHTML = '';
    $('pf-name').textContent = 'See how you really play';
    $('pf-sub').textContent = 'Eight areas of your play, each measured against players of your rating.';
    body.innerHTML = `<section class="empty-page areas"><div><h2>Five games are enough to start</h2><p>Each area gets a number from 0 to 100, where 50 is level with your opponents. The lowest one is where practice pays most.</p>
        <div class="acts"><a class="btn primary" href="${linkedSites(store.accounts()).length ? '#import' : '#account/link'}">Add my games</a></div></div>
      <dl>${AREAS.map((a) => `<div><dt>${esc(plain(a.name))}</dt><dd>${esc(a.check)}</dd></div>`).join('')}</dl></section>`;
    end.innerHTML = mineRating ? ratingSectionHtml(mineRating) : '';
    return false;
  }
  $('pf-name').textContent = share == null ? 'You' : `You take ${share}% of the points`;
  const where = site === 'all' ? [...new Set(games.map((g) => SITE[siteKey(g)] || g.site))].filter(Boolean) : [SITE[site]];
  $('pf-sub').textContent = `${games.length === 1 ? 'From one game' : `Your last ${games.length} games`}, ${where.join(' and ')}${where.length > 1 ? ' together' : ''}.`;
  // With no account linked, whose games are yours is a guess: say so when there was a choice.
  const guesses = Object.entries(SITE).filter(([key]) => ['all', key].includes(site) && !store.accounts()[key]?.user).map(([key, name]) => {
    const here = bySite(store.games().filter((g) => !String(g.id).startsWith('master:')), key), own = bySite(mine, key);
    const who = own.find((g) => g.user)?.user;
    return who && (own.length < here.length || own.some((g) => !g.user)) ? `${who}'s ${name} games` : '';
  }).filter(Boolean);
  if (guesses.length) body.innerHTML = `<p class="meta pf-guess">Counting ${esc(guesses.join(' and '))} as yours because they were imported first. Not you? <a href="#account/link">Link your account</a>.</p>`;
  return true;
}
