// Today's few moves, the training choices, the games as graphs, and the Practice page.
import { costWords } from '../js/game-graph.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickToday, loadToday, todaySet, markToday, todayTitle, todayLine, doneText, placeOf, setName, word, REST_DAYS } from '../js/today.js';
import { clean, prefs, setPref, segHtml, CHOICES } from '../js/prefs.js';
import { costly, fromRecord, outlines, dotAt, graphHtml } from '../js/game-graph.js';
import { fetchGame } from '../js/importers.js';

const store = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const NOW = new Date(2026, 11, 23, 18).getTime();
const DAY = 86400000;
let n = 0;
const P = (o = {}) => ({ id: `p${++n}`, gameId: `g${n}`, category: 'blunder', date: NOW - 3600000, attempts: 0, solved: 0, box: 0, bestSan: 'Ne4', ...o });
const MISSED = { attempts: 1, box: 0, last: NOW - DAY };
const FOUND = (days) => ({ attempts: 1, solved: 1, box: 1, last: NOW - days * DAY });

/* ---------- Picking ---------- */
test('five moves a day, or as many as you ask for', () => {
  const list = Array.from({ length: 12 }, () => P());
  assert.equal(pickToday(list, { now: NOW }).length, 5);
  assert.equal(pickToday(list, { n: 3, now: NOW }).length, 3);
  assert.equal(pickToday(list.slice(0, 2), { now: NOW }).length, 2);
  assert.deepEqual(pickToday([], { now: NOW }), []);
});
test('the newest games come first', () => {
  const old = P({ date: NOW - 9 * DAY }), fresh = P({ date: NOW });
  assert.deepEqual(pickToday([old, fresh], { now: NOW }), [fresh.id, old.id]);
});
test('within a game, missed wins come before blunders and quiet moves', () => {
  const g = { gameId: 'x', date: NOW };
  const quiet = P({ ...g, category: 'positional' }), win = P({ ...g, category: 'missed_win' });
  assert.deepEqual(pickToday([quiet, win], { now: NOW }), [win.id, quiet.id]);
});
test('at most two moves from one game, while there are others', () => {
  const g = Array.from({ length: 6 }, () => P({ gameId: 'same', date: NOW }));
  const others = Array.from({ length: 3 }, (_, i) => P({ date: NOW - (i + 1) * DAY }));
  const ids = pickToday([...g, ...others], { now: NOW });
  assert.equal(ids.filter((id) => g.some((p) => p.id === id)).length, 2);
  assert.equal(pickToday(g, { now: NOW }).length, 5); // nothing else: the one game fills the day
});
test('a move you missed comes back the next day, first', () => {
  const back = P({ ...MISSED, date: NOW - 30 * DAY }), fresh = P();
  assert.deepEqual(pickToday([fresh, back], { now: NOW }), [back.id, fresh.id]);
});
test('a move you missed today waits until tomorrow', () => {
  const p = P({ ...MISSED, last: NOW - 60000 });
  assert.deepEqual(pickToday([p], { now: NOW }), []);
  assert.deepEqual(pickToday([p], { now: NOW + DAY }), [p.id]);
});
test('missed moves take at most half the set, so there is something new', () => {
  const back = Array.from({ length: 6 }, () => P(MISSED)), fresh = Array.from({ length: 6 }, () => P());
  const ids = pickToday([...back, ...fresh], { now: NOW });
  assert.equal(ids.filter((id) => back.some((p) => p.id === id)).length, 3);
});
test('a move you found rests for a week', () => {
  const p = P(FOUND(REST_DAYS - 1)), q = P(FOUND(REST_DAYS + 1));
  assert.deepEqual(pickToday([p, q], { now: NOW }), [q.id]);
});
test('masters, shared and other players\' puzzles are never part of it', () => {
  const own = P();
  assert.deepEqual(pickToday([P({ category: 'master' }), P({ daily: true }), P({ weekly: true }), P({ community: true }), own], { now: NOW }), [own.id]);
});
test('basic puzzles stand in only until you have your own', () => {
  const basic = [P({ category: 'basic' }), P({ category: 'basic' })], own = P();
  assert.equal(pickToday(basic, { now: NOW }).length, 2);
  assert.deepEqual(pickToday([...basic, own], { now: NOW }), [own.id]);
});

