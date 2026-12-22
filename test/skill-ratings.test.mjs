// How the skill ratings are measured (js/skill-stats.js) and compared with players of the same
// strength (js/skill-score.js, js/skill-peers.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameSkills, clockLead, pgnClocks, SKILL_RULES } from '../js/skill-stats.js';
import { AREA_VALUES, PEER_NODES, RATING_RANGE, normalCdf, peerSpeed, placeOf, scoreArea, skillScore, toLichess, typical } from '../js/skill-score.js';
import { PEERS, PEERS_VERSION, PEER_GAMES } from '../js/skill-peers.js';
import { AREAS } from '../js/skills.js';
import { analyzeGameFull, DEFAULTS } from '../js/analyzer.js';
import { nodeEngine } from './node-engine.mjs';

// Winning chances for White by ply -> for the side to move, padded with a level opening.
const line = (whites, from = SKILL_RULES.from) => [...Array(from).fill(null), ...whites].map((w, k) => (w == null ? null : k % 2 ? 100 - w : w));
const run = (whites, over = {}) => {
  const win = line(whites);
  return gameSkills({ win, material: Array(win.length).fill(62), color: 'w', result: 'draw', ...over });
};
const at = (over = {}) => ({ speed: 'blitz', rating: 1600, gap: 0, black: 0, ...over });

/* ---------- One game ---------- */
test('a level game: no slips, no chances, nothing to convert or save', () => {
  const sk = run([50, 50, 50, 50, 50]);
  assert.deepEqual(sk.safe, [0, 2]);
  assert.deepEqual(sk.pos, [0, 2]);
  for (const k of ['tac', 'end', 'conv', 'def', 'clk']) assert.equal(sk[k], undefined, k);
});

test('a slip counts against the player who made it only', () => {
  const whites = [50, 30, 30, 30, 30]; // White drops 20 at ply 8
  assert.deepEqual(run(whites).safe, [1, 2]);
  assert.equal(run(whites, { color: 'b' }).safe[0], 0);
});

test("an opponent's slip is a chance: kept in full, in half, or not at all", () => {
  const chance = (after) => run([50, 50, 80, after, after], {}).tac; // Black slips at ply 9
  assert.deepEqual(chance(80), [1, 1]);
  assert.deepEqual(chance(65), [0.5, 1]);
  assert.deepEqual(chance(50), [0, 1]);
  assert.deepEqual(chance(20), [0, 1], 'never below zero');
});

test('answering a chance badly is a tactics miss, not also a safety slip', () => {
  const sk = run([50, 50, 80, 50, 50]);
  assert.deepEqual(sk.tac, [0, 1]);
  assert.equal(sk.safe[0], 0);
});

test('slips in a decided game do not count', () => {
  assert.equal(run([97, 80, 80, 80, 80]).safe[0], 0);
  assert.equal(run([5, 0, 0, 0, 0]).safe, undefined);
});

test('one blunder costs positional play at most the cap', () => {
  assert.equal(run([70, 21, 21, 21, 21]).pos[0], SKILL_RULES.quietCap);
});

test('the endgame: what you scored against what the position was worth when it began', () => {
  const win = line([50, 50, 30, 30, 30, 30, 30, 30, 30]);
  const material = win.map((_, k) => (k < 10 ? 62 : 20));
  const sk = (over) => gameSkills({ win, material, color: 'w', result: 'draw', ...over });
  assert.deepEqual(sk().end, [0.5, 0.3]);
  assert.deepEqual(sk({ color: 'b', result: 'loss' }).end, [0, 0.7]);
  assert.equal(sk({ material: win.map((_, k) => (k < 13 ? 62 : 20)) }).end, undefined, 'over in a few moves');
  assert.equal(sk({ result: null }).end, undefined, 'no result');
  assert.equal(sk().pos[1], 1, 'endgame moves are not positional ones');
});

test('converting and defense: the points scored after a winning or losing position', () => {
  assert.equal(run([50, 85, 60, 60, 60], { result: 'draw' }).conv, 0.5);
  assert.equal(run([50, 85, 60, 60, 60], { result: 'draw', color: 'b' }).def, 0.5);
  assert.equal(run([50, 15, 60, 60, 60], { result: 'win' }).def, 1);
});

test('the last position alone is the result, not a win that was converted', () => {
  assert.equal(run([50, 50, 50, 50, 100], { result: 'win' }).conv, undefined);
});

