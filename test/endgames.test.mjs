// The Endgames page: set positions played out against Stockfish, what counts as done, and stars.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const E = await import('../js/endgames.js');
const { Chess } = await import('../js/vendor/chess.js');
const { nodeEngine } = await import('./node-engine.mjs');
test.beforeEach(() => E._reset());

const eg = (id) => E.endgameById(id);

/* ---------- The positions ---------- */
test('there are at least a dozen endgames in four groups', () => {
  assert.ok(E.ENDGAMES.length >= 12);
  for (const g of E.GROUPS) assert.ok(E.ENDGAMES.some((e) => e.group === g.id), g.id);
});
test('endgame ids are unique and safe in a URL', () => {
  const ids = E.ENDGAMES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
});
for (const e of E.ENDGAMES) {
  test(`${e.id}: a legal position that is not over, with a goal, group and level`, () => {
    assert.ok(E.validate(e));
    assert.ok(e.title && e.intro && e.hint);
  });
}
test('every kind of goal is used', () => {
  for (const g of Object.keys(E.GOALS)) assert.ok(E.ENDGAMES.some((e) => e.goal === g), g);
});
test('some endgames are played as Black', () => {
  assert.ok(E.ENDGAMES.some((e) => E.sideToPlay(e) === 'b'));
  assert.equal(E.sideToPlay(eg('philidor')), 'b');
});
test('endgameById finds a position and returns null for an unknown id', () => {
  assert.equal(eg('lucena').goal, 'promote');
  assert.equal(E.endgameById('nope'), null);
});
test('text uses American spelling', () => {
  const text = JSON.stringify([E.ENDGAMES, E.GROUPS, E.GOALS, E.REASONS]);
  assert.doesNotMatch(text, /practis|colour|manoeuv|favour|defence|analys/i);
});

