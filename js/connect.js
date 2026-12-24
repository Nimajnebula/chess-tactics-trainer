// Whose games may come in. On a site with sign-in (js/config.js has a database), only the player's
// own: from the Chess.com and Lichess accounts they have proved are theirs (supabase/connect.sql).
// Without a database nobody can sign in, so a typed username or a PGN is enough, as it always was.
//
// Lichess lets any site ask "who is this?": the player signs in on lichess.org and comes back
// with a one-time code (OAuth with PKCE, no permissions asked for), which the database trades in.
import * as store from './store.js';
import { Cloud } from './cloud.js';
import { provenAccounts } from './accounts.js';
import { OLD_HOMES } from './address.js';

export const cloud = new Cloud();
export const ownGamesOnly = () => cloud.enabled;

// The accounts games may come from now, in the shape of store.accounts().
export const importAccounts = () => (ownGamesOnly() ? provenAccounts(store.accounts(), cloud.user ? cloud.connections : []) : store.accounts());

// The proven usernames become the linked ones, so greetings and reports count the right games.
export function alignAccounts() {
  if (!cloud.user) return;
  for (const { site, user } of cloud.connections) {
    if (store.accounts()[site]?.user?.toLowerCase() !== user.toLowerCase()) store.setAccount(site, { user, linkedAt: Date.now() });
  }
}

/* ---------- Lichess ---------- */
export const CLIENT_ID = 'winning-side'; // any name will do, but supabase/connect.sql sends the same one
export const TRIP_KEY = 'tactics-trainer.lichess-trip';
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

// Where Lichess sends the player back to: the site's address, without a page or a query.
export const returnAddress = (here) => new URL('.', here).href.replace(/[?#].*$/, '');
export const newAddress = (here) => (returnAddress(here) === OLD_HOMES[0] ? '' : returnAddress(here));

// The lichess.org address to send the player to. What is needed on the way back waits in `storage`.
export async function lichessTrip(here, { userId, storage = sessionStorage } = {}) {
  const verifier = random(), state = random();
  storage.setItem(TRIP_KEY, JSON.stringify({ verifier, state, userId }));
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  return `https://lichess.org/oauth?${new URLSearchParams({ response_type: 'code', client_id: CLIENT_ID,
    redirect_uri: returnAddress(here), code_challenge_method: 'S256', code_challenge: challenge, state })}`;
}

// Back from Lichess: null when this visit is not that, { code, verifier }, or { error }.
// Works once. An answer this browser did not ask for, or asked for by another player, is refused.
export function lichessReturn(search, { userId, storage = sessionStorage } = {}) {
  const q = new URLSearchParams(search);
  if (!q.get('state') || !(q.get('code') || q.get('error'))) return null;
  let trip = null;
  try { trip = JSON.parse(storage.getItem(TRIP_KEY)); storage.removeItem(TRIP_KEY); } catch {}
  if (!trip || trip.state !== q.get('state') || trip.userId !== userId) return { error: 'That Lichess sign-in was not started here. Try connecting again.' };
  if (!q.get('code')) return { error: 'Lichess was not connected, because the sign-in was canceled there.' };
  return { code: q.get('code'), verifier: trip.verifier };
}
