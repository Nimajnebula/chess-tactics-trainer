import test from 'node:test';
import assert from 'node:assert/strict';
import { nameFromChessComUrl, openingLabel, userResult, openingStats, explain, commonLine, lossReason, highlights, openingInfo } from '../js/openings.js';

test('chess.com opening URLs become readable names', () => {
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Sicilian-Defense-Old-Sicilian-Variation-3.d4'), 'Sicilian Defense: Old Sicilian Variation');
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Caro-Kann-Defense-Advance-Variation'), 'Caro-Kann Defense: Advance Variation');
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Queens-Gambit-Declined-3.Nc3'), "Queen's Gambit Declined");
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3'), 'Italian Game: Two Knights Defense');
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Kings-Pawn-Opening-2...Nc6'), "King's Pawn Opening");
});

test('opening info comes from Lichess data, chess.com URL or PGN tags', () => {
  assert.equal(openingInfo({ opening: { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation, English Attack' } }).name, 'Sicilian Defense: Najdorf Variation, English Attack');
  assert.equal(openingInfo({ opening: { url: 'https://www.chess.com/openings/French-Defense-Winawer-Variation' } }).name, 'French Defense: Winawer Variation');
  assert.equal(openingInfo({ pgn: '[ECO "C20"]\n[Opening "King\'s Pawn Game"]\n\n1. e4 e5 *' }).name, "King's Pawn Game");
  const g = { opening: { name: 'Sicilian Defense: Najdorf Variation, English Attack' } };
  assert.equal(openingLabel(g, 'family'), 'Sicilian Defense');
  assert.equal(openingLabel(g, 'variation'), 'Sicilian Defense: Najdorf Variation');
  assert.equal(openingLabel({ opening: { eco: 'A00', name: '' } }), 'ECO A00');
});

test('results are normalized from each source', () => {
  assert.equal(userResult({ result: 'win' }), 'win');
  assert.equal(userResult({ result: 'repetition' }), 'draw');
  assert.equal(userResult({ result: 'timeout' }), 'loss');
  assert.equal(userResult({ pgn: '[Result "0-1"]', userColor: 'b' }), 'win');
  assert.equal(userResult({ pgn: '[Result "*"]', userColor: 'b' }), null);
});

const sic = { name: 'Sicilian Defense: Najdorf Variation' };
const games = [
  { id: 'a', userColor: 'b', result: 'win', opening: sic, at15: 70, curve: [[5, 50], [15, 70]], line: ['e4', 'c5', 'Nf3', 'd6'] },
  { id: 'b', userColor: 'b', result: 'loss', opening: sic, at15: 30, curve: [[5, 50], [15, 30]], line: ['e4', 'c5', 'Nf3', 'd6'] },
  { id: 'c', userColor: 'b', result: 'loss', opening: sic, at15: 55, curve: [[5, 50], [15, 55], [25, 20]], line: ['e4', 'c5', 'Nc3'] },
  { id: 'd', userColor: 'w', result: 'draw', opening: { name: 'Italian Game' }, at15: null, curve: [[5, 50]], line: ['e4', 'e5'] },
];
const puzzles = [
  { id: 'c#40', gameId: 'c', ply: 40, moveNo: 21, category: 'blunder', fen: 'x w - - 0 21', playedSan: 'Qd7' },
];

test('openings are grouped by name and colour with scores and move-15 chances', () => {
  const st = openingStats(games, puzzles);
  assert.equal(st.length, 2);
  const s = st[0];
  assert.equal(s.name, 'Sicilian Defense');
  assert.equal(s.color, 'b');
  assert.deepEqual([s.n, s.wins, s.draws, s.losses, s.score], [3, 1, 0, 2, 33]);
  assert.equal(s.at15, 52);
  assert.equal(s.ahead15, 1);
  assert.equal(s.behind15, 1);
  assert.deepEqual(s.line, ['e4', 'c5', 'Nf3', 'd6']);
  assert.deepEqual(s.curve.map((p) => p.move), [5, 15]);
  assert.equal(openingStats(games, puzzles, { color: 'w' }).length, 1);
});

test('losses are explained', () => {
  const s = openingStats(games, puzzles)[0];
  assert.equal(lossReason(s.games.find((g) => g.id === 'b')).kind, 'opening');
  assert.equal(lossReason(s.games.find((g) => g.id === 'c')).kind, 'later');
  const text = explain(s).join(' ');
  assert.match(text, /average 52%/);
  assert.match(text, /1 came out of the opening already worse/);
  assert.match(text, /after move 15 \(move 21\)/);
  assert.match(text, /won every game where you were better/);
});

test('highlights pick favourite, best and worst', () => {
  const h = highlights(openingStats(games, puzzles));
  assert.equal(h.favorite.name, 'Sicilian Defense');
  assert.ok(h.best);
});

test('commonLine keeps the moves most games share', () => {
  assert.deepEqual(commonLine([{ line: ['e4', 'c5', 'Nf3'] }, { line: ['e4', 'c5', 'Nc3'] }, { line: ['e4', 'e5'] }]), ['e4', 'c5']);
});
