import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/vendor/chess.js';
import { coreStrengths, STRENGTH_RULES } from '../js/strengths.js';
import { chancesTaken, analyzeGameFull, DEFAULTS, CHANCE } from '../js/analyzer.js';
import { nodeEngine } from './node-engine.mjs';

const FORK_FEN = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const game = (id, over = {}) => ({ id, userColor: 'w', result: 'draw', timeClass: 'blitz', at15: 50, curve: [[5, 50], [20, 50]], found: [], chancesMissed: 0, ...over });
const games = (n, over = () => ({})) => Array.from({ length: n }, (_, i) => game(`g${i}`, over(i)));
const fork = (moveNo = 20) => ({ ply: 2 * moveNo - 2, moveNo, san: 'Nxc7+', motifs: ['knight fork'], win: 90 });
const free = (moveNo = 22) => ({ ply: 2 * moveNo - 2, moveNo, san: 'Bxg4', motifs: ['hanging piece'], win: 85 });
const missedFork = (gameId) => ({ id: `${gameId}#m`, gameId, category: 'missed_win', moveNo: 20, fen: FORK_FEN, solution: ['b5c7'], bestWin: 90, playedWin: 50, playedSan: 'Kd2' });
const blunder = (gameId, moveNo = 25) => ({ id: `${gameId}#b${moveNo}`, gameId, category: 'blunder', moveNo, fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40', solution: ['g1f1'], bestWin: 50, playedWin: 10, playedSan: 'h3' });
const find = (r, key) => [...r.core, ...r.more].find((s) => s.key === key);

/* ---------- chancesTaken (pure) ---------- */

const movesOf = (pgn) => { const c = new Chess(); c.loadPgn(pgn); return c.history({ verbose: true }); };
const QUEEN_GIFT = movesOf('1. e4 e5 2. Nf3 Qh4 3. Nxh4 Nc6 4. d3 Nf6 *');

test('a jump to a winning position that you keep is a chance taken, with its tactic', () => {
  const track = [{ i: 0, moveNo: 1, win: 50 }, { i: 2, moveNo: 2, win: 50 }, { i: 4, moveNo: 3, win: 95 }, { i: 6, moveNo: 4, win: 96 }];
  const r = chancesTaken(QUEEN_GIFT, track, []);
  assert.equal(r.chancesMissed, 0);
  assert.equal(r.found.length, 1);
  assert.deepEqual(r.found[0], { ply: 4, moveNo: 3, san: 'Nxh4', motifs: ['hanging piece'], win: 95 });
});

test('a chance with a missed win puzzle at that move is a chance missed', () => {
  const track = [{ i: 2, moveNo: 2, win: 50 }, { i: 4, moveNo: 3, win: 95 }, { i: 6, moveNo: 4, win: 50 }];
  const r = chancesTaken(QUEEN_GIFT, track, [{ ply: 4, category: 'missed_win' }]);
  assert.deepEqual([r.found.length, r.chancesMissed], [0, 1]);
});

test('a chance thrown away by the next move is missed even without a puzzle', () => {
  const track = [{ i: 2, moveNo: 2, win: 50 }, { i: 4, moveNo: 3, win: 95 }, { i: 6, moveNo: 4, win: 60 }];
  assert.equal(chancesTaken(QUEEN_GIFT, track, []).chancesMissed, 1);
});

test('a small jump or one that stays below winning is not a chance', () => {
  assert.equal(chancesTaken(QUEEN_GIFT, [{ i: 2, moveNo: 2, win: 60 }, { i: 4, moveNo: 3, win: 75 }, { i: 6, moveNo: 4, win: 75 }], []).found.length, 0);
  assert.equal(chancesTaken(QUEEN_GIFT, [{ i: 2, moveNo: 2, win: 30 }, { i: 4, moveNo: 3, win: 65 }, { i: 6, moveNo: 4, win: 65 }], []).found.length, 0);
});

test('a gap in the checked moves is not counted either way', () => {
  const r = chancesTaken(QUEEN_GIFT, [{ i: 0, moveNo: 1, win: 50 }, { i: 4, moveNo: 3, win: 95 }, { i: 6, moveNo: 4, win: 95 }], []);
  assert.deepEqual([r.found.length, r.chancesMissed], [0, 0]);
});

test('a chance on the last move of the game counts as taken', () => {
  const moves = movesOf('1. e4 e5 2. Nf3 Qh4 3. Nxh4 *');
  const r = chancesTaken(moves, [{ i: 2, moveNo: 2, win: 50 }, { i: 4, moveNo: 3, win: 95 }], []);
  assert.equal(r.found.length, 1);
});

test('chance thresholds', () => assert.deepEqual(CHANCE, { atLeast: 70, jump: 20, kept: 15 }));

/* ---------- coreStrengths ---------- */

test('finding knight forks is a strength', () => {
  const r = coreStrengths(games(10, (i) => (i < 4 ? { found: [fork()] } : {})), []);
  const s = find(r, 'found:knight-fork');
  assert.ok(s, JSON.stringify(r.core));
  assert.equal(s.title, 'Finding knight forks');
  assert.equal(s.stat, '4 of 4 found');
  assert.match(s.detail, /4 times out of 4, every time/);
  assert.deepEqual(s.examples, ['20. Nxc7+', '20. Nxc7+', '20. Nxc7+']);
});

test('finding them only sometimes is not a strength', () => {
  const r = coreStrengths(games(10, (i) => (i < 3 ? { found: [fork()] } : {})), ['g5', 'g6'].map(missedFork));
  assert.equal(find(r, 'found:knight-fork'), undefined);
  const t = r.tactics.find((x) => x.key === 'knight-fork');
  assert.deepEqual([t.found, t.missed], [3, 2]);
});

test('missed puzzles from games analyzed before tracking do not count against you', () => {
  const r = coreStrengths([...games(10, (i) => (i < 3 ? { found: [fork()] } : {})), game('old', { found: undefined })], [missedFork('old')]);
  assert.ok(find(r, 'found:knight-fork'));
  assert.equal(r.missingData, 1);
});

test('the "other forks" name reads well as a strength', () => {
  const r = coreStrengths(games(10, (i) => (i < 3 ? { found: [{ ...fork(), motifs: ['fork'] }] } : {})), []);
  assert.equal(find(r, 'found:fork').title, 'Finding other forks');
});

test('punishing mistakes', () => {
  const r = coreStrengths(games(10, (i) => (i < 5 ? { found: [free()] } : i === 5 ? { chancesMissed: 1 } : {})), []);
  const s = find(r, 'punish');
  assert.ok(s);
  assert.equal(s.stat, '5 of 6 chances taken');
  assert.match(s.detail, /83%/);
  assert.equal(r.found, 5);
  assert.equal(r.chances, 6);
});

test('not punishing often enough is not a strength', () => {
  const r = coreStrengths(games(10, (i) => (i < 5 ? { found: [free()] } : { chancesMissed: 1 })), []);
  assert.equal(find(r, 'punish'), undefined);
});

test('good openings', () => {
  const r = coreStrengths(games(6, (i) => ({ at15: i === 0 ? 35 : 65 })), []);
  const s = find(r, 'opening');
  assert.ok(s);
  assert.equal(s.stat, '60% after move 15');
  assert.match(s.detail, /worse in only 1 of 6 games/);
});

test('an average opening is not a strength', () => {
  assert.equal(find(coreStrengths(games(6), []), 'opening'), undefined);
});

test('converting winning positions', () => {
  const r = coreStrengths(games(10, (i) => (i < 5 ? { curve: [[20, 80]], result: i < 4 ? 'win' : 'draw' } : {})), []);
  const s = find(r, 'convert');
  assert.ok(s);
  assert.equal(s.stat, '4 of 5 won');
});

test('fighting back', () => {
  const r = coreStrengths(games(10, (i) => (i < 4 ? { curve: [[20, 15], [40, 60]], result: i < 2 ? 'win' : i === 2 ? 'draw' : 'loss' } : {})), []);
  const s = find(r, 'comeback');
  assert.ok(s);
  assert.equal(s.stat, '3 of 4 saved');
  assert.match(s.detail, /still won 2 and drew 1/);
});

test('clean games', () => {
  const r = coreStrengths(games(10), ['g0', 'g1', 'g2'].map((g) => blunder(g)));
  const s = find(r, 'clean');
  assert.ok(s);
  assert.equal(s.count, 7);
  assert.match(s.detail, /7 of your 10 games had no missed win and no blunder/);
});

test('few clean games is not a strength', () => {
  const r = coreStrengths(games(10), ['g0', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6'].map((g) => blunder(g)));
  assert.equal(find(r, 'clean'), undefined);
});

test('strong with one colour', () => {
  const r = coreStrengths(games(10, (i) => (i < 5 ? { userColor: 'w', result: 'win' } : { userColor: 'b', result: 'loss' })), []);
  const s = find(r, 'color:w');
  assert.ok(s);
  assert.equal(s.title, 'Strong with White');
  assert.equal(find(r, 'color:b'), undefined);
  assert.equal(find(coreStrengths(games(10, (i) => ({ userColor: i < 5 ? 'w' : 'b', result: 'win' })), [], { color: 'w' }), 'color:w'), undefined);
});

test('good clock handling needs losses, none on time', () => {
  const r = coreStrengths(games(10, (i) => (i < 3 ? { result: 'loss', how: 'resigned' } : {})), []);
  assert.ok(find(r, 'clock'));
  assert.equal(find(coreStrengths(games(10, (i) => (i < 3 ? { result: 'loss', how: i ? 'resigned' : 'timeout' } : {})), []), 'clock'), undefined);
  assert.equal(find(coreStrengths(games(10), []), 'clock'), undefined);
});

test('keeping pieces safe', () => {
  const s = find(coreStrengths(games(10), []), 'safe');
  assert.ok(s);
  assert.match(s.detail, /didn't leave a piece hanging in any of your 10 games/);
});

test('strengths are ranked; three are core', () => {
  const r = coreStrengths(games(10, (i) => ({ found: i < 5 ? [fork()] : [], at15: 65, result: i < 3 ? 'loss' : 'win', how: '' })), []);
  const all = [...r.core, ...r.more];
  assert.equal(r.core.length, STRENGTH_RULES.core);
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].rate >= all[i].rate);
});

test('too few games: no strengths yet', () => {
  const r = coreStrengths(games(2, () => ({ found: [fork(), fork(), fork()] })), []);
  assert.equal(r.enough, false);
  assert.deepEqual(r.core, []);
});

test('filters by colour and time control, daily matching correspondence', () => {
  const gs = games(10, (i) => ({ userColor: i < 4 ? 'b' : 'w', timeClass: i < 2 ? 'correspondence' : 'blitz' }));
  assert.equal(coreStrengths(gs, [], { color: 'b' }).n, 4);
  assert.equal(coreStrengths(gs, [], { timeClass: 'daily' }).n, 2);
});

test('games without a result and master puzzles are left out', () => {
  const r = coreStrengths([...games(5), game('x', { result: null, found: [fork()] })], [{ ...missedFork('g1'), category: 'master' }]);
  assert.equal(r.n, 5);
  assert.equal(r.found, 0);
});

test('every strength has a title, stat, detail and advice', () => {
  const r = coreStrengths(games(10, (i) => ({ found: i < 6 ? [fork(), free()] : [], at15: 62, curve: [[20, 10], [30, 80]], result: i < 2 ? 'loss' : 'win', userColor: i % 2 ? 'w' : 'b' })), []);
  const all = [...r.core, ...r.more];
  assert.ok(all.length >= 6, all.map((s) => s.key).join());
  for (const s of all) for (const k of ['title', 'stat', 'detail', 'advice']) assert.ok(s[k] && !/undefined|NaN/.test(s[k]), `${s.key}.${k}: ${s[k]}`);
});

test('no games at all', () => {
  const r = coreStrengths([], []);
  assert.equal(r.n, 0);
  assert.deepEqual([r.core, r.more], [[], []]);
});

/* ---------- With the real engine ---------- */

test('with the real engine: taking a hung queen and playing a knight fork are recorded', async () => {
  const engine = await nodeEngine();
  try {
    const cfg = { ...DEFAULTS, skipMoves: 1, depth: 12 };
    const a = await analyzeGameFull({ id: 'q', pgn: '1. e4 e5 2. Nf3 Qh4 3. Nxh4 Nc6 4. d3 Nf6 *', userColor: 'w' }, engine, { cfg });
    assert.equal(a.summary.found.length, 1, JSON.stringify(a.summary));
    assert.equal(a.summary.found[0].san, 'Nxh4');
    assert.ok(a.summary.found[0].motifs.includes('hanging piece'));
    const b = await analyzeGameFull({ id: 'f', pgn: '1. Nc3 e5 2. Nb5 Qh4 3. Nxc7+ Kd8 4. Nxa8 Nf6 5. d3 *', userColor: 'w' }, engine, { cfg });
    assert.ok(b.summary.found.some((f) => f.san === 'Nxc7+' && f.motifs.includes('knight fork')), JSON.stringify(b.summary.found));
    const c = await analyzeGameFull({ id: 'm', pgn: '1. Nc3 e5 2. Nb5 Qh4 3. d3 Kd8 4. e3 Nf6 *', userColor: 'w' }, engine, { cfg });
    assert.equal(c.summary.found.length, 0);
    assert.equal(c.summary.chancesMissed, 1);
  } finally {
    engine.terminate();
  }
});

/* ---------- More strengths ---------- */

test('beating stronger players', () => {
  const r = coreStrengths(games(10, (i) => (i < 4 ? { myRating: 1500, oppRating: 1650, result: i < 2 ? 'win' : i === 2 ? 'draw' : 'loss' } : { myRating: 1500, oppRating: 1500 })), []);
  const s = find(r, 'upset');
  assert.ok(s, JSON.stringify([...r.core, ...r.more].map((x) => x.key)));
  assert.equal(s.stat, '2 of 4 won');
  assert.match(s.detail, /Against 4 opponents rated 100\+ points above you \(150 on average\), you won 2 and drew 1/);
});

test('losing to stronger players is not a strength, and unrated games are ignored', () => {
  assert.equal(find(coreStrengths(games(10, (i) => (i < 4 ? { myRating: 1500, oppRating: 1700, result: 'loss' } : {})), []), 'upset'), undefined);
  assert.equal(find(coreStrengths(games(10, () => ({ result: 'win' })), []), 'upset'), undefined);
});

test('your best opening', () => {
  const r = coreStrengths(games(10, (i) => (i < 4 ? { opening: { name: 'Italian Game: Two Knights' }, result: i < 3 ? 'win' : 'draw' } : { opening: { name: 'French Defense' }, userColor: 'b', result: 'loss' })), []);
  const s = find(r, 'bestOpening');
  assert.ok(s);
  assert.equal(s.title, 'Italian Game as White');
  assert.equal(s.stat, '3 of 4 won');
  assert.match(s.detail, /3 wins, 1 draws and 0 losses in 4 games/);
});

test('an opening needs enough games and a name', () => {
  assert.equal(find(coreStrengths(games(10, (i) => (i < 2 ? { opening: { name: 'Italian Game' }, result: 'win' } : {})), []), 'bestOpening'), undefined);
  assert.equal(find(coreStrengths(games(10, () => ({ result: 'win' })), []), 'bestOpening'), undefined);
});

test('strongest time control', () => {
  const r = coreStrengths(games(12, (i) => (i < 6 ? { timeClass: 'rapid', result: 'win' } : { timeClass: 'bullet', result: 'loss' })), []);
  const s = find(r, 'timeClass');
  assert.ok(s);
  assert.equal(s.title, 'Strongest in rapid');
  assert.match(s.detail, /won 6 of 6 games in rapid, and won 0 of 6 in bullet/);
  assert.equal(find(coreStrengths(games(12, (i) => ({ timeClass: i < 6 ? 'rapid' : 'bullet', result: 'win' })), [], { timeClass: 'rapid' }), 'timeClass'), undefined);
});

test('no early blunders', () => {
  const r = coreStrengths(games(10), [blunder('g1', 30)]);
  const s = find(r, 'safeOpening');
  assert.ok(s);
  assert.match(s.detail, /any of your 10 games/);
  const r2 = coreStrengths(games(10), ['g1', 'g2'].map((g) => blunder(g, 9)));
  assert.equal(find(r2, 'safeOpening'), undefined);
});

test('steady in endgames', () => {
  const r = coreStrengths(games(10, (i) => (i < 5 ? { endgameAt: 35, result: 'win' } : {})), [blunder('g1', 45)]);
  const s = find(r, 'endgame');
  assert.ok(s);
  assert.equal(s.stat, '1 slip in 5 endgames');
  assert.match(s.detail, /only 1 big mistake there. You won 5/);
});

test('many endgame mistakes is not steady', () => {
  const r = coreStrengths(games(10, (i) => (i < 4 ? { endgameAt: 35 } : {})), ['g0', 'g1', 'g2'].map((g) => blunder(g, 45)));
  assert.equal(find(r, 'endgame'), undefined);
});

test('finishing with checkmate (Chess.com and Lichess wording)', () => {
  const r = coreStrengths(games(10, (i) => (i < 6 ? { result: 'win', how: i < 2 ? 'checkmated' : i < 3 ? 'mate' : 'resigned' } : {})), []);
  const s = find(r, 'mate');
  assert.ok(s);
  assert.equal(s.stat, '3 of 6 wins');
});

test('quick wins', () => {
  const r = coreStrengths(games(10, (i) => (i < 5 ? { result: 'win', plies: i < 3 ? 40 : 90 } : {})), []);
  const s = find(r, 'quick');
  assert.ok(s);
  assert.match(s.detail, /3 of your 5 wins took 25 moves or fewer/);
});

test('improving: recent games better than the ones before', () => {
  const r = coreStrengths(games(20, (i) => ({ date: 1000 + i, result: i >= 10 ? 'win' : 'loss' })), []);
  const s = find(r, 'form');
  assert.ok(s);
  assert.match(s.detail, /won 10 of 10 in your latest games\. In the 10 before, you won 0 of 10/);
  assert.equal(find(coreStrengths(games(20, (i) => ({ date: 1000 + i, result: i < 10 ? 'win' : 'loss' })), []), 'form'), undefined);
});

test('hard to trick', () => {
  const s = find(coreStrengths(games(10), []), 'trick');
  assert.ok(s);
  assert.match(s.detail, /never walked into/);
});

test('solid in quiet positions', () => {
  assert.ok(find(coreStrengths(games(10), []), 'positional'));
  const quiet = (g) => ({ id: `${g}#q`, gameId: g, category: 'positional', moveNo: 25, fen: FORK_FEN, solution: ['e1d2'], bestWin: 60, playedWin: 45, playedSan: 'Kd2' });
  assert.equal(find(coreStrengths(games(10), ['g1', 'g2'].map(quiet)), 'positional'), undefined);
});

test('sharp tactical eye counts all named tactics together', () => {
  const mixed = [fork(), free(), { ...fork(), motifs: ['pin'] }, { ...fork(), motifs: ['skewer'] }, { ...fork(), motifs: ['mate'] }];
  const r = coreStrengths(games(10, (i) => (i === 0 ? { found: mixed } : {})), []);
  const s = find(r, 'eye');
  assert.ok(s, JSON.stringify([...r.core, ...r.more].map((x) => x.key)));
  assert.equal(s.stat, '5 of 5 found');
});

test('with few strengths, the better color is shown anyway', () => {
  const r = coreStrengths(games(6, (i) => (i < 3 ? { userColor: 'w', result: 'win' } : { userColor: 'b', result: 'draw' })), []);
  const s = find(r, 'better:color');
  assert.ok(s, JSON.stringify([...r.core, ...r.more].map((x) => x.key)));
  assert.equal(s.title, 'Better with White');
  assert.equal(s.stat, '3 of 3 won, and 0 of 3 with Black');
});

test('typical data now gives several strengths, all well formed', () => {
  const r = coreStrengths(games(20, (i) => ({
    date: i, result: i % 3 ? 'win' : 'loss', how: i % 3 ? 'checkmated' : 'resigned', plies: 40, endgameAt: i < 5 ? 40 : null,
    opening: { name: 'London System' }, myRating: 1400, oppRating: i < 4 ? 1550 : 1400,
  })), []);
  const all = [...r.core, ...r.more];
  assert.ok(all.length >= 8, all.map((s) => s.key).join());
  for (const s of all) for (const k of ['title', 'stat', 'detail', 'advice']) assert.ok(s[k] && !/undefined|NaN/.test(s[k]), `${s.key}.${k}: ${s[k]}`);
  assert.equal(new Set(all.map((s) => s.key)).size, all.length);
});
