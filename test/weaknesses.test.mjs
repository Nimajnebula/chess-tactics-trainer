import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coreWeaknesses, puzzleMotifs, phaseOf, PATTERNS, RULES } from '../js/weaknesses.js';
import { nodeEngine } from './node-engine.mjs';
import { analyzeGame, DEFAULTS } from '../js/analyzer.js';

// Positions with a known tactic.
const FORK_FEN = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20'; // Nc7+ forks king and queen
const ALLOW_FEN = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R b - - 0 20'; // ...Qa6?? lets Nc7+ fork
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MIDDLE = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 25';
const ENDGAME = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40';

const game = (id, over = {}) => ({ id, userColor: 'w', result: 'draw', timeClass: 'blitz', at15: 50, curve: [[5, 50], [20, 50]], ...over });
const missedFork = (gameId, over = {}) => ({ id: `${gameId}#fork`, gameId, category: 'missed_win', moveNo: 20, fen: FORK_FEN, solution: ['b5c7'], bestWin: 90, playedWin: 50, playedSan: 'Kd2', ...over });
const allowedFork = (gameId, over = {}) => ({ id: `${gameId}#allow`, gameId, category: 'blunder', moveNo: 20, fen: ALLOW_FEN, solution: ['e8d8'], bestWin: 50, playedWin: 10, playedSan: 'Qa6', refutationSan: 'Nc7+', userColor: 'b', ...over });
const quiet = (gameId, over = {}) => ({ id: `${gameId}#quiet`, gameId, category: 'positional', moveNo: 25, fen: MIDDLE, solution: ['a2a3'], bestWin: 60, playedWin: 45, playedSan: 'h3', ...over });
const tenGames = (over = () => ({})) => Array.from({ length: 10 }, (_, i) => game(`g${i}`, over(i)));
const find = (r, key) => [...r.core, ...r.more].find((f) => f.key === key);

test('phases: opening by move number, endgame by material', () => {
  assert.equal(phaseOf({ moveNo: 10, fen: START }), 'opening');
  assert.equal(phaseOf({ moveNo: 15, fen: START }), 'opening');
  assert.equal(phaseOf({ moveNo: 25, fen: MIDDLE }), 'middlegame');
  assert.equal(phaseOf({ moveNo: 40, fen: ENDGAME }), 'endgame');
});

test('puzzle motifs: a missed knight fork', () => {
  assert.deepEqual(puzzleMotifs(missedFork('a')).missed, ['knight fork']);
  assert.deepEqual(puzzleMotifs(missedFork('a')).allowed, []);
});

test('puzzle motifs: walking into a knight fork', () => {
  assert.deepEqual(puzzleMotifs(allowedFork('a')).allowed, ['knight fork']);
});

test('puzzle motifs: a missed mate is tagged even without the mating line', () => {
  assert.ok(puzzleMotifs(missedFork('a', { solution: ['e1d2'], mate: 3 })).missed.includes('mate'));
});

test('puzzle motifs: positional puzzles name no tactic', () => {
  assert.deepEqual(puzzleMotifs(quiet('a')), { missed: [], allowed: [] });
});

test('puzzle motifs: a missed win that still left you winning allowed nothing', () => {
  const p = missedFork('a', { playedWin: 60, refutationSan: 'Kd8', playedSan: 'Kd2' });
  assert.deepEqual(puzzleMotifs(p).allowed, []);
});

test('puzzle motifs: a bad stored move is ignored, not thrown', () => {
  assert.deepEqual(puzzleMotifs(allowedFork('a', { playedSan: 'Zz9' })).allowed, []);
});

test('missing knight forks in 3 of 10 games is a core weakness', () => {
  const r = coreWeaknesses(tenGames(), ['g1', 'g4', 'g7'].map((g) => missedFork(g)));
  const f = find(r, 'missed:knight-fork');
  assert.ok(f, JSON.stringify(r.core));
  assert.equal(f.title, 'Missing knight forks');
  assert.equal(f.count, 3);
  assert.equal(f.rate, 0.3);
  assert.equal(f.stat, '3 of 10 games');
  assert.deepEqual(f.puzzles, ['g1#fork', 'g4#fork', 'g7#fork']);
  assert.ok(r.core.includes(f));
});

