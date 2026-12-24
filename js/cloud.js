// Sign-in and cloud sync through the site's Supabase project (the same one as the move of
// the day): email and password accounts (Supabase Auth), and three tables that hold each
// player's puzzles, games and profile, readable and writable only by that player
// (supabase/accounts.sql). It talks to Supabase's REST API directly: no library to load.
//
// Signed out, nothing here runs and the site keeps everything in the browser as before.

import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { SHARE_KEY } from './shared.js';
import { FRIEND_ERRORS } from './friends.js';

export const SESSION_KEY = 'tactics-trainer.session';
export const TABLES = { p: 'user_puzzles', g: 'user_games', profile: 'user_profiles' };
export const PAGE = 1000; // rows per download request
export const CHUNK = 200; // rows per upload request
// Downloads ask for rows changed a minute before the last one seen, so a row saved at nearly
// the same moment by another device is not missed. Seeing a row twice changes nothing.
export const OVERLAP_MS = 60000;

export function cloudConfig(url = SUPABASE_URL, key = SUPABASE_KEY) {
  return url && key ? { url: url.replace(/\/+$/, ''), key } : null;
}

// Supabase Auth's error codes and messages, in plain words.
export function authMessage(status, body = {}) {
  const code = body.error_code || body.code || body.error || '';
  const msg = String(body.msg || body.error_description || body.message || '');
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return 'That email and password do not match an account.';
  if (code === 'email_not_confirmed' || /not confirmed/i.test(msg)) return 'This email address has not been confirmed yet. Look for the confirmation email, then sign in.';
  if (code === 'user_already_exists' || /already registered/i.test(msg)) return 'There is already an account with this email. Sign in instead.';
  if (code === 'weak_password' || /password should be/i.test(msg)) return 'Choose a longer password (at least 6 characters).';
  if (code === 'validation_failed' || /invalid format|unable to validate email/i.test(msg)) return 'That does not look like an email address.';
  if (code === 'signup_disabled' || /signups not allowed/i.test(msg)) return 'New accounts are turned off on this site.';
  if (code === 'over_request_rate_limit' || status === 429) return 'Too many tries. Wait a minute and try again.';
  return msg || `Sign-in failed (${status}).`;
}

// What the database answers when a chess account can't be connected (supabase/connect.sql), in plain words.
export const CONNECT_ERRORS = {
  no_player: 'There is no Chess.com player with that name.',
  no_code: 'Chess.com does not show your code yet. After you save it, it can take a while to appear there.',
  too_fast: 'One moment, then try again.',
  unreachable: 'That site did not answer. Try again in a minute.',
  refused: 'Lichess did not confirm that sign-in. Try connecting again.',
  last_one: 'Your account needs at least one connected chess account. Connect another one first.',
};

// What the database answers when a password can't be reset (supabase/recovery.sql), in plain words.
export const RESET_ERRORS = {
  wrong: 'That email and recovery key do not go together. Check both and try again.',
  short: 'Choose a longer password (at least 6 characters).',
  long: 'That password is too long. Choose one of at most 72 characters.',
};
const NO_KEYS = 'Recovery keys are not turned on for this site yet.';

export function checkCredentials(email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())) return 'Type your email address.';
  if (String(password || '').length < 6) return 'Passwords are at least 6 characters.';
  return null;
}

export class Cloud {
  constructor({ cfg = cloudConfig(), fetchFn = (...a) => fetch(...a), storage = globalThis.localStorage, now = () => Date.now() } = {}) {
    this.cfg = cfg;
    this.fetch = fetchFn;
    this.storage = storage;
    this.now = now;
  }

  get enabled() { return !!this.cfg; }

  get session() {
    try { return JSON.parse(this.storage.getItem(SESSION_KEY)) || null; } catch { return null; }
  }
  set session(s) {
    if (s) this.storage.setItem(SESSION_KEY, JSON.stringify(s));
    else this.storage.removeItem(SESSION_KEY);
  }
  get user() { return this.session?.user || null; }
  // The chess accounts this player has proved are theirs ([{ site, user }]) and the code for
  // their Chess.com profile, as the database last said. They go when the session goes.
  get connections() { return this.session?.chess || []; }
  get code() { return this.session?.code || ''; }

  headers(token, extra = {}) {
    return { apikey: this.cfg.key, Authorization: `Bearer ${token || this.cfg.key}`, ...extra };
  }

