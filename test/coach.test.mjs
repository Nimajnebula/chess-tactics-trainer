// The coach's explanations: every claim is checked on the board and against the line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeMove, coachText, coachFor, exchangeBefore, outcome, gainText, playLine, passMove, puzzleQuestion } from '../js/coach.js';
import { basicPuzzles } from '../js/basics.js';
import { Chess } from '../js/vendor/chess.js';
import { gameMoves } from '../js/review.js';
import { nodeEngine } from './node-engine.mjs';

const say = (fen, line, o) => { const d = describeMove(fen, line, o); return [`${d.san} ${d.does}.`, ...d.more].join(' '); };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('mate in one: back rank', () => assert.equal(say('6k1/5ppp/8/8/8/8/r4PPP/3R2K1 w - - 0 1', ['d1d8'], { mate: 1 }), 'Rd8# is checkmate. The king is shut in on the last rank by its own pieces.'));
test('mate in one: the queen is protected', () => assert.equal(say('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', ['h5f7'], { mate: 1 }),
  "Qxf7# is checkmate. The bishop on c4 protects the queen, so the king can't take it, and it has nowhere to go."));
test('mate in one: smothered', () => assert.match(say('6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', ['g5f7'], { mate: 1 }), /smothered/));
test('mate in one: nothing special', () => assert.match(say('7k/8/5K2/8/8/8/8/R7 b - - 0 1', ['h8h7']) + say('7k/R7/8/8/8/8/8/1R4K1 w - - 0 1', ['b1b8'], { mate: 1 }), /no safe square/));
test('mate in two with a queen sacrifice names the only reply', () => assert.equal(say('3r2k1/5ppp/8/8/8/2q5/4QPPP/4R1K1 w - - 0 1', ['e2e8', 'd8e8', 'e1e8'], { mate: 2 }),
  'Qe8+ gives up the queen to force mate in 2. Rxe8 is the only legal reply, and then Rxe8 is checkmate.'));
test('a mate whose line is cut short is still a mate', () => assert.equal(say('3r2k1/5ppp/8/8/8/2q5/4QPPP/4R1K1 w - - 0 1', ['e2e8'], { mate: 2 }), 'Qe8+ forces mate in 2.'));
test('a knight fork, and how it pays', () => assert.equal(say('q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', ['d5c7', 'e8d7', 'c7a8', 'd7c6', 'g1f1']),
  'Nc7+ forks the king on e8 and the queen on a8. After Kd7, Nxa8 wins a queen.'));
