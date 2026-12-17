// Lichess's open formulas, ported from lila (AccuracyPercent.scala, AccuracyCP.scala), and the
// Lichess numbers that come with a game download.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lichessCps, lichessMoveAccuracy, lichessAccuracy, lichessAcpl, LICHESS_CEILING, shownAccuracy } from '../js/review.js';
import { lichessStats, lichessGameStats, lichessGames } from '../js/importers.js';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const W = '8/8/8/8/8/8/8/8 w - - 0 1', B = '8/8/8/8/8/8/8/8 b - - 0 1';
const ev = (cp, mate) => ({ win: 50, lines: [mate != null ? { mate, pv: [] } : { cp, pv: [] }] });

test('move accuracy: no loss is 100', () => {
  assert.equal(lichessMoveAccuracy(50, 50), 100);
  assert.equal(lichessMoveAccuracy(50, 70), 100);
});
test('move accuracy: Lichess\'s curve plus its 1-point bonus', () => {
  // 103.1668100711649 * e^(-0.04354415386753951 * 10) - 3.166924740191411 + 1
  assert.equal(lichessMoveAccuracy(60, 50).toFixed(3), '64.580');
  assert.equal(lichessMoveAccuracy(100, 0), 0);
  assert.equal(lichessMoveAccuracy(50.1, 50), 100, 'a tiny loss is capped at 100 by the bonus');
});
test('scores are White\'s, capped at ±1000, with mates at the cap', () => {
  const fens = [W, B, W, B, W];
  const cps = lichessCps([ev(30), ev(-2000), ev(null, 3), ev(null, -2), null], fens);
  assert.deepEqual(cps, [30, LICHESS_CEILING, LICHESS_CEILING, LICHESS_CEILING, null]);
});
test('finished positions: mated is the cap against the side to move, a draw is 0', () => {
  assert.deepEqual(lichessCps([{ over: 'mate', lines: [] }, { over: 'mate', lines: [] }, { over: 'draw', lines: [] }], [W, B, W]), [-1000, 1000, 0]);
});
test('ACPL is the mean loss per move, never below 0, rounded', () => {
  assert.deepEqual(lichessAcpl([20, 20, -80, -80, 0]), { w: 0, b: 40 });
  assert.deepEqual(lichessAcpl([0, -100, -100, -100, -100]), { w: 50, b: 0 });
  assert.deepEqual(lichessAcpl([0, -33]), { w: 33, b: null });
});
test('ACPL is capped like Lichess: a 1500 swing counts as at most 2000', () => {
  assert.deepEqual(lichessAcpl([1000, -1000]), { w: 2000, b: null });
  assert.deepEqual(lichessAcpl([0, -5000].map((c) => Math.max(-1000, c))), { w: 1000, b: null });
});
test('ACPL skips moves not checked yet', () => {
  assert.deepEqual(lichessAcpl([0, null, 0, -60]), { w: 60, b: null });
});
test('ACPL works for a game starting with Black to move', () => {
  assert.deepEqual(lichessAcpl([0, 100, 100], 'b'), { w: 0, b: 100 });
});
test('perfect play is 100% for both sides', () => {
  assert.deepEqual(lichessAccuracy(Array(21).fill(0)), { w: 100, b: 100 });
});
test('one blunder pulls a side down hard (harmonic mean), the other side stays perfect', () => {
  const cps = Array(21).fill(0);
  for (let k = 11; k < 21; k++) cps[k] = -600; // White's move from position 10 to 11 loses 6 pawns
  const a = lichessAccuracy(cps);
  assert.equal(a.b, 100);
  assert.ok(a.w < 80 && a.w > 30, String(a.w));
});
test('the same mistake costs the same for either color', () => {
  const wMistake = [0, 0, 0, -200, -200, -200, -200].concat(Array(14).fill(-200));
  const b2 = [0, 0, 200, 200].concat(Array(17).fill(200));
  const a = lichessAccuracy(wMistake), b = lichessAccuracy(b2);
  assert.equal(a.b, 100);
  assert.equal(b.w, 100);
  assert.ok(a.w < 100 && b.b < 100);
});
test('accuracy is unknown until moves are checked', () => {
  assert.deepEqual(lichessAccuracy([0]), { w: null, b: null });
  assert.deepEqual(lichessAccuracy([null, null, null]), { w: null, b: null });
});
test('short games use the smallest window', () => {
  const a = lichessAccuracy([0, 0, 300, 300]);
  assert.equal(a.w, 100, 'White\'s moves were perfect');
  assert.equal(a.b, 32.4, 'Black\'s one move lost 3 pawns');
});

/* ---------- Lichess's own numbers ---------- */
const liGame = (wa, ba) => ({ players: { white: { analysis: wa }, black: { analysis: ba } } });
test('Lichess\'s own accuracy and ACPL are read from the export', () => {
  assert.deepEqual(lichessStats(liGame({ accuracy: 91, acpl: 18 }, { accuracy: 84, acpl: 35 })),
    { accuracies: { w: 91, b: 84, site: 'Lichess' }, acpl: { w: 18, b: 35, site: 'Lichess' } });
});
test('ACPL alone (no accuracy flag) still comes through', () => {
  assert.deepEqual(lichessStats(liGame({ acpl: 18 }, { acpl: 35 })), { acpl: { w: 18, b: 35, site: 'Lichess' } });
});
test('games without Lichess analysis bring nothing', () => {
  assert.deepEqual(lichessStats({ players: { white: {}, black: {} } }), {});
  assert.deepEqual(lichessStats(null), {});
});
test('the Lichess download asks for accuracy and keeps it', async () => {
  let asked = '';
  globalThis.fetch = async (u) => {
    asked = String(u);
    const g = { id: 'abcdefgh', variant: 'standard', speed: 'blitz', status: 'mate', pgn: '1. e4 e5 *', createdAt: 1,
      players: { white: { user: { name: 'Me' }, rating: 1500, analysis: { accuracy: 88, acpl: 25 } }, black: { user: { name: 'You' }, rating: 1500, analysis: { accuracy: 70, acpl: 60 } } } };
    return new Response(JSON.stringify(g) + '\n', { status: 200 });
  };
  const [g] = await lichessGames('me', { max: 1 });
  assert.match(asked, /accuracy=true/);
  assert.deepEqual(g.accuracies, { w: 88, b: 70, site: 'Lichess' });
  assert.deepEqual(g.acpl, { w: 25, b: 60, site: 'Lichess' });
});
test('a Lichess game is looked up again for analysis done later', async () => {
  let asked = '';
  globalThis.fetch = async (u) => { asked = String(u); return json(liGame({ accuracy: 90, acpl: 20 }, { accuracy: 80, acpl: 40 })); };
  const st = await lichessGameStats({ id: 'lichess:abcdefgh' });
  assert.match(asked, /^https:\/\/lichess\.org\/game\/export\/abcdefgh\?.*accuracy=true/);
  assert.deepEqual(st.accuracies, { w: 90, b: 80, site: 'Lichess' });
  assert.equal(await lichessGameStats({ id: 'chesscom:1' }), null);
});
test('a Lichess lookup with no analysis gives null', async () => {
  globalThis.fetch = async () => json(liGame(undefined, undefined));
  assert.equal(await lichessGameStats({ id: 'x', url: 'https://lichess.org/abcdefgh/black' }), null);
});
test('Lichess\'s own accuracy is shown and labeled as Lichess\'s', () => {
  assert.deepEqual(shownAccuracy(80.4, { w: 91, b: 84, site: 'Lichess' }, 'w'), { value: 91, source: 'lichess', lichess: 80.4 });
});
