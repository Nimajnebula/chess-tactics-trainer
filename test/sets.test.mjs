// Every Practice link on Strengths & weaknesses must open puzzles of the type it names:
// a tactic set holds only puzzles with that tactic on that side, a phase set only puzzles
// from that phase, and so on. Also: the motif cache, free pieces vs trades, and speed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/vendor/chess.js';
import { coreWeaknesses, puzzleMotifs, phaseOf, PATTERNS, RULES, savedMotifs, seedMotifCache } from '../js/weaknesses.js';
import { coreStrengths } from '../js/strengths.js';

// Deterministic made-up games: random legal play, then a puzzle with a random line.
function fixture(nGames, perGame = 4, seed0 = 11) {
  let seed = seed0;
  const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  const games = [], puzzles = [];
  for (let g = 0; g < nGames; g++) {
    games.push({ id: `g${g}`, userColor: g % 2 ? 'b' : 'w', result: ['win', 'loss', 'draw'][g % 3], timeClass: g % 4 ? 'blitz' : 'rapid', at15: 30 + (g % 5) * 10, curve: [[5, 50], [30, g % 3 ? 80 : 40]], found: [], chancesMissed: 0, how: g % 7 ? '' : 'timeout' });
    for (let k = 0; k < perGame; k++) {
      const c = new Chess();
      const plies = 6 + rnd(60);
      for (let i = 0; i < plies && !c.isGameOver(); i++) { const m = c.moves(); c.move(m[rnd(m.length)]); }
      if (c.isGameOver()) continue;
      const fen = c.fen();
      const d = new Chess(fen); const sol = [];
      for (let i = 0; i < 3 && !d.isGameOver(); i++) { const m = d.moves({ verbose: true }); const x = m[rnd(m.length)]; d.move(x); sol.push(x.lan); }
      const e = new Chess(fen); const ms = e.moves({ verbose: true });
      // Prefer captures for the reply so free pieces and trades both show up.
      const played = ms[rnd(ms.length)]; e.move(played.san);
      if (e.isGameOver()) continue;
      const rs = e.moves({ verbose: true }); const caps = rs.filter((m) => m.captured);
      const reply = (caps.length && rnd(3) ? caps : rs)[rnd((caps.length && rnd(3) ? caps : rs).length)] || rs[0];
      puzzles.push({ id: `g${g}#${k}`, gameId: `g${g}`, category: ['missed_win', 'blunder', 'positional'][rnd(3)], moveNo: Math.floor(plies / 2) + 1, fen,
        solution: sol, playedSan: played.san, refutationSan: reply.san, bestWin: 80, playedWin: rnd(2) ? 20 : 50, userColor: fen.split(' ')[1] });
    }
  }
  return { games, puzzles };
}

const { games, puzzles } = fixture(80);
const byId = new Map(puzzles.map((p) => [p.id, p]));
const rules = { ...RULES, minCount: 1, minRate: 0 }; // show every finding the data has

test('the fixture has free pieces on both sides', () => {
  assert.ok(puzzles.some((p) => puzzleMotifs(p).allowed.includes('hanging piece')));
  assert.ok(puzzles.some((p) => puzzleMotifs(p).missed.includes('hanging piece')));
});

for (const pat of PATTERNS) {
  for (const side of ['missed', 'allowed']) {
    test(`"${side}" ${pat.name}: every puzzle it opens has that tactic on that side`, () => {
      const r = coreWeaknesses(games, puzzles, {}, rules);
      const row = r.patterns.find((p) => p.key === pat.key);
      const ids = row[`${side}Ids`];
      for (const id of ids) {
        const m = puzzleMotifs(byId.get(id))[side];
        assert.ok(m.some((x) => pat.motifs.includes(x)), `${id} ${side}: ${m.join(', ')}`);
      }
      // ...and no puzzle with it is left out.
      const want = puzzles.filter((p) => puzzleMotifs(p)[side].some((x) => pat.motifs.includes(x))).map((p) => p.id);
      assert.deepEqual([...ids].sort(), want.sort());
    });
  }
}