test('walking into knight forks is its own weakness', () => {
  const r = coreWeaknesses(tenGames(), ['g2', 'g3'].map((g) => allowedFork(g)));
  const f = find(r, 'allowed:knight-fork');
  assert.ok(f);
  assert.equal(f.title, 'Walking into knight forks');
  assert.match(f.detail, /2 games of 10/);
});

test('a pattern seen in one game only is not a weakness', () => {
  const r = coreWeaknesses(tenGames(), [missedFork('g1')]);
  assert.equal(find(r, 'missed:knight-fork'), undefined);
  assert.equal(r.patterns.find((p) => p.key === 'knight-fork').missed, 1);
});

test('two puzzles in the same game count as one game', () => {
  const r = coreWeaknesses(tenGames(), [missedFork('g1'), missedFork('g1', { id: 'g1#fork2' })]);
  assert.equal(r.patterns.find((p) => p.key === 'knight-fork').missed, 1);
});

test('a rare pattern in many games falls under the minimum rate', () => {
  const games = Array.from({ length: 100 }, (_, i) => game(`g${i}`));
  const r = coreWeaknesses(games, [missedFork('g1'), missedFork('g2'), missedFork('g3')]);
  assert.equal(find(r, 'missed:knight-fork'), undefined);
});

test('too few games: no findings yet', () => {
  const r = coreWeaknesses([game('a'), game('b')], [missedFork('a'), missedFork('b')]);
  assert.equal(r.enough, false);
  assert.deepEqual(r.core, []);
  assert.deepEqual(r.more, []);
  assert.equal(r.n, 2);
});

test('blundering out of the opening', () => {
  const ps = ['g0', 'g1'].map((g) => allowedFork(g, { moveNo: 9, id: `${g}#early` }));
  const r = coreWeaknesses(tenGames((i) => (i === 5 ? { at15: 30 } : {})), ps);
  const f = find(r, 'opening');
  assert.ok(f, JSON.stringify(r.core));
  assert.equal(f.count, 3);
  assert.match(f.detail, /blundered by move 15 in 2 games/);
  assert.match(f.detail, /already worse at move 15 in 1 of 10 games/);
  assert.deepEqual(f.puzzles.sort(), ['g0#early', 'g1#early']);
});

test('a single bad opening in ten games is not a weakness', () => {
  const r = coreWeaknesses(tenGames((i) => (i === 5 ? { at15: 30 } : {})), []);
  assert.equal(find(r, 'opening'), undefined);
});

test('letting winning positions slip', () => {
  const r = coreWeaknesses(tenGames((i) => (i < 4 ? { curve: [[10, 60], [25, 85]], result: i === 0 ? 'win' : 'loss' } : {})), []);
  const f = find(r, 'convert');
  assert.ok(f);
  assert.equal(f.count, 3);
  assert.match(f.detail, /in 4 games and won only 1/);
});

test('a winning moment from a puzzle counts as reaching a winning position', () => {
  const r = coreWeaknesses(tenGames(), ['g1', 'g2'].map((g) => missedFork(g)));
  assert.ok(find(r, 'convert'));
});

test('converting well is a strength, not a weakness', () => {
  const r = coreWeaknesses(tenGames((i) => (i < 4 ? { curve: [[25, 85]], result: 'win' } : {})), []);
  assert.equal(find(r, 'convert'), undefined);
  assert.ok(r.strengths.some((s) => /convert winning positions: 4 of 4/.test(s)));
});

test('endgame mistakes', () => {
  const ps = ['g1', 'g2', 'g3'].map((g) => ({ ...allowedFork(g), id: `${g}#end`, moveNo: 40, fen: ENDGAME, playedSan: 'h3', refutationSan: null }));
  const r = coreWeaknesses(tenGames(), [...ps, missedFork('g4')]);
  const f = find(r, 'endgame');
  assert.ok(f);
  assert.match(f.detail, /3 of your 4 big mistakes \(75%\)/);
  assert.deepEqual(r.phases, { opening: 0, middlegame: 1, endgame: 3 });
});

