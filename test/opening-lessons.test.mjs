// Opening lessons: every line is replayed and checked against master games, Stockfish and the board.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { openings, lessonAt, lessonsOf, nextLesson, setupOf, pickSetup, planOf, metIn, learnHref, readLearn, yourMoves, allDone, saveLesson, doneText, LESSON_STUDIES } from '../js/opening-lessons.js';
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
    for (const st of it.steps) for (const [fen, arrows] of [[st.fen, st.arrows], [st.ask?.fen, st.ask?.arrows || []]]) for (const [a, b] of arrows) { assert.ok(new Chess(fen).get(a), `${st.sans}: ${a}`); assert.notEqual(a, b); }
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
      for (const [fen, words] of [[st.fen, st.text], [st.ask?.fen, `${st.ask?.white} ${st.ask?.task}`]]) {
        if (!fen) continue;
        const board = new Chess(fen);
        for (const [, piece, sq] of words.matchAll(/(knight|bishop|queen|rook|king|pawn) on ([a-h][1-8])/gi)) assert.equal(board.get(sq)?.type, PIECE[piece.toLowerCase()], `${st.sans.join(' ')}: ${piece} on ${sq}`);
      }
    }
  });
  test(`${it.name}: every move of yours has an idea to go by, and it does not name the move`, () => {
    const asked = it.steps.map((st) => st.ask).filter(Boolean);
    assert.deepEqual(asked.map((a) => a.uci), yourMoves(it).map((m) => m.uci));
    for (const a of asked) {
      assert.ok(a.task.length > 4 && a.task.length <= 130, `${a.san}: ${a.task}`);
      const words = `${a.white} ${a.task}`.split(/[^A-Za-z0-9+-]+/), to = a.uci.slice(2, 4);
      assert.ok(!words.includes(a.san), `${a.san}: ${a.task}`);
      if (!a.san.includes('x')) assert.ok(!a.task.split(/\W+/).includes(to), `${a.san}: ${a.task}`);
    }
    for (const st of it.steps.slice(1)) assert.ok(st.sans.length === (st.ask && st.ask.ply > it.steps[0].ply ? 2 : st.sans.length) && st.sans.length <= 2, st.sans.join(' '));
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
  for (const it of all) for (const w of [...it.steps.flatMap((s) => [s.text, s.ask?.white, s.ask?.task]), it.end].filter(Boolean)) {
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
  assert.equal(readLearn('learn', 'sicilian.najdorf~999').step, lessonAt('sicilian.najdorf').steps.length - 1);
  assert.equal(readLearn('learn', 'sicilian.najdorf~x').step, 0);
  assert.equal(readLearn('learn', 'sicilian.nonsense').opening.id, 'sicilian');
  assert.equal(lessonAt('sicilian.najdorf.nonsense'), null);
});
test('a setup brings its own plan: the first moves, the setup, then what White can do instead, most common first', () => {
  assert.deepEqual(sicilian.setups.map((x) => x.id).sort(), sicilian.lessons.filter((l) => l.group === 'main').map((l) => l.id).sort());
  for (const setup of sicilian.setups) {
    const plan = planOf(sicilian, setup, db), shares = plan.slice(2).map((x) => x.share);
    assert.deepEqual(plan.slice(0, 2).map((x) => x.key), ['sicilian.basics', `sicilian.${setup.id}`]);
    assert.deepEqual(shares, [...shares].sort((a, b) => b - a));
    assert.ok(plan.every((x) => x.share > 0 && x.share <= 1), setup.id);
    // Bb5 comes with check against d6 and without against Nc6. Against e6 it isn't a line to learn.
    const second = lessonAt(`sicilian.${setup.id}`).moves[3], has = (id) => plan.some((x) => x.key === `sicilian.${id}`);
    assert.equal(has('moscow'), second === 'd6', setup.id); assert.equal(has('rossolimo'), second === 'Nc6', setup.id);
    assert.ok(lessonAt(`sicilian.${setup.id}`).steps[setup.look], setup.id);
  }
  // Every lesson is needed by some setup.
  const used = new Set(sicilian.setups.flatMap((x) => planOf(sicilian, x, db).map((y) => y.key)));
  assert.equal(used.size, sicilian.lessons.length);
});
test('how often White goes for a lesson, by master games, when you play its moves', () => {
  const pc = (id) => Math.round(100 * metIn(db, lessonAt(`sicilian.${id}`)));
  const share = (line, san) => mastersAt(db, after(line).fen()).moves.find((m) => m.san === san).share;
  assert.equal(pc('najdorf'), Math.round(100 * share('e4 c5', 'Nf3') * share('e4 c5 Nf3 d6', 'd4')));
  assert.equal(pc('najdorf'), pc('dragon')); // the same moves of White's
  assert.equal(pc('moscow'), Math.round(100 * share('e4 c5', 'Nf3') * share('e4 c5 Nf3 d6', 'Bb5+')));
  assert.equal(pc('alapin'), Math.round(100 * share('e4 c5', 'c3')));
  assert.ok(pc('rossolimo') > pc('sveshnikov'), 'against Nc6 masters choose Bb5 more often than d4');
});
test('the setup you pick is kept', () => {
  const s = mem();
  assert.equal(setupOf(sicilian, s).id, 'najdorf');
  pickSetup(sicilian, 'dragon', s);
  assert.equal(setupOf(sicilian, s).id, 'dragon');
  pickSetup(sicilian, 'nonsense', s);
  assert.equal(setupOf(sicilian, s).id, 'dragon');
  assert.equal(setupOf(sicilian, { getItem: () => 'broken' }).id, 'najdorf');
});
test('one lesson leads to the next one of your plan that you have not done', () => {
  const plan = planOf(sicilian, sicilian.setups[0], db);
  assert.equal(nextLesson('sicilian.basics', plan), 'sicilian.najdorf');
  assert.equal(nextLesson('sicilian.najdorf.bg5', plan), 'sicilian.moscow');
  assert.equal(nextLesson('sicilian.najdorf', plan, { 'sicilian.moscow': {} }), 'sicilian.closed');
  assert.equal(nextLesson('sicilian.smith-morra', plan), 'sicilian.basics', 'back to what you skipped');
  assert.equal(nextLesson('sicilian.basics', plan, Object.fromEntries(plan.map((x) => [x.key, {}]))), null);
  assert.equal(nextLesson('sicilian.dragon', plan), 'sicilian.basics', 'a lesson outside the plan leads into it');
});
test('your best try from memory is kept', () => {
  const s = mem();
  assert.equal(doneText(allDone(s).x), '');
  assert.equal(doneText(saveLesson('x', {}, s)), 'Done');
  assert.equal(doneText(saveLesson('x', { first: 3, asked: 8 }, s)), '3 of 8 from memory');
  saveLesson('x', { first: 8, asked: 8 }, s);
  saveLesson('x', { first: 2, asked: 8 }, s);
  saveLesson('x', {}, s);
  assert.equal(doneText(allDone(s).x), 'Known by heart');
  assert.deepEqual(allDone({ getItem: () => 'broken' }), {});
});