/* ---------- The saved set ---------- */
test('the set is picked once and stays for the day', () => {
  const s = store(), list = Array.from({ length: 7 }, () => P());
  const a = todaySet(list, { now: NOW, storage: s });
  const b = todaySet([P({ date: NOW + 1 }), ...list], { now: NOW + 3600000, storage: s });
  assert.deepEqual(b.ids, a.ids);
  assert.deepEqual([a.done, a.found, a.finished, a.left.length], [0, 0, false, 5]);
});
test('results are counted, and only the first one stands', () => {
  const s = store(), list = Array.from({ length: 5 }, () => P());
  const { ids } = todaySet(list, { now: NOW, storage: s });
  assert.equal(markToday(ids[0], true, { now: NOW, storage: s }), true);
  assert.equal(markToday(ids[1], false, { now: NOW, storage: s }), true);
  assert.equal(markToday(ids[1], true, { now: NOW, storage: s }), false);
  const t = todaySet(list, { now: NOW, storage: s });
  assert.deepEqual([t.done, t.found, t.left], [2, 1, ids.slice(2)]);
});
test('a puzzle outside the set, or a set from yesterday, is not marked', () => {
  const s = store(), list = [P(), P()];
  todaySet(list, { now: NOW, storage: s });
  assert.equal(markToday('other', true, { now: NOW, storage: s }), false);
  assert.equal(markToday(list[0].id, true, { now: NOW + DAY, storage: s }), false);
  assert.equal(markToday('x', true, { storage: store() }), false);
});
test('a finished set stays finished: new games wait until tomorrow', () => {
  const s = store(), list = [P(), P()];
  for (const id of todaySet(list, { now: NOW, storage: s }).ids) markToday(id, true, { now: NOW, storage: s });
  const t = todaySet([...list, P(), P()], { now: NOW, storage: s });
  assert.deepEqual([t.finished, t.ids.length, t.found], [true, 2, 2]);
  assert.equal(todaySet([P(), P(), P()], { now: NOW + DAY, storage: s }).ids.length, 3);
});
test('an unfinished set fills up with new games and a bigger number a day', () => {
  const s = store(), list = [P(), P()];
  assert.equal(todaySet(list, { now: NOW, storage: s }).ids.length, 2);
  list.push(...Array.from({ length: 10 }, () => P()));
  assert.equal(todaySet(list, { now: NOW, storage: s }).ids.length, 5);
  assert.equal(todaySet(list, { n: 10, now: NOW, storage: s }).ids.length, 10);
});
test('fewer moves a day shortens the set, but keeps what you did', () => {
  const s = store(), list = Array.from({ length: 10 }, () => P());
  const { ids } = todaySet(list, { n: 5, now: NOW, storage: s });
  for (const id of ids.slice(0, 4)) markToday(id, true, { now: NOW, storage: s });
  const t = todaySet(list, { n: 3, now: NOW, storage: s });
  assert.deepEqual([t.ids.length, t.done, t.finished], [4, 4, true]);
});
test('a deleted puzzle leaves the set', () => {
  const s = store(), list = Array.from({ length: 5 }, () => P());
  const { ids } = todaySet(list, { now: NOW, storage: s });
  markToday(ids[0], true, { now: NOW, storage: s });
  const t = todaySet(list.filter((p) => p.id !== ids[0]), { now: NOW, storage: s });
  assert.deepEqual([t.ids.length, t.done], [4, 0]);
});
test('damaged storage is an empty day, not an error', () => {
  for (const v of ['{', 'null', '[]', '{"day":"x"}', '7']) assert.equal(loadToday(store({ 'tactics-trainer.today': v })), null);
  assert.deepEqual(loadToday(store({ 'tactics-trainer.today': '{"day":"d","ids":[],"res":3}' })).res, {});
  assert.equal(loadToday(undefined), null);
});

