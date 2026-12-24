// The master game library: games from top events with their moments found ahead of time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { classicPgn, CLASSICS } from '../js/masters.js';
import { pgnGames } from '../js/importers.js';
import { buildStudy } from '../js/study.js';
import * as L from '../js/master-library.js';

const dir = new URL('../data/masters/', import.meta.url);
const readJson = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const label = (m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}`;

// A game the way a Lichess broadcast exports it: clocks, evals and comments back to back.
const BROADCAST = `[Event "Test Masters"]
[Site "Wijk aan Zee"]
[Date "2026.01.20"]
[Round "4"]
[White "Carlsen, Magnus"]
[Black "Gukesh D"]
[Result "1-0"]
[TimeControl "40/7200:1800+30"]
[GameURL "https://lichess.org/broadcast/test/round-4/abc/def"]

1. e4 { [%eval 0.2] [%clk 1:59:56] } 1... e5 { [%clk 1:59:50] } 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6 18. exf6 Rg8 19. Rad1?! { [%eval 1.2] } { Inaccuracy. Something was best. } { [%clk 0:30:05] } 19... Qxf3 20. Rxe7+ Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7# 1-0`;

const puzzle = (over = {}) => ({ moveNo: 21, userColor: 'w', playedSan: 'Qxd7+', solution: ['a4d7', 'e8d7', 'd3f5', 'd7e8', 'f5d7', 'e8f8', 'a3e7'], mate: 4, ...over });
const COLL = { id: 'test-2026', name: 'Test Masters 2026' };

