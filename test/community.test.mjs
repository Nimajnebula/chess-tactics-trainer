// The community numbers at the bottom of Today (js/community.js): what is counted, sent and shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countSolve, callNumbers, cleanNumbers, numbersText, initCommunity, SOLVES_KEY, MAX_SENT, BEAT_MS, IDLE_MS, COUNT_KEY, countsHere } from '../js/community.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cfg = { url: 'https://db.test', key: 'sb_publishable_x' };
const store = (o = {}) => { const m = new Map(Object.entries(o)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const NUMBERS = { online: 4, solved: 1204, shared: 86, change: null };
const db = (status = 200, body = NUMBERS) => { const sent = []; return { sent, fetchFn: async (url, init) => { sent.push({ url, ...JSON.parse(init.body), headers: init.headers }); return { ok: status < 300, status, json: async () => body }; } }; };

test('solved puzzles wait here and go up once', async () => {
  const storage = store(), f = db();
  countSolve(storage); countSolve(storage);
  assert.deepEqual(await callNumbers(cfg, { ...f, storage }), NUMBERS);
  await callNumbers(cfg, { ...f, storage });
  assert.deepEqual(f.sent.map((x) => x.just_solved), [2, 0]);
  assert.equal(f.sent[0].url, 'https://db.test/rest/v1/rpc/site_numbers');
});
test('signed out, no number for the page goes along; signed in, the account does the counting', async () => {
  const storage = store(), f = db();
  await callNumbers(cfg, { ...f, storage, page: 'p1' });
  assert.equal(f.sent[0].browser, null);
  assert.equal(f.sent[0].headers.Authorization, undefined);
  await callNumbers(cfg, { ...f, storage, page: 'p1', token: 'at-1' });
  assert.equal(f.sent[1].browser, 'p1');
  assert.equal(f.sent[1].headers.Authorization, 'Bearer at-1');
});
test('a sign-in that ran out still gets the numbers, and counts nobody', async () => {
  const sent = [], storage = store({ [SOLVES_KEY]: '2' });
  const fetchFn = async (_, init) => { const b = JSON.parse(init.body); sent.push(b); const ok = !init.headers.Authorization; return { ok, status: ok ? 200 : 401, json: async () => NUMBERS }; };
  assert.deepEqual(await callNumbers(cfg, { fetchFn, storage, page: 'p1', token: 'old' }), NUMBERS);
  assert.deepEqual(sent, [{ browser: 'p1', just_solved: 2 }, { browser: null, just_solved: 2 }]);
  assert.equal(storage.getItem(SOLVES_KEY), '0');
});
test('when a call fails, what was solved goes with the next one', async () => {
  const storage = store({ [SOLVES_KEY]: '3' });
  await assert.rejects(callNumbers(cfg, { storage, ...db(500) }));
  await assert.rejects(callNumbers(cfg, { storage, fetchFn: async () => { throw new TypeError('offline'); } }));
  assert.equal(storage.getItem(SOLVES_KEY), '3');
});
test('before it is turned on there are no numbers, and nothing piles up to be counted twice', async () => {
  const storage = store({ [SOLVES_KEY]: '3' });
  assert.equal(await callNumbers(cfg, { storage, ...db(404) }), null);
  assert.equal(storage.getItem(SOLVES_KEY), '0');
});
test('no more goes up at once than the database takes, and the rest waits', async () => {
  const storage = store({ [SOLVES_KEY]: '70' }), f = db();
  await callNumbers(cfg, { ...f, storage });
  assert.equal(f.sent[0].just_solved, MAX_SENT);
  assert.equal(storage.getItem(SOLVES_KEY), '20');
  assert.match(read('supabase/community.sql'), new RegExp(`coalesce\\(just_solved, 0\\), 0\\), ${MAX_SENT}\\)`));
});
test('a damaged count, or a browser that saves nothing, breaks nothing', async () => {
  const storage = store({ [SOLVES_KEY]: 'x' }), f = db();
  countSolve(storage);
  await callNumbers(cfg, { ...f, storage });
  assert.equal(f.sent[0].just_solved, 1);
  const no = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  countSolve(no);
  assert.deepEqual(await callNumbers(cfg, { ...db(), storage: no }), NUMBERS);
});
test('the line', () => {
  assert.deepEqual(numbersText(NUMBERS), ['1,204 puzzles solved', '86 shared', '4 online']);
  assert.deepEqual(numbersText({ ...NUMBERS, solved: 1, shared: 1 }).slice(0, 2), ['1 puzzle solved', '1 shared']);
  assert.deepEqual(numbersText(null), []);
});
test('a number that says nothing yet is left out: zero, or only you online', () => {
  assert.deepEqual(numbersText({ online: 1, solved: 0, shared: 0, change: null }), []);
  assert.deepEqual(numbersText({ online: 2, solved: 0, shared: 0, change: null }), ['2 online']);
});
test('the rating change is told as it is, up or down', () => {
  const say = (change) => numbersText({ online: 0, solved: 0, shared: 0, change })[0];
  assert.equal(say(24), 'Players gained 24 rating points on average in their first month');
  assert.equal(say(-1), 'Players lost 1 rating point on average in their first month');
  assert.equal(say(0), 'Ratings stayed the same on average in the first month');
});
test('an answer with the wrong shape shows nothing', () => {
  for (const x of [null, [], 'x', 5]) assert.equal(cleanNumbers(x), null);
  assert.deepEqual(cleanNumbers({ online: '<b>', solved: -3, shared: null, change: '9' }), { online: 0, solved: 0, shared: 0, change: null });
});
// A page with a clock: at(ms) moves it on, on(event) makes one happen.
async function page(t, f, { token = null } = {}) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const p = { time: 0, token, on: {}, box: {}, doc: { hidden: false, addEventListener: (e, fn) => { p.on[e] = fn; }, createElement: () => ({}) } };
  p.box.replaceChildren = (...x) => { p.box.text = x.map((e) => e.innerHTML); };
  const turn = () => new Promise(setImmediate);
  p.wait = async (ms) => { for (let left = ms; left > 0; left -= BEAT_MS) { p.time += Math.min(left, BEAT_MS); t.mock.timers.tick(Math.min(left, BEAT_MS)); await turn(); } };
  p.fire = async (e) => { p.on[e](); await turn(); };
  p.hide = async (hidden) => { p.doc.hidden = hidden; await p.fire('visibilitychange'); };
  await initCommunity(p.box, { cfg, doc: p.doc, here: true, now: () => p.time, storage: store(), token: async () => p.token, ...f });
  return p;
}
const calls = (f) => f.sent.map((x) => `${x.url.split('/').pop()}${x.browser ? ' as online' : ''}`);
test('it calls every minute, only while the page is in view, and stops when it is not turned on', async (t) => {
  const f = db(), p = await page(t, f);
  assert.deepEqual(p.box.text, ['Community<em> stats</em>', '1,204<em> puzzles</em> solved', '86 shared', '4 online']);
  await p.hide(false);
  assert.equal(f.sent.length, 1, 'coming back at once does not call again');
  await p.wait(BEAT_MS);
  assert.equal(f.sent.length, 2);
  await p.hide(true); await p.wait(3 * BEAT_MS);
  assert.deepEqual(calls(f), ['site_numbers', 'site_numbers'], 'signed out there is nothing to leave');
  await p.hide(false);
  assert.equal(f.sent.length, 3, 'and coming back to it calls right away');
});
test('no label over nothing, and one call is enough to know it is not turned on', async (t) => {
  assert.deepEqual((await page(t, db(200, { online: 1, solved: 0, shared: 0, change: null }))).box.text, []);
});
test('a database without it is asked once', async (t) => {
  const f = db(404), p = await page(t, f);
  await p.wait(3 * BEAT_MS);
  assert.equal(f.sent.length, 1);
});
test('a signed-in player is online while the page is in view, off at once on leaving, and back on return', async (t) => {
  const f = db(), p = await page(t, f, { token: 'at-1' });
  await p.hide(true); await p.wait(2 * BEAT_MS); await p.hide(false);
  assert.deepEqual(calls(f), ['site_numbers as online', 'site_leave as online', 'site_numbers as online']);
  assert.equal(new Set(f.sent.map((x) => x.browser)).size, 1, 'the same page each time');
  assert.equal(f.sent[1].headers.Authorization, 'Bearer at-1');
  p.token = null; // signed out
  await p.wait(BEAT_MS);
  assert.equal(calls(f).at(-1), 'site_numbers');
});
test('a page nobody touches stops counting, and counts again at the next move', async (t) => {
  const f = db(), p = await page(t, f, { token: 'at-1' });
  await p.wait(IDLE_MS + BEAT_MS);
  assert.equal(calls(f).at(-1), 'site_numbers', 'the numbers still come in');
  const n = f.sent.length;
  await p.fire('pointermove');
  assert.equal(f.sent.length, n + 1);
  assert.equal(calls(f).at(-1), 'site_numbers as online');
  await p.fire('keydown');
  assert.equal(f.sent.length, n + 1, 'using the page makes no more calls');
});
test('a token that can not be renewed counts nobody and breaks nothing', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const f = db(), box = { replaceChildren: (...x) => { box.n = x.length; } };
  await initCommunity(box, { cfg, doc: { addEventListener() {}, createElement: () => ({}) }, here: true, storage: store(), token: async () => { throw new Error('gone'); }, ...f });
  assert.deepEqual([calls(f), box.n], [['site_numbers'], 4]);
});
test('a player stays online between two calls', () => {
  const minutes = +read('supabase/community.sql').match(/seen_at > now\(\) - interval '(\d+) minutes'/)[1];
  assert.ok(minutes * 60000 >= 2 * BEAT_MS);
});
test('a copy on someone\'s own machine never counts, unless a test asks for it', async () => {
  for (const host of ['localhost', '127.0.0.1', '127.0.1.1', '[::1]', '0.0.0.0', '']) assert.equal(countsHere(host, store()), false, host);
  assert.equal(countsHere('nimajnebula.github.io', store()), true);
  assert.equal(countsHere('localhost.example.com', store()), true);
  assert.equal(countsHere('127.0.0.1', store({ [COUNT_KEY]: '1' })), true);
  const f = db();
  await initCommunity({}, { cfg, doc: { addEventListener() {} }, here: false, storage: store(), ...f });
  assert.equal(f.sent.length, 0);
});
