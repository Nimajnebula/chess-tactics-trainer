import test from 'node:test';
import assert from 'node:assert/strict';
import { ratings, pgnRatings } from '../js/importers.js';
import { endgameStart } from '../js/analyzer.js';
import { ENDGAME_MATERIAL, pieceMaterial } from '../js/motifs.js';

test('ratings keeps only real numbers', () => {
  assert.deepEqual(ratings(1500, 1620), { myRating: 1500, oppRating: 1620 });
  assert.deepEqual(ratings('1500', '?'), { myRating: 1500 });
  assert.deepEqual(ratings(undefined, 0), {});
});

test('ratings come from PGN Elo tags for the right side', () => {
  const pgn = '[White "a"]\n[Black "b"]\n[WhiteElo "1810"]\n[BlackElo "1702"]\n\n1. e4 *';
  assert.deepEqual(pgnRatings(pgn, 'w'), { myRating: 1810, oppRating: 1702 });
  assert.deepEqual(pgnRatings(pgn, 'b'), { myRating: 1702, oppRating: 1810 });
  assert.deepEqual(pgnRatings('[WhiteElo "?"]', 'w'), {});
  assert.deepEqual(pgnRatings(null, 'w'), {});
});

test('the endgame starts at the first position with few pieces', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const rooks = '3rk3/pppp4/8/8/8/8/PPPP4/3RK3 w - - 0 38';
  assert.equal(endgameStart([start, start, rooks]), 38);
  assert.equal(endgameStart([start]), null);
  assert.equal(endgameStart([]), null);
  assert.ok(pieceMaterial(rooks) <= ENDGAME_MATERIAL);
});

test('a saved game record keeps the ratings, from the site or the PGN', async () => {
  const { gameRecord, gameRatings } = await import('../js/openings-view.js');
  assert.deepEqual(gameRatings({ myRating: 1400, oppRating: 1450, pgn: '[WhiteElo "9"]', userColor: 'w' }), { myRating: 1400, oppRating: 1450 });
  const rec = gameRecord({ userColor: 'b', result: 'win', pgn: '[WhiteElo "1600"]\n[BlackElo "1500"]' }, { plies: 3 });
  assert.equal(rec.myRating, 1500);
  assert.equal(rec.oppRating, 1600);
  assert.equal('myRating' in gameRecord({ userColor: 'w', result: 'win' }, {}), false);
});
