// Friends and brilliant moves: which moves count, how a friend's move becomes a puzzle, the words,
// and the calls to the database (who may see what is checked on a real one in test/database.mjs).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { CLASSICS } from '../js/masters.js';
import { nodeEngine } from './node-engine.mjs';
import { analyzeGameFull, brilliantIn, longLook, screenGame, DEFAULTS } from '../js/analyzer.js';
import { checkBrilliant, findBrilliant, BRILLIANT } from '../js/brilliant.js';
import { person, friendPuzzle, readPage, toFind, foundLine, doneLine, newsText, feedText, FRIEND_ERRORS } from '../js/friends.js';
import { sayFor } from '../js/winbar.js';
import { playersHtml } from '../js/players.js';
import { Cloud, syncOnce } from '../js/cloud.js';
import { fakeSupabase } from './fake-supabase.mjs';

globalThis.localStorage ||= (() => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
const store = await import('../js/store.js');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const engine = await nodeEngine();
after(() => { engine.terminate(); setTimeout(() => process.exit(), 100).unref(); });
const movesOf = (fen, line) => { const c = new Chess(fen); line.split(' ').forEach((s) => c.move(s)); return c.history({ verbose: true }); };
// Polugaevsky against Nezhmetdinov, 1958: 24...Rxf4 gives up the queen.
const NEZH = 'r5k1/ppp2r1p/3p3b/3Pn3/1n2PPp1/1P2K1P1/PBB1N2q/R2Q3R b - - 2 24';
const look = longLook(engine, { cfg: { ...DEFAULTS, confirmNodes: 100000 } });

/* ---------- Which moves ---------- */
test('a famous queen sacrifice is brilliant, and kept with its follow-up', async () => {
  const b = await checkBrilliant(movesOf(NEZH, 'Rxf4'), 0, look);
  assert.equal(b.san, 'Rxf4');
  assert.equal(b.solution[0], 'f7f4');
  assert.ok(b.win >= 45 && b.win < 100, `${b.win}`);
  assert.deepEqual([b.ply, b.moveNo, b.fen, b.lastMove], [0, 24, NEZH, null]);
});
test('the whole search finds it too, for the side that played it only', async () => {
  const moves = movesOf(NEZH, 'Rxf4 Rxh2 Rf3+'), fens = [...moves.map((m) => m.before), moves.at(-1).after];
  const screen = await screenGame(fens, 0, engine, { nodes: 20000 });
  assert.deepEqual((await findBrilliant(moves, 'b', screen, look)).map((b) => b.san).slice(0, 1), ['Rxf4']);
  assert.deepEqual(await findBrilliant(moves, 'w', screen, look), []);
});
// A made-up engine: no search, only the numbers.
const LEGAL = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5'; // Legal's mate: 5. Nxe5
const says = (best, before, reply, afterWin) => async (fen, n) => (n === 2 ? { win: before, lines: [{ pv: [best], cp: 0, win: before }, { pv: ['e1g1'], cp: 0, win: 50 }] } : { win: afterWin, lines: [{ pv: reply, cp: 0, win: afterWin }] });
const TAKES = ['g4d1', 'c4f7', 'e8e7', 'c3d5'];
test('a sacrifice counts when it is sound, and not once the game is won', async () => {
  const moves = movesOf(LEGAL, 'Nxe5');
  assert.equal((await checkBrilliant(moves, 0, says('f3e5', 80, TAKES, 20)))?.san, 'Nxe5');
  assert.equal(await checkBrilliant(moves, 0, says('f3e5', 95, TAKES, 5)), null, 'already winning');
  assert.equal(await checkBrilliant(moves, 0, says('e1g1', 80, TAKES, 40)), null, 'a better move was there');
  assert.equal(await checkBrilliant(moves, 0, says('f3e5', 80, ['a7a6'], 20)), null, 'nobody takes it');
});
test('a king stepping out of check is nothing to find, whatever it loses', async () => {
  const moves = movesOf('4k3/pp6/2p2p2/P5NP/3bp1P1/4R3/1P6/6K1 w - - 1 32', 'Kf2');
  let asked = 0;
  assert.equal(await checkBrilliant(moves, 0, async () => { asked++; }), null);
  assert.equal(asked, 0);
});
test('moves that can not be brilliant are not searched again', async () => {
  const moves = movesOf(LEGAL, 'Nxe5 Bxd1 Bxf7+');
  const count = async (win, pv, opts) => { let n = 0; await findBrilliant(moves, 'w', { win, pv }, async (f, k) => { n++; return says('f3e5', 80, TAKES, 20)(f, k); }, opts); return n; };
  assert.ok(await count([80, 20, 80, 20], [null, TAKES]) >= 2);
  assert.equal(await count([80, 60, 80, 60], [null, TAKES]), 0, 'it lost too much');
  assert.equal(await count([99, 1, 99, 1], [null, TAKES]), 0, 'already won');
  assert.equal(await count([80, 20], [null, ['a7a6']]), 0, 'nothing was given up');
  assert.equal(await count([], []), 0, 'no numbers');
  assert.equal(await count([80, 20, 80, 20], [null, TAKES], { openingPly: 3 }), 0, 'book moves are not yours');
  assert.equal(BRILLIANT.perGame, 3);
});
const { moves: PGN } = CLASSICS.find((g) => g.id === 'polugaevsky-nezhmetdinov');
const cfg = { ...DEFAULTS, screenNodes: 20000, depth: 10 };
test('an import keeps your brilliant move with the game, or that there was none', async () => {
  const g = { id: 'x', pgn: PGN, userColor: 'b' };
  const { summary } = await analyzeGameFull(g, engine, { cfg });
  assert.deepEqual(summary.brilliant.map((b) => b.san), ['Rxf4']);
  assert.equal((await analyzeGameFull({ ...g, userColor: 'w' }, engine, { cfg })).summary.brilliant, false);
  assert.deepEqual((await brilliantIn(g, engine, { cfg })).map((b) => b.ply), [47], 'an older game can be looked through later');
  assert.deepEqual(await brilliantIn({ pgn: '*', userColor: 'w' }, engine), []);
});
test('it is found in a game that came with its own evaluations, and without the quick screen', async () => {
  const g = { id: 'x', pgn: PGN, userColor: 'b' };
  assert.deepEqual((await analyzeGameFull({ ...g, evals: Array(80).fill({ eval: 20 }) }, engine, { cfg })).summary.brilliant.map((b) => b.san), ['Rxf4']);
  assert.deepEqual((await analyzeGameFull(g, engine, { cfg: { ...cfg, screen: false } })).summary.brilliant.map((b) => b.san), ['Rxf4']);
});
test('analyzing a game again never loses one', () => {
  const [a, b, a2] = [{ ply: 10, win: 60 }, { ply: 20 }, { ply: 10, win: 70 }];
  assert.deepEqual(store.keepBrilliant([a], false), [a]);
  assert.deepEqual(store.keepBrilliant([b], [a]), [a, b]);
  assert.deepEqual(store.keepBrilliant([a], [a2]), [a2]);
  assert.equal(store.keepBrilliant(undefined, false), false);
  store.addGame('k1', [], { found: [], brilliant: [a] });
  store.addGame('k1', [], { found: [], brilliant: false });
  assert.deepEqual(store.game('k1').brilliant, [a]);
  store.addGame('k2', [], { found: [], brilliant: false });
  store.addGame('k2', [], { found: [], brilliant: [b] });
  assert.deepEqual(store.game('k2').brilliant, [b]);
  store.addGame('k3', [], { found: [] });
  assert.ok(!('brilliant' in store.game('k3')));
});

/* ---------- A friend's move as a puzzle ---------- */
const F = [{ id: 'f1', names: [{ site: 'chesscom', user: 'Finn' }, { site: 'lichess', user: 'finn_li' }] }];
const row = (o = {}) => ({ friend: 'f1', site: 'Chess.com', date: Date.UTC(2026, 11, 20), side: 'w', user: 'Finn', user_elo: 1500, opponent: 'Rival', opponent_elo: 1520, time_class: 'blitz', time_control: '180+2',
  fen: LEGAL, solution: ['f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'], last_move: 'g7g6', move_no: 5, win: 88, mate: null, ...o });
const people = [person(F[0])];
const p = friendPuzzle(row(), people);
test('it opens on Train under the name of the friend', () => {
  assert.deepEqual([p.by, p.opponent, p.userColor, p.bestSan, p.community, p.bestWin, p.moveNo], ['Finn', 'Rival', 'w', 'Nxe5', true, 88, 5]);
  assert.match(p.id, /^friend:/);
  assert.equal(p.players.w.name, 'Finn');
  assert.equal(friendPuzzle(row({ side: 'b', fen: NEZH, solution: ['f7f4'], last_move: null }), people).players.b.name, 'Finn');
});
test('before it is solved nothing gives the move or the position away', () => {
  const text = [foundLine(p), sayFor(p), playersHtml(p, { done: false, esc: String }), feedText([p])].join(' ');
  assert.doesNotMatch(text, /Nxe5|88|win|sacrifice|better|1500|1520/i);
  assert.match(foundLine(p), /^Finn found a brilliant move here\. Can you\?$/);
  assert.equal(sayFor(p), 'White to move');
});
test('after it the move is named', () => {
  assert.equal(sayFor(p, { done: true, cls: 'ok' }), 'Nxe5 is brilliant');
  assert.equal(sayFor(p, { done: true, cls: 'ok', mate: true }), 'Nxe5 is brilliant', 'not "is checkmate" when the mate comes moves later');
  assert.equal(sayFor(p, { done: true, cls: 'ok', alt: 'O-O' }), 'O-O is the move');
  assert.equal(sayFor(p, { done: true, cls: 'no' }), 'It was Nxe5');
  assert.equal(doneLine(p), 'Finn played Nxe5 in the game.');
});
test('nothing a friend\'s browser wrote is trusted', () => {
  for (const bad of [{ fen: 'x' }, { fen: null }, { solution: [] }, { solution: ['f3f8'] }, { solution: 'f3e5' }, { side: 'b' }, { win: null }, { win: '88' }, { win: 400 }, { friend: 'other' }]) assert.equal(friendPuzzle(row(bad), people), null, JSON.stringify(bad));
  const odd = friendPuzzle(row({ user: '<img src=x>', opponent: { a: 1 }, date: 'soon', user_elo: 'x', last_move: '<b>', time_class: 5 }), people);
  assert.equal(odd.players, null);
  assert.deepEqual([odd.date, odd.lastMove, odd.opponent, odd.by], [null, null, null, 'Finn']);
  assert.equal(friendPuzzle(null, people), null);
});
test('names are checked, and Chess.com comes first', () => {
  assert.deepEqual([people[0].name, people[0].names.length], ['Finn', 2]);
  assert.equal(person({ id: 'x', names: [{ site: 'chesscom', user: '<b>' }, { site: 'evil', user: 'me' }] }).name, 'A player');
  assert.equal(person({ names: [] }), null);
  assert.equal(person(null), null);
});
test('the page: newest first, each once, with what you solved', () => {
  const second = row({ date: Date.UTC(2026, 11, 22), fen: NEZH, side: 'b', solution: ['f7f4'], last_move: null });
  const page = readPage({ friends: F, asking: [{ id: 'a', names: [] }], sent: [], moves: [row(), row(), second, { fen: 'junk' }] }, { [p.id]: { attempts: 2, solved: 1 } });
  assert.deepEqual(page.moves.map((m) => m.bestSan), ['Rxf4', 'Nxe5']);
  assert.deepEqual(toFind(page.moves).map((m) => m.bestSan), ['Rxf4']);
  assert.equal(feedText(page.moves), '1 still to find.');
  assert.equal(feedText(page.moves.slice(1)), 'You have found them all.');
  assert.deepEqual(readPage(null), { friends: [], asking: [], sent: [], moves: [] });
  assert.deepEqual(readPage({ friends: 'x', moves: 5 }), { friends: [], asking: [], sent: [], moves: [] });
});
test('Today tells of a request first, then of moves you have not tried', () => {
  assert.deepEqual(newsText({ asking: [1], moves: [{ attempts: 0 }] }), { n: 1, text: 'friend request' });
  assert.deepEqual(newsText({ asking: [], moves: [{ attempts: 0 }, { attempts: 0 }, { attempts: 1 }] }), { n: 2, text: 'brilliant moves by friends' });
  assert.equal(newsText({ asking: [], moves: [{ attempts: 1 }] }), null);
});

/* ---------- The calls ---------- */
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
async function player(sb, email, site, user) {
  const c = new Cloud({ cfg: { url: 'https://x.supabase.co', key: 'k' }, fetchFn: sb.fetch, storage: box() });
  await c.signUp(email, 'secret1');
  if (user) sb.connect(c.user.id, site, user);
  return c;
}
test('asking, saying yes, and seeing the move', async () => {
  const sb = fakeSupabase();
  const ann = await player(sb, 'a@x.io', 'chesscom', 'Ann'), finn = await player(sb, 'f@x.io', 'chesscom', 'Finn');
  await finn.push('user_games', [{ id: 'g', data: { site: 'Chess.com', user: 'Finn', opponent: 'Rival', userColor: 'w', date: 5, brilliant: [{ fen: LEGAL, solution: ['f3e5'], win: 88, moveNo: 5 }] } }]);
  assert.equal((await ann.friends('ask_friend', { which: 'chesscom', player: 'finn' })).sent.length, 1);
  assert.equal((await ann.friends()).moves.length, 0);
  const { asking } = await finn.friends();
  await finn.friends('answer_friend', { which: asking[0].id, yes: true });
  assert.deepEqual(readPage(await ann.friends()).moves.map((m) => m.bestSan), ['Nxe5']);
});
test('what goes wrong is said in plain words', async () => {
  const sb = fakeSupabase();
  const ann = await player(sb, 'a@x.io', 'chesscom', 'Ann'), none = await player(sb, 'n@x.io');
  await assert.rejects(ann.friends('ask_friend', { which: 'chesscom', player: 'nobody' }), { code: 'no_player', message: FRIEND_ERRORS.no_player });
  await assert.rejects(ann.friends('ask_friend', { which: 'chesscom', player: 'ann' }), { code: 'yourself' });
  await assert.rejects(none.friends('ask_friend', { which: 'chesscom', player: 'ann' }), { code: 'no_account' });
  sb.noFriends = true;
  await assert.rejects(ann.friends(), { code: 'off', message: 'Friends are not turned on for this site yet.' });
});
test('every answer of the database has its words, and the site and the SQL name the same calls', () => {
  const sql = read('supabase/friends.sql');
  const codes = [...new Set([...sql.matchAll(/\{"error": "(\w+)"\}/g)].map((m) => m[1]))].sort();
  assert.deepEqual(codes, Object.keys(FRIEND_ERRORS).sort());
  for (const m of read('js/friends-view.js').matchAll(/act\('(\w+)'/g)) assert.match(sql, new RegExp(`function public\\.${m[1]}\\(`));
});
test('a brilliant move travels with the game to the account', async () => {
  const sb = fakeSupabase();
  const ann = await player(sb, 'a@x.io', 'chesscom', 'Ann');
  store.addGame('t1', [], { found: [], user: 'Ann', brilliant: [{ ply: 10 }] });
  await syncOnce(ann, store);
  assert.deepEqual(sb.tables.user_games.find((g) => g.id === 't1').data.brilliant, [{ ply: 10 }]);
});
test('American spelling, and one yellow button at a time', () => {
  for (const f of ['js/friends.js', 'js/friends-view.js', 'js/brilliant.js', 'supabase/friends.sql']) assert.doesNotMatch(read(f), /\b(colour|practise|favourite|centre|defence|analyse[sd]|cancelled)\b/i, f);
  assert.match(read('js/friends-view.js'), /classList\.toggle\('primary', !p\.friends\.length\)/);
});
