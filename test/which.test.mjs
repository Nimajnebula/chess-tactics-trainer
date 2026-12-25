// Which games count (js/which.js): one pick for every report.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { whichNow, whichLinkHtml, byTime, timeView, setTimeView, whichText, TIMES } = await import('../js/which.js');
const store = await import('../js/store.js');
const { yourPlay } = await import('../js/your-play.js');

test('every time control until one is picked, and a pick is kept', () => {
  assert.equal(timeView(), 'all');
  setTimeView('blitz');
  assert.equal(timeView(), 'blitz');
  setTimeView('nonsense');
  assert.equal(timeView(), 'blitz');
  setTimeView('all');
});
test('a private window without storage counts every game', () => {
  const none = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(timeView(none), 'all');
  assert.doesNotThrow(() => setTimeView('blitz', none));
});
test('games are kept by time control, and Lichess correspondence is daily', () => {
  const gs = [{ timeClass: 'blitz' }, { timeClass: 'daily' }, { timeClass: 'correspondence' }, {}];
  assert.equal(byTime(gs).length, 4);
  assert.equal(byTime(gs, 'blitz').length, 1);
  assert.equal(byTime(gs, 'daily').length, 2);
});
test('the words say what is picked', () => {
  assert.equal(whichText(), 'Every game');
  assert.equal(whichText({ site: 'lichess' }), 'Lichess games');
  assert.equal(whichText({ time: 'blitz' }), 'Blitz games');
  assert.equal(whichText({ site: 'chesscom', time: 'rapid' }), 'Chess.com, rapid games');
  assert.equal(new Set(TIMES.map(([, l]) => l)).size, 6);
});
test('with both sites linked and no games saved yet, Your games says whose games it shows', () => {
  store.setAccount('chesscom', { user: 'Ann' });
  store.setAccount('lichess', { user: 'ann_li' });
  assert.deepEqual(whichNow({ latest: true }).sites, ['all', 'chesscom', 'lichess']);
  assert.match(whichLinkHtml({ latest: true }), /Chess\.com games only/);
  assert.equal(whichLinkHtml(), '');
  store.setAccount('chesscom', null);
  assert.equal(whichLinkHtml({ latest: true }), '');
  store.setAccount('lichess', null);
});
test('the reports count only what is picked, and puzzles to practice still count every game', () => {
  store.addGame('a', [], { site: 'Chess.com', timeClass: 'blitz', result: 'win', date: 1 });
  store.addGame('b', [], { site: 'Chess.com', timeClass: 'bullet', result: 'loss', date: 2 });
  const all = yourPlay('all'), now = yourPlay();
  assert.equal(all.time, 'all');
  setTimeView('bullet');
  assert.equal(yourPlay().time, 'bullet');
  assert.deepEqual(yourPlay().games.map((g) => g.id), ['b']);
  assert.equal(yourPlay('all').games.length, all.games.length);
  setTimeView('all');
  assert.equal(yourPlay().games.length, now.games.length);
});
