// What masters play here: which games count, the packed file, and the words about a move.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';
import { RULES, isMasterGame, thinkingTime, packPositions, readMasters, loadMasters, mastersAt, rankOf, mainMoves, mainText, moveWords, pickReply, percent } from '../js/master-moves.js';
import { fileOf, readGames } from '../js/master-games.js';
import { mastersHtml, creditHtml, isAsked, HIDDEN } from '../js/master-table.js';

const START = new Chess().fen();
const after = (...sans) => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c.fen(); };
const dbOf = (rows, opts = { minGames: 1, minMove: 1 }) => {
  const map = new Map(rows.map(([fen, moves]) => [positionKey(fen), new Map(Object.entries(moves))]));
  const { packed } = packPositions(map, opts);
  return readMasters({ games: 100, from: 2020, to: 2026, rating: 2300, positions: packed });
};
const db = dbOf([[START, { e2e4: [30, 20, 10], d2d4: [10, 15, 5], g1f3: [4, 3, 2], a2a3: [0, 0, 1] }]]);
const raw = JSON.parse(fs.readFileSync(new URL('../data/openings/masters.json', import.meta.url), 'utf8'));
const real = readMasters(raw);

/* ---------- Who counts ---------- */
const game = (o = {}) => ({ WhiteElo: '2400', BlackElo: '2350', Result: '1-0', TimeControl: '90+30', Event: 'Open', ...o });
test('a game counts when both players are rated high enough', () => {
  assert.equal(isMasterGame(game()), true);
  assert.equal(isMasterGame(game({ WhiteElo: '2300', BlackElo: '2300' })), true);
  assert.equal(isMasterGame(game({ BlackElo: '2299' })), false);
  assert.equal(isMasterGame(game({ WhiteElo: '1800' })), false);
});
test('online speed chess is blitz, whatever the tags leave out', () => assert.equal(isMasterGame(game({ TimeControl: undefined, BroadcastName: 'Chess.com Speed Chess Championship 2022' })), false));
test('a player without a rating does not count, title or not', () => {
  assert.equal(isMasterGame(game({ WhiteElo: undefined, WhiteTitle: 'GM' })), false);
  assert.equal(isMasterGame(game({ BlackElo: '' })), false);
});
test('computers and online ratings are left out', () => {
  assert.equal(isMasterGame(game({ WhiteElo: '3550', BlackElo: '3540' })), false);
  assert.equal(isMasterGame(game({ WhiteTitle: 'BOT' })), false);
});
test('only finished games of standard chess from the usual start', () => {
  assert.equal(isMasterGame(game({ Result: '*' })), false);
  assert.equal(isMasterGame(game({ Variant: 'Chess960' })), false);
  assert.equal(isMasterGame(game({ Variant: 'Standard' })), true);
  assert.equal(isMasterGame(game({ FEN: '4k3/8/8/8/8/8/8/4K3 w - - 0 1' })), false);
});
test('blitz does not count, rapid does', () => {
  assert.equal(isMasterGame(game({ Event: 'World Blitz Championship' })), false);
  assert.equal(isMasterGame(game({ TimeControl: '180+2' })), true, '180+2 is read as minutes: a plain number under 200 is');
  assert.equal(isMasterGame(game({ TimeControl: '300+2' })), false);
  assert.equal(isMasterGame(game({ TimeControl: '900+10' })), true);
  assert.equal(isMasterGame(game({ TimeControl: '5+3' })), false);
  assert.equal(isMasterGame(game({ TimeControl: undefined })), true);
});
test('time controls are read in minutes and in seconds', () => {
  assert.equal(thinkingTime('90+30'), 6600);
  assert.equal(thinkingTime('5400+30'), 6600);
  assert.equal(thinkingTime('G/90;+30'), 6600);
  assert.equal(thinkingTime('15 + 10'), 1300);
  assert.equal(thinkingTime('40/7200:3600'), 2400);
  assert.equal(thinkingTime(''), null);
  assert.equal(thinkingTime('?'), null);
});

