// Which games count: the site you play on and the time control, picked once for every report and for
// Your games. The site is the pick js/sites.js keeps; the time control is kept here. This file has the
// words and the page (#which).
import * as store from './store.js';
import { ownGames } from './accounts.js';
import { SITE_VIEWS, setSiteView, siteChoices, siteView, nameChoices, nameView, bySite } from './sites.js';

const KEY = 'tactics-trainer.time-pick';
export const TIMES = [['all', 'All time controls'], ['bullet', 'Bullet'], ['blitz', 'Blitz'], ['rapid', 'Rapid'], ['classical', 'Classical'], ['daily', 'Daily']];
const VALID = new Set(TIMES.map(([k]) => k));

export function timeView(storage = globalThis.localStorage) {
  try { const v = storage.getItem(KEY); return VALID.has(v) ? v : 'all'; } catch { return 'all'; }
}
export function setTimeView(v, storage = globalThis.localStorage) {
  if (!VALID.has(v)) return;
  try { storage.setItem(KEY, v); } catch { /* private mode: it lasts until the page is closed */ }
}
// Lichess calls daily games correspondence.
export const timeKey = (g) => (g.timeClass === 'correspondence' ? 'daily' : g.timeClass || '');
export const byTime = (games, time = 'all') => (time === 'all' ? games : games.filter((g) => timeKey(g) === time));

// "Every game", "Blitz games", "Chess.com, blitz games". site: null when there is nothing to pick between.
export function whichText({ site = 'all', time = 'all' } = {}) {
  const where = site === 'all' ? '' : SITE_VIEWS.find(([k]) => k === site)?.[1];
  const what = time === 'all' ? '' : TIMES.find(([k]) => k === time)[1];
  if (!where && !what) return 'Every game';
  return where && what ? `${where}, ${what.toLowerCase()} games` : `${where || what} games`;
}

// What is picked now, and what there is to pick from. latest: for Your games, which asks both linked
// sites for your newest games, so there the pick counts before any game is saved.
export function whichNow({ latest = false } = {}) {
  const accounts = store.accounts();
  const mine = ownGames(store.games().filter((g) => !String(g.id).startsWith('master:')), accounts, store.analysedAt);
  const sites = siteChoices(mine, accounts);
  if (latest && !sites.length) {
    const names = { chesscom: accounts.chesscom?.user, lichess: accounts.lichess?.user }, both = nameChoices(names, accounts);
    if (both.length > 1) return { mine, sites: both, site: nameView(names, accounts), time: timeView() };
  }
  return { mine, sites, site: siteView(mine, accounts), time: timeView() };
}

// The link on a page that counts games: which ones, and a way to change it. Nothing while every game counts.
export function whichLinkHtml(opts) {
  const { site, time, mine, sites } = whichNow(opts);
  return (mine.length || sites.length) && (site !== 'all' || time !== 'all') ? `<a class="which" href="#which">${whichText({ site, time })} only<span class="sr">. Change which games count</span></a>` : '';
}

const $ = (id) => document.getElementById(id);
export function renderWhich() {
  const { mine, sites, site, time } = whichNow({ latest: true });
  const group = (title, name, options, on, n) => `<section role="group" aria-labelledby="wh-${name}"><h2 id="wh-${name}">${title}</h2><ul class="items">${options.map(([k, label]) =>
    `<li><button type="button" class="item" data-${name}="${k}" aria-pressed="${k === on}"><span class="item-main"><b>${label}</b>${mine.length ? `<small>${n(k)} game${n(k) === 1 ? '' : 's'}</small>` : ''}</span></button></li>`).join('')}</ul></section>`;
  const here = bySite(mine, site);
  $('wh-body').innerHTML = `<div class="yo-two">${sites.length ? group('Where you play', 'which-site', SITE_VIEWS.filter(([k]) => sites.includes(k)).map(([k, l]) => [k, k === 'all' ? 'Chess.com and Lichess' : l]), site, (k) => bySite(mine, k).length) : ''}
    ${group('Time control', 'which-time', TIMES, time, (k) => byTime(here, k).length)}</div>`;
}
export function wireWhich() {
  $('wh-body').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const [attr, value] = b.dataset.whichSite ? ['which-site', b.dataset.whichSite] : ['which-time', b.dataset.whichTime];
    if (attr === 'which-site') setSiteView(value); else setTimeView(value);
    renderWhich();
    $('wh-body').querySelector(`[data-${attr}="${value}"]`).focus({ preventScroll: true });
  });
}
