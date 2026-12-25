// Talks to the shared puzzle table (Supabase's REST API). Nothing here runs unless
// js/config.js has a project URL and key, and nothing is sent unless the player opts in.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { toShared, poolEnd, withPlayerTags, AUTO_SINCE } from './daily.js';

const TABLE = 'shared_puzzles';
// Puzzles from a player's own games are shared by themselves. There used to be a box to tick, saved
// under this key: a player who had turned it off ('0') only shares what is added from AUTO_SINCE on.
export const SHARE_KEY = 'tactics-trainer.share';
// Nobody is asked first, so the two players are not named. (Rows from the days of the box have names.)
export const SHARE_NAMES = false;
const NO_NAMES = { white: null, black: null, white_elo: null, black_elo: null, white_title: null, black_title: null };
export const SHARE_CHUNK = 100; // puzzles in one request
// Every column ("*"): the players' names and ratings came later, and a database set up
// before them still answers with the columns it has.
const FIELDS = '*';

// Ben cleared the shared puzzles on December 22, 2026: the site only shows, and only shares,
// puzzles made since. The rows themselves are deleted with supabase/clear-shared.sql.
export const SHARED_SINCE = Date.UTC(2026, 11, 22, 5);
const sinceParam = `&created_at=gte.${new Date(SHARED_SINCE).toISOString()}`;

export function sharedConfig(url = SUPABASE_URL, key = SUPABASE_KEY) {
  return url && key ? { url: url.replace(/\/+$/, ''), key } : null;
}

function headers(cfg, extra = {}, token = null) {
  const h = { apikey: cfg.key, ...extra };
  if (token) h.Authorization = `Bearer ${token}`;
  else if (cfg.key.startsWith('eyJ')) h.Authorization = `Bearer ${cfg.key}`; // older "anon" JWT keys
  return h;
}

// The database hands out at most 1,000 rows at a time, so long lists come in pages. The id settles
// the order of rows shared in the same moment, or a page could repeat some and miss others.
export const PAGE = 1000;
const ORDER = 'created_at.desc,id.desc';
async function pages(url, cfg, fetchFn, most) {
  const out = [];
  while (out.length < most) {
    const res = await fetchFn(out.length ? `${url}&offset=${out.length}` : url, { headers: headers(cfg) });
    if (!res.ok) throw new Error(`Shared puzzles: HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) break;
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

// The REST address for the move of the day's pool: every position any player has shared
// from their own games before today (master games are left out), newest first.
export function dailyUrl(cfg, t = Date.now(), limit = PAGE) {
  const q = new URLSearchParams({ select: FIELDS, order: ORDER, limit: String(limit) });
  return `${cfg.url}/rest/v1/${TABLE}?${q}&category=neq.master&created_at=lt.${new Date(poolEnd(t)).toISOString()}${sinceParam}`;
}

export async function fetchDailyPool(cfg, t = Date.now(), fetchFn = fetch) {
  return pages(dailyUrl(cfg, t), cfg, fetchFn, 20000); // every day so far is replayed from these
}

// Adds puzzles to the shared table; a position already there is skipped. A database that
// doesn't have the players' columns yet (supabase/setup.sql not run again) refuses the whole
// row, so the puzzles are sent again in the old columns, with the players as theme tags.
// With a signed-in player's token the database also notes whose puzzles they are, privately,
// so deleting the account deletes them (supabase/accounts.sql).
export async function share(cfg, puzzles, fetchFn = fetch, token = null, { names = SHARE_NAMES } = {}) {
  if (!puzzles.length) return 0;
  const send = (rows) => fetchFn(`${cfg.url}/rest/v1/${TABLE}?on_conflict=fen`, {
    method: 'POST',
    headers: headers(cfg, { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' }, token),
    body: JSON.stringify(rows),
  });
  const rows = puzzles.map((p) => ({ ...toShared(p), ...(names ? {} : NO_NAMES) }));
  let res = await send(rows);
  if (!res.ok && (res.status === 400 || res.status === 401 || res.status === 403)) {
    res = await send(rows.map(withPlayerTags));
  }
  if (!res.ok) throw new Error(`Sharing: HTTP ${res.status}`);
  return puzzles.length;
}

// The REST address for every shared puzzle, newest first (Everyone on Train, and the one
// from another player in Today's set).
export function allUrl(cfg, limit = PAGE) {
  const q = new URLSearchParams({ select: FIELDS, order: ORDER, limit: String(limit) });
  return `${cfg.url}/rest/v1/${TABLE}?${q}${sinceParam}`;
}

export async function fetchAllShared(cfg, fetchFn = fetch) {
  return pages(allUrl(cfg), cfg, fetchFn, 5000);
}

// Which puzzles may go up: made since the clear-out, and since AUTO_SINCE for a player who had turned
// sharing off when there was a box for it.
export const mayShare = (p, choice = null) => p.added >= (choice === '0' ? AUTO_SINCE : SHARED_SINCE);

// Only with SHARE_NAMES on. Puzzles shared before names were kept: fill in the players' names on their rows, only where
// the row has none (the table allows nothing else; see supabase/setup.sql). Returns how many
// requests went through; a table that doesn't allow it yet just refuses.
export async function addNames(cfg, puzzles, fetchFn = fetch) {
  let n = 0;
  for (const p of puzzles) {
    const s = toShared(p);
    if (!s.white && !s.black) continue;
    const body = Object.fromEntries(['white', 'black', 'white_elo', 'black_elo', 'white_title', 'black_title', 'time_control', 'site'].map((k) => [k, s[k]]));
    const q = new URLSearchParams({ fen: `eq.${p.fen}`, white: 'is.null', black: 'is.null' });
    const res = await fetchFn(`${cfg.url}/rest/v1/${TABLE}?${q}`, {
      method: 'PATCH',
      headers: headers(cfg, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify(body),
    });
    if (!res.ok) break; // not allowed yet: try again another visit
    n++;
  }
  return n;
}
