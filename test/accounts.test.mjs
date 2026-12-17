// Linked accounts: usernames, when to check, the check itself (fetchers and analysis faked),
// the saved accounts, and the importers' "since" option.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const A = await import('../js/accounts.js');
const store = await import('../js/store.js');
const { GameQueue } = await import('../js/batch.js');
const { chessComGames, lichessGames, lookupPlayer, monthEnd } = await import('../js/importers.js');

const MIN = 60000, DAY = 86400000;
const NOW = Date.UTC(2026, 11, 17, 12);
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });

/* ---------- Usernames ---------- */
test('a plain Chess.com username is kept as typed', () => assert.deepEqual(A.cleanUsername('chesscom', 'Hikaru'), { user: 'Hikaru' }));
test('spaces around a username are trimmed', () => assert.deepEqual(A.cleanUsername('lichess', '  DrNykterstein '), { user: 'DrNykterstein' }));
test('a leading @ is dropped', () => assert.deepEqual(A.cleanUsername('lichess', '@thibault'), { user: 'thibault' }));
test('a Chess.com profile link gives the username', () => assert.deepEqual(A.cleanUsername('chesscom', 'https://www.chess.com/member/Ben_123'), { user: 'Ben_123' }));
test('a Lichess profile link gives the username', () => assert.deepEqual(A.cleanUsername('lichess', 'https://lichess.org/@/ben-plays?tab=games'), { user: 'ben-plays' }));
test('an empty username asks for one', () => assert.match(A.cleanUsername('chesscom', '  ').error, /Type your username/));
test('Chess.com names need at least 3 characters', () => assert.match(A.cleanUsername('chesscom', 'ab').error, /3 to 25/));
test('Chess.com names are at most 25 characters', () => assert.ok(A.cleanUsername('chesscom', 'a'.repeat(26)).error));
test('Lichess allows 2-character names', () => assert.deepEqual(A.cleanUsername('lichess', 'ab'), { user: 'ab' }));
test('Lichess names are at most 30 characters', () => assert.match(A.cleanUsername('lichess', 'a'.repeat(31)).error, /2 to 30/));
test('spaces inside a username are refused', () => assert.ok(A.cleanUsername('chesscom', 'ben plays').error));
test('Lichess names cannot end with a hyphen', () => assert.ok(A.cleanUsername('lichess', 'ben-').error));
test('an unknown site is refused', () => assert.ok(A.cleanUsername('fics', 'ben').error));

/* ---------- When to check ---------- */
const accts = (extra = {}) => ({ chesscom: { user: 'ben', linkedAt: NOW - DAY }, lichess: { user: 'ben2', linkedAt: NOW - DAY }, ...extra });
test('linkedSites lists both sites in order', () => assert.deepEqual(A.linkedSites(accts()), ['chesscom', 'lichess']));
test('linkedSites ignores an account without a username', () => assert.deepEqual(A.linkedSites({ chesscom: {} }), []));
test('linkedSites handles no accounts', () => assert.deepEqual(A.linkedSites(undefined), []));
test('never-checked accounts are due', () => assert.deepEqual(A.dueSites(accts(), NOW), ['chesscom', 'lichess']));
test('an account checked a minute ago is not due', () => {
  assert.deepEqual(A.dueSites(accts({ lichess: { user: 'x', checkedAt: NOW - MIN } }), NOW), ['chesscom']);
});
test('an account checked past the gap is due again', () => {
  assert.deepEqual(A.dueSites({ lichess: { user: 'x', checkedAt: NOW - A.MIN_GAP } }, NOW), ['lichess']);
});
test('forcing a check ignores the gap', () => {
  assert.deepEqual(A.dueSites({ lichess: { user: 'x', checkedAt: NOW - MIN } }, NOW, true), ['lichess']);
});
test('the first check takes the newest 25 games with no date limit', () => {
  assert.equal(A.maxFor({ user: 'x' }), A.FIRST_GAMES);
  assert.equal(A.sinceFor({ user: 'x' }), null);
});
test('later checks look back a day before the last check', () => {
  assert.equal(A.sinceFor({ user: 'x', checkedAt: NOW }), NOW - DAY);
  assert.equal(A.maxFor({ user: 'x', checkedAt: NOW }), A.MAX_NEW);
});