/* ---------- Outcomes ---------- */
test('checkmating the computer wins a mate goal', () => {
  const c = new Chess('7k/8/6K1/8/8/8/8/Q7 w - - 0 1');
  c.move('Qa8#');
  assert.deepEqual(E.outcome(eg('queen-mate'), c, 'w', 5), { state: 'won', reason: 'checkmate' });
});
test('being checkmated loses', () => {
  const c = new Chess('7K/8/6k1/8/8/8/8/q7 b - - 0 1');
  c.move('Qa8#');
  assert.equal(E.outcome(eg('queen-mate'), c, 'w', 5).state, 'lost');
  assert.equal(E.outcome(eg('queen-mate'), c, 'w', 5).reason, 'checkmated');
});
test('stalemate loses a winning goal', () => {
  const c = new Chess('7k/8/6K1/8/8/8/8/6Q1 w - - 0 1');
  c.move('Qg5'); // no, not yet stalemate
  assert.equal(E.outcome(eg('queen-mate'), c, 'w', 1).state, 'playing');
  const st = new Chess('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1');
  st.move('Qf7');
  assert.ok(st.isStalemate());
  assert.deepEqual(E.outcome(eg('queen-mate'), st, 'w', 1), { state: 'lost', reason: 'stalemate' });
});
test('stalemate wins a draw goal', () => {
  const c = new Chess('7k/8/6K1/7P/8/3B4/8/8 b - - 0 1');
  c.move('Kg8'); c.move('h6'); c.move('Kh8'); c.move('h7');
  assert.ok(c.isStalemate());
  assert.deepEqual(E.outcome(eg('wrong-bishop'), c, 'b', 2), { state: 'won', reason: 'stalemate' });
});
test('taking the last pawn is a draw by material', () => {
  const c = new Chess('8/8/8/8/8/3k4/3P4/7K b - - 0 1');
  c.move('Kxd2');
  assert.equal(E.outcome(eg('hold-pawn'), c, 'b', 3).reason, 'insufficient');
  assert.equal(E.outcome(eg('hold-pawn'), c, 'b', 3).state, 'won');
  assert.equal(E.outcome(eg('opposition'), c, 'w', 3).state, 'lost');
});
test('a threefold repetition is a draw', () => {
  const c = new Chess('7k/8/6K1/7P/8/3B4/8/8 b - - 0 1');
  for (let i = 0; i < 2; i++) { c.move('Kg8'); c.move('Bc4+'); c.move('Kh8'); c.move('Bd3'); }
  assert.ok(c.isThreefoldRepetition());
  assert.equal(E.outcome(eg('wrong-bishop'), c, 'b', 4).reason, 'repetition');
});
test('a safe new queen wins a promote goal once the computer has replied', () => {
  const c = new Chess('1K1k4/1P6/8/8/8/8/8/2R4r w - - 0 1');
  c.move('Rd1+'); // not a queen yet
  assert.equal(E.outcome(eg('lucena'), c, 'w', 1).state, 'playing');
  const q = new Chess('k7/2P5/8/8/8/8/8/K7 w - - 0 1');
  q.move('c8=Q+');
  assert.equal(E.outcome(eg('lucena'), q, 'w', 1).state, 'playing', 'waits for the reply');
  q.move('Ka7');
  assert.deepEqual(E.outcome(eg('lucena'), q, 'w', 1), { state: 'won', reason: 'promoted' });
});
test('a queen the computer takes back is not a win', () => {
  const c = new Chess('k7/2P5/1r6/8/8/8/8/K7 w - - 0 1');
  c.move('c8=Q+'); c.move('Rb8');
  assert.equal(E.outcome(eg('lucena'), c, 'w', 1).state, 'won', 'still a queen after a block');
  const d = new Chess('k7/2P5/8/8/8/8/2r5/K7 w - - 0 1');
  d.move('c8=Q+'); d.move('Rxc8');
  assert.equal(E.outcome(eg('lucena'), d, 'w', 1).state, 'playing');
});
test('queens on both sides is not yet a promote win', () => {
  const c = new Chess('8/2P4k/8/8/8/8/5p2/K7 w - - 0 1');
  c.move('c8=Q'); c.move('f1=Q+');
  assert.equal(E.outcome(eg('breakthrough'), c, 'w', 1).state, 'playing');
});
test('holding for long enough wins a draw goal', () => {
  const c = new Chess(eg('philidor').fen);
  c.move('Ra6'); c.move('Kd4');
  assert.equal(E.outcome(eg('philidor'), c, 'b', E.HOLD_MOVES - 1, { cp: 20 }).state, 'playing');
  assert.deepEqual(E.outcome(eg('philidor'), c, 'b', E.HOLD_MOVES, { cp: 20 }), { state: 'won', reason: 'held' });
});
test('a draw is not held while the computer is winning', () => {
  const c = new Chess(eg('philidor').fen);
  c.move('Ra6'); c.move('Kd4');
  assert.equal(E.outcome(eg('philidor'), c, 'b', E.HOLD_MOVES, { cp: 600 }).state, 'playing');
  assert.equal(E.outcome(eg('philidor'), c, 'b', E.HOLD_MOVES, { mate: 9 }).state, 'playing');
});
test('the hold count only matters for draw goals', () => {
  const c = new Chess(eg('queen-mate').fen);
  assert.equal(E.outcome(eg('queen-mate'), c, 'w', 40, { cp: -900 }).state, 'playing');
});
test('lostEval: the computer thinks it is winning', () => {
  assert.equal(E.lostEval(null), false);
  assert.equal(E.lostEval({ cp: 100 }), false);
  assert.equal(E.lostEval({ cp: 300 }), true);
  assert.equal(E.lostEval({ mate: 4 }), true);
  assert.equal(E.lostEval({ mate: -4 }), false);
});
test('winGone: the computer no longer sees itself losing', () => {
  assert.equal(E.winGone(null), false);
  assert.equal(E.winGone({ cp: -900 }), false);
  assert.equal(E.winGone({ mate: -6 }), false);
  assert.equal(E.winGone({ cp: -20 }), true);
  assert.equal(E.winGone({ mate: 3 }), true);
});
test('every way a game can end has a message', () => {
  for (const r of ['checkmate', 'checkmated', 'stalemate', 'insufficient', 'repetition', 'fifty', 'promoted', 'held', 'slow']) assert.ok(E.REASONS[r], r);
});