/* ---------- The packed file ---------- */
test('a position comes back with its moves, the most played first', () => {
  const here = mastersAt(db, START);
  assert.equal(here.games, 100);
  assert.deepEqual(here.moves.map((m) => [m.san, m.games]), [['e4', 60], ['d4', 30], ['Nf3', 9], ['a3', 1]]);
  assert.deepEqual([here.moves[0].white, here.moves[0].draw, here.moves[0].black], [30, 20, 10]);
});
test('shares and points: a draw counts half, for the side that moves', () => {
  const [e4] = mastersAt(db, START).moves;
  assert.equal(e4.share, 0.6);
  assert.equal(e4.points, 67);
  const black = mastersAt(dbOf([[after('e4'), { c7c5: [2, 2, 6] }]]), after('e4'));
  assert.equal(black.moves[0].points, 70);
});
test('the move counters and the move order do not matter', () => {
  assert.equal(mastersAt(db, START.replace('0 1', '4 9')).games, 100);
  const one = after('e4', 'e6', 'd4', 'd5'), two = after('d4', 'd5', 'e4', 'e6');
  const d = dbOf([[one, { b1c3: [3, 3, 3] }]]);
  assert.equal(positionKey(one.replace(/ \S+ \d+ \d+$/, ' - 0 1')) === positionKey(two.replace(/ \S+ \d+ \d+$/, ' - 0 1')), true);
  assert.equal(mastersAt(d, one).moves[0].san, 'Nc3');
});
test('an unknown position gives nothing', () => {
  assert.equal(mastersAt(db, after('a3')), null);
  assert.equal(mastersAt(null, START), null);
});
test('rare positions and one-off moves are dropped, but their games still count in the total', () => {
  const d = dbOf([[START, { e2e4: [4, 3, 2], a2a3: [0, 0, 1] }], [after('a3'), { e7e5: [1, 0, 0] }]], { minGames: 8, minMove: 2 });
  assert.equal(mastersAt(d, after('a3')), null);
  const here = mastersAt(d, START);
  assert.deepEqual(here.moves.map((m) => m.san), ['e4']);
  assert.equal(here.games, 10);
  assert.equal(here.moves[0].share, 0.9);
});
test('castling and promotion survive the packing', () => {
  const castle = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
  assert.equal(mastersAt(dbOf([[castle, { e1g1: [1, 1, 1] }]]), castle).moves[0].san, 'O-O');
});
test('the file loads once, and again after a failure', async () => {
  let n = 0;
  await assert.rejects(loadMasters(async () => { n++; return { ok: false }; }));
  const got = await loadMasters(async () => { n++; return { ok: true, json: async () => raw }; });
  assert.equal(got.games, raw.games);
  await loadMasters(async () => { n++; });
  assert.equal(n, 2);
});

/* ---------- Words ---------- */
test('a move is a main one, a rare one or new', () => {
  const here = mastersAt(db, START);
  assert.deepEqual(['e2e4', 'd2d4', 'g1f3', 'h2h4'].map((u) => rankOf(here, u)), ['main', 'main', 'played', 'new']);
  assert.equal(rankOf(null, 'e2e4'), null);
});
test('the most played move is always a main one, however thin the spread', () => {
  const here = mastersAt(dbOf([[START, Object.fromEntries(['e2e4', 'd2d4', 'g1f3', 'c2c4', 'b2b3', 'g2g3', 'f2f4', 'b1c3', 'e2e3', 'd2d3', 'a2a3', 'h2h3'].map((u) => [u, [1, 0, 0]]))]]), START);
  assert.equal(mainMoves(here).length, 1);
});
test('percentages never say 0% for a move that was played', () => {
  assert.equal(percent(0.004), 'under 1%');
  assert.equal(percent(0.62), '62%');
});
test('the sentence about a move', () => {
  const here = mastersAt(db, START);
  assert.equal(moveWords(here, 'e2e4'), 'Masters play this most often here, in 60% of games.');
  assert.equal(moveWords(here, 'd2d4'), 'Masters play this in 30% of games here.');
  assert.equal(moveWords(here, 'g1f3'), 'Masters rarely play this (9% of games). They choose e4 (60%) or d4 (30%).');
  assert.equal(moveWords(here, 'h2h4'), 'Masters hardly ever play this. They choose e4 (60%) or d4 (30%).');
  assert.equal(moveWords(null, 'h2h4'), '');
});
test('a move they all play is not given as a number', () => assert.equal(moveWords(mastersAt(dbOf([[START, { e2e4: [50, 40, 9], d2d4: [1, 0, 0] }]]), START), 'e2e4'), 'Masters nearly always play this here.'));
test('while the answer must stay hidden, the sentence names no other move', () => {
  assert.equal(moveWords(mastersAt(db, START), 'h2h4', { free: false }), 'Masters hardly ever play this.');
});
test('replies come as often as masters choose them, rare ones never', () => {
  const here = mastersAt(db, START);
  assert.equal(pickReply(here, () => 0).san, 'e4');
  assert.equal(pickReply(here, () => 0.66).san, 'e4');
  assert.equal(pickReply(here, () => 0.67).san, 'd4');
  assert.equal(pickReply(here, () => 0.9999).san, 'd4');
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const n = { e4: 0, d4: 0 };
  for (let i = 0; i < 3000; i++) n[pickReply(here, random).san]++;
  assert.ok(Math.abs(n.e4 / 3000 - 2 / 3) < 0.03, `${n.e4}`);
});

