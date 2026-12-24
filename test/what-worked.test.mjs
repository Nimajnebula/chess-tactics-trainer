// What worked in a game you won: read off your winning chances before each of your moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { whatWorked, howLost, recordOf } from '../js/what-worked.js';
import { gameMoves } from '../js/review.js';

const curve = (...wins) => wins.map((w, k) => [k + 5, w]);
const won = (more) => whatWorked({ result: 'win', ...more });
const keys = (more) => won(more).map((w) => w.key);

test('only games you won say what worked', () => {
  for (const result of ['loss', 'draw', null, undefined]) assert.deepEqual(whatWorked({ result, curve: curve(20, 90, 95) }), []);
  assert.deepEqual(whatWorked(null), []);
});
test('a won game always has something to say', () => {
  assert.equal(won({ plies: 45 })[0].text, 'Won it in 23 moves');
  assert.equal(won({})[0].text, 'Got the win');
  assert.equal(won({ curve: [] }).length, 1);
});
test('a comeback names the move you were at your lowest', () => {
  const [w] = won({ curve: curve(50, 40, 22, 45, 80, 95) });
  assert.deepEqual([w.key, w.no, w.text], ['comeback', 7, 'Came back from a losing position on move 7']);
});
test('being behind to the end is no comeback', () => {
  assert.ok(!keys({ curve: curve(50, 30, 20, 10) }).includes('comeback'));
  assert.ok(!keys({ curve: curve(95, 80, 20, 40) }).includes('comeback'));
});
test('a chance you took names the move and the idea', () => {
  const [w] = won({ curve: curve(50, 52, 85, 60, 62), found: [{ ply: 14, moveNo: 7, san: 'Nc7+', motifs: ['knight fork', 'check'], win: 85 }] });
  assert.deepEqual([w.san, w.ply, w.text], ['Nc7+', 14, 'punished a mistake with a knight fork']);
});
test('of several chances the biggest one counts', () => {
  const found = [{ ply: 12, moveNo: 6, san: 'Bd5', motifs: ['pin'] }, { ply: 16, moveNo: 8, san: 'Qxh7#', motifs: ['mate'] }];
  assert.equal(won({ curve: curve(50, 72, 48, 100), found })[0].text, 'delivered checkmate');
});
test('each idea reads as a sentence after its move', () => {
  const say = (...motifs) => won({ found: [{ ply: 14, moveNo: 7, san: 'Rd7', motifs }] })[0].text;
  assert.equal(say(), 'punished a mistake');
  assert.equal(say('hanging piece'), 'won a piece that was left hanging');
  assert.equal(say('winning capture'), 'won material after a mistake');
  assert.equal(say('promotion'), 'took your chance by promoting a pawn');
  assert.equal(say('back-rank mate', 'mate'), 'delivered checkmate');
});
test('a lead you never let go of', () => {
  assert.equal(won({ curve: curve(50, 60, 80, 78, 85, 90, 88, 95) })[0].text, 'Winning from move 7, and you never let go');
  assert.ok(!keys({ curve: curve(50, 60, 80, 45, 85, 90, 88, 95) }).includes('held'), 'not when it slipped on the way');
  assert.ok(!keys({ curve: curve(50, 60, 80, 90) }).includes('held'), 'not for the last few moves');
});
test('an endgame won from a level position', () => {
  assert.ok(keys({ curve: curve(50, 50, 52, 70, 90), endgameAt: 7 }).includes('endgame'));
  assert.ok(!keys({ curve: curve(50, 50, 88, 90, 95), endgameAt: 7 }).includes('endgame'));
  assert.ok(!keys({ curve: curve(50, 50, 52, 70, 90), endgameAt: null }).includes('endgame'));
});
test('the opening, steady play, mate and the clock', () => {
  assert.ok(keys({ at15: 70 }).includes('opening') && !keys({ at15: 55 }).includes('opening'));
  assert.ok(keys({ curve: curve(50, 52, 55, 54, 56, 58, 60, 62, 64, 66) }).includes('steady'));
  assert.ok(!keys({ curve: curve(50, 52, 75, 54, 56, 58, 60, 62, 64, 66) }).includes('steady'));
  assert.ok(keys({ how: 'checkmated' }).includes('mate') && !keys({ how: 'stalemate' }).includes('mate'));
  assert.equal(won({ how: 'timeout', curve: curve(50, 40) })[0].text, 'Kept fighting and won on the clock');
  assert.equal(won({ how: 'outoftime', curve: curve(50, 60) })[0].text, 'Handled the clock better than your opponent');
});
test('at most three, unless asked for more', () => {
  const g = { result: 'win', how: 'checkmated', at15: 80, endgameAt: 6, found: [{ ply: 20, moveNo: 8, san: 'Rd7', motifs: [] }], curve: curve(50, 50, 20, 70, 90, 92, 94, 95, 96, 97, 98) };
  assert.equal(whatWorked(g).length, 3);
  assert.ok(whatWorked(g, 9).length > 3);
});
test('a game gone through on the board gives the same record as an import', () => {
  const { moves, fens } = gameMoves('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 *');
  const wins = fens.map((_, k) => (k < 12 ? 50 : 90));
  const r = recordOf({ userColor: 'w', result: 'win', how: 'resigned' }, moves, wins);
  assert.deepEqual(r.curve, [[5, 50], [6, 50], [7, 90]]);
  assert.deepEqual(r.found.map((f) => f.san), ['Re1']);
  assert.equal(r.plies, 14);
});
test('a lost game without one costly move is told in words', () => {
  assert.equal(howLost({ how: 'timeout', curve: curve(50, 55) }), 'Lost on the clock, not on the board');
  assert.equal(howLost({ how: 'timeout', curve: curve(50, 10) }), 'Slipped away bit by bit');
  assert.equal(howLost({ how: 'resigned', curve: curve(50, 40, 30, 20) }), 'Slipped away bit by bit');
  assert.equal(howLost({ how: 'resigned', curve: curve(50, 60) }), 'No single move cost you much');
  assert.equal(howLost({}), 'No single move cost you much');
});
