// Opponent titles (GM, IM, FM, CM, NM and the women's titles): read from the game where the
// site gives them (Lichess, PGN tags), or from Chess.com's lists of titled players.
export const TITLES = ['GM', 'WGM', 'IM', 'WIM', 'FM', 'WFM', 'CM', 'WCM', 'NM', 'WNM', 'LM'];
export const TITLE_NAMES = {
  GM: 'Grandmaster', WGM: 'Woman Grandmaster', IM: 'International Master', WIM: 'Woman International Master',
  FM: 'FIDE Master', WFM: 'Woman FIDE Master', CM: 'Candidate Master', WCM: 'Woman Candidate Master',
  NM: 'National Master', WNM: 'Woman National Master', LM: 'Lichess Master',
};
// The titles Chess.com publishes a list for.
export const CHESSCOM_TITLES = ['GM', 'WGM', 'IM', 'WIM', 'FM', 'WFM', 'NM', 'WNM', 'CM', 'WCM'];
const lower = (s) => String(s ?? '').trim().toLowerCase();

// A known title in capitals, or '' (BOT and anything unknown are left out).
export function cleanTitle(t) {
  const u = String(t ?? '').trim().toUpperCase();
  return TITLES.includes(u) ? u : '';
}

// The little badge shown before a name: <abbr class="ttl" title="Grandmaster">GM</abbr>.
export function titleBadge(t) {
  const c = cleanTitle(t);
  return c ? `<abbr class="ttl ttl-${c.toLowerCase()}" title="${TITLE_NAMES[c]}">${c}</abbr> ` : '';
}

// Chess.com: one list of usernames per title. Returns Map(lowercase username -> title).
// A list that fails to load is skipped, so a network hiccup only loses that title.
export async function chessComTitled({ fetchFn = fetch, signal } = {}) {
  const map = new Map();
  await Promise.all(CHESSCOM_TITLES.map(async (t) => {
    try {
      const res = await fetchFn(`https://api.chess.com/pub/titled/${t}`, { signal });
      if (!res.ok) return;
      const j = await res.json();
      for (const name of Array.isArray(j?.players) ? j.players : []) map.set(lower(name), t);
    } catch { /* skip this title */ }
  }));
  return map;
}

// Saved copy of the Chess.com lists, refreshed once a week.
const KEY = 'tactics-trainer.titled';
export const TITLED_MAX_AGE = 7 * 86400000;
export function loadTitled(storage = globalThis.localStorage, now = Date.now()) {
  try {
    const s = JSON.parse(storage?.getItem(KEY) || 'null');
    if (!s || !Array.isArray(s.list)) return { map: new Map(), fresh: false };
    return { map: new Map(s.list), fresh: now - (s.at || 0) < TITLED_MAX_AGE };
  } catch { return { map: new Map(), fresh: false }; }
}
export function saveTitled(map, storage = globalThis.localStorage, now = Date.now()) {
  try { storage?.setItem(KEY, JSON.stringify({ at: now, list: [...map] })); } catch { /* storage full: keep it in memory */ }
}

// The lists this page knows now (from storage, then refreshed), shared by every view.
let known = new Map();
export const knownTitled = () => known;
export function setKnownTitled(map) { known = map instanceof Map ? map : new Map(); }

// Fetches Chess.com's lists when the saved copy is over a week old (or forced). Resolves to the map.
export async function refreshTitled({ fetchFn = fetch, storage = globalThis.localStorage, force = false, now = Date.now() } = {}) {
  const saved = loadTitled(storage, now);
  if (saved.map.size && !known.size) known = saved.map;
  if (saved.fresh && !force) return known;
  const map = await chessComTitled({ fetchFn });
  if (map.size) { known = map; saveTitled(map, storage, now); }
  return known;
}

// "vs GM Hikaru": the opponent's name with its title badge, as HTML. esc escapes the name.
export function versus(p, esc, titled = known) {
  return `vs ${titleBadge(opponentTitle(p, titled))}${esc(p?.opponent || 'opponent')}`;
}

// The title to show for a puzzle or game: its own, else Chess.com's list for its opponent.
export function opponentTitle(p, titled = known) {
  const own = cleanTitle(p?.opponentTitle);
  if (own) return own;
  if (p?.site === 'Chess.com' && p.opponent) return cleanTitle(titled.get(lower(p.opponent)));
  return '';
}

// The title of the player whose games these are (the "you" side of a puzzle): its own, the
// game's, else Chess.com's list for that player's username on a Chess.com game.
export function userTitle(p, game = null, titled = known) {
  const own = cleanTitle(p?.userTitle) || cleanTitle(game?.userTitle);
  if (own) return own;
  const name = p?.user || game?.user;
  const chessCom = (p?.site || game?.site) === 'Chess.com' || /chess\.com\//.test(p?.gameUrl || game?.url || '');
  return chessCom && name ? cleanTitle(titled.get(lower(name))) : '';
}

// The title of either player of a game: the PGN's WhiteTitle/BlackTitle tag (Lichess and most
// PGNs), the opponent's title saved with the game, else Chess.com's lists for a Chess.com game.
// game: { site, url, userColor, opponentTitle }, headers: the PGN tags, color: 'w' | 'b'.
export function playerTitle(game, headers = {}, color, titled = known) {
  const tag = cleanTitle(color === 'w' ? headers.WhiteTitle : headers.BlackTitle);
  if (tag) return tag;
  if (game?.userColor && color !== game.userColor) {
    const own = cleanTitle(game.opponentTitle);
    if (own) return own;
  }
  const name = color === 'w' ? headers.White : headers.Black;
  const chessCom = game?.site === 'Chess.com' || /chess\.com\//.test(game?.url || '') || /chess\.com/i.test(headers.Site || '');
  return chessCom && name ? cleanTitle(titled.get(lower(name))) : '';
}
