// Unit tests for connected chess accounts: games come in only from accounts a player has proved
// are theirs, the trip to lichess.org and back, and what the database's answers turn into.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { provenAccounts, playedBy, importSources, dueSites } from '../js/accounts.js';
import { Cloud, CONNECT_ERRORS } from '../js/cloud.js';
import { fakeSupabase } from './fake-supabase.mjs';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage = memory();
const { lichessTrip, lichessReturn, newAddress, TRIP_KEY, CLIENT_ID } = await import('../js/connect.js');
const { HOME, OLD_HOMES } = await import('../js/address.js');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sql = read('supabase/connect.sql');

/* ---------- Which accounts count ---------- */
const typed = { chesscom: { user: 'Me', checkedAt: 5 }, lichess: { user: 'hikaru' } };
test('a typed username brings in nothing', () => {
  assert.deepEqual(provenAccounts(typed, []), {});
  assert.deepEqual(importSources(provenAccounts(typed, [])), []);
  assert.deepEqual(dueSites(provenAccounts(typed, []), Date.now(), true), []);
});
test('a proven one does, and keeps when it was last checked', () => assert.deepEqual(provenAccounts(typed, [{ site: 'chesscom', user: 'me' }]), { chesscom: typed.chesscom }));
test('a different name typed for the same site does not carry over', () => assert.deepEqual(provenAccounts(typed, [{ site: 'lichess', user: 'Me2' }]), { lichess: { user: 'Me2' } }));
test('unknown sites and empty names are ignored', () => assert.deepEqual(provenAccounts({}, [{ site: 'x', user: 'a' }, { site: 'lichess', user: '' }]), {}));
for (const [g, yes, why] of [
  [{ site: 'Chess.com', user: 'ME' }, true, 'your own game'],
  [{ site: 'Chess.com', user: 'hikaru' }, false, "another player's game"],
  [{ site: 'Lichess', user: 'me' }, false, 'your name on a site you have not connected'],
  [{ site: 'Chess.com' }, false, 'a game that does not say who played it'],
]) test(`shared or not: ${why}`, () => assert.equal(playedBy(g, { chesscom: { user: 'me' } }), yes));

/* ---------- To Lichess and back ---------- */
const HERE = 'https://nimajnebula.github.io/chess-tactics-trainer/';
const trip = async (here = `${HERE}#account/link`) => { const storage = memory(); const url = new URL(await lichessTrip(here, { userId: 'u1', storage })); return { storage, q: url.searchParams, url }; };
test('the trip goes to lichess.org and asks for no permissions', async () => {
  const { url, q } = await trip();
  assert.equal(url.origin + url.pathname, 'https://lichess.org/oauth');
  assert.equal(q.get('scope'), null);
  assert.equal(q.get('response_type'), 'code');
});
test('the challenge is the SHA-256 of the kept verifier', async () => {
  const { storage, q } = await trip();
  const { verifier } = JSON.parse(storage.getItem(TRIP_KEY));
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(q.get('code_challenge'), createHash('sha256').update(verifier).digest('base64url'));
});
test('Lichess at the first address: the database is not told which one', () => { assert.equal(newAddress(`${HERE}?x=1#account/link`), ''); });
test('at a new address it is, and that is the address Lichess returns to', async () => {
  const { q } = await trip('https://new.example/?a=1#account/link');
  assert.equal(q.get('redirect_uri'), 'https://new.example/');
  assert.equal(newAddress('https://new.example/#account/link'), 'https://new.example/');
});
test('every address of the site is in the database script', () => { for (const a of [HOME, ...OLD_HOMES].filter(Boolean)) assert.ok(sql.includes(`'${a}'`), a); });
for (const h of [HERE, `${HERE}index.html`, `${HERE}?x=1#settings`]) test(`from ${h} it comes back to the address in the database script`, async () => {
  const { q } = await trip(h);
  assert.equal(q.get('redirect_uri'), HERE);
  assert.ok(sql.includes(`'${HERE}'`) && sql.includes(`client_id=${CLIENT_ID}&`));
});
test('coming back gives the code and verifier, once', async () => {
  const { storage, q } = await trip();
  const back = `?code=liu_1&state=${q.get('state')}`;
  assert.equal(lichessReturn(back, { userId: 'u1', storage }).code, 'liu_1');
  assert.ok(lichessReturn(back, { userId: 'u1', storage }).error);
});
test('a made-up state, or another player signed in meanwhile, is refused', async () => {
  const a = await trip(), b = await trip();
  assert.ok(lichessReturn('?code=liu_1&state=nope', { userId: 'u1', storage: a.storage }).error);
  assert.ok(lichessReturn(`?code=liu_1&state=${b.q.get('state')}`, { userId: 'u2', storage: b.storage }).error);
});
test('canceling is said to be that', async () => { const { storage, q } = await trip(); assert.match(lichessReturn(`?error=access_denied&state=${q.get('state')}`, { userId: 'u1', storage }).error, /canceled/); });
test('an ordinary visit is not a return', () => { for (const s of ['', '?x=1', '?code=5']) assert.equal(lichessReturn(s, { storage: memory() }), null); });