/* ---------- The table ---------- */
test('the table shows each move with how it ended, as buttons or as plain text', () => {
  const html = mastersHtml(db, START, { asked: new Set() });
  assert.match(html, /data-master="e2e4"[^>]*>e4</);
  assert.match(html, /White won 50%, 33% drawn, Black won 17%/);
  assert.match(html, /100 master games from this position/);
  assert.doesNotMatch(mastersHtml(db, START, { asked: new Set(), play: false }), /<button/);
});
test('it names no move in a position you still have to solve', () => {
  const asked = new Set([positionKey(START)]);
  assert.equal(isAsked(START.replace('0 1', '3 7'), asked), true);
  const html = mastersHtml(db, START, { asked });
  assert.ok(html.includes(HIDDEN));
  assert.doesNotMatch(html, /e4|d4|<table/);
});
test('it says so when there is nothing to show', () => assert.match(mastersHtml(db, after('a3'), { asked: new Set() }), /Too few master games/));
test('the credit names Lichess, the license, and who counts as a master', () => {
  const html = creditHtml(db);
  assert.match(html, /lichess\.org\/broadcast/);
  assert.match(html, /creativecommons\.org\/licenses\/by-sa\/4\.0/);
  assert.match(html, /rated 2300 or higher/);
  assert.match(html, /href="data\/openings\/masters\.json"/);
});

