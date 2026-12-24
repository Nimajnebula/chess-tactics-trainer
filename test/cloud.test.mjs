// Sign-in and cloud sync against a stand-in Supabase project (test/fake-supabase.mjs).
// Two "devices" are two copies of js/store.js, each with its own sign-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeSupabase } from './fake-supabase.mjs';

const mem = new Map();
const memStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { Cloud, syncOnce, authMessage, RESET_ERRORS, checkCredentials, nextCursor, cloudConfig, SESSION_KEY, TABLES, OVERLAP_MS } = await import('../js/cloud.js');

const cfg = { url: 'https://demo.supabase.co', key: 'sb_publishable_test' };
let devices = 0;
// A fresh device: its own store module and its own sign-in storage.
async function device(sb) {
  const store = await import(`../js/store.js?device=${++devices}`);
  store.resetLocal();
  const cloud = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
  return { store, cloud, sync: () => syncOnce(cloud, store) };
}
const P = (id, extra = {}) => ({ id, gameId: id.split('#')[0], category: 'blunder', fen: 'x', solution: ['e2e4'], ...extra });
const rows = (sb, table, uid) => sb.tables[table].filter((r) => !uid || r.user_id === uid);

/* ---------- Settings and messages ---------- */
test('cloud is off without a URL or key', () => {
  assert.equal(cloudConfig('', 'k'), null);
  assert.equal(cloudConfig('https://x.supabase.co', ''), null);
});
test('cloud config drops a trailing slash', () => assert.deepEqual(cloudConfig('https://x.supabase.co/', 'k'), { url: 'https://x.supabase.co', key: 'k' }));
test('the site is set up with Ben\'s Supabase project', () => assert.ok(cloudConfig()?.url.startsWith('https://')));
test('a Cloud without settings is not enabled', () => assert.equal(new Cloud({ cfg: null, storage: memStorage() }).enabled, false));

test('message: wrong password', () => assert.match(authMessage(400, { error_code: 'invalid_credentials' }), /do not match/));
test('message: unconfirmed email', () => assert.match(authMessage(400, { msg: 'Email not confirmed' }), /not been confirmed/));
test('message: account exists', () => assert.match(authMessage(422, { msg: 'User already registered' }), /Sign in instead/));
test('message: weak password', () => assert.match(authMessage(422, { error_code: 'weak_password' }), /longer password/));
test('message: bad email', () => assert.match(authMessage(400, { error_code: 'validation_failed' }), /email address/));
test('message: sign-ups off', () => assert.match(authMessage(422, { msg: 'Signups not allowed for this instance' }), /turned off/));
test('message: rate limit', () => assert.match(authMessage(429, {}), /Wait a minute/));
test('message: anything else keeps the server text', () => assert.equal(authMessage(500, { msg: 'Database error' }), 'Database error'));
test('message: no text at all gives the status', () => assert.equal(authMessage(503), 'Sign-in failed (503).'));

test('credentials: an email is needed', () => assert.match(checkCredentials('ben', 'secret1'), /email/));
test('credentials: short passwords are refused', () => assert.match(checkCredentials('ben@example.com', '123'), /6 characters/));
test('credentials: good ones pass', () => assert.equal(checkCredentials(' ben@example.com ', 'secret1'), null));

test('cursor: none without rows', () => assert.equal(nextCursor([]), null));
test('cursor: the newest row less the overlap', () => {
  const t = Date.UTC(2026, 11, 17, 12);
  assert.equal(nextCursor([{ updated_at: new Date(t - 5000).toISOString() }, { updated_at: new Date(t).toISOString() }]), new Date(t - OVERLAP_MS).toISOString());
});
test('cursor: stays put when nothing new came', () => {
  const prev = '2026-12-17T11:00:00.000Z';
  assert.equal(nextCursor([], prev), prev);
});

