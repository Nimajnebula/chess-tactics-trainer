// Plans and well-known mistakes in the openings: every name, move, study and claim is checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { STUDIES, planKeys, openingPlan, planFor, allSlips, slipAt, slipText, slipsIn, slipsFor, studyCredit } from '../js/opening-theory.js';
import { openingIdea } from '../js/opening-ideas.js';
import { readBook, bookAt } from '../js/opening-book.js';
import { nodeEngine } from './node-engine.mjs';

const raw = JSON.parse(fs.readFileSync(new URL('../data/openings/book.json', import.meta.url), 'utf8'));
const book = readBook(raw);
const words = [...planKeys.flatMap((k) => { const p = openingPlan(k); return [p.w, p.b]; }), ...allSlips().map((s) => s.why), ...Object.values(STUDIES).map((s) => s[2])].filter(Boolean);

test('every opening with a plan is in the book, and every plan names real studies', () => {
  assert.ok(planKeys.length >= 40);
  for (const k of planKeys) {
    assert.ok(raw.names.some((n) => n === k || n.startsWith(k)), k);
    const p = openingPlan(k);
    assert.equal(p.key, k);
    assert.ok(p.w || p.b, k);
    for (const id of p.studies) assert.ok(STUDIES[id], `${k}: ${id}`);
  }
});
test('studies are by titled players, and every one is used', () => {
  const used = new Set([...planKeys.flatMap((k) => openingPlan(k).studies), ...allSlips().map((s) => s.study)]);
  for (const [id, [title, by, about]] of Object.entries(STUDIES)) {
    assert.match(id, /^\w{8}$/); assert.match(title, /^(GM|IM|FM|CM|WGM|WIM|WFM|WCM|NM)$/);
    assert.ok(by && about); assert.ok(used.has(id), `${id} is listed but not used`);
  }
  assert.deepEqual(studyCredit('IHQetmyD'), { title: 'IM', by: 'Banzeus', about: 'the Scotch Gambit', url: 'https://lichess.org/study/IHQetmyD' });
});
test('American English, full sentences, no dashes', () => {
  for (const w of words) {
    assert.doesNotMatch(w, /\b(centre|colour|defence|favour|practise|neighbour|grey|analyse|maneuvre|manoeuvre)/i, w);
    assert.doesNotMatch(w, /—/, w);
  }
  for (const k of planKeys) for (const c of 'wb') if (openingPlan(k)[c]) assert.match(openingPlan(k)[c], /^[A-Za-z].*\.$/, k);
  for (const s of allSlips()) assert.match(s.why, /^[A-Za-z].*\.$/);
});
test('every known mistake is legal, has a legal better move, and is filed under its opening', () => {
  assert.ok(allSlips().length >= 30);
  for (const s of allSlips()) {
    assert.ok(STUDIES[s.study], s.study);
    const better = new Chess(s.fen).move(s.better);
    assert.ok(better && better.lan !== s.uci, s.moves.join(' '));
    const c = new Chess(); let name = '';
    for (const m of s.moves.slice(0, -1)) { c.move(m); name = bookAt(book, c.fen())?.name || name; }
    assert.equal(s.opening, name, s.moves.join(' '));
  }
});
test('Stockfish agrees: each one costs at least 10 points of winning chances, and the better move holds up', async () => {
  const engine = await nodeEngine();
  const win = (l) => (l.mate != null ? (l.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * l.cp)));
  const after = async (fen, san) => { const c = new Chess(fen); c.move(san); return c.isCheckmate() ? 100 : 100 - win((await engine.analyse(c.fen(), { depth: 14, multipv: 1 })).lines[0]); };
  for (const s of allSlips()) {
    const best = win((await engine.analyse(s.fen, { depth: 14, multipv: 1 })).lines[0]);
    const bad = await after(s.fen, s.san), good = await after(s.fen, s.better);
    assert.ok(best - bad >= 10, `${s.moves.join(' ')}: ${best.toFixed(0)} to ${bad.toFixed(0)}`);
    assert.ok(best - good <= 8, `${s.moves.join(' ')}: ${s.better} ${good.toFixed(0)}, best ${best.toFixed(0)}`);
  }
});
test('a mistake is found by position, whatever the move order', () => {
  const c = new Chess();
  for (const m of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5']) c.move(m); // listed with Qh5 before Bc4
  const s = slipAt(c.fen(), 'g8f6');
  assert.equal(slipText(s), 'This is a well-known mistake. It attacks the queen but leaves f7 alone, and Qxf7 is checkmate. g6 is better.');
  assert.equal(slipAt(c.fen(), 'g7g6'), null);
  assert.equal(slipAt(new Chess().fen(), 'e2e4'), null);
});
test('plans by name: the closest variation, Chess.com names, and nothing for an unknown one', () => {
  assert.equal(openingPlan('Sicilian Defense: Najdorf Variation, English Attack').key, 'Sicilian Defense: Najdorf Variation');
  assert.equal(openingPlan('Sicilian Defense: Four Knights Variation').key, 'Sicilian Defense');
  assert.equal(openingPlan("Queen's Pawn Opening: Accelerated London System").key, 'London System');
  assert.equal(openingPlan('Grunfeld Defense: Exchange Variation').key, 'Grünfeld Defense');
  assert.equal(openingPlan("Alekhine's Defense").key, 'Alekhine Defense');
  assert.equal(openingPlan('Grob Opening'), null);
  assert.equal(openingPlan(''), null); assert.equal(openingPlan(undefined), null);
  assert.ok(openingIdea("Queen's Pawn Game: London System"));
});
test('a group of games gets the plan of the variation most of them were', () => {
  const naj = 'Sicilian Defense: Najdorf Variation', dra = 'Sicilian Defense: Alapin Variation';
  assert.equal(planFor('Sicilian Defense', [naj, naj, dra]).key, naj);
  assert.equal(planFor('Sicilian Defense', [naj, dra]).key, 'Sicilian Defense');
  assert.equal(planFor("Queen's Pawn Opening", ["Queen's Pawn Opening: Accelerated London System"]).key, 'London System');
  assert.equal(planFor('Sicilian Defense').key, 'Sicilian Defense');
  assert.equal(planFor('', [undefined]), null);
});
test('mistakes by opening: the whole family, one variation, never a neighbor', () => {
  assert.ok(slipsIn('Sicilian Defense').length > slipsIn('Sicilian Defense: Alapin Variation').length);
  assert.ok(slipsIn('Sicilian Defense').every((s) => s.opening.startsWith('Sicilian')));
  assert.ok(slipsIn('London System').length >= 1);
  assert.deepEqual(slipsIn('Grob Opening'), []); assert.deepEqual(slipsIn(''), []);
});
test('the mistakes shown first are the ones nearest to your moves', () => {
  const line = 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4'.split(' ');
  const list = slipsFor('Sicilian Defense', 'b', line);
  assert.equal(list.length, 4);
  assert.equal(list[0].opening, 'Sicilian Defense: Alapin Variation, Smith-Morra Declined');
  assert.equal(slipsFor('Scotch Game', 'w', [], { max: 2 }).length, 2);
  const [first] = list;
  for (const fen of [first.fen, first.after]) assert.ok(!slipsFor('Sicilian Defense', 'b', line, { asked: [fen] }).includes(first), 'an open puzzle is not answered');
});