/* ---------- The real file ---------- */
test('the file carries its source, license and what was changed', () => {
  assert.match(raw.source, /lichess\.org\/broadcast/);
  assert.match(raw.license, /CC BY-SA 4\.0/);
  assert.match(raw.changes, /rated 2300/);
  assert.equal(raw.rating, RULES.rating);
});
test('it holds thousands of positions from thousands of games, and stays small', () => {
  assert.ok(raw.games > 5000, `${raw.games} games`);
  assert.ok(raw.count > 1000, `${raw.count} positions`);
  assert.equal(real.at.size, raw.count);
  assert.ok(fs.statSync(new URL('../data/openings/masters.json', import.meta.url)).size < 3e6);
});
test('the first move: e4 and d4 lead, and every move adds up', () => {
  const here = mastersAt(real, START);
  assert.deepEqual(here.moves.slice(0, 2).map((m) => m.san).sort(), ['d4', 'e4']);
  assert.ok(here.games <= raw.games && here.games > raw.games * 0.98);
  for (const m of here.moves) assert.equal(m.white + m.draw + m.black, m.games);
});
// Each of these is a main road: a master database without them would be broken.
for (const [line, want] of [
  ['e4 c5', 'Nf3'], ['e4 e5', 'Nf3'], ['e4 e5 Nf3', 'Nc6'], ['e4 e5 Nf3 Nc6', 'Bb5'], ['e4 e5 Nf3 Nc6 Bb5', 'a6'], ['e4 e5 Nf3 Nc6 Bb5 a6', 'Ba4'],
  ['e4 c6', 'd4'], ['e4 c6 d4', 'd5'], ['e4 e6', 'd4'], ['e4 e6 d4', 'd5'], ['d4 d5', 'c4'], ['d4 Nf6', 'c4'], ['d4 Nf6 c4', 'e6'], ['d4 Nf6 c4 g6', 'Nc3'],
  ['e4 c5 Nf3 d6', 'd4'], ['e4 c5 Nf3 d6 d4', 'cxd4'], ['e4 c5 Nf3 d6 d4 cxd4', 'Nxd4'], ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6', 'Nc3'], ['d4 Nf6 c4 e6 Nc3', 'Bb4'], ['e4 d5', 'exd5'],
]) test(`after ${line}, masters play ${want}`, () => assert.ok(mainMoves(mastersAt(real, after(...line.split(' '))), 9).some((m) => m.san === want)));
test('every stored move is legal where it is stored, along the main roads', () => {
  const walk = (fen, depth) => {
    const row = real.at.get(positionKey(fen));
    if (!row || !depth) return;
    const here = mastersAt(real, fen);
    assert.equal(here.moves.length, (row.split(' ').length - 1) / 2, fen);
    for (const m of here.moves.slice(0, 3)) walk(m.after, depth - 1);
  };
  walk(START, 6);
});

/* ---------- The build tool ---------- */
test("the build tool reads Lichess's packed files, which come in parts, and counts a game once", { skip: !zlib.zstdCompressSync && 'needs Node 22.15' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masters-'));
  const pgn = (white, result) => `[Event "Open"]\n[White "One, ${white}"]\n[Black "Zo\u00eb Two"]\n[Result "${result}"]\n[Date "2025.01.02"]\n[WhiteElo "2400"]\n[BlackElo "2400"]\n[TimeControl "90+30"]\n[BroadcastName "Cup 2025"]\n[GameURL "https://lichess.org/broadcast/cup/round-1/abcd1234/game000${white.at(-1)}"]\n\n`
    + `1. e4 { [%clk 1:30:00] } 1... e5 2. Nf3! (2. f4 exf4) 2... Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 ${result}\n\n`;
  const text = Buffer.from([...Array(9)].map((_, i) => pgn('ABCDEFGHI'[i], i < 5 ? '1-0' : i < 7 ? '1/2-1/2' : '0-1')).join('') + pgn('A', '1-0'));
  // Cut in the middle of a game, with the note Lichess's files have before each part.
  const parts = [text.subarray(0, 700), text.subarray(700)].flatMap((t) => {
    const packed = zlib.zstdCompressSync(t), note = Buffer.alloc(12);
    note.writeUInt32LE(0x184D2A50, 0); note.writeUInt32LE(4, 4); note.writeUInt32LE(packed.length, 8);
    return [note, packed];
  });
  fs.writeFileSync(path.join(dir, 'a.pgn.zst'), Buffer.concat(parts));
  const out = path.join(dir, 'masters.json');
  execFileSync(process.execPath, [fileURLToPath(new URL('../tools/build-master-moves.mjs', import.meta.url)), dir, dir]);
  const made = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.deepEqual([made.games, made.from, made.to, made.count], [9, 2025, 2025, 10]);
  const [m, ...rest] = mastersAt(readMasters(made), after('e4', 'e5')).moves;
  assert.deepEqual([m.san, m.white, m.draw, m.black, rest.length], ['Nf3', 5, 2, 2, 0]);
  const key = positionKey(after('e4', 'e5'));
  const named = readGames(JSON.parse(fs.readFileSync(path.join(dir, 'games', `${fileOf(key)}.json`), 'utf8')), key);
  assert.deepEqual([named.length, named[0]], [3, { white: 'A One', black: 'Zo\u00eb Two', year: 2025, result: '1-0', event: 'Cup', id: 'abcd1234/game000A' }]);
  fs.rmSync(dir, { recursive: true });
});