/* ---------- Warnings and hints ---------- */
test('warnText names the move that let a draw slip, and is quiet while it holds', () => {
  assert.match(E.warnText(eg('philidor'), { cp: 600 }, 'Rh1'), /your last move, Rh1, lets the computer win.*take it back/);
  assert.equal(E.warnText(eg('philidor'), { cp: 40 }, 'Ra6'), '');
  assert.match(E.warnText(eg('hold-pawn'), { mate: 7 }, 'Kf8'), /Kf8/);
});
test('warnText names the move that let a win slip', () => {
  assert.match(E.warnText(eg('queen-mate'), { cp: 0 }, 'Qf7'), /no longer sees a win.*Qf7/);
  assert.equal(E.warnText(eg('queen-mate'), { mate: -5 }, 'Qf3'), '');
});
test('hintFor shows the whole move: the piece, from and to', () => {
  const c = new Chess(eg('philidor').fen);
  assert.deepEqual(E.hintFor(eg('philidor'), c, { cp: 0, pv: ['a1a6'] }), { msg: 'Hint: Rook from a1 to a6.', from: 'a1', to: 'a6' });
  const k = new Chess(eg('hold-pawn').fen);
  assert.equal(E.hintFor(eg('hold-pawn'), k, { cp: 0, pv: ['e6e7'] }).msg, 'Hint: King from e6 to e7.');
});
test('hintFor names a promotion', () => {
  const c = new Chess('8/1P6/8/8/8/8/k7/K7 w - - 0 1');
  assert.match(E.hintFor(eg('lucena'), c, { mate: 5, pv: ['b7b8q'] }).msg, /Pawn from b7 to b8 and make a queen/);
});
test('hintFor says when no move holds, and points to take back', () => {
  const c = new Chess('4k3/8/3K4/8/4P3/8/8/8 w - - 0 1');
  c.move('Ke6');
  const h = E.hintFor(eg('hold-pawn'), c, { cp: -650, pv: ['e8d8'] });
  assert.match(h.msg, /No move holds the draw.*take it back/);
  assert.equal(h.from, null);
  const w = new Chess(eg('queen-mate').fen); w.move('Kd2'); w.move('Kd4');
  assert.match(E.hintFor(eg('queen-mate'), w, { cp: 0, pv: ['d1d3'] }).msg, /No move wins/);
});
test('hintFor still gives a move at the start, whatever the score', () => {
  const c = new Chess(eg('philidor').fen);
  assert.equal(E.hintFor(eg('philidor'), c, { cp: -400, pv: ['a1a6'] }).from, 'a1');
  assert.equal(E.hintFor(eg('philidor'), c, null).from, null);
});
test('positions are judged at full strength whatever the computer plays at', () => {
  assert.deepEqual(E.JUDGE, E.searchFor('strong'));
  assert.ok(E.JUDGE.depth > E.searchFor('relaxed').depth);
});