test('the opening is judged after move 15, or where a shorter game ended', () => {
  const long = run(Array.from({ length: 40 }, (_, i) => (i + 8 === 30 ? 62 : 50)));
  assert.equal(long.op, 62);
  assert.equal(run([50, 20, 10]).op, 10, 'losing by move 6 counts too');
  assert.equal(run([50, 20, 10], { color: 'b' }).op, 90);
});

test('a game that starts with Black to move keeps the sides straight', () => {
  const win = line([50, 30, 30, 30, 30]);
  assert.deepEqual(gameSkills({ win, material: Array(win.length).fill(62), color: 'b', first: 'b', result: 'loss' }).safe, [1, 2]);
});

test('gaps in the winning chances are skipped, an empty game gives an empty record', () => {
  assert.doesNotThrow(() => run([50, null, 50, 50, 50]));
  assert.deepEqual(gameSkills({ win: [null], material: [62], color: 'w', result: null }), { v: SKILL_RULES.version });
});

/* ---------- The clock ---------- */
test('clocks come from the PGN comments, with hours and tenths', () => {
  assert.deepEqual(pgnClocks('1. e4 {[%clk 0:02:59.9]} 1... e5 { [%eval 0.2] [%clk 1:00:03] }'), [179.9, 3603]);
  assert.equal(pgnClocks('1. e4 e5'), null);
  assert.equal(pgnClocks(undefined), null);
});

test('the clock lead is your share of time left minus the opponent\'s', () => {
  const clocks = Array.from({ length: 40 }, (_, k) => (k < 2 ? 100 : k % 2 ? 40 : 60));
  assert.ok(Math.abs(clockLead(clocks, 0) - 0.2) < 1e-9);
  assert.ok(Math.abs(clockLead(clocks, 1) + 0.2) < 1e-9);
  assert.equal(clockLead(clocks.slice(0, 12), 0), null, 'too short to tell');
  assert.equal(clockLead(null, 0), null);
});

test('a lost flag is kept with the chances it threw away; winning on time costs nothing', () => {
  const whites = Array(40).fill(70), clocks = Array(47).fill(60);
  assert.equal(run(whites, { clocks, result: 'loss', onTime: true }).flag, 0.7);
  assert.equal(run(whites, { clocks, result: 'win', onTime: true }).flag, undefined);
  assert.equal(run(whites, { clocks, result: 'loss' }).flag, undefined);
  assert.ok(AREA_VALUES.time.value({ clk: 0.1, flag: 0.6 })[0] < AREA_VALUES.time.value({ clk: 0.1 })[0]);
});

/* ---------- Peers and scores ---------- */
test('the peer table covers every area and matches the current rules', () => {
  assert.equal(PEERS_VERSION, SKILL_RULES.version);
  assert.deepEqual(Object.keys(PEERS).sort(), AREAS.map((a) => a.key).sort());
  assert.ok(PEER_GAMES > 3000);
  for (const [k, p] of Object.entries(PEERS)) {
    assert.ok(p.between > 0 && p.within > p.between, k);
    for (const v of [p.at.bullet, p.at.blitz, p.at.rapid, p.rating, p.gap, p.black, p.nodes]) assert.ok(Number.isFinite(v), k);
  }
});

test('stronger players are expected to do better, and nobody as well against stronger opponents', () => {
  for (const k of ['tactics', 'safety', 'positional', 'converting']) assert.ok(PEERS[k].rating * (AREA_VALUES[k].up ? 1 : -1) > 0, k);
  for (const k of ['opening', 'endgame', 'converting', 'defense']) assert.ok(PEERS[k].gap < 0, k);
});

test('typical play for your rating is 50, at any rating, speed, color or search size', () => {
  for (const key of Object.keys(PEERS)) for (const place of [at(), at({ rating: 1100, speed: 'bullet' }), at({ rating: 2300, speed: 'rapid', black: 1 }), at({ gap: 200 }), at({ nodes: 2500 })]) {
    const v = typical(PEERS[key], place);
    assert.equal(scoreArea(key, Array(30).fill({ v: [v * 10, 10], at: place })).score, 50, key);
  }
});

test('the same play rates higher for a lower-rated player', () => {
  const s = (rating) => scoreArea('safety', Array(50).fill({ v: [3, 25], at: at({ rating }) })).score;
  assert.ok(s(1200) > s(1600) && s(1600) > s(2000), `${s(1200)} ${s(1600)} ${s(2000)}`);
});

test('more games move a rating further from 50 and raise its trust', () => {
  const s = (n) => scoreArea('converting', Array(n).fill({ v: [0.9, 1], at: at() }));
  assert.ok(s(5).score < s(50).score && s(50).score < s(500).score);
  assert.ok(s(5).trust < s(50).trust && s(500).trust < 1);
  assert.equal(skillScore([], { up: true, peer: PEERS.converting }), null);
});