  async auth(path, body, token) {
    const res = await this.fetch(`${this.cfg.url}/auth/v1/${path}`, {
      method: 'POST',
      headers: this.headers(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body ?? {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(authMessage(res.status, data));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  keep(data) {
    const expiresAt = data.expires_at ? data.expires_at * 1000 : this.now() + (data.expires_in || 3600) * 1000;
    const had = this.session;
    const s = { ...(had?.user?.id === data.user?.id ? { chess: had.chess, code: had.code } : {}), access_token: data.access_token, refresh_token: data.refresh_token, expires_at: expiresAt,
      user: { id: data.user?.id, email: data.user?.email } };
    this.session = s;
    return s;
  }

  // Resolves { session } when signed in, or { confirm: true } when the project asks new
  // accounts to confirm their email first.
  async signUp(email, password) {
    const data = await this.auth('signup', { email: email.trim(), password });
    if (data.access_token) return { session: this.keep(data) };
    return { confirm: true };
  }

  async signIn(email, password) {
    return this.keep(await this.auth('token?grant_type=password', { email: email.trim(), password }));
  }

  async signOut() {
    const s = this.session;
    this.session = null;
    if (s?.access_token) await this.auth('logout', {}, s.access_token).catch(() => {});
  }

  // A new recovery key for the signed-in player (supabase/recovery.sql). It is told once and never
  // saved here; the key before it stops working.
  async makeKey() {
    try {
      return (await this.rest('rpc/make_recovery_key', { method: 'POST', body: {}, answer: true })).key;
    } catch (err) {
      if (err.status === 404) err.message = NO_KEYS;
      else if (err.status) err.message = `No new key was made: the account service answered with an error (${err.status}). Try again in a minute.`;
      throw err;
    }
  }

  // Signed out with the password forgotten: the key gives a new one. Resolves with the next key.
  async resetPassword(email, key, password) {
    const res = await this.fetch(`${this.cfg.url}/rest/v1/rpc/reset_password`, {
      method: 'POST',
      headers: this.headers(null, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ address: email.trim(), recovery_key: key, new_password: password }),
    });
    const r = await res.json().catch(() => ({}));
    if (res.status === 404) throw new Error(NO_KEYS);
    if (!res.ok) throw new Error(`The password was not changed: the account service answered with an error (${res.status}). Try again in a minute.`);
    if (!r.key) throw new Error(RESET_ERRORS[r.error] || 'That did not work. Try again.');
    return r.key;
  }

  // Connected chess accounts (supabase/connect.sql). Each call resolves with the list as it is now.
  async chess(fn, body = {}) {
    let r;
    try {
      r = await this.rest(`rpc/${fn}`, { method: 'POST', body, answer: true });
    } catch (err) {
      if (err.status === 404) err.message = 'Connecting chess accounts is not turned on for this site yet.';
      else if (err.status) err.message = `The account service answered with an error (${err.status}). Try again in a minute.`;
      throw err;
    }
    if (r?.error) throw Object.assign(new Error(CONNECT_ERRORS[r.error] || 'That did not work. Try again.'), { code: r.error });
    this.session = { ...this.session, chess: r?.connections || [], code: r?.code || '' };
    return this.connections;
  }
  loadConnections() { return this.chess('my_chess_accounts'); }
  connectChesscom(username) { return this.chess('connect_chesscom', { username }); }
  connectLichess(code, verifier) { return this.chess('connect_lichess', { code, verifier }); }
  disconnect(site) { return this.chess('disconnect_chess', { which: site }); }

  // Friends (supabase/friends.sql). Each call resolves with everything the Friends page shows.
  async friends(fn = 'my_friends', body = {}) {
    let r;
    try {
      r = await this.rest(`rpc/${fn}`, { method: 'POST', body, answer: true });
    } catch (err) {
      if (err.status === 404) { err.code = 'off'; err.message = 'Friends are not turned on for this site yet.'; }
      else if (err.status) err.message = `The account service answered with an error (${err.status}). Try again in a minute.`;
      throw err;
    }
    if (r?.error) throw Object.assign(new Error(FRIEND_ERRORS[r.error] || 'That did not work. Try again.'), { code: r.error });
    return r;
  }

  // Deletes the account for good. The database function (supabase/accounts.sql) removes the
  // sign-in, every row the player saved and every puzzle they shared while signed in. Only then is the session forgotten.
  async deleteAccount() {
    try {
      await this.rest('rpc/delete_my_account', { method: 'POST', body: {} });
    } catch (err) {
      if (err.signedOut) throw new Error('Your sign-in ran out, so nothing was deleted. Sign in again and retry.');
      if (err.status === 404) throw new Error('Deleting accounts is not turned on for this site yet, so nothing was deleted.');
      if (err.status) throw new Error(`Nothing was deleted: the account service answered with an error (${err.status}). Try again later.`);
      throw err;
    }
    this.session = null;
  }

  // A fresh access token, renewing the session when it is about to run out.
  // A refused renewal (the account was deleted, or signed out everywhere) signs this browser out.
  // It also stops sharing here: a deleted account's puzzles must not go back up without an owner.
  async token({ force = false } = {}) {
    const s = this.session;
    if (!s) throw new Error('Not signed in.');
    if (!force && s.expires_at - this.now() > 60000) return s.access_token;
    try {
      return this.keep(await this.auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token })).access_token;
    } catch (err) {
      if (err.status >= 400 && err.status < 500) { this.session = null; this.storage.removeItem(SHARE_KEY); err.signedOut = true; }
      throw err;
    }
  }

  async rest(path, { method = 'GET', body, prefer, answer = method === 'GET' } = {}, retried = false) {
    const token = await this.token();
    const res = await this.fetch(`${this.cfg.url}/rest/v1/${path}`, {
      method,
      headers: this.headers(token, { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(prefer ? { Prefer: prefer } : {}) }),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.status === 401 && !retried) {
      await this.token({ force: true });
      return this.rest(path, { method, body, prefer, answer }, true);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const missing = res.status === 404 || /does not exist|schema cache/i.test(text);
      const err = new Error(missing ? 'The account tables are not set up yet (supabase/accounts.sql).' : `Sync failed (${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 || !answer ? null : res.json();
  }

  // Rows of a table changed since `since` (an ISO time, or null for all), oldest first.
  async pull(table, since = null) {
    const rows = [];
    for (let offset = 0; ; offset += PAGE) {
      const q = new URLSearchParams({ select: 'id,data,updated_at', order: 'updated_at.asc,id.asc', limit: String(PAGE), offset: String(offset) });
      if (since) q.set('updated_at', `gte.${since}`);
      const page = await this.rest(`${table}?${q}`);
      rows.push(...(page || []));
      if (!page || page.length < PAGE) return rows;
    }
  }

  // Resolves with the ids the database refused (a row too big for it, say): one bad row must not
  // keep back the others that go up with it.
  async push(table, rows) {
    const user_id = this.user?.id;
    const refused = [];
    const send = async (part) => {
      try {
        await this.rest(`${table}?on_conflict=user_id,id`, {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: part.map((r) => ({ user_id, id: r.id, data: r.data })),
        });
      } catch (err) {
        if (err.status !== 400) throw err;
        if (part.length === 1) { refused.push(part[0].id); console.warn(`Not saved to the account: ${part[0].id}`); return; }
        const half = part.length >> 1;
        await send(part.slice(0, half));
        await send(part.slice(half));
      }
    };
    for (let i = 0; i < rows.length; i += CHUNK) await send(rows.slice(i, i + CHUNK));
    return refused;
  }

  async getProfile() {
    const rows = await this.rest(`${TABLES.profile}?select=data,updated_at&limit=1`);
    return rows?.[0]?.data || null;
  }

  async putProfile(data) {
    await this.rest(`${TABLES.profile}?on_conflict=user_id`, {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: [{ user_id: this.user?.id, data }],
    });
  }
}

// The newest updated_at among rows, less the overlap, as the next download's starting point.
export function nextCursor(rows, prev = null) {
  let max = prev ? Date.parse(prev) + OVERLAP_MS : 0;
  for (const r of rows) { const t = Date.parse(r.updated_at); if (t > max) max = t; }
  return max ? new Date(max - OVERLAP_MS).toISOString() : null;
}

// One round of sync: download what changed in the account, merge it here (newer copy wins),
// then upload what changed here. `store` is js/store.js (or a stand-in in tests).
// Returns { down, up } counts.
export async function syncOnce(cloud, store) {
  const user = cloud.user;
  if (!user?.id) throw new Error('Not signed in.');
  let state = store.cloud();
  if (!state || state.user !== user.id) {
    // First sync with this account in this browser: what is here goes up unless the account has newer.
    store.setCloud({ user: user.id, cursor: {} });
    store.markAllDirty();
    state = store.cloud();
  }
  const cursor = { ...(state.cursor || {}) };
  let down = 0;
  // The profile (your puzzle rating, streak, settings) goes both ways first: it is small, and
  // trouble with one of hundreds of games must not hold it up.
  if (store.applyProfile(await cloud.getProfile())) down++;
  const mine = store.pending();
  if (mine.profile) { await cloud.putProfile(mine.profile); store.markSynced({ profile: mine.stamps.profile }); }

  for (const kind of ['p', 'g']) {
    const rows = await cloud.pull(TABLES[kind], cursor[kind] || null);
    down += store.applyRemote(kind, rows);
    cursor[kind] = nextCursor(rows, cursor[kind] || null);
  }

  const { p, g, stamps } = store.pending();
  const sent = { p: { ...stamps.p }, g: { ...stamps.g } };
  if (p.length) for (const id of await cloud.push(TABLES.p, p)) delete sent.p[id];
  if (g.length) for (const id of await cloud.push(TABLES.g, g)) delete sent.g[id];
  store.markSynced(sent);
  store.setCloud({ user: user.id, cursor, syncedAt: Date.now() });
  return { down, up: p.length + g.length + (mine.profile ? 1 : 0) };
}
