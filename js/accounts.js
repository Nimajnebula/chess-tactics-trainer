// Linked Chess.com and Lichess accounts: which usernames are linked, when each was last
// checked, and the check itself (download the games played since, skip ones already analyzed,
// hand the rest to the analysis). The page that shows it is js/account-view.js.

import { GameQueue } from './batch.js';

const MIN = 60000;
const DAY = 86400000;

export const SITES = {
  chesscom: { name: 'Chess.com', profile: (u) => `https://www.chess.com/member/${encodeURIComponent(u)}` },
  lichess: { name: 'Lichess', profile: (u) => `https://lichess.org/@/${encodeURIComponent(u)}` },
};

// How much one check takes: the newest games when an account is first linked, and at most
// this many new games on later checks (more than that is a job for the Import page).
export const FIRST_GAMES = 25;
export const MAX_NEW = 50;
// Don't check the same account again within this time (opening several tabs, reloading).
export const MIN_GAP = 10 * MIN;
// Later checks look back a day before the last check, so a game that was still being played
// then is not missed. Games already analyzed are skipped, so the overlap costs nothing.
export const OVERLAP = DAY;

const PATTERNS = {
  chesscom: /^[A-Za-z0-9_-]{3,25}$/,
  lichess: /^[A-Za-z0-9][A-Za-z0-9_-]{0,28}[A-Za-z0-9]$/,
};

