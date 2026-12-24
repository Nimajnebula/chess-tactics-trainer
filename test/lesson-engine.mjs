// What Stockfish says about the opening lessons. test/lessons-engine-*.test.mjs run it, a few openings each, so
// that they run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/vendor/chess.js';
import { openingAt, lessonAt, lessonsOf, loadLessons, yourMoves } from '../js/opening-lessons.js';
import { nodeEngine } from './node-engine.mjs';

const win = (l) => (l.mate != null ? (l.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * l.cp)));
export async function checkLessons(...ids) {
  await loadLessons();
  const engine = await nodeEngine();
  for (const id of ids) test(`${openingAt(id).name}: Stockfish agrees with every move of yours, and with where each lesson ends`, async () => {
    const look = async (fen, depth) => win((await engine.analyse(fen, { depth, multipv: 1 })).lines[0]);
    const both = async (a, b, depth) => [await look(a, depth), 100 - await look(b, depth)];
    const seen = new Set();
    for (const it of lessonsOf(openingAt(id), { withSides: true }).map(lessonAt)) {
      let after = null;
      for (const m of yourMoves(it)) {
        const c = new Chess(m.fen); c.move(m.san);
        if (seen.has(c.fen())) continue;
        seen.add(c.fen());
        let best;
        [best, after] = await both(m.fen, c.fen(), 13);
        // A quick look is off by a few points now and then, so what it doesn't like gets a long one.
        if (best - after > 6 || after < 40) [best, after] = await both(m.fen, c.fen(), 18);
        assert.ok(best - after <= 6, `${it.key} ${m.san}: ${best.toFixed(0)} to ${after.toFixed(0)}`);
      }
      if (after != null) assert.ok(after >= 40, `${it.key} ends at ${after.toFixed(0)}`);
    }
  });
}
