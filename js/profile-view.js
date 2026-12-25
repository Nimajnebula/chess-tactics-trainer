// The You page without games: what it will show, and how to start. Also the words and ratings that
// js/you-view.js, which draws the page with games, puts beside your week.
import * as store from './store.js';
import { bySite, siteKey } from './sites.js';
import { yourPlay } from './your-play.js';
import { AREAS } from './skills.js';
import { ratingLabel } from './rating.js';
import { latestRatings } from './profile.js';
import { linkedSites } from './accounts.js';
import { NONE_PICKED } from './empty.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SITE = { chesscom: 'Chess.com', lichess: 'Lichess' };

// An area's full name without its explanation in brackets.
export const plain = (name) => name.replace(/\s*\(.*\)$/, '');

// Your latest rating on each site you play on, and your puzzle rating.
export function ratingsHtml() {
  const mine = store.puzzleRating();
  const rates = [...latestRatings(yourPlay().games).map((x) => [x.rating, [x.timeClass, SITE[siteKey(x)] || x.site].filter(Boolean).join(', ')]), ...(mine ? [[ratingLabel(mine), 'puzzles']] : [])];
  return rates.map(([n, label]) => `<p><b>${esc(n)}</b>${esc(label)}</p>`).join('');
}
// Draws the page when there are no games yet, and says whether there are any.
export function renderProfile() {
  const body = $('pf-body');
  body.innerHTML = '';
  // Only your own games: another player's imported games don't count.
  const { site, mine, games } = yourPlay();
  if (!games.length) {
    for (const id of ['yo-body', 'pf-weeks']) $(id).innerHTML = '';
    if (mine.length) {
      $('pf-name').textContent = 'You';
      $('pf-lede').textContent = '';
      body.innerHTML = NONE_PICKED;
      return false;
    }
    $('pf-name').textContent = 'See how you really play';
    $('pf-lede').textContent = 'Eight areas of your play, each measured against players of your rating.';
    body.innerHTML = `<section class="empty-page areas"><div><h2>Five games are enough to start</h2><p>Each area gets a number from 0 to 100, where 50 is level with your opponents. The lowest one is where practice pays most.</p>
        <div class="acts"><a class="btn primary" href="${linkedSites(store.accounts()).length ? '#import' : '#account/link'}">Add my games</a></div></div>
      <dl>${AREAS.map((a) => `<div><dt>${esc(plain(a.name))}</dt><dd>${esc(a.check)}</dd></div>`).join('')}</dl></section>`;
    return false;
  }
  // With no account linked, whose games are yours is a guess: say so when there was a choice.
  const guesses = Object.entries(SITE).filter(([key]) => ['all', key].includes(site) && !store.accounts()[key]?.user).map(([key, name]) => {
    const here = bySite(store.games().filter((g) => !String(g.id).startsWith('master:')), key), own = bySite(mine, key);
    const who = own.find((g) => g.user)?.user;
    return who && (own.length < here.length || own.some((g) => !g.user)) ? `${who}'s ${name} games` : '';
  }).filter(Boolean);
  if (guesses.length) body.innerHTML = `<p class="meta pf-guess">Counting ${esc(guesses.join(' and '))} as yours because they were imported first. Not you? <a href="#account/link">Link your account</a>.</p>`;
  return true;
}