/* ---------- Words ---------- */
const SET = (ids, res = {}) => { const left = ids.filter((id) => !(id in res)); return { ids, res, left, done: ids.length - left.length, found: Object.values(res).filter(Boolean).length, finished: !left.length }; };
test('the headline counts what is left', () => {
  assert.equal(todayTitle(SET(['a', 'b', 'c', 'd', 'e']), 'Ann'), 'Five moves to find, Ann');
  assert.equal(todayTitle(SET(['a'])), 'One move to find');
  assert.equal(todayTitle(SET(['a', 'b', 'c'], { a: 1 }), 'Ann'), 'Two left to find, Ann');
  assert.equal(todayTitle(SET(['a'], { a: 0 }), 'Ann'), 'That\'s today done, Ann');
  // With a threat and an endgame to come, they count too.
  assert.equal(todayTitle(SET(['a', 'b', 'c', 'd', 'e']), 'Ann', 2), 'Seven to solve today, Ann');
  assert.equal(todayTitle(SET(['a', 'b', 'c'], { a: 1 }), 'Ann', 2), 'Four left today, Ann');
});
test('the line under it says where the moves are from', () => {
  assert.equal(todayLine([P({ gameId: 'x' }), P({ gameId: 'x' })], NOW), 'All from one game you played today. About two minutes.');
  assert.equal(todayLine([P(), P(), P({ date: NOW - DAY })], NOW), 'From three games you played since yesterday. About four minutes.');
  assert.equal(todayLine([P(), P({ date: NOW - 5 * DAY })], NOW), 'From two games you played this week. About two minutes.');
  assert.equal(todayLine([P(), P({ date: NOW - 50 * DAY })], NOW), 'From two of your games. About two minutes.');
  assert.equal(todayLine([P({ date: null })], NOW), 'All from one of your games. About one minute.');
});
test('it says how many you missed before, and when they are the basic ones', () => {
  assert.match(todayLine([P(MISSED), P()], NOW), /One you missed before\./);
  assert.match(todayLine([P({ category: 'basic' })], NOW), /^Basic ones/);
});
test('the end of the set says how many got away, and never which moves', () => {
  const [a, b, c] = [P({ bestSan: 'Kxf7' }), P({ bestSan: 'Rd8' }), P()];
  const ids = [a.id, b.id, c.id];
  assert.deepEqual(doneText(SET(ids, { [a.id]: 1, [b.id]: 1, [c.id]: 1 }), [a, b, c]), { head: 'All three.', line: 'Nothing got away. New ones are here tomorrow.' });
  assert.deepEqual(doneText(SET(ids, { [a.id]: 0, [b.id]: 1, [c.id]: 1 }), [a, b, c]), { head: 'Two of three.', line: 'One got away. It comes back tomorrow.' });
  assert.equal(doneText(SET(ids, { [a.id]: 0, [b.id]: 0, [c.id]: 1 }), [a, b, c]).line, 'Two got away. They come back tomorrow.');
  assert.deepEqual(doneText(SET(ids, { [a.id]: 0, [b.id]: 0, [c.id]: 0 }), [a, b, c]), { head: 'Three to learn.', line: 'They come back tomorrow.' });
});
test('small numbers are words', () => {
  assert.equal(placeOf(2, 5), 'Second of five');
  assert.equal(placeOf(12, 14), '12 of 14');
  assert.equal(setName(5), 'Today\'s five');
  assert.equal(word(11), '11');
});