/* ---------- Signing in ---------- */
test('creating an account signs in and saves the session', async () => {
  const sb = fakeSupabase();
  const storage = memStorage();
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage });
  const r = await c.signUp(' ben@example.com ', 'secret1');
  assert.ok(r.session.access_token);
  assert.equal(c.user.email, 'ben@example.com');
  assert.ok(JSON.parse(storage.getItem(SESSION_KEY)).refresh_token);
});
test('the password never goes into saved storage', async () => {
  const sb = fakeSupabase();
  const storage = memStorage();
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage });
  await c.signUp('ben@example.com', 'hunter22');
  assert.doesNotMatch(storage.getItem(SESSION_KEY), /hunter22/);
});
test('when email confirmation is on, sign-up asks for it', async () => {
  const sb = fakeSupabase({ confirmEmail: true });
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
  assert.deepEqual(await c.signUp('ben@example.com', 'secret1'), { confirm: true });
  assert.equal(c.user, null);
  await assert.rejects(c.signIn('ben@example.com', 'secret1'), /not been confirmed/);
});
/* ---------- Recovery keys (supabase/recovery.sql) ---------- */
const visitor = (sb) => new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
const withKey = async () => {
  const sb = fakeSupabase(), phone = visitor(sb);
  await phone.signUp('ben@example.com', 'secret1');
  return { sb, phone, key: await phone.makeKey() };
};
test('key: it gives a new password, and the old one no longer works', async () => {
  const { sb, key } = await withKey();
  await visitor(sb).resetPassword(' ben@example.com ', key.toLowerCase().replace('-', ' '), 'better22');
  await assert.rejects(visitor(sb).signIn('ben@example.com', 'secret1'), /do not match/);
  await visitor(sb).signIn('ben@example.com', 'better22');
});
test('key: used once, and the next one works', async () => {
  const { sb, key } = await withKey();
  const next = await visitor(sb).resetPassword('ben@example.com', key, 'better22');
  assert.notEqual(next, key);
  await assert.rejects(visitor(sb).resetPassword('ben@example.com', key, 'third333'), { message: RESET_ERRORS.wrong });
  await visitor(sb).resetPassword('ben@example.com', next, 'third333');
});
test('key: other devices are signed out', async () => {
  const { sb, phone, key } = await withKey();
  await visitor(sb).resetPassword('ben@example.com', key, 'better22');
  await assert.rejects(phone.token({ force: true }), (e) => e.signedOut);
});
test('key: a wrong key and an unknown email get the same answer', async () => {
  const { sb, key } = await withKey();
  await assert.rejects(visitor(sb).resetPassword('ben@example.com', 'nope', 'better22'), { message: RESET_ERRORS.wrong });
  await assert.rejects(visitor(sb).resetPassword('eve@example.com', key, 'better22'), { message: RESET_ERRORS.wrong });
});
test('key: a new one replaces the old one', async () => {
  const { sb, phone, key } = await withKey();
  await phone.makeKey();
  await assert.rejects(visitor(sb).resetPassword('ben@example.com', key, 'better22'), { message: RESET_ERRORS.wrong });
});
test('key: it is not saved with the session', async () => {
  const sb = fakeSupabase(), storage = memStorage(), c = new Cloud({ cfg, fetchFn: sb.fetch, storage });
  await c.signUp('ben@example.com', 'secret1');
  const key = await c.makeKey();
  assert.ok(!storage.getItem(SESSION_KEY).includes(key));
});
test('key: before the script is run, it says so', async () => {
  const { sb, phone } = await withKey();
  sb.noKeys = true;
  await assert.rejects(phone.makeKey(), /not turned on/);
  await assert.rejects(visitor(sb).resetPassword('ben@example.com', 'x', 'better22'), /not turned on/);
});
test('a second sign-up with the same email is refused', async () => {
  const sb = fakeSupabase();
  await new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() }).signUp('ben@example.com', 'secret1');
  await assert.rejects(new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() }).signUp('ben@example.com', 'other12'), /Sign in instead/);
});
test('signing in with the right password works', async () => {
  const sb = fakeSupabase();
  await new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() }).signUp('ben@example.com', 'secret1');
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
  await c.signIn('ben@example.com', 'secret1');
  assert.equal(c.user.email, 'ben@example.com');
});
test('signing in with the wrong password says so', async () => {
  const sb = fakeSupabase();
  await new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() }).signUp('ben@example.com', 'secret1');
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
  await assert.rejects(c.signIn('ben@example.com', 'wrong12'), /do not match/);
  assert.equal(c.user, null);
});
test('requests carry the public key and the session token', async () => {
  const sb = fakeSupabase();
  const seen = [];
  const c = new Cloud({ cfg, storage: memStorage(), fetchFn: (url, init) => { seen.push(init.headers); return sb.fetch(url, init); } });
  await c.signUp('ben@example.com', 'secret1');
  await c.getProfile();
  assert.equal(seen[0].apikey, cfg.key);
  assert.equal(seen[1].Authorization, `Bearer ${c.session.access_token}`);
});
test('an expiring session is renewed before use', async () => {
  const sb = fakeSupabase();
  let t = Date.now();
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage(), now: () => t });
  await c.signUp('ben@example.com', 'secret1');
  const first = c.session.access_token;
  t += 3600 * 1000;
  const tok = await c.token();
  assert.notEqual(tok, first);
});
test('a refused renewal signs the browser out', async () => {
  const sb = fakeSupabase();
  let t = Date.now();
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage(), now: () => t });
  await c.signUp('ben@example.com', 'secret1');
  sb.tokens.clear();
  c.session = { ...c.session, refresh_token: 'gone' };
  t += 3600 * 1000;
  await assert.rejects(c.token(), (e) => e.signedOut === true);
  assert.equal(c.user, null);
});
test('a rejected token is renewed once and the request repeated', async () => {
  const sb = fakeSupabase();
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
  await c.signUp('ben@example.com', 'secret1');
  sb.tokens.clear(); // the server forgot the access token (it ran out early)
  assert.equal(await c.getProfile(), null);
});
test('signing out forgets the session', async () => {
  const sb = fakeSupabase();
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
  await c.signUp('ben@example.com', 'secret1');
  await c.signOut();
  assert.equal(c.user, null);
  assert.ok(sb.log.some((l) => l.path === '/auth/v1/logout'));
});
test('a missing table explains the setup step', async () => {
  const sb = fakeSupabase();
  delete sb.tables.user_profiles;
  const c = new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
  await c.signUp('ben@example.com', 'secret1');
  await assert.rejects(c.getProfile(), /accounts\.sql/);
});
test('syncing while signed out is refused', async () => {
  const sb = fakeSupabase();
  const d = await device(sb);
  await assert.rejects(d.sync(), /Not signed in/);
});

