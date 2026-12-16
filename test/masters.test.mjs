// Master games: the classic library and the "find the master's move" finder, with the real engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeEngine } from './node-engine.mjs';
import { analyzeMasterGame, MASTER_DEFAULTS } from '../js/analyzer.js';
import { CLASSICS, classicPgn, TOP_PLAYERS } from '../js/masters.js';
import { Chess } from '../js/vendor/chess.js';

const cfg = { ...MASTER_DEFAULTS, depth: 10 };
const label = (m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}`;
const winnerOf = (g) => (g.result === '1-0' ? 'w' : g.result === '0-1' ? 'b' : 'both');
let engine;
test.before(async () => { engine = await nodeEngine(); });
test.after(() => engine.terminate());

test('there are at least ten classic games', () => assert.ok(CLASSICS.length >= 10));
test('classic ids are unique', () => assert.equal(new Set(CLASSICS.map((g) => g.id)).size, CLASSICS.length));
test('suggested players are on a supported site', () => {
  for (const p of TOP_PLAYERS) assert.ok(['chesscom', 'lichess'].includes(p.site) && p.user && p.name, JSON.stringify(p));
});

for (const g of CLASSICS) {
  test(`${g.title}: the game is legal and the result matches the headers`, () => {
    const c = new Chess();
    c.loadPgn(classicPgn(g));
    assert.ok(c.history().length > 15);
    assert.equal(c.header().White, g.white);
    assert.equal(c.header().Result, g.result);
    if (c.isCheckmate()) assert.equal(c.turn() === 'w' ? '0-1' : '1-0', g.result);
  });
  test(`${g.title}: its famous move is in the game, played by the winner`, () => {
    const c = new Chess();
    c.loadPgn(classicPgn(g));
    const h = c.history({ verbose: true });
    for (const k of g.keys) {
      const m = h.find((x) => label(x) === k.at);
      assert.ok(m, k.at);
      assert.equal(m.color, winnerOf(g), k.at);
      assert.ok(h.indexOf(m) + 2 * k.moves - 1 <= h.length, `${k.at} has enough moves after it`);
    }
  });
  test(`${g.title}: the finder turns the famous move into a puzzle`, async () => {
    const ps = await analyzeMasterGame({ ...g, id: g.id, pgn: classicPgn(g), studyColor: winnerOf(g) }, engine, { cfg });
    for (const k of g.keys) {
      const p = ps.find((x) => x.famous && `${x.moveNo}${x.userColor === 'w' ? '.' : '...'}${x.playedSan}` === k.at);
      assert.ok(p, `${k.at} in ${ps.map((x) => x.playedSan).join(' ')}`);
      assert.equal(p.solution.length, 2 * k.moves - 1);
    }
    for (const p of ps) {
      assert.equal(p.category, 'master');
      assert.equal(p.userColor, winnerOf(g));
      assert.equal(p.player, p.userColor === 'w' ? g.white : g.black);
      // Every puzzle's solution is legal from its position.
      const c = new Chess(p.fen);
      for (const u of p.solution) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    }
    assert.equal(new Set(ps.map((p) => p.id)).size, ps.length, 'no duplicate puzzles');
  });
}

const OPERA = CLASSICS.find((g) => g.id === 'opera');
const opera = (extra = {}) => ({ ...OPERA, id: 'o', pgn: classicPgn(OPERA), studyColor: 'w', ...extra });

test('studying Black only gives Black puzzles', async () => {
  const ps = await analyzeMasterGame(opera({ studyColor: 'b', keys: [] }), engine, { cfg });
  assert.ok(ps.every((p) => p.userColor === 'b'));
});
test('studying both sides can give puzzles for both', async () => {
  const ps = await analyzeMasterGame(opera({ studyColor: 'both' }), engine, { cfg });
  assert.ok(ps.some((p) => p.userColor === 'w'));
});
test('no key moves means no famous puzzles', async () => {
  const ps = await analyzeMasterGame(opera({ keys: [] }), engine, { cfg });
  assert.ok(ps.every((p) => !p.famous));
});
test('a key that is not in the game is ignored', async () => {
  const ps = await analyzeMasterGame(opera({ keys: [{ at: '5.Qh5', moves: 1 }] }), engine, { cfg });
  assert.ok(ps.every((p) => !p.famous));
});
test('progress reaches 100%', async () => {
  let last = 0;
  await analyzeMasterGame(opera(), engine, { cfg, onProgress: (f) => (last = f) });
  assert.equal(last, 1);
});
test('a cancelled analysis stops with AbortError', async () => {
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(analyzeMasterGame(opera(), engine, { cfg, signal: ac.signal }), { name: 'AbortError' });
});
test('the opening is skipped', async () => {
  const ps = await analyzeMasterGame(opera({ keys: [] }), engine, { cfg });
  assert.ok(ps.every((p) => p.moveNo >= cfg.skipMoves));
});
test('a short miniature with no key gets its mating attack', async () => {
  // Legal's mate: 7.Nxe5! wins because Bxd1 allows Bxf7+ and Nd5#.
  const pgn = '1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0';
  const ps = await analyzeMasterGame({ id: 'legal', pgn, white: 'A', black: 'B', studyColor: 'w' }, engine, { cfg: { ...cfg, skipMoves: 1 } });
  assert.ok(ps.some((p) => p.playedSan === 'Bxf7+' || p.playedSan === 'Nxe5'), ps.map((p) => p.playedSan).join());
});
test('puzzles carry the game details for the card', async () => {
  const [p] = await analyzeMasterGame(opera(), engine, { cfg });
  for (const k of ['white', 'black', 'event', 'year', 'player', 'opponent', 'fen', 'solution', 'themes']) assert.ok(p[k] != null, k);
});
test('winning chances are whole numbers from 0 to 100', async () => {
  const ps = await analyzeMasterGame(opera(), engine, { cfg });
  for (const p of ps) {
    assert.ok(Number.isInteger(p.playedWin) && p.playedWin >= 0 && p.playedWin <= 100);
    if (p.altWin != null) assert.ok(Number.isInteger(p.altWin));
  }
});
