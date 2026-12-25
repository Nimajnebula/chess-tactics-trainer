// The community numbers at the bottom of Today (js/community.js): what is counted, sent and shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countSolve, callNumbers, cleanNumbers, numbersText, initCommunity, SOLVES_KEY, VISITOR_KEY, MAX_SENT, BEAT_MS } from '../js/community.js';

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
test('the browser keeps one random number, and nothing about the player goes along', async () => {
  const storage = store({ 'tactics-trainer.session': '{"access_token":"at-1"}' }), f = db();
  await callNumbers(cfg, { ...f, storage }); await callNumbers(cfg, { ...f, storage });
  assert.equal(f.sent[0].browser, f.sent[1].browser);
  assert.match(f.sent[0].browser, /^[0-9a-f-]{36}$/);
  assert.equal(storage.getItem(VISITOR_KEY), f.sent[0].browser);
  assert.deepEqual(Object.keys(f.sent[0]).sort(), ['browser', 'headers', 'just_solved', 'url']);
  assert.equal(f.sent[0].headers.Authorization, undefined);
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
  const storage = store({ [SOLVES_KEY]: 'x', [VISITOR_KEY]: 'x' }), f = db();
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
test('it calls every two minutes, only while the page is looked at, and stops when it is not turned on', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let time = 0, seen;
  const doc = { hidden: false, addEventListener: (_, fn) => { seen = fn; }, createElement: () => ({}) };
  const box = { replaceChildren: (...x) => { box.text = x.map((e) => e.innerHTML); } };
  const f = db(), turn = () => new Promise(setImmediate);
  const none = {}; none.replaceChildren = (...x) => { none.text = x; };
  await initCommunity(none, { cfg, doc, now: () => time, storage: store(), ...db(200, { online: 1, solved: 0, shared: 0, change: null }) });
  assert.deepEqual(none.text, [], 'no label over nothing');
  await initCommunity(box, { cfg, doc, now: () => time, storage: store(), ...f });
  assert.deepEqual(box.text, ['Community<em> stats</em>', '1,204<em> puzzles</em> solved', '86 shared', '4 online']);
  seen(); await turn();
  assert.equal(f.sent.length, 1, 'coming back at once does not call again');
  time = BEAT_MS; t.mock.timers.tick(BEAT_MS); await turn();
  assert.equal(f.sent.length, 2);
  doc.hidden = true; time *= 2; t.mock.timers.tick(BEAT_MS); await turn();
  assert.equal(f.sent.length, 2, 'a hidden page is not online');
  doc.hidden = false; seen(); await turn();
  assert.equal(f.sent.length, 3, 'and coming back to it counts right away');
  const off = db(404);
  time = 0;
  await initCommunity(box, { cfg, doc, now: () => time, storage: store(), ...off });
  time = BEAT_MS; t.mock.timers.tick(BEAT_MS); await turn();
  assert.equal(off.sent.length, 1);
});
test('a player counts as online for longer than the time between two calls', () => {
  const minutes = +read('supabase/community.sql').match(/interval '(\d+) minutes'/)[1];
  assert.ok(minutes * 60000 > 2 * BEAT_MS);
});
