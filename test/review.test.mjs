import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeEngine } from './node-engine.mjs';
import {
  GRADES, GRADE_ORDER, gradeMove, moveAccuracy, finalEval, scoreText, whiteWin, gameMoves, reviewGame, gradeMoves,
  sideSummary, explain, reviewPuzzles, userColorOf, arrowCoords, graphPoints, lineSan, saveReview, loadReviews,
  findReview, KEEP_REVIEWS, puzzleStep, DEPTHS,
} from '../js/review.js';
import { analyzeGame, DEFAULTS } from '../js/analyzer.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

/* ---------- Grading one move ---------- */
const g = (o) => gradeMove({ played: 'e2e4', bestUci: 'd2d4', bestWin: 60, secondWin: 58, playedWin: 60, legal: 20, ...o });

test('the engine move is graded best', () => assert.equal(g({ bestUci: 'e2e4' }), 'best'));
test('a move that loses nothing counts as best', () => assert.equal(g({ playedWin: 59.8 }), 'best'));
test('the only good move is graded great', () => assert.equal(g({ bestUci: 'e2e4', secondWin: 30, playedWin: 60 }), 'great'));
test('an only move in a lost position is just best', () => assert.equal(g({ bestUci: 'e2e4', bestWin: 30, secondWin: 5, playedWin: 30 }), 'best'));
test('the only legal move is forced', () => assert.equal(g({ legal: 1, playedWin: 10 }), 'forced'));
test('a tiny loss is excellent', () => assert.equal(g({ playedWin: 58.5 }), 'excellent'));
test('a small loss is good', () => assert.equal(g({ playedWin: 56 }), 'good'));
test('losing 5 to 10 points is an inaccuracy', () => assert.equal(g({ playedWin: 52 }), 'inaccuracy'));
test('losing 10 to 20 points is a mistake', () => assert.equal(g({ playedWin: 45 }), 'mistake'));
test('losing 20 or more is a blunder', () => assert.equal(g({ playedWin: 30 }), 'blunder'));
test('letting a winning position slip is a missed win', () => assert.equal(g({ bestWin: 95, playedWin: 50 }), 'miss'));
test('a winning position kept winning is not a missed win', () => assert.equal(g({ bestWin: 95, playedWin: 80 }), 'mistake'));
test('every grade has a label and a mark', () => {
  for (const k of GRADE_ORDER) assert.ok(GRADES[k].label && GRADES[k].mark, k);
  assert.equal(new Set(GRADE_ORDER.map((k) => GRADES[k].mark)).size, GRADE_ORDER.length);
});

