// The community numbers: one line at the bottom of Today with the puzzles solved here, the ones
// players shared from their games, who is online and, once enough players qualify, how their ratings
// changed. The counting is done by the database (supabase/community.sql); until that is set up, or
// when it can't be reached, there is no line and nothing else changes.
import { sharedConfig } from './shared.js';

export const BEAT_MS = 120000; // how often an open page says it is here; the database counts the last 5 minutes as online
export const SOLVES_KEY = 'tactics-trainer.solves'; // solved here and not counted yet
export const VISITOR_KEY = 'tactics-trainer.visitor';
export const MAX_SENT = 50; // the most the database takes at once
// Online shows from this many on: a lone "1 online" is only ever you.
export const MIN_ONLINE = 2;
export const LABEL = 'Community stats'; // over the numbers (in front of them on a phone), so nobody takes them for their own

const waiting = (storage) => Math.max(0, Math.floor(+storage.getItem(SOLVES_KEY)) || 0);

// A puzzle was solved without help. It goes up with the next call.
export function countSolve(storage = globalThis.localStorage) {
  try { storage.setItem(SOLVES_KEY, String(waiting(storage) + 1)); } catch {}
}

// A random number for this browser, so two open tabs are one player. It is linked to nothing.
function visitor(storage) {
  let id = null;
  try { id = storage.getItem(VISITOR_KEY); } catch {}
  if (/^[0-9a-f-]{36}$/.test(id || '')) return id;
  id = crypto.randomUUID();
  try { storage.setItem(VISITOR_KEY, id); } catch {}
  return id;
}

// Says this browser is here and what it solved. Resolves with the numbers, or null when they are not turned on.
export async function callNumbers(cfg, { fetchFn = fetch, storage = globalThis.localStorage } = {}) {
  let n = 0;
  try {
    n = Math.min(MAX_SENT, waiting(storage));
    if (n) storage.setItem(SOLVES_KEY, String(waiting(storage) - n)); // taken now, so another tab can't send them too
  } catch { n = 0; }
  const putBack = () => { try { if (n) storage.setItem(SOLVES_KEY, String(waiting(storage) + n)); } catch {} };
  let res;
  try {
    res = await fetchFn(`${cfg.url}/rest/v1/rpc/site_numbers`, {
      method: 'POST',
      headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ browser: visitor(storage), just_solved: n }),
    });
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

// box: where the line goes. Calls once at the start, then every two minutes while the page is looked at.
export function initCommunity(box, { cfg = sharedConfig(), doc = document, now = () => Date.now(), ...more } = {}) {
  if (!cfg) return;
  let last = -Infinity, off = false;
  const beat = async () => {
    if (off || doc.hidden || now() - last < BEAT_MS - 1000) return;
    last = now();
    try {
      const x = await callNumbers(cfg, more);
      if (!x) { off = true; return; }
      // Words a phone leaves out, to keep it all in one row. Only our own words and numbers are in here.
      const el = (tag, text) => Object.assign(doc.createElement(tag), { innerHTML: text.replace(/ (puzzles?|stats)$| (puzzles?)(?= solved)/, '<em>$&</em>') });
      const parts = numbersText(x).map((t) => el('span', t));
      box.replaceChildren(...(parts.length ? [el('b', LABEL), ...parts] : []));
    } catch { /* no connection: the line stays as it is */ }
  };
  doc.addEventListener('visibilitychange', beat);
  setInterval(beat, BEAT_MS);
  return beat();
}
