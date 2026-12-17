// The Masters page: famous games split into moments to find, and progress without a schedule.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { CLASSICS, classicPgn } = await import('../js/masters.js');
const S = await import('../js/study.js');
const { Chess } = await import('../js/vendor/chess.js');
test.beforeEach(() => S._reset());

const byId = (id) => CLASSICS.find((g) => g.id === id);
const OPERA = byId('opera');

test('the players Ben asked for each have games', () => {
  for (const name of ['Tal', 'Nezhmetdinov', 'Karpov', 'Kasparov', 'Fischer', 'Morphy']) {
    assert.ok(CLASSICS.some((g) => g.stars.includes(name)), name);
  }
});
test('Tal, Nezhmetdinov and Karpov have at least two games each', () => {
  for (const name of ['Tal', 'Nezhmetdinov', 'Karpov']) assert.ok(CLASSICS.filter((g) => g.stars.includes(name)).length >= 2, name);
});
test('every game has a title, a story and at least one moment', () => {
  for (const g of CLASSICS) assert.ok(g.title && g.story && g.keys.length, g.id);
});
test('every moment has a note', () => {
  for (const g of CLASSICS) for (const k of g.keys) assert.ok(k.note && k.note.length > 15, `${g.id} ${k.at}`);
});
test('notes never mention due dates or reviews', () => {
  for (const g of CLASSICS) for (const text of [g.story, ...g.keys.map((k) => k.note)]) assert.doesNotMatch(text, /\bdue\b|review/i);
});

for (const g of CLASSICS) {
  test(`${g.title}: every moment is found in the game`, () => {
    const st = S.buildStudy(g);
    assert.equal(st.moments.length, g.keys.length);
  });
  test(`${g.title}: moments are in game order and don't overlap`, () => {
    const st = S.buildStudy(g);
    for (let i = 1; i < st.moments.length; i++) {
      const a = st.moments[i - 1];
      assert.ok(a.ply + a.solution.length <= st.moments[i].ply, `${a.at} overlaps ${st.moments[i].at}`);
    }
  });
  test(`${g.title}: each moment's line replays legally from its position`, () => {
    const st = S.buildStudy(g);
    for (const m of st.moments) {
      const c = S.positionAt(st, m.ply);
      assert.equal(c.turn(), m.color);
      for (const u of m.solution) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    }
  });
  test(`${g.title}: the moments are the winner's moves`, () => {
    const st = S.buildStudy(g);
    const w = g.result === '1-0' ? 'w' : 'b';
    for (const m of st.moments) assert.equal(m.color, w, m.at);
  });
}

test('buildStudy reads the result', () => assert.equal(S.buildStudy(OPERA).result, '1-0'));
test('buildStudy keeps the whole game', () => assert.equal(S.buildStudy(OPERA).moves.length, 33));
test('buildStudy skips a key that is not in the game', () =>
  assert.equal(S.buildStudy({ ...OPERA, keys: [{ at: '5.Qh5', moves: 1 }] }).moments.length, 0));
test('buildStudy sorts moments by move', () => {
  const st = S.buildStudy({ ...OPERA, keys: [...OPERA.keys].reverse() });
  assert.deepEqual(st.moments.map((m) => m.at), ['10.Nxb5', '13.Rxd7', '16.Qb8+']);
});
test('buildStudy works from a PGN', () => assert.equal(S.buildStudy({ pgn: classicPgn(OPERA), keys: OPERA.keys }).moments.length, 3));
test('a two-move moment includes the reply', () => {
  const m = S.buildStudy(OPERA).moments.find((x) => x.at === '16.Qb8+');
  assert.deepEqual(m.sans, ['Qb8+', 'Nxb8', 'Rd8#']);
});
test('positionAt(0) is the starting position', () => assert.equal(S.positionAt(S.buildStudy(OPERA), 0).fen(), new Chess().fen()));
test('positionAt the end is the final position', () => assert.ok(S.positionAt(S.buildStudy(OPERA), 33).isCheckmate()));