/* ---------- Time text ---------- */
test('agoText: never', () => assert.equal(A.agoText(null, NOW), 'never'));
test('agoText: just now', () => assert.equal(A.agoText(NOW - 5000, NOW), 'just now'));
test('agoText: one minute', () => assert.equal(A.agoText(NOW - MIN, NOW), '1 minute ago'));
test('agoText: minutes', () => assert.equal(A.agoText(NOW - 5 * MIN, NOW), '5 minutes ago'));
test('agoText: hours', () => assert.equal(A.agoText(NOW - 3 * 60 * MIN, NOW), '3 hours ago'));
test('agoText: yesterday', () => assert.equal(A.agoText(NOW - 30 * 60 * MIN, NOW), 'yesterday'));
test('agoText: days', () => assert.equal(A.agoText(NOW - 4 * DAY, NOW), '4 days ago'));
test('agoText: a date after a week', () => assert.match(A.agoText(NOW - 30 * DAY, NOW), /Nov 17, 2026/));

/* ---------- The check ---------- */
// Takes every game from the queue, like the engines would.
const drain = (seen) => async (queue) => { for (let g; (g = await queue.take());) seen.push(g.id); };
const fake = (games, calls = []) => async (user, opts) => { calls.push({ user, ...opts }); opts.onGames?.(games); return games; };

test('the check downloads from both sites and analyzes every new game', async () => {
  const seen = [];
  const r = await A.syncAccounts({ accounts: accts(), now: NOW, fetchers: { chesscom: fake([{ id: 'c1' }, { id: 'c2' }]), lichess: fake([{ id: 'l1' }]) }, analyze: drain(seen) });
  assert.deepEqual(seen.sort(), ['c1', 'c2', 'l1']);
  assert.deepEqual(r.checked.sort(), ['chesscom', 'lichess']);
  assert.equal(r.fresh, 3);
});
test('games already analyzed are skipped', async () => {
  const seen = [];
  const r = await A.syncAccounts({ accounts: { lichess: { user: 'x' } }, now: NOW, hasGame: (id) => id === 'old', fetchers: { lichess: fake([{ id: 'old' }, { id: 'new' }]) }, analyze: drain(seen) });
  assert.deepEqual(seen, ['new']);
  assert.equal(r.skipped, 1);
});
test('the check passes the username, limit and date to the importer', async () => {
  const calls = [];
  await A.syncAccounts({ accounts: { chesscom: { user: 'Ben', checkedAt: NOW - DAY } }, now: NOW, fetchers: { chesscom: fake([], calls) }, analyze: drain([]) });
  assert.equal(calls[0].user, 'Ben');
  assert.equal(calls[0].max, A.MAX_NEW);
  assert.equal(calls[0].since, NOW - 2 * DAY);
});
test('accounts checked recently are left alone', async () => {
  const calls = [];
  const r = await A.syncAccounts({ accounts: { chesscom: { user: 'Ben', checkedAt: NOW - MIN } }, now: NOW, fetchers: { chesscom: fake([], calls) }, analyze: drain([]) });
  assert.equal(calls.length, 0);
  assert.deepEqual(r.checked, []);
});
test('one site failing does not stop the other', async () => {
  const seen = [];
  const r = await A.syncAccounts({
    accounts: accts(), now: NOW, analyze: drain(seen),
    fetchers: { chesscom: async () => { throw new Error('No player with that username was found.'); }, lichess: fake([{ id: 'l1' }]) },
  });
  assert.deepEqual(seen, ['l1']);
  assert.deepEqual(r.checked, ['lichess']);
  assert.deepEqual(r.errors, [{ site: 'chesscom', message: 'No player with that username was found.' }]);
});
test('with nothing due the check does not analyze', async () => {
  let called = false;
  const r = await A.syncAccounts({ accounts: {}, now: NOW, fetchers: {}, analyze: async () => { called = true; } });
  assert.equal(called, false);
  assert.deepEqual(r, { checked: [], errors: [], fresh: 0, skipped: 0 });
});
test('a stopped check reports the stop', async () => {
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    A.syncAccounts({ accounts: { lichess: { user: 'x' } }, now: NOW, signal: ac.signal, fetchers: { lichess: fake([]) }, analyze: drain([]) }),
    (e) => e.name === 'AbortError',
  );
});