/* ---------- names and filters ---------- */
test('displayName turns "Last, First" around', () => {
  assert.equal(L.displayName('Carlsen, Magnus'), 'Magnus Carlsen');
  assert.equal(L.displayName('Gukesh D'), 'Gukesh D');
  assert.equal(L.displayName(''), '');
});
test('shortName is the family name, or the first word without a comma', () => {
  assert.equal(L.shortName('Carlsen, Magnus'), 'Carlsen');
  assert.equal(L.shortName('Ding, Liren'), 'Ding');
  assert.equal(L.shortName('Gukesh D'), 'Gukesh');
  assert.equal(L.shortName('Praggnanandhaa R'), 'Praggnanandhaa');
});
test('baseSeconds reads the time controls broadcasts use', () => {
  assert.equal(L.baseSeconds('40/7200:1800+30'), 7200);
  assert.equal(L.baseSeconds('5400+30'), 5400);
  assert.equal(L.baseSeconds('40/5400+30:1800+30'), 5400);
  assert.equal(L.baseSeconds('600+0'), 600);
  assert.equal(L.baseSeconds('90 minutes for the first 40 moves, followed by 30 minutes'), 5400);
  assert.equal(L.baseSeconds(''), 0);
});
test('isLibraryGame keeps a decisive classical game', () => assert.ok(L.isLibraryGame(BROADCAST)));
test('isLibraryGame leaves out draws', () => assert.ok(!L.isLibraryGame(BROADCAST.replace(/1-0/g, '1/2-1/2'))));
test('isLibraryGame leaves out rapid, blitz and armageddon games', () => {
  assert.ok(!L.isLibraryGame(BROADCAST.replace('40/7200:1800+30', '600+0')));
  assert.ok(!L.isLibraryGame(BROADCAST.replace('[Round "4"]', '[Round "Armageddon"]')));
  assert.ok(!L.isLibraryGame(BROADCAST.replace('[Event "Test Masters"]', '[Event "Test Blitz"]')));
  assert.ok(!L.isLibraryGame(BROADCAST.replace('[Round "4"]', '[Round "Tiebreak 1"]')));
});
test('isLibraryGame leaves out short games and broken ones', () => {
  assert.ok(!L.isLibraryGame('[Event "x"]\n[Result "1-0"]\n\n1. f3 e5 2. g4 Qh4# 0-1'.replace(/1-0/, '0-1')));
  assert.ok(!L.isLibraryGame('[Event "x"]\n[Result "1-0"]\n\n1. e4 e5 2. Ke5 1-0'));
});
test('cleanMoves drops comments, clocks and evals', () => {
  const m = L.cleanMoves(BROADCAST);
  assert.ok(!/[{}%]/.test(m));
  assert.match(m, /^1\. e4 e5 2\. Nf3 Nc6/);
  assert.match(m, /24\. Bxe7# 1-0$/);
});

/* ---------- PGN with comments back to back ---------- */
test('pgnGames reads a Lichess broadcast game with comments back to back', () => {
  const [g] = pgnGames(BROADCAST, '');
  const c = new Chess();
  c.loadPgn(g.pgn);
  assert.equal(c.history().length, 47);
});
test('pgnGames keeps the comment text when it merges comments', () => {
  const [g] = pgnGames(BROADCAST, '');
  assert.match(g.pgn, /Inaccuracy\. Something was best\./);
});

/* ---------- a library game ---------- */
test('libraryGameFrom makes a game the Masters page can play', () => {
  const g = L.libraryGameFrom(BROADCAST, [puzzle()], COLL);
  assert.equal(g.title, 'Carlsen vs Gukesh');
  assert.equal(g.white, 'Magnus Carlsen');
  assert.equal(g.black, 'Gukesh D');
  assert.equal(g.wShort, 'Carlsen');
  assert.equal(g.event, 'Test Masters 2026');
  assert.equal(g.round, '4');
  assert.equal(g.year, 2026);
  assert.equal(g.result, '1-0');
  assert.equal(g.collection, 'test-2026');
  assert.equal(g.url, 'https://lichess.org/broadcast/test/round-4/abc/def');
  assert.ok(g.id.startsWith('test-2026-'));
  assert.equal(L.collectionOf(g.id), 'test-2026');
  assert.deepEqual(g.keys, [{ at: '21.Qxd7+', moves: 4, note: 'Mate in 4.' }]);
  const st = buildStudy(g);
  assert.equal(st.moments.length, 1);
  assert.equal(st.moments[0].solution.length, 7);
});
test('libraryGameFrom explains an only move by the winning chances', () => {
  const g = L.libraryGameFrom(BROADCAST, [puzzle({ mate: null, solution: ['a4d7'], altSan: 'Qa3', playedWin: 90, altWin: 50 })], COLL);
  assert.equal(g.keys[0].moves, 1);
  assert.match(g.keys[0].note, /Qa3 instead would have dropped from 90% to 50%/);
});
test('libraryGameFrom returns nothing when there is nothing to find', () => assert.equal(L.libraryGameFrom(BROADCAST, [], COLL), null));
test('libraryGameFrom keeps at most MAX_KEYS moments', () => {
  const g = L.libraryGameFrom(BROADCAST, Array.from({ length: 7 }, () => puzzle()), COLL);
  assert.equal(g.keys.length, L.MAX_KEYS);
});
test('a moment never asks for more moves than the game has left (a resignation)', () => {
  // 24.Bxe7# is the last move: a 3-move line from the engine shrinks to the one move played.
  const g = L.libraryGameFrom(BROADCAST, [puzzle({ moveNo: 24, playedSan: 'Bxe7#', solution: ['d7e7', 'x', 'y', 'z', 'w'], mate: 1 })], COLL);
  assert.equal(g.keys[0].moves, 1);
});
test('libraryGameFrom skips a moment that is not in the game', () => {
  assert.equal(L.libraryGameFrom(BROADCAST, [puzzle({ moveNo: 30, playedSan: 'Qh7#' })], COLL), null);
});
test('the same game always gets the same id', () => {
  assert.equal(L.libraryGameFrom(BROADCAST, [puzzle()], COLL).id, L.libraryGameFrom(BROADCAST, [puzzle()], COLL).id);
});

/* ---------- loading in the browser ---------- */
const fakeFetch = (files, calls = []) => async (url) => {
  calls.push(url);
  const name = url.split('/').pop();
  return files[name] ? { ok: true, status: 200, json: async () => files[name] } : { ok: false, status: 404 };
};
test('libraryIndex and libraryGames download once and cache', async () => {
  L._resetCache();
  const game = L.libraryGameFrom(BROADCAST, [puzzle()], COLL);
  const calls = [];
  const f = fakeFetch({ 'index.json': { collections: [{ id: 'test-2026', name: 'Test', count: 1 }] }, 'test-2026.json': { games: [game] } }, calls);
  assert.equal((await L.libraryIndex(f)).length, 1);
  await L.libraryIndex(f);
  assert.equal(L.loadedGame(game.id), null, 'not loaded yet');
  assert.equal((await L.libraryGames('test-2026', f))[0].id, game.id);
  await L.libraryGames('test-2026', f);
  assert.deepEqual(calls, ['data/masters/index.json', 'data/masters/test-2026.json']);
  assert.equal(L.loadedGame(game.id).title, 'Carlsen vs Gukesh');
  L._resetCache();
});
test('libraryGames reports a failed download', async () => {
  L._resetCache();
  await assert.rejects(L.libraryGames('nope', fakeFetch({})), /Could not load/);
  await assert.rejects(L.libraryIndex(fakeFetch({})), /Could not load the master library/);
});
test('calls made while an event downloads share one download (search types fast)', async () => {
  L._resetCache();
  const calls = [];
  const f = fakeFetch({ 'index.json': { collections: [] }, 'a.json': { games: [{ id: 'a-1' }] } }, calls);
  const lists = await Promise.all([1, 2, 3, 4, 5, 6].map(() => L.libraryGames('a', f)));
  assert.ok(lists.every((g) => g[0].id === 'a-1'));
  await Promise.all([L.libraryIndex(f), L.libraryIndex(f), L.libraryIndex(f)]);
  assert.deepEqual(calls, ['data/masters/a.json', 'data/masters/index.json']);
  L._resetCache();
});
test('a failed download is tried again on the next call', async () => {
  L._resetCache();
  let up = false;
  const calls = [];
  const f = async (url) => { calls.push(url); return up ? { ok: true, status: 200, json: async () => (url.endsWith('index.json') ? { collections: [{ id: 'b' }] } : { games: [{ id: 'b-1' }] }) } : { ok: false, status: 503 }; };
  await assert.rejects(L.libraryGames('b', f), /503/);
  await assert.rejects(L.libraryIndex(f), /503/);
  up = true;
  assert.equal((await L.libraryGames('b', f))[0].id, 'b-1');
  assert.equal((await L.libraryIndex(f))[0].id, 'b');
  assert.equal(calls.length, 4);
  L._resetCache();
});
test('searchGames matches players, case ignored, and rounds', () => {
  const games = [{ white: 'Magnus Carlsen', black: 'Gukesh D', event: 'X', round: '4' }, { white: 'Hikaru Nakamura', black: 'Wei Yi', event: 'X', round: '5' }];
  assert.equal(L.searchGames(games, 'carlsen').length, 1);
  assert.equal(L.searchGames(games, 'WEI').length, 1);
  assert.equal(L.searchGames(games, 'round 5')[0].white, 'Hikaru Nakamura');
  assert.equal(L.searchGames(games, '  ').length, 2);
  assert.equal(L.searchGames(games, 'Kasparov').length, 0);
});

/* ---------- the shipped library ---------- */
const index = readJson('index.json');
const all = index.collections.flatMap((c) => readJson(`${c.id}.json`).games);

test('the library is credited to Lichess broadcasts under CC BY-SA 4.0', () => assert.match(index.source, /Lichess broadcasts.*CC BY-SA 4\.0/));
test('the library has at least 100 games, many more than the famous games', () => {
  assert.ok(all.length >= 100, `${all.length} games`);
  assert.ok(all.length > 5 * CLASSICS.length);
});
test('the library has at least eight events', () => assert.ok(index.collections.length >= 8));
test('each event in the index has its file, with the count it claims', () => {
  for (const c of index.collections) {
    const f = readJson(`${c.id}.json`);
    assert.equal(f.games.length, c.count, c.id);
    assert.ok(c.name && c.year >= 2024, c.id);
  }
});
test('library game ids are unique and never clash with the famous games', () => {
  const ids = all.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of CLASSICS) assert.ok(!ids.includes(g.id));
});
test('every library game names the event it is filed under', () => {
  for (const c of index.collections) for (const g of readJson(`${c.id}.json`).games) {
    assert.equal(g.collection, c.id);
    assert.equal(L.collectionOf(g.id), c.id);
    assert.equal(g.event, c.name);
  }
});
test('each event file stays small enough to open quickly on a phone', () => {
  for (const c of index.collections) {
    const bytes = fs.statSync(new URL(`${c.id}.json`, dir)).size;
    assert.ok(bytes < 150_000, `${c.id}: ${bytes} bytes`);
  }
});
test('every library game is legal, decisive, and ends the way it says', () => {
  for (const g of all) {
    const c = new Chess();
    c.loadPgn(classicPgn(g));
    assert.ok(c.history().length >= 30, g.id);
    assert.ok(['1-0', '0-1'].includes(g.result), g.id);
    if (c.isCheckmate()) assert.equal(c.turn() === 'w' ? '0-1' : '1-0', g.result, g.id);
    assert.ok(g.white && g.black && g.wShort && g.bShort && g.title, g.id);
  }
});
test('every moment is a move the winner played, with the game long enough to finish it', () => {
  for (const g of all) {
    const c = new Chess();
    c.loadPgn(classicPgn(g));
    const h = c.history({ verbose: true });
    assert.ok(g.keys.length >= 1 && g.keys.length <= L.MAX_KEYS, g.id);
    for (const k of g.keys) {
      const m = h.find((x) => label(x) === k.at);
      assert.ok(m, `${g.id} ${k.at}`);
      assert.equal(m.color, g.result === '1-0' ? 'w' : 'b', `${g.id} ${k.at}`);
      assert.ok(h.indexOf(m) + 2 * k.moves - 1 <= h.length, `${g.id} ${k.at}`);
      assert.equal(typeof k.note, 'string');
    }
  }
});
test('every library game opens on the Masters page with all its moments', () => {
  for (const g of all) assert.equal(buildStudy(g).moments.length, g.keys.length, g.id);
});
test('library games link back to their broadcast on Lichess', () => {
  for (const g of all) assert.match(g.url, /^https:\/\/lichess\.org\/broadcast\//, g.id);
});