test('judge: the game move is right', () => {
  const st = S.buildStudy(OPERA);
  const m = st.moments.at(-1);
  assert.equal(S.judge(S.positionAt(st, m.ply).fen(), 'b3b8', m.solution[0]), 'right');
});
test('judge: another move is wrong', () => {
  const st = S.buildStudy(OPERA);
  const m = st.moments.at(-1);
  assert.equal(S.judge(S.positionAt(st, m.ply).fen(), 'b3b7', m.solution[0]), 'wrong');
});
test('judge: an illegal move is illegal', () => assert.equal(S.judge(new Chess().fen(), 'e2e5', 'e2e4'), 'illegal'));
test('judge: a different checkmate counts', () => {
  // Lasker's king hunt ends 18.Kd2#, but 18.O-O-O# mates too.
  const st = S.buildStudy(byId('lasker-hunt'));
  const fen = S.positionAt(st, st.moves.length - 1).fen();
  assert.equal(S.judge(fen, 'e1c1', 'e1d2'), 'mate');
  assert.equal(S.judge(fen, 'e1d2', 'e1d2'), 'right');
});
test('judge: promotion letters must match, queen by default', () => {
  assert.ok(S.sameMove('a7a8', 'a7a8q'));
  assert.ok(!S.sameMove('a7a8n', 'a7a8q'));
});

test('movesText numbers the moves', () => assert.equal(S.movesText(S.buildStudy(OPERA).moves, 3), '1. e4 e5 2. Nf3'));
test('movesText of nothing is empty', () => assert.equal(S.movesText([], 0), ''));
test('resultText names the winner', () => {
  assert.equal(S.resultText('1-0', 'Morphy', 'Duke'), 'Morphy won.');
  assert.equal(S.resultText('0-1', 'Byrne', 'Fischer'), 'Fischer won.');
  assert.equal(S.resultText('1/2-1/2', 'A', 'B'), 'The game was drawn.');
  assert.equal(S.resultText('*', 'A', 'B'), '');
});
test('moveTag formats white and black moves', () => {
  const st = S.buildStudy(OPERA);
  assert.equal(S.moveTag(st.moves[0]), '1.e4');
  assert.equal(S.moveTag(st.moves[1]), '1...e5');
});

test('progress starts at nothing found', () => assert.deepEqual(S.progressOf(OPERA), { total: 3, found: 0, clean: 0 }));
test('a clean find counts as clean', () => {
  S.markFound('opera', '16.Qb8+', true);
  assert.deepEqual(S.progressOf(OPERA), { total: 3, found: 1, clean: 1 });
});
test('a helped find counts as found but not clean', () => {
  S.markFound('opera', '16.Qb8+', false);
  assert.deepEqual(S.progressOf(OPERA), { total: 3, found: 1, clean: 0 });
});
test('a clean find is never downgraded', () => {
  S.markFound('opera', '16.Qb8+', true);
  S.markFound('opera', '16.Qb8+', false);
  assert.equal(S.foundIn('opera')['16.Qb8+'], 'clean');
});
test('a helped find can be upgraded later', () => {
  S.markFound('opera', '16.Qb8+', false);
  S.markFound('opera', '16.Qb8+', true);
  assert.equal(S.foundIn('opera')['16.Qb8+'], 'clean');
});
test('progress is saved in its own key, apart from puzzles', () => {
  S.markFound('opera', '10.Nxb5', true);
  assert.ok(JSON.parse(mem.get('tactics-trainer.masters.v1')).found.opera);
  assert.equal(mem.get('tactics-trainer.v1'), undefined);
});
test('progress has no due dates', () => {
  S.markFound('opera', '10.Nxb5', true);
  assert.doesNotMatch(mem.get('tactics-trainer.masters.v1'), /due/);
});
test('reset clears one game only', () => {
  S.markFound('opera', '10.Nxb5', true);
  S.markFound('immortal', '18.Bd6', true);
  S.resetProgress('opera');
  assert.equal(S.progressOf(OPERA).found, 0);
  assert.equal(S.progressOf(byId('immortal')).found, 1);
});
test('foundIn returns a copy', () => {
  S.foundIn('opera').x = 'clean';
  assert.deepEqual(S.foundIn('opera'), {});
});