test('summary: new games and puzzles', () => assert.equal(A.summaryText({ checked: ['lichess'], fresh: 3 }, 4), '3 new games analyzed, 4 new puzzles.'));
test('summary: one game, one puzzle', () => assert.equal(A.summaryText({ checked: ['lichess'], fresh: 1 }, 1), '1 new game analyzed, 1 new puzzle.'));
test('summary: nothing new', () => assert.equal(A.summaryText({ checked: ['chesscom'], fresh: 0 }), 'No new games since the last check.'));
test('summary: names the site that failed', () => assert.equal(A.summaryText({ errors: [{ site: 'chesscom', message: 'Request failed (500).' }] }), 'Chess.com: Request failed (500).'));

/* ---------- Queue: waiting for the first game ---------- */
test('ready is true at once when a game is waiting', async () => {
  const q = new GameQueue();
  q.push([{ id: 1 }]);
  assert.equal(await q.ready(), true);
  assert.equal((await q.take()).id, 1);
});
test('ready waits for a game and leaves it in the queue', async () => {
  const q = new GameQueue();
  const r = q.ready();
  q.push([{ id: 7 }]);
  assert.equal(await r, true);
  assert.equal(q.size, 1);
  assert.equal((await q.take()).id, 7);
});
test('ready is false when the queue closes empty', async () => {
  const q = new GameQueue();
  const r = q.ready();
  q.close();
  assert.equal(await r, false);
});

/* ---------- Saved accounts ---------- */
test('accounts start empty', () => { store.setAccount('chesscom', null); store.setAccount('lichess', null); assert.deepEqual(store.accounts(), {}); });
test('linking saves the account', () => {
  store.setAccount('lichess', { user: 'ben', linkedAt: NOW });
  assert.deepEqual(store.accounts().lichess, { user: 'ben', linkedAt: NOW });
  store.setAccount('lichess', null);
});
test('markChecked records the check time', () => {
  store.setAccount('chesscom', { user: 'ben', linkedAt: NOW });
  store.markChecked('chesscom', NOW + 5);
  assert.equal(store.accounts().chesscom.checkedAt, NOW + 5);
  store.setAccount('chesscom', null);
});
test('markChecked ignores an unlinked site', () => {
  store.markChecked('lichess', NOW);
  assert.equal(store.accounts().lichess, undefined);
});
test('unlinking removes only that account', () => {
  store.setAccount('chesscom', { user: 'a' });
  store.setAccount('lichess', { user: 'b' });
  store.setAccount('chesscom', null);
  assert.deepEqual(Object.keys(store.accounts()), ['lichess']);
  store.setAccount('lichess', null);
});
test('accounts are saved to the browser', () => {
  store.setAccount('lichess', { user: 'saved' });
  assert.equal(JSON.parse(mem.get('tactics-trainer.v1')).accounts.lichess.user, 'saved');
  store.setAccount('lichess', null);
});
test('deleting all puzzles keeps the linked accounts', () => {
  store.setAccount('lichess', { user: 'keep' });
  store.addGame('g1', [{ id: 'p1', category: 'blunder', fen: 'x', solution: ['e2e4'] }]);
  store.clearAll();
  assert.equal(store.all().length, 0);
  assert.equal(store.accounts().lichess.user, 'keep');
  store.setAccount('lichess', null);
});
test('checking on open is on by default and can be turned off', () => {
  assert.equal(store.autoCheck(), true);
  store.setAutoCheck(false);
  assert.equal(store.autoCheck(), false);
  store.clearAll();
  assert.equal(store.autoCheck(), false, 'the setting survives deleting puzzles');
  store.setAutoCheck(true);
  assert.equal(store.autoCheck(), true);
});

