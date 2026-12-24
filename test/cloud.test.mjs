// Sign-in and cloud sync against a stand-in Supabase project (test/fake-supabase.mjs).
// Two "devices" are two copies of js/store.js, each with its own sign-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeSupabase } from './fake-supabase.mjs';

const mem = new Map();
const memStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { Cloud, syncOnce, authMessage, mailReturn, OLD_LINK, checkCredentials, nextCursor, cloudConfig, SESSION_KEY, TABLES, OVERLAP_MS } = await import('../js/cloud.js');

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
/* ---------- A forgotten password ---------- */
const visitor = (sb) => new Cloud({ cfg, fetchFn: sb.fetch, storage: memStorage() });
const forgetful = async () => {
  const sb = fakeSupabase(), phone = visitor(sb), laptop = visitor(sb);
  await phone.signUp('ben@example.com', 'secret1');
  await laptop.forgot(' ben@example.com ');
  return { sb, phone, laptop, recovery: mailReturn(sb.mails[0].link).recovery };
};
test('forgotten: the link in the email carries whose account it is', async () => {
  const { sb, recovery } = await forgetful();
  assert.equal(sb.mails.length, 1);
  assert.equal(recovery.email, 'ben@example.com');
});
test('forgotten: the new password signs in, the old one no longer does', async () => {
  const { sb, laptop, recovery } = await forgetful();
  await laptop.newPassword(recovery, 'better22');
  assert.equal(laptop.user.email, 'ben@example.com');
  await assert.rejects(visitor(sb).signIn('ben@example.com', 'secret1'), /do not match/);
  await visitor(sb).signIn('ben@example.com', 'better22');
});
test('forgotten: other devices are signed out', async () => {
  const { phone, laptop, recovery } = await forgetful();
  await laptop.newPassword(recovery, 'better22');
  await assert.rejects(phone.token({ force: true }), (e) => e.signedOut);
  assert.ok(await laptop.token({ force: true }));
});
test('forgotten: a link works once', async () => {
  const { laptop, recovery } = await forgetful();
  await laptop.newPassword(recovery, 'better22');
  await assert.rejects(laptop.newPassword(recovery, 'third333'), { message: OLD_LINK, code: 'old_link' });
});
test('forgotten, then remembered: choosing the same password just signs in', async () => {
  const { laptop, recovery } = await forgetful();
  await laptop.newPassword(recovery, 'secret1');
  assert.equal(laptop.user.email, 'ben@example.com');
});
test('forgotten: too short a new password changes nothing', async () => {
  const { sb, laptop, recovery } = await forgetful();
  await assert.rejects(laptop.newPassword(recovery, 'abc'), /longer password/);
  assert.equal(laptop.user, null);
  await visitor(sb).signIn('ben@example.com', 'secret1');
});
test('forgotten: an address without an account gets the same answer and no email', async () => {
  const sb = fakeSupabase();
  await visitor(sb).forgot('nobody@example.com');
  assert.equal(sb.mails.length, 0);
});
test('forgotten: too many emails, or no email service yet, is said to be that', async () => {
  const sb = fakeSupabase();
  sb.mailLimit = true;
  await assert.rejects(visitor(sb).forgot('ben@example.com'), /Too many emails/);
  sb.mailLimit = false; sb.noMail = true;
  await assert.rejects(visitor(sb).forgot('ben@example.com'), /cannot send email yet/);
});
test('message: the email service refused', () => assert.match(authMessage(500, { msg: 'Error sending recovery email' }), /could not be sent/));
for (const [hash, want, why] of [
  ['', null, 'no link'], ['#train', null, 'a page of the site'], ['#p/abc', null, 'a shared puzzle'],
  ['#access_token=x&type=signup', { confirmed: true }, 'a confirmed email'],
  ['#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', { error: OLD_LINK }, 'an old link'],
  ['#error=server_error&error_description=Something+broke', { error: 'Something broke.' }, 'another error'],
  ['#access_token=junk&type=recovery', { error: OLD_LINK }, 'a damaged link'],
]) test(`the link in an email: ${why}`, () => assert.deepEqual(mailReturn(hash), want));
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