/* ---------- Syncing between devices ---------- */
async function twoDevices() {
  const sb = fakeSupabase();
  const a = await device(sb), b = await device(sb);
  await a.cloud.signUp('ben@example.com', 'secret1');
  await b.cloud.signIn('ben@example.com', 'secret1');
  return { sb, a, b };
}

test('first sign-in uploads the puzzles already in this browser', async () => {
  const { sb, a } = await twoDevices();
  a.store.addGame('g1', [P('g1#10'), P('g1#20')], { found: [] });
  const r = await a.sync();
  assert.equal(rows(sb, TABLES.p).length, 2);
  assert.equal(rows(sb, TABLES.g).length, 1);
  assert.ok(r.up >= 3);
});
test('another device signed in to the account gets them', async () => {
  const { a, b } = await twoDevices();
  a.store.addGame('g1', [P('g1#10'), P('g1#20')], { found: [], sk: { v: 1 } });
  await a.sync();
  await b.sync();
  assert.deepEqual(b.store.all().map((p) => p.id).sort(), ['g1#10', 'g1#20']);
  assert.ok(b.store.hasGame('g1'), 'the game counts as analyzed there too');
});
test('progress on one device reaches the other', async () => {
  const { a, b } = await twoDevices();
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  await a.sync(); await b.sync();
  b.store.record('g1#10', true);
  await b.sync(); await a.sync();
  assert.equal(a.store.get('g1#10').solved, 1);
  assert.equal(a.store.get('g1#10').box, 1);
});
test('a deleted puzzle is deleted on the other device', async () => {
  const { a, b } = await twoDevices();
  a.store.addGame('g1', [P('g1#10'), P('g1#20')], { found: [] });
  await a.sync(); await b.sync();
  a.store.remove('g1#10');
  await a.sync(); await b.sync();
  assert.deepEqual(b.store.all().map((p) => p.id), ['g1#20']);
});
test('deleting all puzzles empties the account and the other devices', async () => {
  const { sb, a, b } = await twoDevices();
  a.store.addGame('g1', [P('g1#10'), P('g1#20')], { found: [] });
  await a.sync(); await b.sync();
  a.store.clearAll();
  await a.sync(); await b.sync();
  assert.equal(b.store.all().length, 0);
  assert.equal(b.store.games().length, 0);
  assert.ok(rows(sb, TABLES.p).every((r) => r.data.deleted));
});
test('the newer of two changes to one puzzle wins', async () => {
  const { a, b } = await twoDevices();
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  await a.sync(); await b.sync();
  a.store.record('g1#10', false);
  await new Promise((r) => setTimeout(r, 5));
  b.store.record('g1#10', true); // later
  await a.sync(); await b.sync(); await a.sync();
  assert.equal(a.store.get('g1#10').solved, 1);
  assert.equal(b.store.get('g1#10').solved, 1);
});
test('a change made offline is kept when older copies come down', async () => {
  const { a, b } = await twoDevices();
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  await a.sync(); await b.sync();
  b.store.record('g1#10', true); // not synced yet
  await a.sync(); await b.sync();
  assert.equal(b.store.get('g1#10').solved, 1);
  await a.sync();
  assert.equal(a.store.get('g1#10').solved, 1);
});
test('linked accounts and settings follow the player', async () => {
  const { a, b } = await twoDevices();
  a.store.setAccount('lichess', { user: 'BenPlays', linkedAt: 1 });
  a.store.setAutoCheck(false);
  await a.sync(); await b.sync();
  assert.equal(b.store.accounts().lichess.user, 'BenPlays');
  assert.equal(b.store.autoCheck(), false);
});
test('review days from both devices are kept for the streak', async () => {
  const { a, b } = await twoDevices();
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  a.store.record('g1#10', true);
  await a.sync();
  b.store.applyProfile({ days: ['2026-12-01'], mt: 0 });
  await b.sync();
  assert.ok(b.store.reviewDays().includes('2026-12-01'));
  assert.ok(b.store.reviewDays().length >= 2);
});
test('signing in on a device with its own puzzles keeps both sets', async () => {
  const sb = fakeSupabase();
  const a = await device(sb), b = await device(sb);
  a.store.addGame('ga', [P('ga#1')], { found: [] });
  b.store.addGame('gb', [P('gb#1')], { found: [] });
  await a.cloud.signUp('ben@example.com', 'secret1');
  await a.sync();
  await b.cloud.signIn('ben@example.com', 'secret1');
  await b.sync(); await a.sync();
  assert.deepEqual(a.store.all().map((p) => p.id).sort(), ['ga#1', 'gb#1']);
  assert.deepEqual(b.store.all().map((p) => p.id).sort(), ['ga#1', 'gb#1']);
});
test('two players never see each other\'s puzzles', async () => {
  const sb = fakeSupabase();
  const a = await device(sb), b = await device(sb);
  await a.cloud.signUp('ben@example.com', 'secret1');
  await b.cloud.signUp('sam@example.com', 'secret2');
  a.store.addGame('ga', [P('ga#1')], { found: [] });
  await a.sync(); await b.sync();
  assert.equal(b.store.all().length, 0);
  assert.ok(rows(sb, TABLES.p).every((r) => r.user_id === a.cloud.user.id));
});
test('a second sync with nothing new uploads nothing', async () => {
  const { a } = await twoDevices();
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  await a.sync();
  const r = await a.sync();
  assert.equal(r.up, 0);
});
test('later syncs only download rows changed since the last one', async () => {
  const { sb, a } = await twoDevices();
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  await a.sync(); await a.sync(); await a.sync(); // the second sync sees its own upload
  const gets = sb.log.filter((l) => l.method === 'GET' && l.path.startsWith('/rest/v1/user_puzzles'));
  assert.doesNotMatch(gets[0].path, /updated_at=gte/);
  assert.match(gets.at(-1).path, /updated_at=gte/);
});
test('a change made during an upload is uploaded next time', async () => {
  const { sb, a } = await twoDevices();
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  const out = a.store.pending();
  a.store.record('g1#10', true); // after the snapshot
  a.store.markSynced(out.stamps);
  assert.equal(a.store.pending().p.length, 1);
  await a.sync();
  assert.equal(rows(sb, TABLES.p)[0].data.solved, 1);
});
test('many rows are uploaded in parts and downloaded in pages', async () => {
  const { sb, a, b } = await twoDevices();
  const ps = Array.from({ length: 1205 }, (_, i) => P(`g1#${i}`));
  a.store.addGame('g1', ps, { found: [] });
  await a.sync();
  const posts = sb.log.filter((l) => l.method === 'POST' && l.path.startsWith('/rest/v1/user_puzzles'));
  assert.equal(posts.length, 7);
  await b.sync();
  assert.equal(b.store.all().length, 1205);
});
test('restoring a backup while signed in uploads it', async () => {
  const { sb, a } = await twoDevices();
  await a.sync();
  a.store.importJson(JSON.stringify({ puzzles: { 'g9#1': { ...P('g9#1'), box: 2, due: 0, attempts: 3, solved: 2, added: 5 } }, analysed: {}, games: {} }));
  await a.sync();
  assert.equal(rows(sb, TABLES.p).length, 1);
  assert.equal(a.store.cloud().user, a.cloud.user.id, 'still signed in after the restore');
});
test('the master-game puzzles of old saves are not brought down', async () => {
  const { a } = await twoDevices();
  await a.sync();
  assert.equal(a.store.applyRemote('p', [{ id: 'm1', data: { id: 'm1', category: 'master', mt: 5 } }]), 0);
  assert.equal(a.store.all().length, 0);
});
test('signing in to a different account starts over', async () => {
  const sb = fakeSupabase();
  const a = await device(sb);
  await a.cloud.signUp('ben@example.com', 'secret1');
  a.store.addGame('g1', [P('g1#10')], { found: [] });
  await a.sync();
  await a.cloud.signOut();
  a.store.resetLocal();
  assert.equal(a.store.all().length, 0, 'signing out empties this browser');
  assert.equal(a.store.cloud(), null);
  await a.cloud.signUp('sam@example.com', 'secret2');
  await a.sync();
  assert.equal(a.store.all().length, 0, 'Sam does not get Ben\'s puzzles');
});