/* ---------- Importers: since and player lookup ---------- */
test('monthEnd is the first moment of the next month', () => {
  assert.equal(monthEnd('https://api.chess.com/pub/player/me/games/2026/11'), Date.UTC(2026, 11, 1));
  assert.equal(monthEnd('https://api.chess.com/pub/player/me/games/2026/12'), Date.UTC(2027, 0, 1));
});
test('monthEnd of an odd URL never filters it out', () => assert.equal(monthEnd('nonsense'), Infinity));

const cc = (n, end) => ({ url: `https://www.chess.com/game/live/${n}`, uuid: `u${n}`, rules: 'chess', time_class: 'blitz', end_time: end / 1000,
  pgn: '[White "Me"]\n[Black "Rival"]\n\n1. e4 e5 *', white: { username: 'Me', result: 'win' }, black: { username: 'Rival', result: 'resigned' } });
test('chess.com since: skips older months and older games', async () => {
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    if (String(url).endsWith('/archives')) return json({ archives: ['https://api.chess.com/pub/player/me/games/2026/10', 'https://api.chess.com/pub/player/me/games/2026/12'] });
    return json({ games: [cc(1, Date.UTC(2026, 11, 1)), cc(2, Date.UTC(2026, 11, 16))] });
  };
  const games = await chessComGames('me', { max: 50, since: Date.UTC(2026, 11, 10) });
  assert.deepEqual(games.map((g) => g.id), ['chesscom:u2']);
  assert.ok(!asked.some((u) => u.endsWith('/10')), 'October is not downloaded');
});
test('chess.com without since keeps every game', async () => {
  globalThis.fetch = async (url) => (String(url).endsWith('/archives')
    ? json({ archives: ['https://api.chess.com/pub/player/me/games/2026/12'] })
    : json({ games: [cc(1, Date.UTC(2026, 11, 1)), cc(2, Date.UTC(2026, 11, 16))] }));
  assert.equal((await chessComGames('me', { max: 50 })).length, 2);
});
test('lichess since is sent to the API', async () => {
  let asked = '';
  globalThis.fetch = async (url) => { asked = String(url); return new Response(''); };
  await lichessGames('me', { since: 1765900000123 });
  assert.match(asked, /since=1765900000123/);
});
test('lichess without since sends no date', async () => {
  let asked = '';
  globalThis.fetch = async (url) => { asked = String(url); return new Response(''); };
  await lichessGames('me');
  assert.doesNotMatch(asked, /since=/);
});
test('lookupPlayer returns the Chess.com name with its capitals', async () => {
  const fetchFn = async (url) => { assert.match(String(url), /api\.chess\.com\/pub\/player\/hikaru$/); return json({ username: 'hikaru', name: 'Hikaru Nakamura' }); };
  assert.deepEqual(await lookupPlayer('chesscom', 'Hikaru', { fetchFn }), { site: 'chesscom', user: 'hikaru' });
});
test('lookupPlayer returns the Lichess name with its capitals', async () => {
  const fetchFn = async (url) => { assert.match(String(url), /lichess\.org\/api\/user\/drnykterstein$/); return json({ id: 'drnykterstein', username: 'DrNykterstein' }); };
  assert.deepEqual(await lookupPlayer('lichess', 'drnykterstein', { fetchFn }), { site: 'lichess', user: 'DrNykterstein' });
});
test('lookupPlayer explains an unknown player', async () => {
  await assert.rejects(lookupPlayer('lichess', 'nobody', { fetchFn: async () => json({}, 404) }), /No Lichess player is called "nobody"/);
});
test('lookupPlayer explains rate limiting', async () => {
  await assert.rejects(lookupPlayer('chesscom', 'x', { fetchFn: async () => json({}, 429) }), /rate-limiting/);
});
test('lookupPlayer refuses a closed account', async () => {
  await assert.rejects(lookupPlayer('lichess', 'gone', { fetchFn: async () => json({ username: 'gone', disabled: true }) }), /closed/);
});