test('losing on time', () => {
  const r = coreWeaknesses(tenGames((i) => (i < 4 ? { result: 'loss', how: i < 2 ? 'timeout' : 'resigned' } : {})), []);
  const f = find(r, 'clock');
  assert.ok(f);
  assert.match(f.detail, /2 of your 4 losses \(50%\) were on time/);
});

test('weaker with Black', () => {
  const games = tenGames((i) => (i < 5 ? { userColor: 'w', result: 'win' } : { userColor: 'b', result: 'loss' }));
  const f = find(coreWeaknesses(games, []), 'color');
  assert.ok(f);
  assert.equal(f.title, 'Weaker with Black');
  assert.equal(f.stat, '0 of 5 won, and 5 of 5 with White');
  assert.equal(f.rate, 1);
});

test('the colour finding needs both colours in view and enough games', () => {
  const games = tenGames((i) => (i < 5 ? { userColor: 'w', result: 'win' } : { userColor: 'b', result: 'loss' }));
  assert.equal(find(coreWeaknesses(games, [], { color: 'b' }), 'color'), undefined);
  assert.equal(find(coreWeaknesses(games.slice(2), []), 'color'), undefined);
});

test('the colour filter keeps only that colour', () => {
  const games = tenGames((i) => ({ userColor: i < 3 ? 'b' : 'w' }));
  assert.equal(coreWeaknesses(games, [], { color: 'b' }).n, 3);
});

test('the time-control filter, with daily matching correspondence', () => {
  const games = tenGames((i) => ({ timeClass: i < 2 ? 'correspondence' : i < 5 ? 'rapid' : 'blitz' }));
  assert.equal(coreWeaknesses(games, [], { timeClass: 'daily' }).n, 2);
  assert.equal(coreWeaknesses(games, [], { timeClass: 'rapid' }).n, 3);
});

test('more mistakes in bullet than in rapid', () => {
  const games = tenGames((i) => ({ timeClass: i < 5 ? 'bullet' : 'rapid' }));
  const ps = ['g0', 'g1', 'g2', 'g3'].flatMap((g) => [missedFork(g), allowedFork(g)]);
  const f = find(coreWeaknesses(games, ps), 'timeClass');
  assert.ok(f);
  assert.equal(f.title, 'More mistakes in bullet');
  assert.equal(f.stat, '1.6 vs 0.0 mistakes a game');
});

test('missing the key quiet move', () => {
  const r = coreWeaknesses(tenGames(), ['g1', 'g2'].map((g) => quiet(g)));
  const f = find(r, 'positional');
  assert.ok(f);
  assert.equal(f.count, 2);
});

test('findings are ranked by how many games they affect; three are core', () => {
  const ps = [
    ...['g0', 'g1', 'g2', 'g3', 'g4'].map((g) => missedFork(g)),
    ...['g5', 'g6'].map((g) => allowedFork(g)),
    ...['g7', 'g8', 'g9'].map((g) => quiet(g)),
  ];
  const r = coreWeaknesses(tenGames((i) => (i < 4 ? { result: 'loss', how: 'timeout' } : {})), ps);
  const all = [...r.core, ...r.more];
  assert.equal(r.core.length, RULES.core);
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].rate >= all[i].rate);
  assert.equal(r.core[0].key, 'missed:knight-fork');
});

test('master puzzles and games without a result are left out', () => {
  const games = [...tenGames(), game('nores', { result: null })];
  const r = coreWeaknesses(games, [missedFork('g1', { category: 'master' }), missedFork('g2', { category: 'master' }), missedFork('nores')]);
  assert.equal(r.n, 10);
  assert.equal(r.mistakes, 0);
  assert.equal(r.patterns.find((p) => p.key === 'knight-fork').missed, 0);
});

test('puzzles from games not in the list are ignored', () => {
  const r = coreWeaknesses(tenGames(), [missedFork('elsewhere'), missedFork('elsewhere2')]);
  assert.equal(r.mistakes, 0);
});