const puzzle = (o = {}) => ({ moveNo: 16, userColor: 'w', playedSan: 'Qb8+', solution: ['b3b8', 'd7b8', 'd1d8'], mate: 2, ...o });
const raw = { id: 'master:pgn:x', white: 'Paul Morphy', black: 'Duke', event: 'Paris', year: 1858, pgn: classicPgn(OPERA) };
test('studyGameFrom turns engine puzzles into moments', () => {
  const g = S.studyGameFrom(raw, [puzzle()]);
  assert.deepEqual(g.keys, [{ at: '16.Qb8+', moves: 2, note: 'Mate in 2.' }]);
  assert.equal(S.buildStudy(g).moments.length, 1);
});
test('studyGameFrom files the game under Added', () => assert.deepEqual(S.studyGameFrom(raw, [puzzle()]).stars, ['Added']));
test('studyGameFrom reads the result', () => assert.equal(S.studyGameFrom(raw, [puzzle()]).result, '1-0'));
test('studyGameFrom explains an only move', () =>
  assert.match(S.studyGameFrom(raw, [puzzle({ mate: null, altSan: 'Qb7', playedWin: 90, altWin: 60 })]).keys[0].note, /Qb7.*90%.*60%/));
test('studyGameFrom labels black moves with dots', () =>
  assert.equal(S.studyGameFrom(raw, [puzzle({ userColor: 'b', moveNo: 17, playedSan: 'Be6' })]).keys[0].at, '17...Be6'));
test('added games are saved and listed', () => {
  S.addStudyGames([S.studyGameFrom(raw, [puzzle()])]);
  assert.deepEqual(S.addedGames().map((g) => g.id), ['master:pgn:x']);
});
test('adding the same game twice keeps one', () => {
  S.addStudyGames([S.studyGameFrom(raw, [puzzle()])]);
  S.addStudyGames([S.studyGameFrom(raw, [puzzle()])]);
  assert.equal(S.addedGames().length, 1);
});
test('removing an added game also clears its progress', () => {
  S.addStudyGames([S.studyGameFrom(raw, [puzzle()])]);
  S.markFound('master:pgn:x', '16.Qb8+', true);
  S.removeAdded('master:pgn:x');
  assert.equal(S.addedGames().length, 0);
  assert.deepEqual(S.foundIn('master:pgn:x'), {});
});

test('player filters list the greats with counts', () => {
  const f = S.playerFilters(CLASSICS);
  const tal = f.find((p) => p.name === 'Tal');
  assert.equal(tal.count, 2);
});
test('player filters put Others last', () => assert.equal(S.playerFilters(CLASSICS).at(-1).name, 'Others'));
test('player filters put Added after Others', () => {
  const f = S.playerFilters([...CLASSICS, { stars: ['Added'] }]);
  assert.deepEqual(f.slice(-2).map((p) => p.name), ['Others', 'Added']);
});
test('a game with no stars counts as Others', () => assert.deepEqual(S.playerFilters([{}]), [{ name: 'Others', count: 1 }]));
test('a game can be filed under two players', () => {
  const g = byId('karpov-kasparov-16');
  assert.ok(g.stars.includes('Kasparov') && g.stars.includes('Karpov'));
});

test('depthOf keeps a sensible depth', () => assert.equal(S.depthOf('18'), 18));
test('depthOf turns "auto" into the default', () => assert.equal(S.depthOf('auto'), 14));
test('depthOf ignores empty and silly values', () => {
  for (const v of ['', null, undefined, '2', '99', 'deep']) assert.equal(S.depthOf(v), 14, String(v));
});
