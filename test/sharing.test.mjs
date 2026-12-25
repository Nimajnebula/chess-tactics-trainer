// Sharing by itself: what goes up, without names, and the one puzzle a day from another player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { share, mayShare, fetchAllShared, fetchDailyPool, PAGE, SHARED_SINCE } from '../js/shared.js';
import { AUTO_SINCE } from '../js/daily.js';
import { todaySet, loadToday, markToday, todayLine, doneText } from '../js/today.js';

const cfg = { url: 'https://demo.supabase.co', key: 'k' };
const FEN = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const mine = { id: 'a', fen: FEN, solution: ['b5c7'], category: 'blunder', themes: [], userColor: 'w', moveNo: 20, user: 'Me', opponent: 'Rival', myRating: 1500, oppRating: 1600, userTitle: 'FM', timeControl: '180+2', site: 'Lichess' };

test('a shared puzzle names neither player and gives no rating or title', async () => {
  let row;
  await share(cfg, [mine], async (u, o) => { [row] = JSON.parse(o.body); return { ok: true }; });
  for (const k of ['white', 'black', 'white_elo', 'black_elo', 'white_title', 'black_title']) assert.equal(row[k], null, k);
  assert.equal(row.time_control, '180+2');
  assert.equal(row.fen, FEN);
});
test('nor when an older table refuses the name columns', async () => {
  const sent = [];
  await share(cfg, [mine], async (u, o) => { sent.push(o.body); return { ok: sent.length > 1, status: 400 }; });
  assert.equal(sent.length, 2);
  assert.doesNotMatch(sent.join(), /Rival|"Me"|\|Me\||1500|1600/);
});
test('puzzles from before the clear-out are never shared', () => {
  assert.equal(mayShare({ added: SHARED_SINCE - 1 }), false);
  assert.equal(mayShare({ added: SHARED_SINCE }), true);
  assert.equal(mayShare({ added: SHARED_SINCE }, '1'), true);
});
test('a player who had turned sharing off only shares what comes in from now on', () => {
  assert.equal(mayShare({ added: AUTO_SINCE - 1 }, '0'), false);
  assert.equal(mayShare({ added: AUTO_SINCE }, '0'), true);
});
test('long lists come in pages, in an order that never repeats or misses a row', async () => {
  const all = Array.from({ length: PAGE * 2 + 5 }, (_, i) => ({ i }));
  const server = async (u) => {
    const q = new URL(u).searchParams, at = +(q.get('offset') || 0);
    assert.equal(q.get('order'), 'created_at.desc,id.desc');
    return { ok: true, json: async () => all.slice(at, at + +q.get('limit')) };
  };
  assert.deepEqual(await fetchAllShared(cfg, server), all);
  assert.deepEqual(await fetchDailyPool(cfg, Date.now(), server), all);
});

/* one from another player in Today's set */
const NOW = Date.UTC(2027, 0, 5, 15), DAY = 86400000;
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const own = (id) => ({ id, gameId: id, category: 'blunder', date: NOW - DAY, bestSan: 'Nf3', attempts: 0, solved: 0 });
const list = ['a', 'b', 'c', 'd', 'e', 'f'].map(own);
const other = { id: 'community:x', community: true, category: 'blunder', bestSan: 'Qh7#', attempts: 0, solved: 0 };
const guest = { id: other.id, row: { fen: 'row' } };

test('it takes the middle place and stays there', () => {
  const storage = box();
  const s = todaySet(list, { guest, now: NOW, storage });
  assert.equal(s.ids.length, 5);
  assert.equal(s.ids[2], other.id);
  assert.deepEqual(loadToday(storage).guest, guest.row);
  assert.deepEqual(todaySet([...list, other], { now: NOW, storage }).ids, s.ids);
  assert.equal(markToday(other.id, true, { now: NOW, storage }), true);
  const t = todaySet([...list, other], { now: NOW, storage });
  assert.equal(t.found, 1);
  assert.equal(t.ids.length, 5);
});
test('a second one never joins, and a new day starts without it', () => {
  const storage = box();
  todaySet(list, { guest, now: NOW, storage });
  const two = todaySet([...list, other], { guest: { id: 'community:y', row: {} }, now: NOW, storage });
  assert.equal(two.ids.filter((id) => id.startsWith('community')).length, 1);
  assert.equal(todaySet(list, { now: NOW + DAY, storage }).guest, undefined);
});
test('a set you have started, a short one and one with nothing of yours stay as they are', () => {
  const storage = box(), { ids } = todaySet(list, { now: NOW, storage });
  markToday(ids[0], true, { now: NOW, storage });
  assert.deepEqual(todaySet(list, { guest, now: NOW, storage }).ids, ids);
  assert.ok(!todaySet(list, { n: 2, guest, now: NOW, storage: box() }).ids.includes(other.id));
  assert.deepEqual(todaySet([], { guest, now: NOW, storage: box() }).ids, []);
});
test('the words count it apart from your games', () => {
  assert.match(todayLine([own('a'), own('b'), other], NOW), /^From two games you played since yesterday\. One is from another player\./);
  assert.match(todayLine([other], NOW), /^From another player's game\./);
});
test('only your own moves come back after a miss', () => {
  const miss = (...ps) => doneText({ ids: ps.map((p) => p.id), found: 0, res: Object.fromEntries(ps.map((p) => [p.id, 0])) }, ps).line;
  assert.equal(miss(other), 'Qh7# got away. New ones are here tomorrow.');
  assert.equal(miss(own('a'), other), 'Two got away. Yours comes back tomorrow.');
  assert.equal(miss(own('a'), own('b'), other), 'Three got away. Yours come back tomorrow.');
});
