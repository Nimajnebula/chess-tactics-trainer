// The site's own web address: who is sent on, what comes along, and what is already there stays.
// The browser side is in test/e2e-move.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function memory(start = {}) {
  const m = new Map(Object.entries(start));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}
globalThis.localStorage = memory();
const { HOME, OLD_HOMES } = await import('../js/address.js');
const { placeOfPage, sameAtHome, packed, worthMoving, unpack, MOVED_KEY } = await import('../js/move.js');
const store = await import('../js/store.js');
const file = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const home = 'https://new.example/', old = ['https://me.github.io/chess/'];
for (const [href, want] of [
  ['https://me.github.io/chess/', 'old'], ['https://me.github.io/chess/index.html?x=1#p/abc', 'old'],
  ['https://www.new.example/#train', 'old'], ['https://new.example/', 'home'], ['https://new.example/?moving=1#p/a', 'home'],
  ['http://localhost:8000/', ''], ['https://me.github.io/another/', ''], ['https://new.example.evil.com/', ''],
]) test(`${href} is ${want || 'neither'}`, () => assert.equal(placeOfPage(href, { home, old }), want));
test('without a new address, every page stays where it is', () => assert.equal(placeOfPage(old[0], { home: '', old }), ''));
test('a shared puzzle link keeps its puzzle on the way', () => assert.equal(sameAtHome('https://me.github.io/chess/#p/WzEsIn', home), 'https://new.example/#p/WzEsIn'));
test('so does a confirmation link', () => assert.equal(sameAtHome('https://me.github.io/chess/?a=1#access_token=x', home), 'https://new.example/?a=1#access_token=x'));
test('the addresses are whole, secure and end in a slash', () => { for (const a of [HOME, ...OLD_HOMES].filter(Boolean)) assert.match(a, /^https:\/\/[^?#]+\/$/); });

test('only what this site saved is packed', () => {
  const s = memory({ 'tactics-trainer.v1': '{}', 'tactics-trainer.theme': 'dark', other: 'x', [MOVED_KEY]: '1' });
  assert.deepEqual(packed(s), { 'tactics-trainer.v1': '{}', 'tactics-trainer.theme': 'dark' });
});
const v1 = (o) => ({ 'tactics-trainer.v1': JSON.stringify({ puzzles: {}, games: {}, analysed: {}, lastImport: null, ...o }) });
for (const [why, pack, want] of [
  ['nothing', {}, false], ['an empty collection', v1({}), false], ['only a theme and lists', { ...v1({}), 'tactics-trainer.theme': 'dark', 'tactics-trainer.titled': '{"a":1}' }, false],
  ['a puzzle', v1({ puzzles: { a: { id: 'a' } } }), true], ['a linked account', v1({ accounts: { lichess: { user: 'me' } } }), true],
  ['a rating', v1({ rating: { r: 1500, n: 3 } }), true], ['a sign-in', { 'tactics-trainer.session': '{}' }, true],
  ['Masters progress', { 'tactics-trainer.masters.v1': '{"x":1}' }, true], ['a survival best', { 'tactics-trainer.survival-best': '7' }, true],
  ['damaged text', { 'tactics-trainer.v1': '{{' }, false],
]) test(`worth moving: ${why}, ${want ? 'yes' : 'no'}`, () => assert.equal(worthMoving(pack), want));

const puzzle = (id, more = {}) => ({ id, category: 'blunder', fen: 'x', box: 0, solved: 0, attempts: 0, added: 5, ...more });
const start = (o = {}) => { localStorage.clear(); store.resetLocal(); localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); };
test('into an empty browser, everything arrives as it was', () => {
  start();
  unpack({ ...v1({ puzzles: { a: puzzle('a', { solved: 2 }) }, days: ['2026-12-20'], cloud: { user: 'u' } }), 'tactics-trainer.session': '{"user":{"id":"u"}}', 'tactics-trainer.theme': 'dark' });
  const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
  assert.equal(s.puzzles.a.solved, 2);
  assert.deepEqual([s.days, s.cloud.user, localStorage.getItem('tactics-trainer.theme')], [['2026-12-20'], 'u', 'dark']);
  assert.ok(localStorage.getItem('tactics-trainer.session'));
});
test('puzzles already here stay, and the newer copy of one wins', () => {
  start(v1({}));
  store.addPuzzle(puzzle('mine')); store.addPuzzle(puzzle('both')); store.record('both', true);
  unpack({ ...v1({ puzzles: { both: puzzle('both', { mt: 1 }), theirs: puzzle('theirs', { mt: 1 }) }, days: ['2026-12-01'] }), 'tactics-trainer.theme': 'dark' });
  assert.deepEqual(store.all().map((p) => p.id).sort(), ['both', 'mine', 'theirs']);
  assert.equal(store.get('both').solved, 1);
  assert.ok(store.reviewDays().includes('2026-12-01'));
  assert.ok(store.pending().p.some((r) => r.id === 'theirs'), 'and what came in is uploaded to the account next');
});
test('a setting made here is not replaced', () => {
  start({ 'tactics-trainer.theme': 'light' });
  unpack({ 'tactics-trainer.theme': 'dark', 'tactics-trainer.prefs': '{}' });
  assert.equal(localStorage.getItem('tactics-trainer.theme'), 'light');
  assert.equal(localStorage.getItem('tactics-trainer.prefs'), '{}');
});
test("another account's puzzles do not end up in this one", () => {
  start({ 'tactics-trainer.session': '{"user":{"id":"b"}}' });
  unpack({ ...v1({ puzzles: { a: puzzle('a') } }), 'tactics-trainer.session': '{"user":{"id":"a"}}' });
  assert.equal(store.all().length, 0);
  assert.equal(JSON.parse(localStorage.getItem('tactics-trainer.session')).user.id, 'b');
});
test('keys that are not this site’s, and junk, are ignored', () => {
  start();
  unpack({ evil: '1', 'tactics-trainer.x': 5, 'tactics-trainer.v1': '{{' });
  unpack(null); unpack('x');
  assert.equal(localStorage.length, 0);
});

test('nothing of the site starts before the check for the old address', () => {
  const app = file('js/app.js');
  const at = app.indexOf('if (await moving())');
  assert.ok(at > 0 && at < app.indexOf('addEventListener') && at < app.indexOf('initAccount({'));
});
test('Cloudflare serves the repository without the tests and scripts', () => {
  assert.equal(JSON.parse(file('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, '')).assets.directory, '.');
  const out = file('.assetsignore').split('\n');
  for (const f of ['.*', 'test', 'tools', 'supabase']) assert.ok(out.includes(f), f);
  for (const f of ['js', 'css', 'img', 'data', 'engine', 'index.html', 'manifest.webmanifest']) assert.ok(!out.includes(f), f);
});
