// Games saved before each game kept its player's name don't say whose they are, so another
// player's old import (a streamer's, a brother's) could pass for yours. This looks those games
// up again on their site and works out who played them.
//
// Chess.com only lists games by player and month, so each month is searched in your own list
// first, then in the opponent's (always known), which names both sides. That player's list then
// settles the rest of their games that month. Requests go one at a time, with a limit per visit,
// and stop at the first sign the site wants us to slow down; the rest wait for the next visit.

export const MAX_REQUESTS = 20; // Chess.com requests per visit
export const RETRY_AFTER = 30 * 86400000; // a game nobody's list has is looked for again after this
const LICHESS_BATCH = 300; // the most games one Lichess request takes

const lower = (s) => String(s || '').trim().toLowerCase();
const isChessCom = (g) => String(g?.id || '').startsWith('chesscom:');
const isLichess = (g) => String(g?.id || '').startsWith('lichess:');

// The saved games that need their player's name.
export const namelessGames = (games, now = Date.now()) => games.filter((g) => g && !g.user && (isChessCom(g) || isLichess(g))
  && (g.userColor === 'w' || g.userColor === 'b') && !(g.namesTried && now - g.namesTried < RETRY_AFTER));

const monthOf = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };

// Within a day of a month's end a game may be listed under the other month, so its absence from
// your list proves nothing.
const nearMonthEnd = (t) => monthOf(t - 86400000) !== monthOf(t + 86400000);

// games: saved game records. accounts: linked accounts. onFound(id, fields): save what was found:
// { user }, or { notBy } when your own list doesn't have the game (so it can't be yours),
// and { namesTried } when nobody's list has it. Returns how many games got a name.
export async function findNames({ games, accounts = {}, onFound, now = Date.now(), fetchFn = fetch, maxRequests = MAX_REQUESTS }) {
  const todo = namelessGames(games, now);
  let named = 0;
  const found = (g, user) => { named++; onFound(g.id, { user }); };

  const li = todo.filter(isLichess);
  for (let i = 0; i < li.length; i += LICHESS_BATCH) {
    const part = li.slice(i, i + LICHESS_BATCH);
    const res = await fetchFn('https://lichess.org/api/games/export/_ids?moves=false', {
      method: 'POST', headers: { Accept: 'application/x-ndjson', 'Content-Type': 'text/plain' }, body: part.map((g) => g.id.slice(8)).join(','),
    }).catch(() => null);
    if (!res?.ok) break;
    const byId = new Map((await res.text()).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)).map((g) => [`lichess:${g.id}`, g]));
    for (const g of part) {
      const user = byId.get(g.id)?.players?.[g.userColor === 'b' ? 'black' : 'white']?.user?.name;
      if (user) found(g, user);
      else onFound(g.id, { namesTried: now });
    }
  }

  const linked = accounts?.chesscom?.user || '';
  const lists = new Map(); // "player month" -> Map(game address -> game), or null for no such list
  let left = maxRequests;
  // One player's games in one month. Throws when we should stop asking for this visit.
  const list = async (user, month) => {
    const key = `${lower(user)} ${month}`;
    if (lists.has(key)) return lists.get(key);
    if (left-- <= 0) throw new Error('Enough requests for this visit.');
    const res = await fetchFn(`https://api.chess.com/pub/player/${encodeURIComponent(lower(user))}/games/${month}`);
    if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`Chess.com said ${res.status}.`);
    const map = res.ok ? new Map(((await res.json()).games || []).map((g) => [g.url, g])) : null;
    lists.set(key, map);
    return map;
  };
  const known = new Map(); // month -> players found in it so far
  try {
    const cc = todo.filter((g) => isChessCom(g) && g.url && g.date).sort((a, b) => b.date - a.date);
    for (const g of cc) {
      const month = monthOf(g.date);
      let hit = null;
      for (const user of [linked, ...(known.get(month) || []), g.opponent]) {
        if (!user) continue;
        const games = await list(user, month);
        hit = games?.get(g.url) || null;
        if (hit) break;
        if (user === linked && games && !nearMonthEnd(g.date)) onFound(g.id, { notBy: lower(linked) });
      }
      const user = (g.userColor === 'b' ? hit?.black : hit?.white)?.username;
      if (!user) { onFound(g.id, { namesTried: now }); continue; }
      found(g, user);
      if (lower(user) !== lower(linked)) known.set(month, new Set([...(known.get(month) || []), user]));
    }
  } catch (err) { console.warn('Player names:', err?.message || err); }
  return named;
}