/* ---------- The account's side ---------- */
const signedIn = async () => {
  const sb = fakeSupabase();
  const c = new Cloud({ cfg: { url: 'https://demo.supabase.co', key: 'k' }, fetchFn: sb.fetch, storage: memory() });
  await c.signUp('a@example.com', 'secret1');
  return { sb, c };
};
test('a new account has nothing connected and gets a code', async () => {
  const { c } = await signedIn();
  assert.deepEqual(await c.loadConnections(), []);
  assert.match(c.code, /^WS-/);
});
test('Chess.com connects once the code is in the profile', async () => {
  const { sb, c } = await signedIn();
  await c.loadConnections();
  sb.chesscom.me = 'Ohio';
  await assert.rejects(c.connectChesscom('Me'), { message: CONNECT_ERRORS.no_code });
  assert.deepEqual(c.connections, []);
  sb.chesscom.me = c.code;
  assert.deepEqual(await c.connectChesscom('Me'), [{ site: 'chesscom', user: 'me' }]);
});
test('connections outlive a renewed session, and go with it on signing out', async () => {
  const { sb, c } = await signedIn();
  sb.connect(c.user.id, 'lichess', 'Me');
  await c.loadConnections();
  await c.token({ force: true });
  assert.equal(c.connections.length, 1);
  await c.signOut();
  assert.deepEqual(c.connections, []);
});
test('another player signing in here does not inherit them', async () => {
  const { sb, c } = await signedIn();
  sb.connect(c.user.id, 'lichess', 'Me');
  await c.loadConnections();
  await c.signUp('b@example.com', 'secret2');
  assert.deepEqual(c.connections, []);
});
test('the last connected account stays', async () => {
  const { sb, c } = await signedIn();
  sb.connect(c.user.id, 'lichess', 'Me');
  await assert.rejects(c.disconnect('lichess'), { message: CONNECT_ERRORS.last_one });
});
test('before the script is run, connecting says it is not turned on', async () => {
  const { sb, c } = await signedIn();
  sb.noConnect = true;
  await assert.rejects(c.loadConnections(), /not turned on/);
});
test('every answer the script can give has words', () => {
  const codes = [...new Set([...sql.matchAll(/"error": "(\w+)"/g)].map((m) => m[1]))];
  assert.ok(codes.length >= 6);
  for (const k of codes) assert.ok(CONNECT_ERRORS[k], k);
});
test('the script never touches saved puzzles, games or profiles', () => assert.doesNotMatch(sql, /user_puzzles|user_games|user_profiles/));

/* ---------- The move of the day survives the next visit ---------- */
test('a solved move of the day is kept on loading and from the account; old master puzzles are not', async () => {
  const { cleanState, applyRemote, get } = await import('../js/store.js');
  const day = { id: 'daily:2026-12-24', category: 'master', daily: '2026-12-24', solved: 1 }, old = { id: 'm', category: 'master' };
  assert.deepEqual(Object.keys(cleanState({ puzzles: { [day.id]: day, m: old } }).puzzles), [day.id]);
  applyRemote('p', [{ id: day.id, data: { ...day, mt: 5 } }, { id: 'm', data: { ...old, mt: 5 } }]);
  assert.equal(get(day.id).solved, 1);
  assert.equal(get('m'), undefined);
});