/* ---------- Famous checkmate patterns ---------- */
const PATTERNS = E.ENDGAMES.filter((e) => e.group === 'patterns');
test('there are at least eight famous checkmate patterns', () => {
  assert.ok(PATTERNS.length >= 8, PATTERNS.length);
  assert.ok(E.GROUPS.some((g) => g.id === 'patterns' && /checkmate patterns/i.test(g.name)));
});
test('the classic named mates are all there', () => {
  const titles = PATTERNS.map((e) => e.title).join(' | ');
  for (const n of ['Back-rank', 'Smothered', 'Anastasia', 'Arabian', 'Boden', 'L\u00e9gal', 'Epaulette', 'Damiano', 'Opera']) assert.match(titles, new RegExp(n), n);
});
for (const e of PATTERNS) {
  test(`${e.id}: a checkmate goal with a move limit`, () => {
    assert.equal(e.goal, 'mate');
    assert.ok(Number.isInteger(e.mateIn) && e.mateIn >= 1 && e.mateIn <= 5, e.mateIn);
  });
}
test('only the patterns have a move limit', () => {
  for (const e of E.ENDGAMES.filter((x) => x.group !== 'patterns')) assert.equal(e.mateIn, undefined, e.id);
});
test('a pattern is played as Black too', () => {
  assert.ok(PATTERNS.some((e) => E.sideToPlay(e) === 'b'));
});
test('goalText names the move limit, and the plain goal otherwise', () => {
  assert.equal(E.goalText(eg('back-rank')), 'Checkmate in one move');
  assert.equal(E.goalText(eg('anastasia')), 'Checkmate in 2 moves');
  assert.equal(E.goalText(eg('smothered')), 'Checkmate in 4 moves');
  assert.equal(E.goalText(eg('queen-mate')), E.GOALS.mate);
  assert.equal(E.goalText(eg('philidor')), E.GOALS.draw);
});
test('validate rejects a move limit of zero or on a goal that is not mate', () => {
  assert.ok(!E.validate({ ...eg('back-rank'), mateIn: 0 }));
  assert.ok(!E.validate({ ...eg('back-rank'), goal: 'draw' }));
});
test('the right move wins a pattern', () => {
  const c = new Chess(eg('back-rank').fen);
  c.move('Rd1#');
  assert.deepEqual(E.outcome(eg('back-rank'), c, 'b', 1), { state: 'won', reason: 'checkmate' });
});
test('missing the mate uses up the move limit and loses', () => {
  const c = new Chess(eg('back-rank').fen);
  c.move('Rd2');
  assert.deepEqual(E.outcome(eg('back-rank'), c, 'b', 1), { state: 'lost', reason: 'slow' });
});
test('a pattern keeps going while there are moves left', () => {
  const c = new Chess(eg('anastasia').fen);
  c.move('Qxh7+'); c.move('Kxh7');
  assert.equal(E.outcome(eg('anastasia'), c, 'w', 1).state, 'playing');
  c.move('Rh3#');
  assert.deepEqual(E.outcome(eg('anastasia'), c, 'w', 2), { state: 'won', reason: 'checkmate' });
});
test('slow moves use up the limit and lose a pattern on the move limit', () => {
  const c = new Chess(eg('anastasia').fen);
  c.move('h3'); c.move(c.moves()[0]);
  assert.equal(E.outcome(eg('anastasia'), c, 'w', 1).state, 'playing');
  c.move('Kh2'); c.move(c.moves()[0]);
  assert.ok(!c.isGameOver());
  assert.deepEqual(E.outcome(eg('anastasia'), c, 'w', 2), { state: 'lost', reason: 'slow' });
});
test('the basic mates have no move limit', () => {
  const c = new Chess(eg('queen-mate').fen);
  assert.equal(E.outcome(eg('queen-mate'), c, 'w', 200).state, 'playing');
});
test('the classic lines of the patterns are mates', () => {
  const lines = {
    'back-rank': ['Rd1#'], arabian: ['Rh7#'], epaulette: ['Qe6#'],
    anastasia: ['Qxh7+', 'Kxh7', 'Rh3#'], boden: ['Qxc6+', 'bxc6', 'Ba6#'],
    damiano: ['Qh5', 'e5', 'Qh7#'], legal: ['Bxf7+', 'Ke7', 'Nd5#'], opera: ['Qb8+', 'Nxb8', 'Rd8#'],
    smothered: ['Nf7+', 'Kg8', 'Nh6+', 'Kh8', 'Qg8+', 'Nxg8', 'Nf7#'],
  };
  for (const [id, sans] of Object.entries(lines)) {
    const c = new Chess(eg(id).fen);
    for (const m of sans) c.move(m);
    assert.ok(c.isCheckmate(), id);
    assert.equal(Math.ceil(sans.length / 2), eg(id).mateIn, id);
  }
});