test('the normal curve', () => {
  for (const [z, p] of [[0, 0.5], [1, 0.8413], [-1, 0.1587], [1.96, 0.975], [-3, 0.00135]]) assert.ok(Math.abs(normalCdf(z) - p) < 1e-4, String(z));
});

test('Chess.com ratings are placed on the Lichess scale, always rising', () => {
  assert.equal(toLichess(1200, 'blitz'), 1530);
  assert.equal(toLichess(1750, 'rapid'), 1970);
  for (const sp of ['bullet', 'blitz', 'rapid']) for (let r = 100; r < 3200; r += 50) assert.ok(toLichess(r + 50, sp) > toLichess(r, sp), `${sp} ${r}`);
});

test('a game is placed by speed, rating, gap and color', () => {
  assert.deepEqual(placeOf({ site: 'Lichess', timeClass: 'blitz', myRating: 1700, oppRating: 1760, userColor: 'b' }), at({ rating: 1700, gap: 60, black: 1 }));
  assert.equal(placeOf({ site: 'Chess.com', timeClass: 'rapid', myRating: 1750, oppRating: 1750 }).rating, 1970);
  assert.equal(placeOf({ site: 'Lichess', timeClass: 'blitz', myRating: 400 }).rating, RATING_RANGE[0]);
  assert.equal(placeOf({ site: 'PGN' }), null);
  assert.equal(placeOf({ site: 'PGN' }, 1500).rating, 1500);
  assert.deepEqual(['ultraBullet', 'bullet', 'blitz', 'rapid', 'classical', 'daily', null].map(peerSpeed), ['bullet', 'bullet', 'blitz', 'rapid', 'rapid', 'rapid', 'blitz']);
});

/* ---------- From a real import ---------- */
const PGN = '[Result "0-1"]\n\n1. e4 {[%clk 0:03:00]} e5 {[%clk 0:03:00]} 2. Nf3 {[%clk 0:02:58]} Nc6 {[%clk 0:02:59]} 3. Bc4 {[%clk 0:02:56]} d6 {[%clk 0:02:58]} 4. Nc3 {[%clk 0:02:50]} Bg4 {[%clk 0:02:57]} '
  + '5. h3 {[%clk 0:02:40]} Bh5 {[%clk 0:02:56]} 6. Nxe5 {[%clk 0:02:20]} Bxd1 {[%clk 0:02:55]} 7. a3 {[%clk 0:02:00]} Nxe5 {[%clk 0:02:54]} 8. Kxd1 {[%clk 0:01:50]} Nxc4 {[%clk 0:02:53]} '
  + '9. d3 {[%clk 0:01:40]} Ne5 {[%clk 0:02:50]} 10. Bf4 {[%clk 0:01:30]} Nf6 {[%clk 0:02:48]} 11. Ke2 {[%clk 0:01:20]} Be7 {[%clk 0:02:46]} 0-1';
const engine = await nodeEngine();
const sides = async (cfg, over = {}) => Promise.all(['w', 'b'].map(async (userColor) => (await analyzeGameFull({ id: userColor, pgn: PGN, userColor, ...over }, engine, { cfg: { ...DEFAULTS, depth: 8, screenNodes: 3000, ...cfg } })).summary.sk));

test('an import saves the skill record: White blundered and fell behind on the clock', async () => {
  const [w, b] = await sides({});
  assert.equal(w.nodes, 3000);
  assert.ok(w.safe[0] + (w.tac?.[1] || 0) >= 1, JSON.stringify(w));
  assert.ok(w.op < 15 && b.op > 85, `${w.op} ${b.op}`);
  assert.ok(w.clk < -0.2 && Math.abs(w.clk + b.clk) < 0.01, `${w.clk} ${b.clk}`);
  assert.equal(b.conv, 1);
  assert.equal(w.def, 0);
});

test('a Deep import measures the skills with the same quick search as the peers', async () => {
  const [w] = await sides({ screen: false });
  assert.equal(w.nodes, PEER_NODES);
  assert.ok(w.op < 15);
});

test("Lichess's own, deeper evaluations are not mixed into the skill record", async () => {
  const evals = Array(22).fill({ eval: 0 });
  const [w] = await sides({}, { evals });
  assert.equal(w.nodes, PEER_NODES);
  assert.ok(w.op < 15, 'from our engine, not the flat evaluations');
});

test('daily games have no clock rating', async () => {
  const [w] = await sides({}, { timeClass: 'daily' });
  assert.equal(w.clk, undefined);
});
