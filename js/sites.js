// Which account the Your play pages look at: only Chess.com, only Lichess, or all games.
// One choice for Profile, Strengths & weaknesses and Openings, kept between visits.
import { linkedSites } from './accounts.js';

// A new key: under the old one (tactics-trainer.site-view) All games was the default, so a
// saved "all" there doesn't mean the player picked it.
const KEY = 'tactics-trainer.site-pick';
export const SITE_VIEWS = [['all', 'All games'], ['chesscom', 'Chess.com'], ['lichess', 'Lichess']];
const VALID = new Set(SITE_VIEWS.map(([k]) => k));

// The choices on the switch for your games. None when they all come from one site (there is
// nothing to pick). All games is offered only with both a Chess.com and a Lichess account linked.
export function siteChoices(games, accounts) {
  const sites = sitesIn(games);
  if (sites.length < 2) return [];
  return linkedSites(accounts).length > 1 ? ['all', ...sites] : sites;
}

// The account in view: the player's last pick while it is still offered, else Chess.com, or
// Lichess when that is the only account linked. With no switch, nothing is filtered out.
export function siteView(games, accounts) {
  const choices = siteChoices(games, accounts);
  if (!choices.length) return 'all';
  let pick = null;
  try { pick = localStorage.getItem(KEY); } catch {}
  if (choices.includes(pick)) return pick;
  return linkedSites(accounts).join() === 'lichess' ? 'lichess' : 'chesscom';
}
export function setSiteView(v) {
  if (!VALID.has(v)) return;
  try { localStorage.setItem(KEY, v); } catch {}
}

// A game's account key: saved games say "Chess.com" or "Lichess".
const KEYS = { 'chess.com': 'chesscom', chesscom: 'chesscom', lichess: 'lichess' };
export const siteKey = (g) => KEYS[String(g?.site || '').toLowerCase()] || String(g?.site || '').toLowerCase();

// The games from one account ('all' keeps them all).
export const bySite = (games, site = 'all') => (site === 'all' ? games : games.filter((g) => siteKey(g) === site));

// The accounts your games come from, in menu order.
export const sitesIn = (games) => SITE_VIEWS.map(([k]) => k).filter((k) => k !== 'all' && games.some((g) => siteKey(g) === k));

// The switch, or nothing when there is nothing to pick.
export function siteSwitchHtml(games, accounts) {
  const choices = siteChoices(games, accounts), cur = siteView(games, accounts);
  return SITE_VIEWS.filter(([k]) => choices.includes(k)).map(([k, label]) =>
    `<button type="button" data-site="${k}" aria-pressed="${k === cur}">${label} <small>${bySite(games, k).length}</small></button>`).join('');
}

// The Analysis page lists your latest games straight from the sites, so its switch goes by the
// usernames it knows ({ chesscom, lichess }), not by saved games. Same rules, same saved pick:
// All games needs both accounts linked, and with one name there is nothing to pick.
export function nameChoices(names, accounts) {
  const sites = Object.keys(names).filter((k) => names[k]);
  if (sites.length < 2) return sites;
  return linkedSites(accounts).length > 1 ? ['all', ...sites] : sites;
}
export function nameView(names, accounts) {
  const choices = nameChoices(names, accounts);
  if (choices.length < 2) return choices[0] || null;
  let pick = null;
  try { pick = localStorage.getItem(KEY); } catch {}
  if (choices.includes(pick)) return pick;
  return linkedSites(accounts).join() === 'lichess' ? 'lichess' : 'chesscom';
}
