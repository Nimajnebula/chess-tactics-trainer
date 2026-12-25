// The community numbers: one line at the bottom of Today with the puzzles solved here, the ones
// players shared from their games, who is online and, once enough players qualify, how their ratings
// changed. The counting is done by the database (supabase/community.sql); until that is set up, or
// when it can't be reached, there is no line and nothing else changes.
import { sharedConfig } from './shared.js';

export const BEAT_MS = 60000; // how often a page in view calls; the database forgets a player 2 minutes after the last call
export const IDLE_MS = 5 * 60000; // with no click, key or touch for this long, a player is not active
export const SOLVES_KEY = 'tactics-trainer.solves'; // solved here and not counted yet
export const MAX_SENT = 50; // the most the database takes at once
// Online shows from this many on: a lone "1 online" is mostly just you.
export const MIN_ONLINE = 2;
export const LABEL = 'Community stats'; // over the numbers (in front of them on a phone), so nobody takes them for their own

const waiting = (storage) => Math.max(0, Math.floor(+storage.getItem(SOLVES_KEY)) || 0);

// A puzzle was solved without help. It goes up with the next call.
export function countSolve(storage = globalThis.localStorage) {
  try { storage.setItem(SOLVES_KEY, String(waiting(storage) + 1)); } catch {}
}

const ask = (cfg, fn, body, token, fetchFn, more = {}) => fetchFn(`${cfg.url}/rest/v1/rpc/${fn}`, {
  method: 'POST',
  headers: { apikey: cfg.key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body), ...more,
});

// Tells what was solved here. token and page (a random number for this open page): only for a
// signed-in player who is active, and then the account counts as online. Resolves with the
// numbers, or null when they are not turned on.
export async function callNumbers(cfg, { fetchFn = fetch, storage = globalThis.localStorage, token = null, page = null } = {}) {
  let n = 0;
  try {
    n = Math.min(MAX_SENT, waiting(storage));
    if (n) storage.setItem(SOLVES_KEY, String(waiting(storage) - n)); // taken now, so another tab can't send them too
  } catch { n = 0; }
  const putBack = () => { try { if (n) storage.setItem(SOLVES_KEY, String(waiting(storage) + n)); } catch {} };
  let res;
  try {
    const call = (t) => ask(cfg, 'site_numbers', { browser: t ? page : null, just_solved: n }, t, fetchFn);
    res = await call(token);
    if (res.status === 401 && token) res = await call(null); // the sign-in ran out
  } catch (err) { putBack(); throw err; }
  // Not turned on yet: turning it on counts what is saved in the accounts, so these would count twice.
  if (res.status === 404) return null;
  if (!res.ok) { putBack(); throw new Error(`Community numbers: HTTP ${res.status}`); }
  return cleanNumbers(await res.json());
}

const whole = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
export function cleanNumbers(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  return { online: whole(x.online), solved: whole(x.solved), shared: whole(x.shared), change: Number.isFinite(x.change) ? Math.round(x.change) : null };
}

// The parts of the line, the most telling first: a phone has room for one row, and leaves out
// what doesn't fit in it (css/app.css). A number that says nothing yet is left out.
export function numbersText(x) {
  if (!x) return [];
  const n = (v) => v.toLocaleString('en-US');
  const s = (v) => (v === 1 ? '' : 's');
  const c = x.change;
  return [
    x.solved ? `${n(x.solved)} puzzle${s(x.solved)} solved` : '',
    x.shared ? `${n(x.shared)} shared` : '',
    x.online >= MIN_ONLINE ? `${n(x.online)} online` : '',
    c == null ? '' : c === 0 ? 'Ratings stayed the same on average in the first month'
      : `Players ${c > 0 ? 'gained' : 'lost'} ${n(Math.abs(c))} rating point${s(Math.abs(c))} on average in their first month`,
  ].filter(Boolean);
}

// Only the site itself counts: a copy opened on someone's own machine, to test or change it, must not
// add players and solved puzzles to the real numbers. test/e2e-community.mjs asks for them anyway.
export const COUNT_KEY = 'tactics-trainer.count-here';
export function countsHere(host = globalThis.location?.hostname, storage = globalThis.localStorage) {
  if (!/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0|)$/.test(host ?? '')) return true;
  try { return storage.getItem(COUNT_KEY) === '1'; } catch { return false; }
}

// box: where the line goes. token(): resolves with the signed-in player's token, or null. Calls once
// at the start, then every minute while the page is in view, and says so when a player leaves.
export function initCommunity(box, { cfg = sharedConfig(), doc = document, now = () => Date.now(), here = countsHere(), token = async () => null, fetchFn = fetch, ...more } = {}) {
  if (!cfg || !here) return;
  const page = crypto.randomUUID(); // this open page: made anew each time and saved nowhere
  let last = -Infinity, active = now(), off = false;
  let online = null; // the token this page counts as online with
  const beat = async () => {
    if (off || doc.hidden || now() - last < BEAT_MS - 1000) return;
    last = now();
    try {
      const t = now() - active < IDLE_MS ? await token().catch(() => null) : null;
      if (doc.hidden) { last = -Infinity; return; } // left in the meantime
      online = t;
      const x = await callNumbers(cfg, { ...more, fetchFn, token: t, page });
      if (!x) { off = true; return; }
      // Words a phone leaves out, to keep it all in one row. Only our own words and numbers are in here.
      const el = (tag, text) => Object.assign(doc.createElement(tag), { innerHTML: text.replace(/ (puzzles?|stats)$| (puzzles?)(?= solved)/, '<em>$&</em>') });
      const parts = numbersText(x).map((w) => el('span', w));
      box.replaceChildren(...(parts.length ? [el('b', LABEL), ...parts] : []));
    } catch { /* no connection: the line stays as it is */ }
  };
  // Closed, or another tab or app in front: off at once. keepalive lets the call outlive the page.
  const leave = () => {
    if (!online) return;
    const t = online;
    online = null;
    last = -Infinity; // back on as soon as the player is back
    Promise.resolve(ask(cfg, 'site_leave', { browser: page }, t, fetchFn, { keepalive: true })).catch(() => {});
  };
  doc.addEventListener('visibilitychange', () => (doc.hidden ? leave() : (active = now(), beat())));
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) {
    doc.addEventListener(e, () => {
      const back = now() - active >= IDLE_MS;
      active = now();
      if (back) { last = -Infinity; beat(); }
    }, { passive: true });
  }
  setInterval(beat, BEAT_MS);
  return beat();
}
