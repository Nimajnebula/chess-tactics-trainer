// Unit tests for the first visit, Settings and the Analysis page's account switch: which
// accounts are offered, how many games the first import takes, light and dark, and deleting
// the account.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { theme, setTheme, THEME_KEY, THEMES } from '../js/theme.js';
import { syncAccounts, playerOn } from '../js/accounts.js';
import { nameChoices, nameView, setSiteView } from '../js/sites.js';
import { Cloud } from '../js/cloud.js';
import { share, fetchAllShared } from '../js/shared.js';
import { fakeSupabase } from './fake-supabase.mjs';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* ---------- Light and dark ---------- */
test('the theme follows the device until one is picked', () => assert.equal(theme(memory()), 'auto'));
test('there are three choices', () => assert.deepEqual(THEMES.map(([k]) => k), ['auto', 'light', 'dark']));
for (const t of ['light', 'dark']) test(`${t} is saved and put on the page`, () => {
  const storage = memory(), root = { dataset: {} };
  setTheme(t, { storage, root });
  assert.equal(theme(storage), t);
  assert.equal(root.dataset.theme, t);
});
test('going back to the device clears the choice', () => {
  const storage = memory(), root = { dataset: {} };
  setTheme('dark', { storage, root });
  setTheme('auto', { storage, root });
  assert.equal(storage.getItem(THEME_KEY), null);
  assert.equal('theme' in root.dataset, false);
});
test('a damaged choice counts as none', () => { const s = memory(); s.setItem(THEME_KEY, 'purple'); assert.equal(theme(s), 'auto'); });
test('blocked storage does not break the theme', () => assert.equal(theme({ getItem() { throw new Error('blocked'); } }), 'auto'));
test('the page applies the theme before the stylesheet loads', () => {
  const at = html.indexOf(THEME_KEY);
  assert.ok(at > 0 && at < html.indexOf('rel="stylesheet"'));
});

/* ---------- The first import ---------- */
const run = async (accounts, first) => {
  const asked = {};
  const fetcher = (site) => async (user, o) => { asked[site] = { user, max: o.max, since: o.since }; };
  await syncAccounts({ accounts, force: true, first, fetchers: { chesscom: fetcher('chesscom'), lichess: fetcher('lichess') }, analyze: async () => {} });
  return asked;
};
test('the first import takes the number picked, from each site', async () => {
  const asked = await run({ chesscom: { user: 'a' }, lichess: { user: 'b' } }, 50);
  assert.deepEqual(asked, { chesscom: { user: 'a', max: 50, since: null }, lichess: { user: 'b', max: 50, since: null } });
});
test('it takes the newest games even when the account was checked before', async () => {
  assert.deepEqual((await run({ chesscom: { user: 'a', checkedAt: Date.now() } }, 10)).chesscom, { user: 'a', max: 10, since: null });
});
test('without a number, a check still only looks at games since the last one', async () => {
  const { chesscom } = await run({ chesscom: { user: 'a', checkedAt: Date.now() } }, 0);
  assert.equal(chesscom.max, 50);
  assert.ok(chesscom.since > 0);
});

/* ---------- Whose games Analysis lists ---------- */
const games = [{ id: 'g1', site: 'Lichess', user: 'imported_li' }];
test('a linked account is the name used', () => assert.equal(playerOn('chesscom', { chesscom: { user: 'Ben' } }), 'Ben'));
test('with nothing linked, the player whose games came first', () => assert.equal(playerOn('lichess', {}, games, () => 1), 'imported_li'));
test('the link wins over imported games', () => assert.equal(playerOn('lichess', { lichess: { user: 'Ben' } }, games, () => 1), 'Ben'));
test('unknown on a site never played', () => assert.equal(playerOn('chesscom', {}, games, () => 1), ''));

