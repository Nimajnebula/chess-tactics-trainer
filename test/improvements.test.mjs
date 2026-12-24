// The parts behind a livelier board: which pieces slide, the sounds, the coach's moves as buttons and
// arrows, the first position a visitor plays, the end of today's set, and the empty pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/vendor/chess.js';
import { piecesOf, moveBetween } from '../js/glide.js';
import { SOUNDS, soundOn, playSound, muteHtml } from '../js/sound.js';
import { clean, setPref } from '../js/prefs.js';
import { describeMove, coachText, tacticShow } from '../js/coach.js';
import { moveLinks, linkedHtml, coachWords, arrowsAt, coachTarget } from '../js/coach-links.js';
import { FIRST, firstStep } from '../js/first-puzzle.js';
import { missedPattern, patternText, week, setGain } from '../js/set-end.js';
import { todaySet, markToday, noteGain, loadToday } from '../js/today.js';
import { basicPuzzles } from '../js/basics.js';
import { EMPTY, emptyHtml } from '../js/empty.js';

const FORK = 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1';
const FORK_LINE = ['d5c7', 'e8d7', 'c7a8'];
const after = (fen, san) => { const c = new Chess(fen); c.move(san); return c; };
const between = (fen, san) => moveBetween(piecesOf(new Chess(fen)), piecesOf(after(fen, san)));
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/* ---------- Pieces that slide ---------- */
test('a plain move slides one piece and takes nothing', () => {
  assert.deepEqual(between(START, 'Nf3'), { glides: [{ from: 'g1', to: 'f3' }], taken: [], color: 'w' });
});
test('a capture slides the piece over the one it takes', () => {
  assert.deepEqual(between('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5'), { glides: [{ from: 'e4', to: 'd5' }], taken: [{ square: 'd5', piece: 'bp' }], color: 'w' });
});
test('castling slides the king and the rook', () => {
  const m = between('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O');
  assert.deepEqual(m.glides.map((g) => g.from + g.to).sort(), ['e1g1', 'h1f1']);
});
test('en passant takes the pawn beside, not on the square it lands on', () => {
  const m = between('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'exd6');
  assert.deepEqual([m.glides, m.taken], [[{ from: 'e5', to: 'd6' }], [{ square: 'd5', piece: 'bp' }]]);
});
test('a promoting pawn slides, also with a capture', () => {
  assert.deepEqual(between('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a8=Q').glides, [{ from: 'a7', to: 'a8' }]);
  assert.deepEqual(between('1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'axb8=N').glides, [{ from: 'a7', to: 'b8' }]);
});
test('a move taken back slides home, and a captured piece is simply there again', () => {
  const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
  const back = moveBetween(piecesOf(after(fen, 'exd5')), piecesOf(new Chess(fen)));
  assert.deepEqual(back, { glides: [{ from: 'd5', to: 'e4' }], taken: [], color: 'w' });
});
test('a new puzzle or a jump of several moves does not slide', () => {
  assert.equal(moveBetween(piecesOf(new Chess(START)), piecesOf(new Chess(FORK))), null);
  const c = new Chess(START);
  const before = piecesOf(c);
  for (const s of ['e4', 'e5', 'Nf3']) c.move(s);
  assert.equal(moveBetween(before, piecesOf(c)), null);
  assert.equal(moveBetween(before, before), null);
});

/* ---------- Sounds ---------- */
test('every sound is short and quiet', () => {
  assert.deepEqual(Object.keys(SOUNDS).sort(), ['capture', 'finished', 'move', 'solved']);
  for (const [name, tones] of Object.entries(SOUNDS)) for (const t of tones) {
    assert.ok(t.at + t.len <= 1, `${name} lasts under a second`);
    assert.ok(t.gain <= 0.2, `${name} is soft`);
  }
  assert.ok(SOUNDS.move.every((t) => t.len <= 0.1));
});
test('no sound says a move was wrong', () => {
  assert.ok(!Object.keys(SOUNDS).some((k) => /wrong|bad|miss|error|fail/.test(k)));
});
test('sounds start on, can be off, and nothing else is taken', () => {
  assert.equal(clean({}).sound, 'on');
  assert.equal(clean({ sound: 'off' }).sound, 'off');
  assert.equal(clean({ sound: 'loud' }).sound, 'on');
  const map = new Map();
  const s = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  assert.equal(setPref('sound', 'off', s).sound, 'off');
});
test('where there is no sound to make, asking for one does no harm', () => {
  assert.equal(playSound('move'), false);
  assert.equal(playSound('nope'), false);
  assert.equal(typeof soundOn(), 'boolean');
});
test('the speaker button has a name and says whether it is on', () => {
  assert.match(muteHtml, /aria-label="Sounds"/);
  assert.match(muteHtml, /aria-pressed=/);
});

/* ---------- The coach's moves and arrows ---------- */
test('a fork comes with an arrow to each piece it hits', () => {
  const { show } = describeMove(FORK, [...FORK_LINE, 'd7c8', 'f2f3', 'c8b8'], {});
  assert.equal(show.kind, 'fork');
  assert.equal(show.ply, 1);
  assert.deepEqual(show.arrows.map((a) => a.join('')).sort(), ['c7a8', 'c7e8']);
});
test('a checkmate comes with an arrow to the king', () => {
  const { show } = describeMove('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ['d1d8'], { mate: 1 });
  assert.ok(show.arrows.some((a) => a.join('') === 'd8g8'));
});
test('the basic fork, skewer and mates can be shown with arrows too', () => {
  const kinds = Object.fromEntries(basicPuzzles().map((p) => [p.bestSan, tacticShow(p.fen, p.solution, p.mate)?.kind]));
  assert.equal(kinds['Nc7+'], 'fork');
  assert.equal(kinds['Rd1+'], 'skewer');
  assert.equal(kinds['Rd8#'], 'checkmate');
});
test('a quiet move has nothing to point at', () => {
  assert.ok(!describeMove(START, ['g1f3'], {})?.show?.arrows?.length);
});
test('the moves of the line become buttons that know their place in it', () => {
  const bits = moveLinks('Nc7+ forks the king on e8 and the queen on a8. After Kd7, Nxa8 wins a queen.', FORK, FORK_LINE);
  assert.deepEqual(bits.filter((b) => b.ply).map((b) => [b.text, b.ply]), [['Nc7+', 1], ['Kd7', 2], ['Nxa8', 3]]);
  assert.equal(bits.map((b) => b.text).join(''), 'Nc7+ forks the king on e8 and the queen on a8. After Kd7, Nxa8 wins a queen.');
});
test('a square is not mistaken for a pawn move', () => {
  assert.deepEqual(moveLinks('e4 takes the center. The pawn on e4 is safe.', START, ['e2e4']).filter((b) => b.ply).length, 1);
});
test('a move that is not in the line stays plain text', () => {
  assert.deepEqual(moveLinks('Qh5 was a threat.', FORK, FORK_LINE), [{ text: 'Qh5 was a threat.' }]);
  assert.deepEqual(moveLinks('Nc7+ is it.', FORK, FORK_LINE, { not: ['Nc7+'] }), [{ text: 'Nc7+ is it.' }]);
});
test('a move that comes twice leads on, not back', () => {
  const fen = '6k1/8/8/8/8/8/8/R5K1 w - - 0 1';
  const line = ['a1a2', 'g8h8', 'a2a1', 'h8g8', 'a1a2'];
  assert.deepEqual(moveLinks('Ra2, then Ra1 and Ra2.', fen, line).filter((b) => b.ply).map((b) => b.ply), [1, 3, 5]);
});
test('names in the text cannot bring HTML along', () => {
  const html = linkedHtml('Your Nc7+ let <img src=x> play', FORK, FORK_LINE, 'best');
  assert.ok(!html.includes('<img'));
  assert.match(html, /<button type="button" class="cm" data-line="best" data-at="1">Nc7\+<\/button>/);
});
test('the short words are at most two sentences for the best move and one for yours', () => {
  const t = coachText({ best: { fen: FORK, line: [...FORK_LINE, 'd7c8', 'f2f3', 'c8b8'] }, played: { fen: FORK, line: [], san: 'g3' } });
  assert.ok(t.short.best.split(/(?<=[.])\s/).length <= 2, t.short.best);
  assert.ok(t.short.played.split(/(?<=[.])\s/).length <= 1, t.short.played);
  assert.equal(t.show.kind, 'fork');
});
const C = { best: 'Nc7+ forks. A second thing. A third thing.', played: 'Your g3 is slow. More.', short: { best: 'Nc7+ forks.', played: 'Your g3 is slow.' },
  lines: { best: FORK_LINE, played: ['g2g3'] }, show: { ply: 1, kind: 'fork', arrows: [['c7', 'a8'], ['c7', 'e8']], line: FORK_LINE } };
test('beside the board the short words, under Details all of them', () => {
  assert.ok(!coachWords(C, FORK).includes('third'));
  assert.ok(coachWords(C, FORK, { full: true }).includes('third'));
  assert.match(coachWords(C, FORK), /data-line="played" data-at="1">g3</);
});
test('a tactic has a button that shows it, and only once the best move may be told', () => {
  assert.match(coachWords(C, FORK), /class="cm show"[^>]*>Show the fork</);
  const hidden = coachWords(C, FORK, { best: false });
  assert.ok(!/Nc7|fork/.test(hidden), hidden);
});
test('the arrows show only at the move they belong to', () => {
  assert.deepEqual(arrowsAt(C, 'best', 1), C.show.arrows);
  assert.deepEqual(arrowsAt(C, 'best', 2), []);
  assert.deepEqual(arrowsAt(C, 'played', 1), []);
  assert.deepEqual(arrowsAt(null, 'best', 1), []);
});
test('a click on a move finds its line and place', () => {
  const el = { closest: () => ({ dataset: { line: 'best', at: '3' } }) };
  assert.deepEqual(coachTarget(el, C), { part: 'best', line: FORK_LINE, ply: 3 });
  assert.equal(coachTarget({ closest: () => null }, C), null);
});

/* ---------- The first position ---------- */
test('the first position is a mate in two, and its line ends in mate', () => {
  const c = new Chess(FIRST.fen);
  for (const u of FIRST.solution) c.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
  assert.ok(c.isCheckmate());
});
test('the right moves lead on, then finish', () => {
  assert.deepEqual(firstStep(FIRST.fen, 0, 'c4f7'), { verdict: 'next', san: 'Bxf7+' });
  const c = new Chess(FIRST.fen); c.move('Bxf7+'); c.move('Ke7');
  assert.deepEqual(firstStep(c.fen(), 2, 'c3d5'), { verdict: 'done', san: 'Nd5#' });
});
test('another move is not it, and an impossible one is ignored', () => {
  assert.equal(firstStep(FIRST.fen, 0, 'e5c6').verdict, 'wrong');
  assert.equal(firstStep(FIRST.fen, 0, 'a1a8').verdict, 'illegal');
});

/* ---------- The end of the set ---------- */
const fork = (id, more = {}) => ({ id, fen: FORK, solution: FORK_LINE, attempts: 1, box: 0, ...more });
test('the pattern you miss most needs two misses, and found ones do not count', () => {
  assert.equal(missedPattern([fork('a')]), null);
  assert.equal(missedPattern([fork('a'), fork('b', { box: 1 })]), null);
  const p = missedPattern([fork('a'), fork('b'), fork('c', { attempts: 0 })]);
  assert.equal(p.name, 'Forks');
  assert.equal(p.missed, 2);
  assert.deepEqual(p.ids, ['a', 'b', 'c'], 'practice also takes the ones not tried yet');
  assert.match(patternText(p), /^Forks get away from you most: two /);
});
test('a damaged puzzle does not break the ending', () => {
  assert.equal(missedPattern([{ id: 'x', fen: 'nonsense', solution: ['a1a2'], attempts: 1, box: 0 }]), null);
});
test('the week is the last seven days, today last', () => {
  const now = new Date(2026, 11, 23, 9).getTime(); // a Wednesday
  const days = week([], now);
  assert.equal(days.map((d) => d.letter).join(''), 'TFSSMTW');
  assert.deepEqual(week([days[6].day, days[4].day], now).map((d) => d.on), [false, false, false, false, true, false, true]);
});
test('the set adds up what your rating did', () => {
  assert.equal(setGain({ gain: { a: 12, b: -5 } }), 7);
  assert.equal(setGain({ gain: {} }), null);
  assert.equal(setGain({}), null);
});
test('rating changes are kept with the set, once for each of its puzzles', () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  const now = new Date(2026, 11, 23, 9).getTime();
  const list = ['a', 'b'].map((id) => fork(id, { attempts: 0, due: 0, added: now, date: now, category: 'blunder' }));
  const set = todaySet(list, { n: 2, now, storage });
  assert.equal(set.ids.length, 2);
  noteGain('a', 9, { now, storage });
  markToday('a', true, { now, storage });
  noteGain('somewhere-else', 50, { now, storage });
  assert.equal(setGain(loadToday(storage)), 9);
});

/* ---------- Pages with nothing yet ---------- */
test('every empty page says what will be there and has one main way on', () => {
  for (const page of Object.keys(EMPTY)) {
    const html = emptyHtml(page);
    assert.equal((html.match(/btn primary/g) || []).length, 1, page);
    assert.equal((html.match(/<dt>/g) || []).length, 3, page);
    assert.match(html, /href="#account\/link"/);
  }
});
test('with an account linked, an empty page leads to the import', () => {
  assert.match(emptyHtml('openings', { linked: true }), /href="#import"/);
  assert.match(emptyHtml('library', { basics: true }), /data-basics/);
});