/* ---------- Training choices ---------- */
test('training choices start with five a day and the piece as a hint', () => {
  assert.deepEqual(prefs(store()), { moves: 5, hint: 'piece', sound: 'on' });
});
test('a choice is kept, and the others stay', () => {
  const s = store();
  setPref('moves', '10', s);
  assert.deepEqual(prefs(s), { moves: 10, hint: 'piece', sound: 'on' });
});
test('only the offered choices are taken', () => {
  const s = store();
  assert.equal(setPref('moves', 99, s).moves, 5);
  assert.deepEqual(setPref('nope', 1, s), prefs(s));
  assert.deepEqual(clean({ moves: '5', chances: 'always', hint: 'idea', extra: 1 }), { moves: 5, hint: 'idea', sound: 'on' });
  assert.deepEqual(clean(null), { moves: 5, hint: 'piece', sound: 'on' });
});
test('damaged or blocked storage falls back to the usual choices', () => {
  assert.equal(prefs(store({ 'tactics-trainer.prefs': '{' })).moves, 5);
  assert.equal(prefs(undefined).moves, 5);
  assert.equal(setPref('moves', 3, { getItem: () => null, setItem() { throw new Error('full'); } }).moves, 3);
});
test('a choice is drawn as buttons, with the current one pressed', () => {
  const html = segHtml('moves', 5);
  assert.equal((html.match(/<button/g) || []).length, 3);
  assert.match(html, /data-value="5" aria-pressed="true"/);
  assert.match(html, new RegExp(`aria-label="${CHOICES.moves.label}"`));
});

