// Opponent titles: cleaning, badges, Chess.com's titled lists, the saved copy and lookups.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TITLES, CHESSCOM_TITLES, cleanTitle, titleBadge, chessComTitled, loadTitled, saveTitled, opponentTitle, versus, refreshTitled, setKnownTitled, knownTitled, TITLED_MAX_AGE } from '../js/titles.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('every title Ben asked for is known', () => {
  for (const t of ['GM', 'IM', 'FM', 'CM', 'NM', 'WGM', 'WIM', 'WFM', 'WCM', 'WNM']) assert.ok(TITLES.includes(t), t);
});
test('cleanTitle: capitals, unknown and BOT dropped', () => {
  assert.equal(cleanTitle('gm'), 'GM');
  assert.equal(cleanTitle(' wnm '), 'WNM');
  assert.equal(cleanTitle('BOT'), '');
  assert.equal(cleanTitle(undefined), '');
});
test('titleBadge: an abbr with the full name', () => {
  assert.equal(titleBadge('GM'), '<abbr class="ttl ttl-gm" title="Grandmaster">GM</abbr> ');
  assert.match(titleBadge('wfm'), /title="Woman FIDE Master">WFM</);
  assert.match(titleBadge('NM'), /National Master/);
  assert.equal(titleBadge(''), '');
});
test('chessComTitled: one request per title, merged into one map', async () => {
  const asked = [];
  const fetchFn = async (url) => { asked.push(url); const t = url.split('/').pop(); return json({ players: t === 'GM' ? ['Hikaru', 'MagnusCarlsen'] : t === 'WNM' ? ['someone'] : [] }); };
  const map = await chessComTitled({ fetchFn });
  assert.equal(asked.length, CHESSCOM_TITLES.length);
  assert.ok(asked.every((u) => u.startsWith('https://api.chess.com/pub/titled/')));
  assert.equal(map.get('hikaru'), 'GM');
  assert.equal(map.get('magnuscarlsen'), 'GM');
  assert.equal(map.get('someone'), 'WNM');
});
test('chessComTitled: a failing list is skipped', async () => {
  const fetchFn = async (url) => (url.endsWith('/GM') ? json({}, 500) : url.endsWith('/IM') ? Promise.reject(new Error('net')) : json({ players: url.endsWith('/FM') ? ['fmguy'] : [] }));
  const map = await chessComTitled({ fetchFn });
  assert.deepEqual([...map], [['fmguy', 'FM']]);
});
test('saved lists: round trip, fresh for a week', () => {
  const st = memory();
  saveTitled(new Map([['hikaru', 'GM']]), st, 1000);
  assert.equal(loadTitled(st, 2000).map.get('hikaru'), 'GM');
  assert.equal(loadTitled(st, 2000).fresh, true);
  assert.equal(loadTitled(st, 1000 + TITLED_MAX_AGE + 1).fresh, false);
  assert.deepEqual(loadTitled(memory()), { map: new Map(), fresh: false });
});
test('opponentTitle: own title first, else Chess.com list by name', () => {
  const titled = new Map([['hikaru', 'GM']]);
  assert.equal(opponentTitle({ opponent: 'X', opponentTitle: 'im' }, titled), 'IM');
  assert.equal(opponentTitle({ site: 'Chess.com', opponent: 'Hikaru' }, titled), 'GM');
  assert.equal(opponentTitle({ site: 'Lichess', opponent: 'Hikaru' }, titled), '');
  assert.equal(opponentTitle({ site: 'Chess.com', opponent: 'Rival' }, titled), '');
});
test('versus: badge then the escaped name', () => {
  assert.equal(versus({ opponent: 'Hikaru', opponentTitle: 'GM' }, esc, new Map()), 'vs <abbr class="ttl ttl-gm" title="Grandmaster">GM</abbr> Hikaru');
  assert.equal(versus({ opponent: '<b>' }, esc, new Map()), 'vs &#60;b&#62;');
  assert.equal(versus({}, esc, new Map()), 'vs opponent');
});
test('refreshTitled: uses the saved copy while fresh, fetches when stale', async () => {
  setKnownTitled(new Map());
  const st = memory();
  saveTitled(new Map([['old', 'IM']]), st, 0);
  let calls = 0;
  const fetchFn = async (url) => { calls++; return json({ players: url.endsWith('/GM') ? ['newgm'] : [] }); };
  await refreshTitled({ fetchFn, storage: st, now: 1000 });
  assert.equal(calls, 0);
  assert.equal(knownTitled().get('old'), 'IM');
  await refreshTitled({ fetchFn, storage: st, now: TITLED_MAX_AGE + 10 });
  assert.equal(calls, CHESSCOM_TITLES.length);
  assert.equal(knownTitled().get('newgm'), 'GM');
  assert.equal(loadTitled(st, TITLED_MAX_AGE + 20).map.get('newgm'), 'GM');
  setKnownTitled(new Map());
});