test('a skewer', () => assert.match(say('3Q4/6pk/7p/8/3K4/8/6PP/r7 b - - 0 1', ['a1d1', 'd4e3', 'd1d8', 'e3e4', 'd8d7']), /^Rd1\+ skewers the king on d4: once it moves, the queen on d8 is there to take\. After Ke3, Rxd8 wins a queen\.$/));
test('no fork is claimed when the line wins nothing', () => {
  const d = describeMove('q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', ['d5c7', 'e8d7', 'g1f1', 'a8b7', 'f1g1']);
  assert.equal(d.strong, false); assert.doesNotMatch(d.does, /fork/);
});
test('an undefended piece', () => assert.equal(say('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', ['d1d5', 'e8e7', 'e1e2']), 'Rxd5 takes the undefended knight on d5.'));
test('taking something dearer', () => assert.equal(say('4k3/8/2p5/3q4/8/4N3/8/4K3 w - - 0 1', ['e3d5', 'c6d5', 'e1e2']), 'Nxd5 takes the queen on d5. That wins a queen for a knight.'));
test('an even trade is only a trade', () => { const d = describeMove('4k3/8/2p5/3n4/8/4N3/8/4K3 w - - 0 1', ['e3d5', 'c6d5', 'e1e2', 'e8e7', 'e2e3']); assert.equal(d.does, 'trades knights'); assert.equal(d.strong, false); });
test('taking back is not winning a piece', () => {
  const { moves } = gameMoves('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 *');
  const prior = exchangeBefore(moves, 7);
  assert.deepEqual(prior, { square: 'c6', mine: [], theirs: ['n'] });
  const d = describeMove(moves[7].before, ['d7c6', 'd2d3', 'f8d6', 'e1g1', 'g8e7', 'b1c3'], { prior });
  assert.equal(d.does, 'takes back the bishop on c6 and keeps the material even'); assert.equal(d.strong, false);
});
test('not knowing the last move, a capture there claims no win', () => assert.doesNotMatch(say('4k3/2p5/8/3n4/8/2N1B3/8/4K3 w - - 0 1', ['c3d5', 'e8e7', 'e1e2'], { unsure: true }), /wins/));
test('a pawn on its last step', () => assert.match(say('6k1/5P2/8/8/8/8/8/6K1 b - - 0 1', ['g8f7', 'g1f2', 'f7f6']), /one step from becoming a queen/));
test('a tactic that comes later in the line', () => assert.match(say('q3k3/5ppp/8/8/1N6/8/5PPP/6K1 w - - 0 1', ['b4d5', 'g7g6', 'd5c7', 'e8d7', 'c7a8', 'd7c6', 'g1f1']), /^Nd5 prepares Nc7\+\. After g6, Nc7\+ forks the king on e8 and the queen on a8, and that wins a queen\.$/));
test('castling, open files, outposts and passed pawns', () => {
  const does = (fen, m) => describeMove(fen, [m]).does;
  assert.match(does('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1'), /tucks the king away/);
  assert.match(does('4k3/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1', 'a1d1'), /open d-file/);
  assert.match(does('4k3/1p3ppp/8/8/2P5/2N5/8/4K3 w - - 0 1', 'c3d5'), /settles the knight on d5/);
  assert.match(does('4k3/8/8/2P5/8/8/8/4K3 w - - 0 1', 'c5c6'), /passed pawn, 2 steps from/);
  assert.match(does('4k3/8/8/8/8/8/8/4K2R w - - 0 1', 'e1e2'), /toward the center/);
  assert.match(does('4k3/8/8/4r3/8/8/8/4K2R w - - 0 1', 'e1d2'), /^steps out of check/);
});
test('moving a piece out of danger names the attacker', () => assert.match(describeMove('4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1', ['e4c3']).does, /moves the knight out of danger from the pawn on d5/));
test('outcome and its words', () => {
  assert.equal(outcome([]), null);
  assert.equal(outcome(playLine(START, ['e2e4', 'e7e5'])), null, 'too short to tell');
  assert.equal(gainText({ gain: 2, won: ['r'], lost: ['n'], promoted: 0 }), 'wins the exchange (a rook for a knight)');
  assert.equal(gainText({ gain: 2, won: ['p', 'p'], lost: [], promoted: 0 }), 'wins two pawns');
  assert.equal(gainText({ gain: 0, won: [], lost: [], promoted: 0 }), null);
});
test('bad input gives nothing instead of an error', () => {
  assert.equal(describeMove(START, ['e2e5']), null); assert.equal(describeMove(START, []), null);
  assert.deepEqual(coachText({}), { best: '', played: '' });
});
test('what the played move allowed', () => {
  const played = { san: 'h3', fen: '6k1/r4ppp/8/8/8/7P/5PP1/3R2K1 b - - 0 1', line: ['a7a1', 'd1a1'] };
  assert.equal(coachText({ best: { fen: '6k1/r4ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', line: ['d1d8'], mate: 1 }, played }).played, 'Your h3 let that chance go.');
  const hung = { san: 'Rd5', fen: '6k1/5ppp/4p3/3R4/8/8/5PPP/6K1 b - - 0 1', line: ['e6d5', 'g1f1', 'g8f8'] };
  assert.equal(coachText({ played: hung, foe: 'Rival' }).played, 'Your Rd5 let Rival play exd5, which takes the undefended rook on d5.');
  assert.equal(coachText({ played: hung, by: 'Rival', foe: 'you' }).played, 'Rd5 let you play exd5, which takes the undefended rook on d5.');
});
test('the only good move says what the next best leaves', () => assert.match(coachText({ best: { fen: START, line: ['e2e4'] }, bestWin: 60, secondWin: 30 }).best, /only good move: the next best leaves 30% winning chances instead of 60%/));
test('a quiet move says so, and an attack is not repeated as a threat', () => {
  assert.equal(coachText({ best: { fen: START, line: ['a2a3', 'e7e5', 'e2e4', 'g8f6'] } }).best, 'a3 is a quiet move, with no tactic behind it. Stockfish expects e5 e4 Nf6 next.');
  const best = { fen: '4k3/8/8/3p4/8/8/1B6/R3K2q w - - 0 1', line: ['e1e2'] };
  assert.doesNotMatch(coachText({ best }).best, /threatens/);
  const hit = { fen: '4k3/3p4/8/4n3/8/8/3P1P2/4K3 w - - 0 1', line: ['d2d4'] };
  const threat = { san: 'dxe5', does: 'takes the undefended knight on e5', to: 'e5' };
  assert.equal(coachText({ best: hit, threat }).best, 'd4 attacks the knight on e5.');
  assert.match(coachText({ best: hit, threat: { ...threat, to: 'h8' } }).best, /It also threatens dxe5/);
});
test('passing the move', () => {
  assert.match(passMove(START), / b KQkq - /);
  assert.equal(passMove('4k3/8/8/4r3/8/8/8/4K2R w - - 0 1'), null, 'not while in check');
});
test('a puzzle as a question', () => {
  const p = { fen: '4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', solution: ['d1d5'], lastMove: 'b4d5', playedSan: 'Rd2', category: 'blunder', opponent: 'Rival', bestWin: 99 };
  const q = puzzleQuestion(p);
  assert.equal(q.unsure, true); assert.equal(q.playedUci, 'd1d2'); assert.equal(q.foe, 'Rival');
  assert.equal(puzzleQuestion({ ...p, category: 'master' }).playedUci, undefined);
  assert.equal(puzzleQuestion({ ...p, community: true }).playedUci, undefined, "another player's move isn't called yours");
});
test('with Stockfish: threats made and stopped, and every basic puzzle', async () => {
  const e = await nodeEngine();
  // Black threatens mate on the back rank; the pawn move makes an escape square.
  const stop = await coachFor({ fen: '6k1/5ppp/8/8/8/8/r4PPP/1R4K1 b - - 0 1', best: 'g7g6', bestWin: 50 }, e);
  assert.match(stop.best, /^There was a threat: Rb8#, which is checkmate\. g6 stops it/);
  // A lost position: no move "stops" anything, so nothing is claimed.
  const lost = await coachFor({ fen: '7k/8/5K1P/6Q1/8/8/p7/8 b - - 0 1', best: 'h8h7', bestWin: 0 }, e);
  assert.doesNotMatch(lost.best, /stops it/);
  for (const p of basicPuzzles()) {
    const r = await coachFor(puzzleQuestion(p), e);
    assert.ok(r.best.startsWith(p.bestSan.replace(/[+#]/, '')), `${p.name}: ${r.best}`);
    assert.doesNotMatch(r.best, /undefined|null/);
  }
  e.terminate();
});
// Plans in quiet moves, the ones strong players explain most in their Lichess studies.
const quiet = (moves) => { const g = new Chess(); let fen, m; for (const x of moves.split(' ')) { fen = g.fen(); m = g.move(x); } return describeMove(fen, [m.lan]).does; };
test('quiet moves: pawns that hit, back up or prepare', () => {
  assert.match(quiet('e4 e6 d4 d5 e5 c5'), /^attacks the pawn on d4, which holds up the one on e5$/);
  assert.match(quiet('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 f6'), /challenges the pawn on e5/);
  assert.match(quiet('e4 e6 d4 d5 e5 a6 c3 c5 Nf3 Nc6 Bd3 f6 O-O c4 Bc2 b5 b3'), /attacks the pawn on c4|challenges the pawn on c4/);
  assert.match(quiet('d4 d5 c4 c6'), /backs up the pawn on d5/);
  assert.match(quiet('e4 c6'), /gets ready to push a pawn to d5/);
});
test('quiet moves: bishops get a way out', () => {
  assert.equal(quiet('e4 c5 Nf3 g6'), 'makes room for a bishop on g7');
  assert.match(quiet('e4 c5 Nf3 g6 d4 Bg7'), /puts the bishop on the long diagonal/);
  assert.match(quiet('e4 e6'), /opens the way for the bishop on f8/);
});
test('quiet moves: rooks on files, and room to castle', () => {
  assert.match(describeMove('4k3/2p5/8/8/8/8/1P6/R3K3 w - - 0 1', ['a1c1']).does, /^puts the rook on the half-open c-file, facing the pawn on c7$/);
  assert.match(quiet('e4 e5 Nf3 Nc6 Bb5'), /clears the way to castle|pins/);
  assert.match(quiet('e4 e5 Nf3 Nf6 Nc3 Nc6 Be2'), /clears the way to castle/);
});
test('quiet moves: no plan is claimed for a piece left hanging, and nothing is said twice', () => {
  assert.doesNotMatch(describeMove('4k3/2p5/7b/8/8/8/1P6/R5K1 w - - 0 1', ['a1c1']).does || '', /half-open/);
  const does = quiet('e4 e5 Nf3 d6');
  assert.equal(does.match(/e5/g).length, 1, does);
});
