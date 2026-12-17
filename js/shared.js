// Talks to the shared puzzle table (Supabase's REST API). Nothing here runs unless
// js/config.js has a project URL and key, and nothing is sent unless the player opts in.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { toShared, poolEnd, BASE_COLUMNS } from './daily.js';

const TABLE = 'shared_puzzles';
// Every column ("*"): the players' names and ratings came later, and a database set up
// before them still answers with the columns it has.
const FIELDS = '*';

export function sharedConfig(url = SUPABASE_URL, key = SUPABASE_KEY) {
  return url && key ? { url: url.replace(/\/+$/, ''), key } : null;
}

function headers(cfg, extra = {}) {
  const h = { apikey: cfg.key, ...extra };
  if (cfg.key.startsWith('eyJ')) h.Authorization = `Bearer ${cfg.key}`; // older "anon" JWT keys
  return h;
}

// The REST address for the move of the day's pool: every position any player has shared
// from their own games before today (master games are left out), newest first.
export function dailyUrl(cfg, t = Date.now(), limit = 5000) {
  const q = new URLSearchParams({ select: FIELDS, order: 'created_at.desc', limit: String(limit) });
  return `${cfg.url}/rest/v1/${TABLE}?${q}&category=neq.master&created_at=lt.${new Date(poolEnd(t)).toISOString()}`;
}

export async function fetchDailyPool(cfg, t = Date.now(), fetchFn = fetch) {
  const res = await fetchFn(dailyUrl(cfg, t), { headers: headers(cfg) });
  if (!res.ok) throw new Error(`Shared puzzles: HTTP ${res.status}`);
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

// Adds puzzles to the shared table; a position already there is skipped. A database that
// doesn't have the players' columns yet (supabase/setup.sql not run again) refuses the whole
// row, so the puzzles are sent again without them.
export async function share(cfg, puzzles, fetchFn = fetch) {
  if (!puzzles.length) return 0;
  const send = (rows) => fetchFn(`${cfg.url}/rest/v1/${TABLE}?on_conflict=fen`, {
    method: 'POST',
    headers: headers(cfg, { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' }),
    body: JSON.stringify(rows),
  });
  const rows = puzzles.map(toShared);
  let res = await send(rows);
  if (!res.ok && (res.status === 400 || res.status === 401 || res.status === 403)) {
    res = await send(rows.map((r) => Object.fromEntries(BASE_COLUMNS.map((k) => [k, r[k]]))));
  }
  if (!res.ok) throw new Error(`Sharing: HTTP ${res.status}`);
  return puzzles.length;
}

// The REST address for every shared puzzle, newest first (the Other players switch on Train
// and Puzzle survival).
export function allUrl(cfg, limit = 2000) {
  const q = new URLSearchParams({ select: FIELDS, order: 'created_at.desc', limit: String(limit) });
  return `${cfg.url}/rest/v1/${TABLE}?${q}`;
}

export async function fetchAllShared(cfg, fetchFn = fetch) {
  const res = await fetchFn(allUrl(cfg), { headers: headers(cfg) });
  if (!res.ok) throw new Error(`Shared puzzles: HTTP ${res.status}`);
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}