/* ---------- Games as graphs ---------- */
const LOSS = (bestWin, playedWin, o = {}) => P({ playedSan: 'a3', bestWin, playedWin, ...o });
test('the yellow line is the move that cost the most', () => {
  const a = LOSS(80, 60), b = LOSS(90, 30), c = LOSS(50, 40);
  assert.equal(costly([a, b, c]), b);
});
test('a small loss, a master\'s move and an empty game have no costly move', () => {
  assert.equal(costly([LOSS(52, 45)]), null);
  assert.equal(costly([LOSS(90, 10, { category: 'master' })]), null);
  assert.equal(costly([]), null);
  assert.equal(costly(), null);
});
test('of two equal losses the earlier one counts', () => {
  const late = LOSS(80, 50, { ply: 40 }), early = LOSS(80, 50, { ply: 10 });
  assert.equal(costly([late, early]), early);
});
test('a saved game gives its values, and where the costly move is', () => {
  const g = { curve: [[5, 50], [6, 55], [7, 80], [8, 30]] };
  assert.deepEqual(fromRecord(g, { moveNo: 7 }), { values: [50, 55, 80, 30], turn: 2 });
  assert.deepEqual(fromRecord(g), { values: [50, 55, 80, 30], turn: null });
  assert.deepEqual(fromRecord(g, { moveNo: 99 }).turn, null);
  assert.deepEqual(fromRecord({}), { values: [], turn: null });
});
test('when the costly move was your last, what it left is added', () => {
  assert.deepEqual(fromRecord({ curve: [[5, 50], [6, 80]] }, { moveNo: 6, playedWin: 3 }), { values: [50, 80, 3], turn: 1 });
});
test('the graph is always from White\'s side', () => {
  const g = { userColor: 'b', curve: [[5, 50], [6, 80]] };
  assert.deepEqual(fromRecord(g, { moveNo: 6, playedWin: 3 }), { values: [50, 20, 97], turn: 1 });
});
test('straight lines through every position, nothing smoothed', () => {
  assert.equal(outlines([50, 60, 20]).line, 'M0 50L500 40L750 50L1000 80'.replace('L750 50', 'L625 50'));
  assert.equal(outlines([50]), null);
});
test('white fills above the middle, black below, and they meet where the line crosses it', () => {
  const { white, black } = outlines([80, 20]);
  assert.equal(white, 'M0 50L0 20L500 50L1000 50L1000 50Z');
  assert.equal(black, 'M0 50L0 50L500 50L1000 80L1000 50Z');
});
test('values outside 0 to 100 stay in the box', () => {
  assert.equal(outlines([140, -5]).line, 'M0 0L500 50L1000 100');
});
test('the dot sits on the position the costly move left', () => {
  assert.deepEqual(dotAt([50, 60, 20, 30, 30], 1), { x: 50, y: 80 });
  assert.equal(dotAt([50, 60], null), null);
  assert.equal(dotAt([50, 60], 1), null);
});
test('the graph as HTML', () => {
  const html = graphHtml({ values: [50, 60, 20, 30], turn: 1, now: 0.5, id: 'x' });
  assert.match(html, /class="gg-turn" style="left:clamp\(9px,66.67%,calc\(100% - 9px\)\);top:80%"/);
  assert.match(html, /class="gg-now" style="left:50%"/);
  assert.match(html, /role="img" aria-label="White's winning chances/);
  assert.match(html, /class="gg-tip" hidden/);
  assert.doesNotMatch(graphHtml({ values: [50, 60] }), /gg-turn|gg-now|gg-tip/);
  assert.equal(graphHtml({ values: [50] }), '');
});

/* ---------- The moves of a game played earlier ---------- */
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const CC = { id: 'chesscom:u1', site: 'Chess.com', url: 'https://www.chess.com/game/live/7', user: 'Ann', userColor: 'b', date: Date.UTC(2026, 10, 30, 23) };
test('a Chess.com game is found in its month, whatever the time zone made of the date', async () => {
  const urls = [];
  const months = { '2026/11': [], '2026/12': [{ url: CC.url, uuid: 'u1', pgn: '1. e4 e5 1-0', end_time: CC.date / 1000, white: { username: 'Bo', result: 'win' }, black: { username: 'Ann', result: 'resigned' } }] };
  const g = await fetchGame(CC, { fetchFn: async (u) => { urls.push(u); return reply({ games: months[u.match(/games\/(.*)$/)[1]] }); } });
  assert.deepEqual([g.id, g.userColor, g.opponent, g.pgn], [CC.id, 'b', 'Bo', '1. e4 e5 1-0']);
  assert.deepEqual(urls.map((u) => u.slice(-7)), ['2026/11', '2026/12']);
});
test('a game that is gone says so', async () => {
  await assert.rejects(fetchGame(CC, { fetchFn: async () => reply({ games: [] }) }), /not saved/);
  await assert.rejects(fetchGame(CC, { fetchFn: async () => reply({}, 404) }), /could not be found/);
  await assert.rejects(fetchGame(CC, { fetchFn: async () => reply({}, 429) }), /busy/);
  await assert.rejects(fetchGame({ id: 'pgn:1' }, { fetchFn: async () => reply({}) }), /moves of this game are not saved/);
});
test('a Lichess game is asked for by its id', async () => {
  let url;
  await fetchGame({ id: 'lichess:abcd1234', userColor: 'w' }, { fetchFn: async (u) => { url = u; return reply({ id: 'abcd1234', pgn: '1. d4 *', players: { white: { user: { name: 'Ann' } }, black: { user: { name: 'Bo' } } } }); } }).catch(() => {});
  assert.match(url, /^https:\/\/lichess\.org\/game\/export\/abcd1234\?/);
});

/* ---------- Practice ---------- */
test('Practice has three ways in, Puzzles the rest, each with a board', async () => {
  globalThis.localStorage ??= store();
  const { practiceRows, rowHtml } = await import('../js/practice-view.js');
  const { mine, ...rows } = practiceRows({ puzzles: [] });
  assert.ok(mine.text && mine.cta);
  assert.deepEqual(Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.map((c) => c.key)])), { three: ['puzzles', 'openings', 'endgames'], games: ['threats', 'finish', 'library'], others: ['level', 'masters', 'survival'] });
  for (const c of Object.values(rows).flat()) { assert.match(c.href, /^#/); assert.match(c.board, /class="mini/); assert.ok(c.title && c.text); assert.match(rowHtml(c), /^<a class="pr-row"/); }
});
const spare = (o) => P({ fen: '4k3/8/8/8/8/8/8/4K2R w - - 0 1', userColor: 'w', ...o });
test('it counts the moves still to find', async () => {
  const { practiceRows } = await import('../js/practice-view.js');
  assert.equal(practiceRows({ puzzles: [spare(), spare()] }).three[0].text, '2 to find');
  assert.equal(practiceRows({ puzzles: [spare({ solved: 1, box: 5, attempts: 1 })] }).three[0].text, 'Every one found');
});
test('at the top is one thing to do: find your games, then your own moves, then an endgame', async () => {
  const { practiceTop } = await import('../js/practice-view.js');
  assert.equal(practiceTop({}).cta, 'Add my games');
  const own = practiceTop({ puzzles: [spare(), spare()] });
  assert.match(own.title, /^2 moves still to find$/);
  assert.equal(own.set.ids.length, 2);
  assert.match(practiceTop({ puzzles: [spare({ solved: 1, box: 5, attempts: 1 })] }).href, /^#endgames\/./);
});
test('a kind of move that keeps getting away comes first', async () => {
  const { practiceTop } = await import('../js/practice-view.js');
  const list = [1, 2, 3].map(() => spare({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], attempts: 1, solved: 0, box: 0 }));
  const top = practiceTop({ puzzles: list });
  assert.match(top.title, /^Work on checkmates$/);
  assert.deepEqual(top.set.ids.sort(), list.map((p) => p.id).sort());
  assert.equal(top.boards.length, 3);
});
test('a master game you have started is the one to go on with', async () => {
  const { masterNext } = await import('../js/practice-view.js');
  const games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const at = (m) => (g) => m[g.id];
  const none = { found: 0, total: 3 }, some = { found: 1, total: 3 }, all = { found: 3, total: 3 };
  assert.deepEqual(masterNext(games, at({ a: none, b: some, c: none })), { game: games[1], started: true });
  assert.deepEqual(masterNext(games, at({ a: all, b: none, c: none })), { game: games[1], started: false });
  assert.equal(masterNext(games, at({ a: all, b: all, c: all })).game, games[0]);
});

