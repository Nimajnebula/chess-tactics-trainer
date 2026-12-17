import test from 'node:test';
import assert from 'node:assert/strict';
import { moveMotifs, lineMotifs, pieceMaterial } from '../js/motifs.js';

const has = (fen, move, name) => assert.ok(moveMotifs(fen, move).includes(name), `${move} in ${fen}: ${moveMotifs(fen, move)}`);
const hasNot = (fen, move, name) => assert.ok(!moveMotifs(fen, move).includes(name), `${move} in ${fen}: ${moveMotifs(fen, move)}`);

test('knight fork of king and queen', () => has('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', 'knight fork'));
test('knight fork of two rooks', () => has('2r1r1k1/8/8/1N6/8/8/8/6K1 w - - 0 1', 'b5d6', 'knight fork'));
test('a knight fork by Black', () => has('4k3/8/8/8/1n6/8/8/Q3K3 b - - 0 1', 'b4c2', 'knight fork'));
test('a knight attacking one piece is not a fork', () => assert.deepEqual(moveMotifs('q3k3/8/8/8/8/8/8/1N2K3 w - - 0 1', 'b1c3'), []));
test('a knight fork is not tagged as a plain fork', () => hasNot('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', 'fork'));
test('queen fork of king and undefended rook', () => has('7k/r7/8/8/8/8/8/3Q2K1 w - - 0 1', 'd1d4', 'fork'));
test('pawn fork of two knights', () => has('4k3/8/3n1n2/8/4P3/8/8/4K3 w - - 0 1', 'e4e5', 'fork'));
test('attacking two defended pawns is not a fork', () => hasNot('4k3/8/3p1p2/4p3/8/8/4N3/4K3 w - - 0 1', 'e2d4', 'knight fork'));
test('bishop pins a knight to the king', () => has('4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5', 'pin'));
test('rook pins the queen to the king', () => has('4k3/4q3/8/8/8/8/8/R5K1 w - - 0 1', 'a1e1', 'pin'));
test('pinning a pawn does not count', () => hasNot('4k3/4p3/8/8/8/8/8/R5K1 w - - 0 1', 'a1e1', 'pin'));
test('rook skewers king and queen', () => has('4q3/8/8/4k3/8/8/7K/R7 w - - 0 1', 'a1e1', 'skewer'));
test('bishop skewers king and rook', () => has('r7/8/2k5/8/8/8/2B5/6K1 w - - 0 1', 'c2e4', 'skewer'));
test('a skewer is not a pin', () => hasNot('4q3/8/8/4k3/8/8/7K/R7 w - - 0 1', 'a1e1', 'pin'));
test('discovered attack on the queen', () => has('4q2k/8/8/8/4B3/8/8/4R1K1 w - - 0 1', 'e4f5', 'discovered attack'));
test('discovered check', () => has('4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4c5', 'discovered check'));
test('double check', () => {
  const m = moveMotifs('4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4f6');
  assert.ok(m.includes('double check') && m.includes('discovered check'), String(m));
});
test('uncovering an attack on a defended pawn is not a discovery', () => hasNot('4k3/8/3p4/4p3/4B3/8/8/4R1K1 w - - 0 1', 'e4f3', 'discovered attack'));
test('back-rank mate', () => {
  const m = moveMotifs('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8');
  assert.ok(m.includes('mate') && m.includes('back-rank mate'), String(m));
});
test("scholar's mate is mate but not back-rank", () => {
  const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  has(fen, 'h5f7', 'mate');
  hasNot(fen, 'h5f7', 'back-rank mate');
});
test('back-rank mate by Black', () => has('r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', 'a8a1', 'back-rank mate'));
test('taking an undefended piece', () => has('7k/8/8/8/R5n1/8/8/4K3 w - - 0 1', 'Rxg4', 'hanging piece'));
test('taking a defended piece of lower value is not free', () => hasNot('7k/8/8/6p1/R4n2/8/8/4K3 w - - 0 1', 'a4f4', 'hanging piece'));
test('a pawn taking a defended knight wins material', () => has('4k3/8/4p3/3n4/4P3/8/8/4K3 w - - 0 1', 'e4d5', 'winning capture'));
test('a pawn taking a defended knight is not a free piece', () => hasNot('4k3/8/4p3/3n4/4P3/8/8/4K3 w - - 0 1', 'e4d5', 'hanging piece'));
test('taking a pawn is not a hanging piece', () => hasNot('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5', 'hanging piece'));
test('promotion', () => has('8/P6k/8/8/8/8/8/4K3 w - - 0 1', 'a7a8q', 'promotion'));
test('a quiet opening move has no motifs', () => assert.deepEqual(moveMotifs('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4'), []));
test('SAN and UCI give the same answer', () => assert.deepEqual(moveMotifs('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+'), moveMotifs('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')));
test('an illegal move gives no motifs', () => assert.deepEqual(moveMotifs('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5b6'), []));
test('a king move is never a fork', () => hasNot('8/8/8/2r1r3/8/3K4/8/7k w - - 0 1', 'd3d4', 'fork'));

test('line motifs collect the solver moves only', () => {
  const m = lineMotifs('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', ['b5c7', 'e8d7', 'c7a8']);
  assert.ok(m.includes('knight fork') && m.includes('hanging piece'), String(m));
});
test('line motifs ignore the opponent moves', () => {
  // Black's reply Nb4-c2+ is a knight fork, but it is not the solver's move.
  const m = lineMotifs('4k3/8/8/8/1n6/8/8/Q3K3 w - - 0 1', ['e1f1', 'b4c2']);
  assert.ok(!m.includes('knight fork'), String(m));
});
test('line motifs stop at a bad move', () => assert.deepEqual(lineMotifs('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', ['b5b6', 'e8d7']), []));
test('line motifs of an empty line', () => assert.deepEqual(lineMotifs('q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', []), []));

test('piece material counts pieces, not pawns or kings', () => {
  assert.equal(pieceMaterial('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 62);
  assert.equal(pieceMaterial('4k3/pppp4/8/8/8/8/PPPP4/R3K3 w - - 0 1'), 5);
  assert.equal(pieceMaterial('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), 0);
});