test('every finding opens puzzles of its own kind', () => {
  const r = coreWeaknesses(games, puzzles, {}, rules);
  const all = [...r.core, ...r.more];
  assert.ok(all.length >= 5, all.map((f) => f.key).join(' '));
  for (const f of all) {
    for (const id of f.puzzles) {
      const p = byId.get(id);
      assert.ok(p, `${f.key}: ${id} exists`);
      const [side, key] = f.key.split(':');
      if (key) {
        const pat = PATTERNS.find((x) => x.key === key);
        assert.ok(puzzleMotifs(p)[side].some((x) => pat.motifs.includes(x)), `${f.key}: ${id}`);
      } else if (f.key === 'opening') assert.equal(phaseOf(p), 'opening', id);
      else if (f.key === 'endgame') assert.equal(phaseOf(p), 'endgame', id);
      else if (f.key === 'positional') assert.equal(p.category, 'positional', id);
      else if (f.key === 'convert') assert.ok(['missed_win', 'blunder'].includes(p.category), id);
    }
  }
});

test('a recapture on the square you just took on is a trade, not a free piece', () => {
  // White's knight takes on d5 and the e6 pawn takes back.
  const p = { id: 'trade', category: 'blunder', fen: '4k3/8/4p3/3p4/8/4N3/8/4K3 w - - 0 1', solution: ['e1d2'], playedSan: 'Nxd5', refutationSan: 'exd5', bestWin: 50, playedWin: 20, userColor: 'w' };
  assert.ok(!puzzleMotifs(p).allowed.includes('hanging piece'));
});

test('leaving a piece where it can be taken for free counts as allowed', () => {
  // White moves the knight to d5, where the black rook takes it and nothing takes back.
  const p = { id: 'loose', category: 'blunder', fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', solution: ['e1e2'], playedSan: 'Nd5', refutationSan: 'Rxd5', bestWin: 50, playedWin: 10, userColor: 'w' };
  assert.deepEqual(puzzleMotifs(p).allowed, ['hanging piece']);
});

test('the motif cache notices a changed puzzle with the same id', () => {
  const a = { id: 'same', category: 'blunder', fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', solution: ['e1e2'], playedSan: 'Nd5', refutationSan: 'Rxd5', bestWin: 50, playedWin: 10, userColor: 'w' };
  assert.deepEqual(puzzleMotifs(a).allowed, ['hanging piece']);
  assert.deepEqual(puzzleMotifs({ ...a, playedSan: 'Kd2', refutationSan: 'Rd5' }).allowed, []);
});

test('saved motifs come back and are only saved when something changed', () => {
  puzzleMotifs(puzzles[0]);
  savedMotifs(); // clear the "changed" flag
  assert.equal(savedMotifs(), null);
  const odd = { id: 'brand-new', category: 'blunder', fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', solution: ['e1e2'], playedSan: 'Nd5', refutationSan: 'Rxd5', bestWin: 50, playedWin: 10, userColor: 'w' };
  puzzleMotifs(odd);
  const out = savedMotifs(new Set(['brand-new']));
  assert.deepEqual(Object.keys(out), ['brand-new']);
  assert.deepEqual(out['brand-new'][2], ['hanging piece']);
  seedMotifCache({ junk: 'not an entry', 'brand-new': ['x', [], []] }); // known ids and junk are ignored
  assert.deepEqual(puzzleMotifs(odd).allowed, ['hanging piece']);
});

test('a saved answer is used without working it out again', () => {
  const p = { id: 'seeded', category: 'blunder', fen: '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 1', solution: ['e1e2'], playedSan: 'Nd5', refutationSan: 'Rxd5', bestWin: 50, playedWin: 10, userColor: 'w' };
  puzzleMotifs(p);
  const key = savedMotifs(new Set(['seeded'])).seeded[0];
  // A fresh copy of the module would start empty; the same id with a stale key is redone instead.
  seedMotifCache({ other: [key, ['pin'], []] });
  assert.deepEqual(puzzleMotifs({ ...p, id: 'other' }).missed, ['pin']);
});

test('strengths reuse the weaknesses report and give the same answer', () => {
  const w = coreWeaknesses(games, puzzles, {});
  assert.deepEqual(coreStrengths(games, puzzles, {}, undefined, w), coreStrengths(games, puzzles, {}));
});

test('the page works out each puzzle once: a second report is fast', () => {
  const big = fixture(150, 4, 99);
  coreWeaknesses(big.games, big.puzzles, {});
  const t = performance.now();
  const w = coreWeaknesses(big.games, big.puzzles, {});
  coreStrengths(big.games, big.puzzles, {}, undefined, w);
  coreWeaknesses(big.games, big.puzzles, { color: 'w' });
  const ms = performance.now() - t;
  assert.ok(ms < 300, `${Math.round(ms)} ms for ${big.puzzles.length} puzzles`);
});