const both = { chesscom: { user: 'a' }, lichess: { user: 'b' } };
const withStorage = (fn) => { const had = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { value: memory(), configurable: true, writable: true }); try { fn(); } finally { Object.defineProperty(globalThis, 'localStorage', { value: had, configurable: true, writable: true }); } };
test('both linked: All games, Chess.com and Lichess', () => assert.deepEqual(nameChoices({ chesscom: 'a', lichess: 'b' }, both), ['all', 'chesscom', 'lichess']));
test('All games needs both linked', () => assert.deepEqual(nameChoices({ chesscom: 'a', lichess: 'b' }, { chesscom: both.chesscom }), ['chesscom', 'lichess']));
test('one name: nothing to pick', () => assert.deepEqual(nameChoices({ chesscom: '', lichess: 'b' }, { lichess: both.lichess }), ['lichess']));
test('no name: no list', () => assert.equal(nameView({ chesscom: '', lichess: '' }, {}), null));
test('it opens on Chess.com', () => withStorage(() => assert.equal(nameView({ chesscom: 'a', lichess: 'b' }, both), 'chesscom')));
test('or on Lichess when that is the only one linked', () => withStorage(() => assert.equal(nameView({ chesscom: 'x', lichess: 'b' }, { lichess: both.lichess }), 'lichess')));
test('the pick is shared with the Your play pages', () => withStorage(() => { setSiteView('all'); assert.equal(nameView({ chesscom: 'a', lichess: 'b' }, both), 'all'); }));
test('a pick that is no longer offered is ignored', () => withStorage(() => { setSiteView('all'); assert.equal(nameView({ chesscom: 'a', lichess: 'b' }, { chesscom: both.chesscom }), 'chesscom'); }));

