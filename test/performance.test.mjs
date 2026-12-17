// Lichess's performance rating for one game, shown on the Analysis page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lichessPerformance, gameRatingsAndScores, gamePerformance } from '../js/review.js';

test('a win is the opponent\'s rating plus 500', () => assert.equal(lichessPerformance(1800, 1), 2300));
test('a loss is the opponent\'s rating minus 500', () => assert.equal(lichessPerformance(1800, 0), 1300));
test('a draw is the opponent\'s rating', () => assert.equal(lichessPerformance(1800, 0.5), 1800));
test('ratings given as text work', () => assert.equal(lichessPerformance('1500', 1), 2000));
test('no opponent rating, no performance', () => {
  assert.equal(lichessPerformance(null, 1), null);
  assert.equal(lichessPerformance(0, 1), null);
  assert.equal(lichessPerformance('?', 1), null);
});
test('no result, no performance', () => {
  assert.equal(lichessPerformance(1800, null), null);
  assert.equal(lichessPerformance(1800, 2), null);
});
test('a low rating can give a performance below 500', () => assert.equal(lichessPerformance(400, 0), -100));

test('ratings and result come from the PGN tags', () => {
  const r = gameRatingsAndScores({ WhiteElo: '1500', BlackElo: '1620', Result: '0-1' });
  assert.deepEqual(r, { rating: { w: 1500, b: 1620 }, score: { w: 0, b: 1 } });
});
test('a draw scores a half for both', () => {
  assert.deepEqual(gameRatingsAndScores({ Result: '1/2-1/2' }).score, { w: 0.5, b: 0.5 });
});
test('an unfinished game has no scores', () => {
  assert.deepEqual(gameRatingsAndScores({ Result: '*' }).score, { w: null, b: null });
});
test('without tags, the saved ratings fill in by color (playing White)', () => {
  const r = gameRatingsAndScores({}, { userColor: 'w', myRating: 1400, oppRating: 1550, result: 'win' });
  assert.deepEqual(r, { rating: { w: 1400, b: 1550 }, score: { w: 1, b: 0 } });
});
test('without tags, the saved ratings fill in by color (playing Black)', () => {
  const r = gameRatingsAndScores({}, { userColor: 'b', myRating: 1400, oppRating: 1550, result: 'draw' });
  assert.deepEqual(r, { rating: { w: 1550, b: 1400 }, score: { w: 0.5, b: 0.5 } });
});
test('a saved loss as Black is a win for White', () => {
  assert.deepEqual(gameRatingsAndScores({}, { userColor: 'b', result: 'loss' }).score, { w: 1, b: 0 });
});
test('the PGN tags win over the saved numbers', () => {
  const r = gameRatingsAndScores({ WhiteElo: '2000' }, { userColor: 'w', myRating: 1400 });
  assert.equal(r.rating.w, 2000);
});
test('both players\' performance in one game', () => {
  assert.deepEqual(gamePerformance({ WhiteElo: '1500', BlackElo: '1620', Result: '0-1' }), { w: 1120, b: 2000 });
});
test('a draw gives each player the other\'s rating', () => {
  assert.deepEqual(gamePerformance({ WhiteElo: '1500', BlackElo: '1620', Result: '1/2-1/2' }), { w: 1620, b: 1500 });
});
test('a missing rating leaves only that side\'s opponent unknown', () => {
  assert.deepEqual(gamePerformance({ WhiteElo: '1500', Result: '1-0' }), { w: null, b: 1000 });
});
test('a game with no ratings has no performance', () => {
  assert.deepEqual(gamePerformance({ Result: '1-0' }, {}), { w: null, b: null });
});