// Turns what a player typed (a name, "@name" or a profile link) into a username.
// Returns { user } or { error }.
export function cleanUsername(site, raw) {
  let s = String(raw ?? '').trim();
  const link = s.match(/(?:chess\.com\/(?:member|players?)\/|lichess\.org\/@\/)([^/?#\s]+)/i);
  if (link) s = link[1];
  s = s.replace(/^@/, '');
  if (!s) return { error: 'Type your username.' };
  if (!PATTERNS[site]?.test(s)) {
    return { error: site === 'lichess'
      ? 'Lichess usernames are 2 to 30 letters, numbers, hyphens or underscores.'
      : 'Chess.com usernames are 3 to 25 letters, numbers, hyphens or underscores.' };
  }
  return { user: s };
}

export const linkedSites = (accounts) => Object.keys(SITES).filter((s) => accounts?.[s]?.user);

// The linked accounts the player has proved are theirs: only these bring in games on a site with
// sign-in. connections: [{ site, user }] from the database (Cloud.connections).
export const provenAccounts = (accounts, connections) => Object.fromEntries(connections
  .filter((c) => SITES[c.site] && c.user)
  .map((c) => [c.site, accounts?.[c.site]?.user?.toLowerCase() === c.user.toLowerCase() ? accounts[c.site] : { user: c.user }]));

// Whether a puzzle or game is from one of these accounts' own games.
export const playedBy = (g, accounts) => {
  const mine = accounts?.[/lichess/i.test(g?.site || '') ? 'lichess' : 'chesscom']?.user;
  return !!mine && !!g?.user && g.user.toLowerCase() === mine.toLowerCase();
};

// Where an import takes games from: your linked account, or both when All games is picked on the
// Chess.com / Lichess switch. Empty with nothing linked. view: 'all', 'chesscom' or 'lichess'.
export const importSources = (accounts, view = 'all') => linkedSites(accounts)
  .filter((s) => view === 'all' || s === view)
  .map((s) => ({ site: s, user: accounts[s].user }));

// The sites to check now: never checked, or not checked in the last MIN_GAP (any time if forced).
export function dueSites(accounts, now = Date.now(), force = false) {
  return linkedSites(accounts).filter((s) => {
    const at = accounts[s].checkedAt;
    return force || !at || now - at >= MIN_GAP;
  });
}

// After the puzzles were cleared (`from`), games from before that are left to the Import page.
export const sinceFor = (account) => (account?.checkedAt ? Math.max(account.checkedAt - OVERLAP, account.from || 0) : null);
export const maxFor = (account) => (account?.checkedAt ? MAX_NEW : FIRST_GAMES);

// "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", then a date.
export function agoText(t, now = Date.now()) {
  if (!t) return 'never';
  const d = Math.max(0, now - t);
  if (d < MIN) return 'just now';
  if (d < 60 * MIN) { const m = Math.floor(d / MIN); return `${m} minute${m === 1 ? '' : 's'} ago`; }
  if (d < DAY) { const h = Math.floor(d / (60 * MIN)); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  if (d < 2 * DAY) return 'yesterday';
  if (d < 7 * DAY) return `${Math.floor(d / DAY)} days ago`;
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Checks the due accounts for new games. Downloads run side by side and feed one queue;
// `analyze(queue)` takes games from it (the caller runs the engines) and resolves when the
// queue is empty and closed. Games `hasGame` already knows are skipped.
// fetchers: { chesscom(user, opts), lichess(user, opts) } with the importers' options.
// `first` takes that many of the newest games, however recently the account was checked.
// Returns { checked: [site], errors: [{ site, message }], fresh, skipped }.
export async function syncAccounts({ accounts, now = Date.now(), force = false, first = 0, fetchers, hasGame = () => false, analyze, signal }) {
  const sites = dueSites(accounts, now, force);
  const out = { checked: [], errors: [], fresh: 0, skipped: 0 };
  if (!sites.length) return out;
  const queue = new GameQueue();
  const accept = (batch) => {
    const fresh = batch.filter((g) => !hasGame(g.id));
    out.skipped += batch.length - fresh.length;
    out.fresh += fresh.length;
    queue.push(fresh);
  };
  const downloads = Promise.all(sites.map(async (site) => {
    const a = accounts[site];
    try {
      await fetchers[site](a.user, { max: first || maxFor(a), since: first ? null : sinceFor(a), signal, onGames: accept });
      out.checked.push(site);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      out.errors.push({ site, message: err?.message || String(err) });
    }
  })).finally(() => queue.close());
  await Promise.all([downloads, analyze(queue)]);
  if (signal?.aborted) throw new DOMException('Check stopped', 'AbortError');
  return out;
}

// One line about a finished check, for the page and the toast.
export function summaryText({ checked = [], errors = [], fresh = 0 }, puzzles = 0) {
  const parts = [];
  if (checked.length) {
    parts.push(fresh
      ? `${fresh} new game${fresh === 1 ? '' : 's'} analyzed, ${puzzles} new puzzle${puzzles === 1 ? '' : 's'}.`
      : 'No new games since the last check.');
  }
  for (const e of errors) parts.push(`${SITES[e.site]?.name || e.site}: ${e.message}`);
  return parts.join(' ');
}

// Who played the first games imported from a site: with no account linked, the best guess at
// whose games are yours. The first import is nearly always your own. Pasted PGNs and Masters page
// games say nothing about you, so they don't count. '' when nothing is known.
function firstPlayer(games, site, firstSeen) {
  let best = null;
  for (const g of games) {
    if (g?.site !== site || !g.user || /^(master|pgn):/.test(String(g.id || ''))) continue;
    const t = +firstSeen(g.id) || Infinity;
    if (!best || t < best.t) best = { name: g.user, t };
  }
  return best?.name || '';
}

// Your username on one site: the linked account, else whoever played the first games imported
// from it. '' when nothing is known.
export const playerOn = (site, accounts = {}, games = [], firstSeen = () => 0) =>
  accounts?.[site]?.user || firstPlayer(games, SITES[site].name, firstSeen);

// The name to greet the player by: their linked Chess.com username, else their linked Lichess
// one. With no account linked, whoever played the first games imported (Chess.com games
// first, then Lichess), so importing another player's games later, such as a streamer's,
// doesn't rename you. '' when nothing is known.
// games: saved game records ({ id, site, user }); firstSeen(id): when that game was first analyzed.
export function displayName(accounts = {}, games = [], firstSeen = () => 0) {
  return accounts?.chesscom?.user || accounts?.lichess?.user
    || firstPlayer(games, 'Chess.com', firstSeen) || firstPlayer(games, 'Lichess', firstSeen);
}

// Your own games, for the Your play pages (Profile, Strengths & weaknesses, Openings): games
// you import from another player (a brother's, a streamer's) still make puzzles, but they
// don't count as your play. On each site, your games are the ones played by your linked
// account, or with nothing linked, by whoever played the first games imported from that site.
// Games that don't say who played them (older saves, PGN) are kept, unless looking them up
// (js/names.js) showed they aren't in your account's list. games: saved game records.
export function ownGames(games = [], accounts = {}, firstSeen = () => 0) {
  const lower = (s) => String(s || '').trim().toLowerCase();
  const who = {};
  for (const [site, key] of [['Chess.com', 'chesscom'], ['Lichess', 'lichess']]) {
    who[site] = lower(accounts?.[key]?.user || firstPlayer(games, site, firstSeen));
  }
  return games.filter((g) => {
    if (!g || String(g.id || '').startsWith('master:')) return false;
    if (!who[g.site]) return true;
    return g.user ? lower(g.user) === who[g.site] : g.notBy !== who[g.site];
  });
}