test('the pattern table lists every pattern with puzzle ids', () => {
  const r = coreWeaknesses(tenGames(), [missedFork('g1'), allowedFork('g2')]);
  assert.equal(r.patterns.length, PATTERNS.length);
  const kf = r.patterns.find((p) => p.key === 'knight-fork');
  assert.deepEqual([kf.missed, kf.allowed], [1, 1]);
  assert.deepEqual(kf.missedIds, ['g1#fork']);
  assert.deepEqual(kf.allowedIds, ['g2#allow']);
});

test('strengths: rarely hanging pieces and no knight forks in 10+ games', () => {
  const r = coreWeaknesses(tenGames(), []);
  assert.ok(r.strengths.some((s) => /rarely leave pieces hanging/.test(s)));
  assert.ok(r.strengths.some((s) => /Knight forks hardly ever/.test(s)));
});

test('strength: coming out of the opening well', () => {
  const r = coreWeaknesses(tenGames(() => ({ at15: 62 })), []);
  assert.ok(r.strengths.some((s) => /62% winning chances after move 15/.test(s)));
});

test('no games at all', () => {
  const r = coreWeaknesses([], []);
  assert.equal(r.n, 0);
  assert.deepEqual(r.core, []);
  assert.deepEqual(r.strengths, []);
});

test('every finding has a title, detail, advice and stat', () => {
  const ps = [...['g0', 'g1'].map((g) => missedFork(g)), ...['g2', 'g3'].map((g) => allowedFork(g, { moveNo: 8 })), ...['g4', 'g5'].map((g) => quiet(g))];
  const r = coreWeaknesses(tenGames((i) => (i < 5 ? { userColor: 'b', result: 'loss', how: 'timeout' } : { result: 'win' })), ps);
  const all = [...r.core, ...r.more];
  assert.ok(all.length >= 5, all.map((f) => f.key).join());
  for (const f of all) {
    for (const k of ['title', 'detail', 'advice', 'stat']) assert.ok(f[k] && !/undefined|NaN/.test(f[k]), `${f.key}.${k}: ${f[k]}`);
  }
});

test('with the real engine: a blunder into a knight fork is found and named', async () => {
  const engine = await nodeEngine();
  try {
    const cfg = { ...DEFAULTS, skipMoves: 1, depth: 12 };
    const ps = await analyzeGame({ id: 'kf', pgn: '1. Nc3 e5 2. Nb5 Qh4 3. Nxc7+ Kd8 4. Nxa8 *', userColor: 'b' }, engine, { cfg });
    const p = ps.find((x) => x.moveNo === 2);
    assert.ok(p, JSON.stringify(ps));
    assert.equal(p.refutationSan, 'Nxc7+');
    assert.ok(puzzleMotifs(p).allowed.includes('knight fork'));
    const missed = await analyzeGame({ id: 'kf2', pgn: '1. Nc3 e5 2. Nb5 Qh4 3. d3 Kd8 *', userColor: 'w' }, engine, { cfg });
    const q = missed.find((x) => x.moveNo === 3);
    assert.ok(q && puzzleMotifs(q).missed.includes('knight fork'), JSON.stringify(missed));
  } finally {
    engine.terminate();
  }
});

test('strengths and weaknesses are the Habits tab of You, at the address they always had', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const html = read('index.html'), app = read('js/app.js'), you = read('js/you-view.js');
  assert.match(html, /<a href="#profile" data-view="you">You<\/a>/);
  assert.match(html.slice(html.indexOf('id="view-weaknesses"'), html.indexOf('id="view-clock"')), /id="ha-body"/);
  assert.match(html, /id="f-set"/);
  assert.match(you, /<section id="yo-habits">/);
  assert.match(you, /coreWeaknesses\(games, puzzles, \{\}\)/);
  assert.match(app, /if \(v === 'weaknesses'\) renderHabits\(practiceSet\);/);
  assert.match(you, /\['weaknesses', 'Habits'\]/);
});