/* ---------- Accuracy and scores ---------- */
test('a perfect move has 100% accuracy', () => assert.equal(Math.round(moveAccuracy(0)), 100));
test('accuracy falls as more is lost and never goes below 0', () => {
  assert.ok(moveAccuracy(5) > moveAccuracy(15));
  assert.ok(moveAccuracy(15) > moveAccuracy(40));
  assert.equal(moveAccuracy(100), 0);
  assert.equal(Math.round(moveAccuracy(-5)), 100);
});
test('finished positions need no engine', () => {
  assert.equal(finalEval('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3').over, 'mate');
  assert.equal(finalEval('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').over, 'draw');
  assert.equal(finalEval('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), null);
});
test('scores are shown from White\'s side', () => {
  assert.equal(scoreText({ lines: [{ cp: 140 }] }, 'w'), '+1.4');
  assert.equal(scoreText({ lines: [{ cp: 140 }] }, 'b'), '-1.4');
  assert.equal(scoreText({ lines: [{ cp: 0 }] }, 'w'), '0.0');
  assert.equal(scoreText({ lines: [{ mate: 3 }] }, 'w'), 'M3');
  assert.equal(scoreText({ lines: [{ mate: 2 }] }, 'b'), '-M2');
  assert.equal(scoreText({ over: 'mate', lines: [] }, 'w'), '0-1');
  assert.equal(scoreText({ over: 'mate', lines: [] }, 'b'), '1-0');
  assert.equal(scoreText({ over: 'draw', lines: [] }, 'w'), '½-½');
});
test('White\'s winning chances flip with the side to move', () => {
  assert.equal(whiteWin({ win: 70 }, 'w'), 70);
  assert.equal(whiteWin({ win: 70 }, 'b'), 30);
});

/* ---------- Reading games ---------- */
test('gameMoves lists every position, start and end included', () => {
  const { moves, fens, headers } = gameMoves('[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Nf3 *');
  assert.equal(moves.length, 3);
  assert.equal(fens.length, 4);
  assert.equal(headers.White, 'A');
  assert.ok(fens[0].startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'));
});
test('the user\'s side is found by username', () => {
  assert.equal(userColorOf({ White: 'Ann', Black: 'Ben' }, ['ben']), 'b');
  assert.equal(userColorOf({ White: 'Ben', Black: 'Ann' }, ['Ben']), 'w');
  assert.equal(userColorOf({ White: 'Ann', Black: 'Cid' }, ['ben']), 'w');
  assert.equal(userColorOf({ White: 'Ann', Black: 'Ben' }, []), 'w');
});
test('lineSan turns an engine line into moves', () => {
  assert.deepEqual(lineSan('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e2e4', 'e7e5', 'g1f3']), ['e4', 'e5', 'Nf3']);
  assert.deepEqual(lineSan('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e2e4', 'e2e4']), ['e4']);
});

/* ---------- Board drawing ---------- */
test('arrows run from square to square for White', () => {
  assert.deepEqual(arrowCoords('e2e4', 'w'), { x1: 4.5, y1: 6.5, x2: 4.5, y2: 4.5 });
  assert.deepEqual(arrowCoords('a1h8', 'w'), { x1: 0.5, y1: 7.5, x2: 7.5, y2: 0.5 });
});
test('arrows turn round with the board', () => {
  assert.deepEqual(arrowCoords('e2e4', 'b'), { x1: 3.5, y1: 1.5, x2: 3.5, y2: 3.5 });
  assert.deepEqual(arrowCoords('a1h8', 'b'), { x1: 7.5, y1: 0.5, x2: 0.5, y2: 7.5 });
});
test('the graph spans the width and leaves gaps for unchecked positions', () => {
  const fens = ['x w', 'x b', 'x w'].map((f) => `8/8/8/8/8/8/8/8 ${f.split(' ')[1]} - - 0 1`);
  const pts = graphPoints([{ win: 50 }, null, { win: 100 }], fens, 100, 40);
  assert.deepEqual(pts[0], [0, 20]);
  assert.equal(pts[1], null);
  assert.deepEqual(pts[2], [100, 0]);
  // Black to move with 100% for Black: White's line at the bottom.
  assert.deepEqual(graphPoints([null, { win: 100 }], fens.slice(0, 2), 100, 40)[1], [100, 40]);
});

/* ---------- Puzzle steps ---------- */
test('puzzle moves are checked in order', () => {
  const sol = ['c4f7', 'e8e7', 'c3d5'];
  assert.equal(puzzleStep(sol, 0, 'c4f7'), 'right');
  assert.equal(puzzleStep(sol, 0, 'c3d5'), 'wrong');
  assert.equal(puzzleStep(sol, 2, 'c3d5'), 'done');
  assert.equal(puzzleStep(['e7e8q'], 0, 'e7e8q'), 'done');
  assert.equal(puzzleStep(['e7e8q'], 0, 'e7e8'), 'done');
});

/* ---------- Saved reviews ---------- */
test('reviews are kept newest first, one per game', () => {
  const s = mem();
  saveReview({ id: 'a', depth: 12, evals: [] }, s);
  saveReview({ id: 'b', depth: 12, evals: [] }, s);
  saveReview({ id: 'a', depth: 16, evals: [] }, s);
  assert.deepEqual(loadReviews(s).map((r) => r.id), ['a', 'b']);
  assert.equal(findReview('a', 12, s).depth, 16);
  assert.equal(findReview('b', 16, s), null, 'a shallower review does not stand in for a deeper one');
  assert.equal(findReview('zz', 10, s), null);
});
test('only the last few reviews are kept', () => {
  const s = mem();
  for (let i = 0; i < KEEP_REVIEWS + 5; i++) saveReview({ id: `g${i}`, depth: 10, evals: [] }, s);
  const list = loadReviews(s);
  assert.equal(list.length, KEEP_REVIEWS);
  assert.equal(list[0].id, `g${KEEP_REVIEWS + 4}`);
});
test('a broken save reads as no reviews', () => {
  const s = mem();
  s.setItem('tactics-trainer.reviews', '{oops');
  assert.deepEqual(loadReviews(s), []);
});

/* ---------- Summaries from graded moves ---------- */
const graded = [
  { color: 'w', grade: 'best', accuracy: 100 },
  { color: 'b', grade: 'blunder', accuracy: 20 },
  { color: 'w', grade: 'forced', accuracy: 0 },
  { color: 'w', grade: 'mistake', accuracy: 50 },
  { color: 'b' },
];
test('accuracy averages a side\'s moves and skips forced ones', () => {
  const w = sideSummary(graded, 'w');
  assert.equal(w.accuracy, 75);
  assert.equal(w.counts.best, 1);
  assert.equal(w.counts.forced, 1);
  assert.equal(w.moves, 3);
  assert.equal(sideSummary(graded, 'b').accuracy, 20);
  assert.equal(sideSummary([], 'w').accuracy, null);
});
test('explanations name the move, the better move and the cost', () => {
  const m = { moveNo: 7, color: 'w', san: 'a3', grade: 'miss', bestSan: 'Bxf7+', bestWin: 99.6, playedWin: 4.2 };
  assert.equal(explain(m, 'You'), '7. a3 missed a win. Bxf7+ was winning. Your winning chances went from 100% to 4%.');
  assert.match(explain({ ...m, color: 'b', grade: 'mistake' }, 'Rival'), /^7\.\.\. a3 is a mistake\. The best move was Bxf7\+\. Rival's winning chances/);
  assert.match(explain({ ...m, grade: 'inaccuracy' }, 'You'), /is an inaccuracy/);
  assert.match(explain({ ...m, grade: 'great' }, 'You'), /only good move/);
  assert.match(explain({ ...m, grade: 'forced' }, 'You'), /only legal move/);
  assert.equal(explain({ ...m, grade: undefined }, 'You'), '');
});

/* ---------- With Stockfish ---------- */
let engine;
test.before(async () => { engine = await nodeEngine(); });
test.after(() => engine.terminate());

// Legal's trap: 6...Bxd1 blunders into mate, and White misses 7. Bxf7+.
const legal = '[White "TestUser"]\n[Black "Rival"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5 0-1';
let review;
test('reviewGame checks every position', async () => {
  const { moves, fens } = gameMoves(legal);
  const seen = [];
  const evals = await reviewGame(fens, engine, { depth: DEPTHS.quick, onEval: (k) => seen.push(k) });
  assert.equal(evals.length, fens.length);
  assert.deepEqual(seen, fens.map((_, k) => k));
  assert.ok(evals.every((e) => e && typeof e.win === 'number'));
  assert.ok(evals[0].lines.length === 2, 'two lines per position');
  review = { moves, fens, evals };
});
test('the blunder and the missed win are graded', () => {
  const gr = gradeMoves(review.moves, review.evals);
  assert.equal(gr.length, 14);
  assert.equal(gr[11].san, 'Bxd1');
  assert.equal(gr[11].grade, 'blunder');
  assert.equal(gr[12].grade, 'miss');
  assert.equal(gr[12].bestSan, 'Bxf7+');
  assert.ok(gr.slice(0, 6).every((m) => !['mistake', 'blunder', 'miss'].includes(m.grade)), 'the opening is fine');
});
test('the missed win becomes the same puzzle the import finds', async () => {
  const game = { id: 'chesscom:u1', userColor: 'w', opponent: 'Rival', pgn: legal };
  const mine = reviewPuzzles(game, review.moves, review.evals, DEFAULTS);
  const imported = await analyzeGame(game, engine, { cfg: { ...DEFAULTS, depth: DEPTHS.quick, screen: false } });
  assert.ok(mine.length >= 1);
  const p = mine.find((x) => x.ply === 12);
  assert.equal(p.id, 'chesscom:u1#12');
  assert.equal(p.category, 'missed_win');
  assert.equal(p.solution[0], 'c4f7');
  assert.ok(imported.some((x) => x.id === p.id && x.category === p.category), 'import agrees');
});
test('only the user\'s moves become puzzles', () => {
  const asBlack = reviewPuzzles({ id: 'x', userColor: 'b', pgn: legal }, review.moves, review.evals, DEFAULTS);
  assert.ok(asBlack.every((p) => p.userColor === 'b' && review.moves[p.ply].color === 'b'));
  assert.ok(asBlack.some((p) => p.ply === 11), 'Black\'s 6...Bxd1 blunder is a puzzle for Black');
});
test('a cancelled review stops', async () => {
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(reviewGame(review.fens, engine, { signal: ac.signal }), /cancelled/);
});
