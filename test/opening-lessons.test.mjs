// Opening lessons: every line is replayed and checked against master games, Stockfish and the board.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { openings, lessonAt, lessonsOf, nextLesson, learnHref, readLearn, yourMoves, allDone, saveLesson, doneText, LESSON_STUDIES } from '../js/opening-lessons.js';
import { STUDIES, slipAt } from '../js/opening-theory.js';
import { readMasters, mastersAt, RULES } from '../js/master-moves.js';
import { nodeEngine } from './node-engine.mjs';

const db = readMasters(JSON.parse(fs.readFileSync(new URL('../data/openings/masters.json', import.meta.url), 'utf8')));
const [sicilian] = openings;
const keys = lessonsOf(sicilian, { withSides: true });
const all = keys.map(lessonAt);
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const PIECE = { knight: 'n', bishop: 'b', queen: 'q', rook: 'r', king: 'k', pawn: 'p' };

test('14 lessons and 15 sidelines, each with its own address', () => {
  assert.equal(lessonsOf(sicilian).length, 14);
  assert.equal(keys.length, 14 + 15);
  assert.equal(new Set(keys).size, keys.length);
});
for (const it of all) {
  test(`${it.name}: you move last, and the arrows start from a piece`, () => {
    assert.equal(new Chess(it.steps.at(-1).fen).turn(), it.lesson.id === 'basics' ? 'b' : 'w');
    assert.ok(yourMoves(it).length >= 2);
    for (const st of it.steps) for (const [a, b] of st.arrows) { assert.ok(new Chess(st.fen).get(a), `${st.sans}: ${a}`); assert.notEqual(a, b); }
  });
  test(`${it.name}: masters have played every position`, () => {
    const c = new Chess();
    it.moves.forEach((san, i) => {
      c.move(san);
      if (i + 1 < it.rare) assert.ok(mastersAt(db, c.fen())?.games >= RULES.minGames, `after ${i + 1}: ${san}`);
    });
  });
  test(`${it.name}: a piece the words put on a square is there`, () => {
    for (const st of it.steps) {
      const board = new Chess(st.fen);
      for (const [, piece, sq] of st.text.matchAll(/the (knight|bishop|queen|rook|king|pawn) on ([a-h][1-8])/gi)) assert.equal(board.get(sq)?.type, PIECE[piece.toLowerCase()], `${st.sans.join(' ')}: ${piece} on ${sq}`);
    }
  });
  test(`${it.name}: none of its moves is a known mistake`, () => { for (const m of yourMoves(it)) assert.equal(slipAt(m.fen, m.uci), null, m.san); });
}
test('moves that masters hardly ever reach are only in the Kan and the Grand Prix Attack', () => {
  assert.deepEqual(all.filter((x) => x.rare < Infinity).map((x) => x.key), ['sicilian.grand-prix', 'sicilian.grand-prix.bc4', 'sicilian.kan'].sort((a, b) => keys.indexOf(a) - keys.indexOf(b)));
});
test('Stockfish agrees with every move of yours, and with where each lesson ends', async () => {
  const engine = await nodeEngine();
  const win = (l) => (l.mate != null ? (l.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * l.cp)));
  const look = async (fen) => win((await engine.analyse(fen, { depth: 13, multipv: 1 })).lines[0]);
  const seen = new Set();
  for (const it of all) {
    let after = null;
    for (const m of yourMoves(it)) {
      const c = new Chess(m.fen); c.move(m.san);
      if (seen.has(c.fen())) continue;
      seen.add(c.fen());
      const best = await look(m.fen);
      after = 100 - await look(c.fen());
      assert.ok(best - after <= 6, `${it.key} ${m.san}: ${best.toFixed(0)} to ${after.toFixed(0)}`);
    }
    if (after != null) assert.ok(after >= 40, `${it.key} ends at ${after.toFixed(0)}`);
  }
});
// The concrete claims in the words, move by move.
const after = (line) => { const c = new Chess(); line.split(' ').forEach((s) => c.move(s)); return c; };
test('claims: what happens if you do the other thing', () => {
  // Dragon: Ng4 too early loses the knight, because the bishop on d7 is pinned.
  const dragon = after('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Ng4 Bb5+ Bd7 Qxg4');
  assert.ok(!dragon.moves().some((m) => m.startsWith('Bxg4')));
  // Classical: taking on f6 with the bishop gives up d6.
  assert.ok(after('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 a6 O-O-O Bd7 f4 Be7 Nf3 b5 Bxf6 Bxf6').moves().includes('Qxd6'));
  // Sveshnikov: if the queen takes on f6, Nd5 attacks it; and b4 would fork two knights.
  assert.ok(after('e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Bxf6 Qxf6 Nd5').isAttacked('f6', 'w'));
  // Kan: after Bd3 nothing of White's guards the knight on d4.
  assert.ok(!after('e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Bc5').isAttacked('d4', 'w'));
  // Alapin, Na3: the check on c7 is real.
  assert.ok(after('e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 e6 Na3 Nc6 Nb5 h6 Nc7+').inCheck());
});
test('claims: numbers and habits of masters', () => {
  const share = (line, san) => { const h = mastersAt(db, after(line).fen()); return (h.moves.find((m) => m.san === san)?.games || 0) / h.games; };
  const v = after('e4 c5 Nf3'), here = mastersAt(db, v.fen());
  const main = here.moves.slice(0, 3).reduce((s, m) => s + m.share * share(`e4 c5 Nf3 ${m.san}`, 'd4'), 0) * share('e4 c5', 'Nf3');
  assert.ok(1 - main > 0.42 && 1 - main < 0.5, `White avoids the main setups in ${(100 - 100 * main).toFixed(0)}% of games`);
  assert.equal(here.moves[0].san, 'd6', 'd6 is the most popular');
  assert.equal(mastersAt(db, after('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3').fen()).moves[0].san, 'a6', 'and then the Najdorf');
  assert.equal(mastersAt(db, after('e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6').fen()).moves[0].san, 'Bd3', 'the Kan: what masters choose most');
  assert.ok(share('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3', 'h5') > 0.4, 'many masters play h5');
  assert.equal(mastersAt(db, lessonAt('sicilian.najdorf').steps.at(-2).fen && after('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5').fen()).moves[0].san, 'Nh5');
  assert.ok(share('e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6 c3 Nf6 Re1 e6 d4 cxd4 cxd4', 'd5') > 0.9, 'Moscow: then d5');
});
test('a sideline leaves the lesson at White\'s move and never repeats it', () => {
  for (const it of all.filter((x) => x.side)) {
    const main = lessonAt(it.key.split('.').slice(0, 2).join('.')), fork = main.forks.find((f) => f.key === it.key);
    assert.ok(fork.step >= 0, it.key);
    assert.equal(it.steps[0].fen, main.steps[fork.step].fen);
    assert.equal(new Chess(it.steps[0].fen).turn(), 'w');
    assert.notEqual(it.steps[1].sans[0], main.steps[fork.step + 1].sans[0]);
    assert.ok(it.side.name.endsWith(it.steps[1].sans[0]), `${it.side.name} starts with that move`);
    assert.ok(it.side.name.startsWith(`${it.steps[0].ply / 2 + 1}. `), `${it.side.name} has the right number`);
  }
});
test('American English, full sentences, no dashes, short steps', () => {
  for (const it of all) for (const w of [...it.steps.map((s) => s.text), it.end]) {
    assert.doesNotMatch(w, /\b(centre|colour|defence|favour|practise|neighbour|grey|analyse|manoeuvre)/i, w);
    assert.doesNotMatch(w, /[—–]/, w);
    assert.match(w, /^[A-Za-z].*[.?]$/, w);
    assert.ok(w.length <= 260, `${w.length}: ${w}`);
  }
});
test('every study a lesson rests on is known, by a titled player, and used', () => {
  const used = new Set(all.flatMap((x) => x.studies));
  for (const id of used) assert.match((LESSON_STUDIES[id] || STUDIES[id])[0], /^(GM|IM|FM|CM)$/, id);
  for (const id of Object.keys(LESSON_STUDIES)) assert.ok(used.has(id) && !STUDIES[id], id);
  assert.deepEqual(sicilian.lessons.filter((l) => !l.studies && !l.wiki).map((l) => l.id), ['classical']);
});
test('addresses lead to the list, a lesson, a sideline and a step', () => {
  assert.equal(readLearn('b', 'e4_c5'), null);
  assert.equal(readLearn('learn', '').opening.id, 'sicilian');
  assert.equal(readLearn('learn', 'sicilian').lesson, undefined);
  assert.equal(learnHref('sicilian.najdorf.bg5', 3), '#lines/learn/sicilian.najdorf.bg5~3');
  const at = readLearn('learn', 'sicilian.najdorf.bg5~3');
  assert.equal(at.lesson.key, 'sicilian.najdorf.bg5'); assert.equal(at.step, 3);
  assert.equal(readLearn('learn', 'sicilian.najdorf~999').step, lessonAt('sicilian.najdorf').steps.length);
  assert.equal(readLearn('learn', 'sicilian.najdorf~x').step, 0);
  assert.equal(readLearn('learn', 'sicilian.nonsense').opening.id, 'sicilian');
  assert.equal(lessonAt('sicilian.najdorf.nonsense'), null);
});
test('one lesson leads to the next, and the last one to none', () => {
  assert.equal(nextLesson('sicilian.basics'), 'sicilian.najdorf');
  assert.equal(nextLesson('sicilian.najdorf.bg5'), 'sicilian.taimanov');
  assert.equal(nextLesson('sicilian.smith-morra'), null);
});
test('your best try from memory is kept', () => {
  const s = mem();
  assert.equal(doneText(allDone(s).x), '');
  assert.equal(doneText(saveLesson('x', {}, s)), 'Read');
  assert.equal(doneText(saveLesson('x', { first: 3, asked: 8 }, s)), '3 of 8 from memory');
  saveLesson('x', { first: 8, asked: 8 }, s);
  saveLesson('x', { first: 2, asked: 8 }, s);
  saveLesson('x', {}, s);
  assert.equal(doneText(allDone(s).x), 'Known by heart');
  assert.deepEqual(allDone({ getItem: () => 'broken' }), {});
});