/* ---------- One puzzle rating on every device ---------- */
const DAY = '2026-12-24';
const play = (d, solved = true, opp = 1500) => d.store.addRatedTry({ opp, solved, day: DAY });
const pause = () => new Promise((r) => setTimeout(r, 3));
const same = (a, b, n) => { assert.deepEqual(a.store.puzzleRating(), b.store.puzzleRating()); assert.equal(a.store.puzzleRating().n, n); };
async function phoneAndLaptop() {
  const sb = fakeSupabase(), phone = await device(sb), laptop = await device(sb);
  await phone.cloud.signUp('ben@example.com', 'secret1');
  await laptop.cloud.signIn('ben@example.com', 'secret1');
  return { sb, phone, laptop };
}
test('rating: a try still goes up when another device saved its profile later', async () => {
  const { phone, laptop } = await phoneAndLaptop();
  play(phone); await phone.sync(); await laptop.sync();
  play(phone); await pause();
  laptop.store.setAccount('lichess', { user: 'x' }); await laptop.sync();
  await phone.sync(); await laptop.sync();
  same(phone, laptop, 2);
});
test('rating: devices that already differ for that reason come together, with old saved ratings', async () => {
  const { sb, phone, laptop } = await phoneAndLaptop();
  const old = (n, mt) => ({ r: 1500 + n, rd: 90, vol: 0.06, n, wins: n, hist: [[DAY, 1500 + n]], mt });
  laptop.store.setPuzzleRating(old(10, 100)); await laptop.sync();
  await phone.sync();
  phone.store.setPuzzleRating(old(14, 200));
  phone.store.markSynced(phone.store.pending().stamps); // the old code forgot to upload it
  await pause(); laptop.store.setAutoCheck(true); await laptop.sync();
  await phone.sync(); await laptop.sync();
  same(phone, laptop, 14);
  assert.equal(sb.tables.user_profiles[0].data.rating.n, 14);
  assert.equal(JSON.parse(laptop.store.exportJson()).ratingAside.n, 10, 'the other one is kept');
});
test('rating: puzzles played on both devices before either synced all count, once', async () => {
  const { phone, laptop } = await phoneAndLaptop();
  play(phone); await phone.sync(); await laptop.sync();
  for (const ok of [true, false, true]) play(phone, ok);
  for (const ok of [false, true]) play(laptop, ok, 1700);
  for (let i = 0; i < 3; i++) { await laptop.sync(); await phone.sync(); }
  same(phone, laptop, 6);
  assert.equal(phone.store.puzzleRating().wins, 4);
});
test('rating: two devices saving at the same moment lose nothing', async () => {
  const { phone, laptop } = await phoneAndLaptop();
  play(phone); await phone.sync(); await laptop.sync();
  play(phone); play(laptop);
  await Promise.all([phone.sync(), laptop.sync()]);
  for (let i = 0; i < 2; i++) { await phone.sync(); await laptop.sync(); }
  same(phone, laptop, 3);
});
test('rating: an upload whose answer got lost is not counted twice', async () => {
  const { phone, laptop } = await phoneAndLaptop();
  play(phone);
  const put = phone.cloud.putProfile.bind(phone.cloud);
  phone.cloud.putProfile = async (d) => { await put(d); throw new TypeError('offline'); };
  await assert.rejects(phone.sync());
  phone.cloud.putProfile = put;
  play(laptop); await laptop.sync();
  await phone.sync(); await laptop.sync();
  same(phone, laptop, 2);
});
test('rating: played before signing in, it joins the account\'s', async () => {
  const sb = fakeSupabase(), phone = await device(sb), laptop = await device(sb);
  await phone.cloud.signUp('ben@example.com', 'secret1');
  play(phone); play(phone); await phone.sync();
  play(laptop); await laptop.cloud.signIn('ben@example.com', 'secret1');
  await laptop.sync(); await phone.sync();
  same(phone, laptop, 3);
});
test('rating: a restart reaches the other device, whose older tries stay gone', async () => {
  const { phone, laptop } = await phoneAndLaptop();
  play(phone); await phone.sync(); await laptop.sync();
  play(laptop); await pause();
  phone.store.clearAll(); await phone.sync();
  await laptop.sync(); await phone.sync();
  assert.equal(phone.store.puzzleRating(), null);
  assert.equal(laptop.store.puzzleRating(), null);
  play(laptop); await laptop.sync(); await phone.sync();
  same(phone, laptop, 1);
});
test('rating: a backup opened on another device does not make the two look like one', async () => {
  const { phone, laptop } = await phoneAndLaptop();
  play(phone); await phone.sync();
  await pause(); laptop.store.importJson(phone.store.exportJson()); await laptop.sync(); await phone.sync();
  play(phone); play(laptop);
  for (let i = 0; i < 2; i++) { await phone.sync(); await laptop.sync(); }
  same(phone, laptop, 3);
});
test('rating: a settled account does not keep saving', async () => {
  const { sb, phone, laptop } = await phoneAndLaptop();
  play(phone); await phone.sync(); await laptop.sync(); await phone.sync();
  const puts = () => sb.log.filter((x) => x.method === 'POST' && x.path.includes('user_profiles')).length, n = puts();
  for (let i = 0; i < 3; i++) { await laptop.sync(); await phone.sync(); }
  assert.equal(puts(), n);
});
test('rating: it still syncs when the database refuses a game, and so does everything else', async () => {
  const { sb, phone, laptop } = await phoneAndLaptop();
  const big = (url, init) => (init?.method === 'POST' && /user_games/.test(url) && init.body.includes('"id":"big"')
    ? Promise.resolve(new Response('{"code":"23514","message":"violates check constraint"}', { status: 400 })) : sb.fetch(url, init));
  phone.cloud.fetch = big;
  play(phone);
  for (const id of ['g1', 'big', 'g2']) phone.store.addGame(id, [P(`${id}#1`)], { found: [], sk: {} });
  await phone.sync(); await laptop.sync();
  same(phone, laptop, 1);
  assert.deepEqual(laptop.store.games().map((g) => g.id).sort(), ['g1', 'g2']);
  assert.deepEqual(Object.keys(phone.store.pending().stamps.g), ['big'], 'the refused one is tried again');
});
test('rating: it goes up before the games, so trouble with them can not hold it back', async () => {
  const { sb, phone, laptop } = await phoneAndLaptop();
  phone.cloud.fetch = (url, init) => (/user_games/.test(url) ? Promise.resolve(new Response('{}', { status: 500 })) : sb.fetch(url, init));
  play(phone);
  await assert.rejects(phone.sync(), /500/);
  await laptop.sync();
  same(phone, laptop, 1);
});