/* ---------- Deleting the account ---------- */
const device = async (sb, email = 'a@b.co') => {
  const c = new Cloud({ cfg: { url: 'https://demo.supabase.co', key: 'k' }, fetchFn: sb.fetch, storage: memory() });
  if (sb.users.has(email)) await c.signIn(email, 'secret1'); else await c.signUp(email, 'secret1');
  return c;
};
test('deleting removes the sign-in and every row, and signs out', async () => {
  const sb = fakeSupabase(), c = await device(sb);
  await c.push('user_puzzles', [{ id: 'p1', data: { a: 1 } }]);
  await c.putProfile({ mt: 1 });
  await c.deleteAccount();
  assert.equal(sb.users.size, 0);
  assert.equal(sb.tables.user_puzzles.length + sb.tables.user_profiles.length, 0);
  assert.equal(c.user, null);
});
test('another player keeps everything', async () => {
  const sb = fakeSupabase(), a = await device(sb), b = await device(sb, 'b@b.co');
  await a.push('user_puzzles', [{ id: 'p1', data: {} }]);
  await b.push('user_puzzles', [{ id: 'p1', data: {} }]);
  await a.deleteAccount();
  assert.deepEqual([...sb.users.keys()], ['b@b.co']);
  assert.equal(sb.tables.user_puzzles.length, 1);
});
test('a database without the function: a clear message, still signed in, nothing deleted', async () => {
  const sb = fakeSupabase(), c = await device(sb);
  sb.noDelete = true;
  await assert.rejects(c.deleteAccount(), /not turned on for this site yet, so nothing was deleted/);
  assert.ok(c.user);
  assert.equal(sb.users.size, 1);
});
test('no connection: still signed in', async () => {
  const sb = fakeSupabase(), c = await device(sb);
  c.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(c.deleteAccount(), TypeError);
  assert.ok(c.user);
});
const puzzle = (fen) => ({ fen, solution: ['a1a8'], category: 'blunder', themes: [], userColor: 'w', moveNo: 1 });
const cfgOf = { url: 'https://demo.supabase.co', key: 'sb_publishable_x' };
test('deleting also removes the puzzles shared while signed in, and nobody else\'s', async () => {
  const sb = fakeSupabase(), a = await device(sb), b = await device(sb, 'b@b.co');
  await assert.rejects(share(cfgOf, [puzzle('one')], sb.fetch, await a.token()), /401/, 'nothing goes up without a connected chess account');
  for (const c of [a, b]) sb.connect(c.user.id, 'chesscom', 'me');
  await share(cfgOf, [puzzle('one'), puzzle('two')], sb.fetch, await a.token());
  await share(cfgOf, [puzzle('two'), puzzle('three')], sb.fetch, await b.token());
  await assert.rejects(share(cfgOf, [puzzle('four')], sb.fetch), /401/, 'or signed out');
  sb.shared.push({ id: 4, ...puzzle('four'), owner: null }); // shared signed out, before accounts had to be connected
  assert.deepEqual((await fetchAllShared(cfgOf, sb.fetch)).map((r) => r.fen), ['one', 'two', 'three', 'four']);
  await a.deleteAccount();
  assert.deepEqual((await fetchAllShared(cfgOf, sb.fetch)).map((r) => r.fen), ['three', 'four']);
});
test('a signed-in share carries the sign-in, never a user id in the row', async () => {
  let sent;
  await share(cfgOf, [puzzle('one')], async (u, o) => { sent = o; return { ok: true }; }, 'token-1');
  assert.equal(sent.headers.Authorization, 'Bearer token-1');
  assert.ok(!/user_id|owner/.test(sent.body));
});
test('signed out, a share carries no sign-in', async () => {
  let sent;
  await share(cfgOf, [puzzle('one')], async (u, o) => { sent = o; return { ok: true }; });
  assert.equal(sent.headers.Authorization, undefined);
});
test('another device still open after the account is deleted stops sharing', async () => {
  const sb = fakeSupabase(), a = await device(sb), other = await device(sb);
  await a.deleteAccount();
  await assert.rejects(other.token({ force: true }));
  assert.equal(other.user, null);
  await assert.rejects(other.token(), /Not signed in/);
  assert.match(readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'), /const canShare = \(\) => !!cloud\.user && /, 'and only a signed-in player shares');
});
test('a lost connection does not turn sharing off', async () => {
  const sb = fakeSupabase(), c = await device(sb);
  c.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(c.token({ force: true }));
  assert.ok(c.user);
});
test('the dialog says what happens to shared puzzles', () => assert.match(html, /puzzles other players got from your games while you were signed in are deleted too/));
test('nobody can read or write who shared a puzzle', () => {
  const sql = readFileSync(new URL('../supabase/accounts.sql', import.meta.url), 'utf8');
  assert.match(sql, /alter table public\.shared_puzzle_owners enable row level security/);
  assert.match(sql, /revoke all on public\.shared_puzzle_owners from public, anon, authenticated/);
  assert.ok(!/grant[^;]*shared_puzzle_owners/.test(sql) && !/create policy[^;]*shared_puzzle_owners/.test(sql));
});
test('the database function takes no arguments and only deletes its caller', () => {
  const sql = readFileSync(new URL('../supabase/accounts.sql', import.meta.url), 'utf8');
  assert.match(sql, /function public\.delete_my_account\(\) returns void/);
  assert.match(sql, /delete from auth\.users where id = auth\.uid\(\)/);
  assert.match(sql, /revoke all on function public\.delete_my_account\(\) from public, anon/);
  assert.match(sql, /grant execute on function public\.delete_my_account\(\) to authenticated/);
});

/* ---------- The page ---------- */
test('the header is the four words and nothing else: Friends and Settings are on You, How it works in Settings', () => {
  const header = html.slice(html.indexOf('<header class="side">'), html.indexOf('</header>'));
  assert.deepEqual([...header.matchAll(/href="(#\w+)"/g)].map((m) => m[1]), ['#home', '#home', '#practice', '#analysis', '#profile']);
  assert.doesNotMatch(html, /data-menu|class="menu"/);
  const you = readFileSync(new URL('../js/you-view.js', import.meta.url), 'utf8');
  for (const v of ['friends', 'which', 'settings']) assert.match(you, new RegExp(`href: '#${v}'`), v);
  assert.match(readFileSync(new URL('../js/settings-view.js', import.meta.url), 'utf8'), /<a href="#how"><b>How it works<\/b>/);
});
test('no id is used twice', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});