/* ---------- Moves played on another page ---------- */
test('a move of the set solved on the Games page counts for today', () => {
  const s = store();
  const list = [P(), P()];
  todaySet(list, { n: 2, now: NOW, storage: s });
  Object.assign(list[0], { attempts: 1, solved: 1, box: 1, last: NOW + 1000 });
  const set = todaySet(list, { n: 2, now: NOW + 2000, storage: s });
  assert.deepEqual([set.done, set.found, set.left], [1, 1, [list[1].id]]);
});
test('and one missed there counts as missed', () => {
  const s = store();
  const list = [P()];
  todaySet(list, { n: 1, now: NOW, storage: s });
  Object.assign(list[0], { attempts: 1, box: 0, last: NOW + 1000 });
  const set = todaySet(list, { n: 1, now: NOW + 2000, storage: s });
  assert.deepEqual([set.finished, set.found, set.res[list[0].id]], [true, 0, 0]);
});
test('a move played on an earlier day still waits', () => {
  const s = store();
  const list = [P({ attempts: 1, box: 0, last: NOW - 3 * 86400000 })];
  assert.equal(todaySet(list, { n: 1, now: NOW, storage: s }).left.length, 1);
});

test('the costly move is told in plain words', () => {
  const say = (bestWin, playedWin) => costWords({ bestWin, playedWin });
  assert.equal(say(71, 58), 'let the win slip');
  assert.equal(say(90, 12), 'turned a winning position into a losing one');
  assert.equal(say(95, 70), 'gave back part of your lead');
  assert.equal(say(50, 20), 'gave away an even position');
  assert.equal(say(60, 45), 'gave up some ground');
  assert.equal(say(30, 5), 'made a bad position worse');
});
test('the words for the costly move never carry a number', () => {
  for (let a = 0; a <= 100; a += 5) for (let b = 0; b <= a; b += 5) assert.match(costWords({ bestWin: a, playedWin: b }), /^[a-z ]+$/);
});
