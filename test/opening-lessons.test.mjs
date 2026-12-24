// Opening lessons: every line is replayed and checked against master games and the board.
// test/lessons-engine-*.test.mjs check them with Stockfish.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { openings, openingAt, openingOf, leadOf, foeOf, loadLessons, lessonAt, lessonsOf, nextLesson, setupOf, pickSetup, planOf, metIn, learnHref, readLearn, yourMoves, allDone, saveLesson, doneText, LESSON_STUDIES } from '../js/opening-lessons.js';
import { STUDIES, slipAt } from '../js/opening-theory.js';
import { readMasters, mastersAt, RULES } from '../js/master-moves.js';

const db = readMasters(JSON.parse(fs.readFileSync(new URL('../data/openings/masters.json', import.meta.url), 'utf8')));
await loadLessons();
const sicilian = openingAt('sicilian');
const keys = openings.flatMap((o) => lessonsOf(o, { withSides: true }));
const all = keys.map(lessonAt);
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const PIECE = { knight: 'n', bishop: 'b', queen: 'q', rook: 'r', king: 'k', pawn: 'p' };

test('ten openings, each with its lessons and sidelines', () => {
  assert.deepEqual(Object.fromEntries(openings.map((o) => [o.id, [o.color, o.setups.length, lessonsOf(o).length, lessonsOf(o, { withSides: true }).length]])), {
    sicilian: ['b', 7, 14, 29],
    italian: ['w', 3, 7, 15],
    'ruy-lopez': ['w', 3, 9, 15],
    'queens-gambit': ['w', 3, 8, 14],
    london: ['w', 2, 6, 11],
    english: ['w', 3, 8, 11],
    french: ['b', 3, 8, 15],
    'caro-kann': ['b', 3, 8, 12],
    'kings-indian': ['b', 4, 11, 14],
    'queens-gambit-declined': ['b', 4, 9, 13],
  });
  assert.equal(new Set(keys).size, keys.length);
});
for (const it of all) {
  test(`${it.opening.name}, ${it.name}: you move last, and the arrows start from a piece`, () => {
    assert.equal(new Chess(it.steps.at(-1).fen).turn(), it.color === 'w' || it.key === 'sicilian.basics' ? 'b' : 'w'); // the Sicilian's first moves end with White's third
    assert.ok(yourMoves(it).length >= 2);
    for (const st of it.steps) for (const [fen, arrows] of [[st.fen, st.arrows], [st.ask?.fen, st.ask?.arrows || []]]) for (const [a, b] of arrows) { assert.ok(new Chess(fen).get(a), `${st.sans}: ${a}`); assert.notEqual(a, b); }
  });
  test(`${it.opening.name}, ${it.name}: masters have played every position`, () => {
    const c = new Chess();
    it.moves.forEach((san, i) => {
      c.move(san);
      if (i + 1 < it.rare) assert.ok(mastersAt(db, c.fen())?.games >= RULES.minGames, `after ${i + 1}: ${san}`);
    });
  });
  test(`${it.opening.name}, ${it.name}: a piece the words put on a square is there`, () => {
    for (const st of it.steps) {
      for (const [fen, words] of [[st.fen, st.text], [st.ask?.fen, `${st.ask?.theirs} ${st.ask?.task}`]]) {
        if (!fen) continue;
        const board = new Chess(fen);
        for (const [, piece, sq] of words.matchAll(/(knight|bishop|queen|rook|king|pawn) on ([a-h][1-8])/gi)) assert.equal(board.get(sq)?.type, PIECE[piece.toLowerCase()], `${st.sans.join(' ')}: ${piece} on ${sq}`);
      }
    }
  });
  test(`${it.opening.name}, ${it.name}: every move of yours has an idea to go by, and it does not name the move`, () => {
    const asked = it.steps.map((st) => st.ask).filter(Boolean);
    assert.deepEqual(asked.map((a) => a.uci), yourMoves(it).map((m) => m.uci));
    for (const a of asked) {
      assert.ok(a.task.length > 4 && a.task.length <= 130, `${a.san}: ${a.task}`);
      const words = `${a.theirs} ${a.task}`.split(/[^A-Za-z0-9+-]+/), to = a.uci.slice(2, 4);
      assert.ok(!words.includes(a.san), `${a.san}: ${a.task}`);
      if (!a.san.includes('x')) assert.ok(!a.task.split(/\W+/).includes(to), `${a.san}: ${a.task}`);
    }
    for (const st of it.steps.slice(1)) assert.ok(st.sans.length === (st.ask && st.ask.ply > it.steps[0].ply ? 2 : st.sans.length) && st.sans.length <= 2, st.sans.join(' '));
  });
  test(`${it.opening.name}, ${it.name}: none of its moves is a known mistake`, () => { for (const m of yourMoves(it)) assert.equal(slipAt(m.fen, m.uci), null, m.san); });
}
test('few lessons go further than masters do, and only at their end', () => {
  const rare = all.filter((x) => x.rare < Infinity);
  assert.ok(rare.length <= 23, rare.map((x) => x.key).join());
  for (const x of rare) assert.ok(x.moves.length - x.rare <= 8, `${x.key}: ${x.moves.length - x.rare}`);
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
test('claims in the other openings', () => {
  // Ruy Lopez: taking on c6 and e5 too early, and Black's queen hits the knight and the pawn.
  const ruy = after('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4');
  assert.ok(ruy.isAttacked('e5', 'b') && ruy.isAttacked('e4', 'b'));
  // Italian: the knight on f7 attacks queen and rook, and the check on f3 hits the knight on d5.
  const liver = after('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7');
  assert.deepEqual(['d8', 'h8'].map((sq) => liver.attackers(sq, 'w')[0]), ['f7', 'f7']);
  liver.move('Kxf7'); liver.move('Qf3+');
  assert.deepEqual(liver.attackers('d5', 'w').sort(), ['c4', 'f3']);
  // Albin: e3 falls for the trap where a pawn becomes a knight.
  assert.ok(after('d4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2').moves().includes('fxg1=N+'));
  // London: e5 is a fork.
  const london = all.find((x) => x.key.startsWith('london') && x.steps.at(-1).sans.join() === 'b6,e4'), fork = after(`${london.moves.join(' ')} Bb7 e5`);
  assert.ok(fork.isAttacked('d6', 'w') && fork.isAttacked('f6', 'w'));
  // King's Indian: taking twice on e5 gives the pawn back.
  assert.ok(after('d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8 Nxe5').moves().includes('Nxe4'));
  // French: the pawn on d4 costs the queen while the diagonal to e8 is open.
  assert.ok(after('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4').moves().includes('Bb5+'));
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
test('a sideline leaves the lesson at the other side\'s move and never repeats it', () => {
  for (const it of all.filter((x) => x.side)) {
    const main = lessonAt(it.key.split('.').slice(0, 2).join('.')), fork = main.forks.find((f) => f.key === it.key);
    assert.ok(fork.step >= 0, it.key);
    assert.equal(it.steps[0].fen, main.steps[fork.step].fen);
    assert.equal(new Chess(it.steps[0].fen).turn(), it.color === 'w' ? 'b' : 'w');
    assert.notEqual(it.steps[1].sans[0], main.steps[fork.step + 1].sans[0]);
    assert.ok(it.side.name.endsWith(it.steps[1].sans[0]), `${it.side.name} starts with that move`);
    assert.ok(it.side.name.startsWith(`${Math.floor(it.steps[0].ply / 2) + 1}${it.color === 'w' ? '...' : '.'} `), `${it.side.name} has the right number`);
  }
});
test('American English, full sentences, no dashes, short steps', () => {
  for (const it of all) for (const w of [...it.steps.flatMap((s) => [s.text, s.ask?.theirs, s.ask?.task]), it.end].filter(Boolean)) {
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
  assert.equal(setupOf(sicilian, s).id, 'four-knights', 'until then, the one to start with');
  pickSetup(sicilian, 'dragon', s);
  assert.equal(setupOf(sicilian, s).id, 'dragon');
  pickSetup(sicilian, 'nonsense', s);
  assert.equal(setupOf(sicilian, s).id, 'dragon');
  assert.equal(setupOf(sicilian, { getItem: () => 'broken' }).id, 'four-knights');
});
test('one lesson leads to the next one of your plan that you have not done', () => {
  const plan = planOf(sicilian, sicilian.setups.find((x) => x.id === 'najdorf'), db);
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
test('every opening: a setup to start with, and a plan that needs every lesson', () => {
  for (const o of openings) {
    assert.deepEqual(o.setups.map((x) => x.id).sort(), o.lessons.filter((l) => l.group === 'main').map((l) => l.id).sort(), o.id);
    const used = new Set();
    for (const setup of o.setups) {
      const plan = planOf(o, setup, db), main = lessonAt(`${o.id}.${setup.id}`);
      assert.deepEqual(plan.slice(0, 2).map((x) => x.key), [`${o.id}.basics`, main.key]);
      for (const x of plan) { used.add(x.key); assert.ok(x.share > 0 && x.share <= 1, `${setup.id} ${x.key}: ${x.share}`); }
      assert.ok(main.steps[setup.look], `${main.key}: a picture`);
      assert.deepEqual(main.moves.slice(0, o.line.length), o.line, main.key);
    }
    assert.equal(used.size, o.lessons.length, `${o.id}: ${lessonsOf(o).filter((k) => !used.has(k))}`);
  }
});
test('your openings find their lessons, and only their own', () => {
  const id = (color, name, line) => openingOf({ color, name, line: line.split(' ') })?.id;
  assert.equal(id('w', "Queen's Gambit Accepted", 'd4 d5 c4 dxc4'), 'queens-gambit');
  assert.equal(id('w', 'Slav Defense', 'd4 d5 c4 c6'), 'queens-gambit', 'whatever Black answers');
  assert.equal(id('w', 'London System', 'd4 Nf6 Bf4'), 'london', 'in another move order');
  assert.equal(id('b', 'Sicilian Defense: Najdorf Variation', 'e4 c5 Nf3 d6'), 'sicilian');
  assert.equal(id('b', 'Grünfeld Defense', 'd4 Nf6 c4 g6 Nc3 d5'), undefined, 'not a King\'s Indian');
  assert.equal(id('w', 'Sicilian Defense', 'e4 c5'), undefined, 'the lessons are for Black');
  assert.equal(id('b', 'Italian Game', 'e4 e5 Nf3 Nc6 Bc4'), undefined);
  for (const o of openings) assert.equal(openingOf(o), o);
});
test('the opening on top is the one you have begun, else the one you play most', () => {
  const mine = [{ color: 'b', name: 'Philidor Defense', line: ['e4', 'e5', 'Nf3', 'd6'] }, { color: 'b', name: 'French Defense', line: ['e4', 'e6'] }];
  assert.equal(leadOf().id, 'sicilian');
  assert.equal(leadOf(mine).id, 'french');
  assert.equal(leadOf(mine, { 'london.basics': {} }).id, 'london');
  const plan = planOf(openingAt('london'), openingAt('london').setups[0]);
  assert.equal(leadOf(mine, Object.fromEntries(plan.map((x) => [x.key, {}]))).id, 'french', 'and once you are done, the next');
});
test('the other side has its right name', () => { for (const o of openings) assert.equal(foeOf(o), o.color === 'w' ? 'Black' : 'White'); });
