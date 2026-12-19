// Which account the Your play pages look at: all games, only Chess.com or only Lichess.
// One choice for Profile, Strengths & weaknesses and Openings, kept between visits.
const KEY = 'tactics-trainer.site-view';
export const SITE_VIEWS = [['all', 'All games'], ['chesscom', 'Chess.com'], ['lichess', 'Lichess']];
const VALID = new Set(SITE_VIEWS.map(([k]) => k));

export function siteView() {
  try { const v = localStorage.getItem(KEY); return VALID.has(v) ? v : 'all'; } catch { return 'all'; }
}
export function setSiteView(v) {
  try { localStorage.setItem(KEY, VALID.has(v) ? v : 'all'); } catch {}
}

// A game's account key: saved games say "Chess.com" or "Lichess".
const KEYS = { 'chess.com': 'chesscom', chesscom: 'chesscom', lichess: 'lichess' };
export const siteKey = (g) => KEYS[String(g?.site || '').toLowerCase()] || String(g?.site || '').toLowerCase();

// The games from one account ('all' keeps them all).
export const bySite = (games, site = 'all') => (site === 'all' ? games : games.filter((g) => siteKey(g) === site));

// The accounts your games come from, in menu order.
export const sitesIn = (games) => SITE_VIEWS.map(([k]) => k).filter((k) => k !== 'all' && games.some((g) => siteKey(g) === k));

// The switch, or nothing when all your games come from one site (there is nothing to pick).
export function siteSwitchHtml(games, cur = 'all') {
  const sites = sitesIn(games);
  if (sites.length < 2) return '';
  return SITE_VIEWS.filter(([k]) => k === 'all' || sites.includes(k)).map(([k, label]) => {
    const n = k === 'all' ? games.length : bySite(games, k).length;
    return `<button type="button" data-site="${k}" aria-pressed="${k === cur}">${label} <small>${n}</small></button>`;
  }).join('');
}