/* ---------- Stars and progress (no schedule) ---------- */
test('stars: three without help, two with a little, one with more', () => {
  assert.equal(E.starsFor(0), 3);
  assert.equal(E.starsFor(1), 2);
  assert.equal(E.starsFor(2), 2);
  assert.equal(E.starsFor(3), 1);
});
test('recordWin keeps the best stars and the fewest moves', () => {
  let r = E.recordWin('queen-mate', { helps: 3, moves: 20 });
  assert.equal(r.stars, 1);
  assert.equal(r.newBest, true);
  r = E.recordWin('queen-mate', { helps: 0, moves: 25 });
  assert.equal(r.stars, 3);
  assert.equal(r.best, 20);
  assert.equal(r.newBest, false);
  r = E.recordWin('queen-mate', { helps: 2, moves: 12 });
  assert.equal(r.stars, 2, 'stars earned this time');
  assert.deepEqual(E.resultOf('queen-mate'), { stars: 3, best: 12, wins: 3 });
});
test('totals count endgames done and stars out of the most possible', () => {
  assert.deepEqual(E.totals(), { stars: 0, maxStars: E.ENDGAMES.length * 3, done: 0, total: E.ENDGAMES.length });
  E.recordWin('queen-mate', { helps: 0, moves: 9 });
  E.recordWin('lucena', { helps: 1, moves: 9 });
  assert.equal(E.totals().stars, 5);
  assert.equal(E.totals().done, 2);
});
test('progress has no dates or due times', () => {
  E.recordWin('queen-mate', { helps: 0, moves: 9 });
  const saved = mem.get('tactics-trainer.endgames.v1');
  assert.doesNotMatch(saved, /due|date|at"/i);
});
test('progress is saved and survives a reload', async () => {
  E.recordWin('philidor', { helps: 0, moves: 15 });
  const raw = JSON.parse(mem.get('tactics-trainer.endgames.v1'));
  assert.equal(raw.done.philidor.stars, 3);
});
test('nextUp suggests the easiest endgame not done yet', () => {
  assert.equal(E.nextUp().level, 1);
  for (const e of E.ENDGAMES.filter((x) => x.level === 1)) E.recordWin(e.id, {});
  assert.equal(E.nextUp().level, 2);
  for (const e of E.ENDGAMES) E.recordWin(e.id, {});
  assert.equal(E.nextUp(), null);
});
test('computer strength: strong by default, relaxed searches less, and is remembered', () => {
  assert.equal(E.strength(), 'strong');
  assert.ok(E.searchFor('relaxed').depth < E.searchFor('strong').depth);
  E.setStrength('relaxed');
  assert.equal(E.strength(), 'relaxed');
  E.setStrength('silly');
  assert.equal(E.strength(), 'relaxed');
  assert.deepEqual(E.searchFor('silly'), E.searchFor('strong'));
});
test('movesText numbers moves from the position, for White or Black to move', () => {
  assert.equal(E.movesText('8/8/8/4k3/8/8/8/3QK3 w - - 0 1', ['Kf2', 'Ke6', 'Ke3']), '1. Kf2 Ke6 2. Ke3');
  assert.equal(E.movesText('4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1', ['Ra6', 'Kd4', 'Rb6']), '1... Ra6 2. Kd4 Rb6');
  assert.equal(E.movesText('8/8/8/4k3/8/8/8/3QK3 w - - 0 40', []), '');
  assert.equal(E.movesText('4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1', []), '', 'no stray "1..." before Black moves');
});

/* ---------- Checked with Stockfish ---------- */
const engine = await nodeEngine();
test.after(() => engine.terminate());
const score = (l) => (l.mate != null ? (l.mate > 0 ? 10000 : -10000) : l.cp);

for (const e of E.ENDGAMES) {
  test(`${e.id}: Stockfish agrees the goal (${e.goal}) is reachable`, async () => {
    const { lines } = await engine.analyse(e.fen, { depth: 16 });
    const v = score(lines[0]);
    if (e.goal === 'draw') assert.ok(Math.abs(v) < 200, `${e.id} should be level, got ${v}`);
    else assert.ok(v > 150, `${e.id} should be winning, got ${v}`);
  });
}

for (const e of PATTERNS) {
  test(`${e.id}: Stockfish finds mate in exactly ${e.mateIn}`, async () => {
    const { lines } = await engine.analyse(e.fen, { depth: 18 });
    assert.equal(lines[0].mate, e.mateIn);
  });
}

// Plays a whole endgame, Stockfish on both sides, with the page's own rules for when it ends.
async function playOut(e, mine, maxMoves = 60) {
  const c = new Chess(e.fen);
  const me = E.sideToPlay(e);
  let moves = 0;
  let ev = null;
  for (let ply = 0; ply < maxMoves * 2; ply++) {
    const u = c.turn() === me ? await mine(c) : null;
    if (u) {
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
      moves++;
    } else {
      const { lines } = await engine.analyse(c.fen(), E.searchFor('strong'));
      ev = lines[0].mate != null ? { mate: lines[0].mate } : { cp: lines[0].cp };
      const v = lines[0].pv[0];
      c.move({ from: v.slice(0, 2), to: v.slice(2, 4), promotion: v[4] || 'q' });
    }
    const o = E.outcome(e, c, me, moves, ev);
    if (o.state !== 'playing') return { ...o, moves };
  }
  return { state: 'playing', moves };
}
const best = async (c) => (await engine.analyse(c.fen(), { depth: 14 })).lines[0].pv[0];

test('playing the queen mate well ends in checkmate', async () => {
  const r = await playOut(eg('queen-mate'), best);
  assert.deepEqual([r.state, r.reason], ['won', 'checkmate']);
});
test('playing the opposition well makes a safe queen', async () => {
  const r = await playOut(eg('opposition'), best);
  assert.deepEqual([r.state, r.reason], ['won', 'promoted']);
});
test('staying in the corner holds the wrong-bishop draw', async () => {
  const r = await playOut(eg('wrong-bishop'), async (c) => c.moves({ verbose: true }).find((m) => m.piece === 'k' && ['g8', 'h8', 'h7', 'g7'].includes(m.to))?.lan);
  assert.equal(r.state, 'won');
  assert.ok(['stalemate', 'held', 'repetition', 'insufficient'].includes(r.reason), r.reason);
});
test('pushing the pawn too early lets the defender draw', async () => {
  // White pushes the pawn every move it can, with the king left behind.
  const pawnFirst = async (c) => (c.moves({ verbose: true }).find((m) => m.piece === 'p') || c.moves({ verbose: true })[0]).lan;
  const r = await playOut(eg('opposition'), pawnFirst);
  assert.equal(r.state, 'lost');
});
for (const e of PATTERNS) {
  test(`${e.id}: best play against the strong computer mates within the limit`, async () => {
    const r = await playOut(e, best, e.mateIn + 1);
    assert.deepEqual([r.state, r.reason], ['won', 'checkmate']);
    assert.ok(r.moves <= e.mateIn);
  });
}
test('a quiet first move misses the smothered mate', async () => {
  const quiet = async (c) => (c.moves({ verbose: true }).find((m) => m.piece === 'p') || c.moves({ verbose: true })[0]).lan;
  const r = await playOut(eg('smothered'), quiet, 6);
  assert.equal(r.state, 'lost');
});

// Holding the draw with sound moves never sets off the warning (Ben saw it on every move).
for (const id of ['hold-pawn', 'philidor', 'wrong-bishop']) {
  test(`${id}: sound defense against the strong computer never warns, and the draw is held`, async () => {
    const e = eg(id);
    const c = new Chess(e.fen);
    const me = E.sideToPlay(e);
    let moves = 0;
    for (let i = 0; i < E.HOLD_MOVES + 2; i++) {
      const u = (await engine.analyse(c.fen(), { depth: 12 })).lines[0].pv[0];
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
      moves++;
      let o = E.outcome(e, c, me, moves, null);
      if (o.state !== 'playing') { assert.equal(o.state, 'won'); return; }
      const { lines } = await engine.analyse(c.fen(), E.JUDGE);
      const ev = lines[0].mate != null ? { mate: lines[0].mate } : { cp: lines[0].cp };
      assert.equal(E.warnText(e, ev, mv.san), '', `warned after ${mv.san}`);
      const v = lines[0].pv[0];
      c.move({ from: v.slice(0, 2), to: v.slice(2, 4), promotion: v[4] || 'q' });
      o = E.outcome(e, c, me, moves, ev);
      if (o.state !== 'playing') { assert.equal(o.state, 'won', o.reason); return; }
    }
    assert.fail('the draw was never held');
  });
}
test('a real blunder in the pawn ending does set off the warning', async () => {
  const e = eg('hold-pawn');
  const c = new Chess('4k3/8/3K4/8/4P3/8/8/8 b - - 0 1');
  c.move('Kf7'); // walks away from the pawn: Ke5 or Kd7 wins for White
  const { lines } = await engine.analyse(c.fen(), E.JUDGE);
  const ev = lines[0].mate != null ? { mate: lines[0].mate } : { cp: lines[0].cp };
  assert.match(E.warnText(e, ev, 'Kf7'), /Kf7, lets the computer win/);
});

test('the bar behind an endgame: the goal at first, then what the computer sees, then the result', () => {
  const win = eg('queen-mate'); const draw = eg('wrong-bishop');
  const c = new Chess(win.fen);
  assert.equal(E.endgameWin(win, c, 'w'), 100);
  assert.equal(E.endgameWin(draw, new Chess(draw.fen), 'b'), 50);
  assert.equal(E.endgameWin(win, c, 'w', 82), 82);
  assert.equal(E.endgameWin(win, new Chess('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'), 'w', 82), 100);
  assert.equal(E.endgameWin(win, new Chess('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'), 'b', 82), 0);
  assert.equal(E.endgameWin(win, new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'w', 99), 50); // stalemate
});

test('the page opens with the next endgame, and each set shows the next one in it', () => {
  E._reset();
  assert.equal(E.featured().id, 'queen-mate');
  assert.equal(E.setProgress('mates').show.id, 'two-rooks'); // the queen mate is on the big board
  assert.deepEqual([E.setProgress('rooks').done, E.setProgress('rooks').list.length, E.setProgress('rooks').show.id], [0, 2, 'lucena']);
  E.recordWin('lucena', { helps: 0, moves: 9 });
  assert.deepEqual([E.setProgress('rooks').done, E.setProgress('rooks').show.id], [1, 'philidor']);
  for (const e of E.ENDGAMES) E.recordWin(e.id, { helps: e.id === 'boden' ? 1 : 0, moves: 9 });
  assert.equal(E.nextUp(), null);
  assert.equal(E.featured().id, 'boden'); // still short of three stars
  E.recordWin('boden', { helps: 0, moves: 2 });
  assert.equal(E.featured().id, 'queen-mate');
  for (const g of E.GROUPS) assert.ok(E.setProgress(g.id).show);
  E._reset();
});

test('a row says what sets an endgame apart', () => {
  const say = (id) => E.goalShort(eg(id));
  assert.deepEqual(['queen-mate', 'bishop-knight', 'anastasia', 'lucena', 'philidor', 'queen-vs-pawn'].map(say), ['Starter', 'Expert', 'Mate in 2', 'Make a queen', 'Hold the draw', 'Checkmate']);
});
