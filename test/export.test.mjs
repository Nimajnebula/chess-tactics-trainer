// PGN export and Lichess / Chess.com analysis links.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../js/vendor/chess.js';
import {
  puzzleToPgn, puzzlesToPgn, puzzleTitle, selectPuzzles, chunks, pgnDate,
  lichessAnalysisUrl, chessComAnalysisUrl, exportFileName, LICHESS_STUDY_MAX,
} from '../js/export.js';

// Legal's mate position from the e2e test: White to move, Bxf7+ wins.
const LEGAL = 'r2qkbnr/ppp2ppp/2np4/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R w KQkq - 0 6';
const mine = (o = {}) => ({
  id: 'g1#10', gameId: 'g1', site: 'Chess.com', gameUrl: 'https://www.chess.com/game/live/1',
  date: Date.UTC(2026, 11, 16), opponent: 'Rival', userColor: 'w', moveNo: 6, fen: LEGAL,
  category: 'missed_win', themes: ['Fork'], solution: ['c4f7', 'e8e7', 'c3d5'],
  bestSan: 'Bxf7+', playedSan: 'Nxg4', refutationSan: 'Nxe5', bestWin: 99, playedWin: 30, ...o,
});
// Black to move version: after 1. e4, Black plays.
const BLACK_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const blackP = (o = {}) => mine({ id: 'g2#1', userColor: 'b', moveNo: 1, fen: BLACK_FEN, category: 'blunder',
  solution: ['e7e5'], bestSan: 'e5', playedSan: 'f6', refutationSan: null, bestWin: 50, playedWin: 20, ...o });
const masterP = (o = {}) => ({
  id: 'm1#20', gameId: 'm1', category: 'master', source: 'master', white: 'Morphy', black: 'Duke & Count',
  event: 'Paris Opera', year: 1858, player: 'Morphy', userColor: 'w', moveNo: 6, fen: LEGAL,
  solution: ['c4f7', 'e8e7', 'c3d5'], famous: true, bestSan: 'Bxf7+', playedSan: 'Bxf7+',
  altSan: 'Nxg4', altWin: 40, playedWin: 99, bestWin: 99, themes: [], ...o,
});

const tagsOf = (pgn) => Object.fromEntries([...pgn.matchAll(/^\[(\w+) "((?:[^"\\]|\\.)*)"\]$/gm)].map((m) => [m[1], m[2]]));
const movetext = (pgn) => pgn.split('\n\n').slice(1).join('\n\n').replace(/\n/g, ' ').trim();
const rawMovetext = (pgn) => pgn.split('\n\n').slice(1).join('\n\n');

/* pgnDate */
test('pgnDate formats a timestamp as YYYY.MM.DD', () => assert.equal(pgnDate(Date.UTC(2026, 0, 5)), '2026.01.05'));
test('pgnDate pads month and day', () => assert.equal(pgnDate(Date.UTC(2025, 8, 9)), '2025.09.09'));
test('pgnDate is unknown for a missing date', () => assert.equal(pgnDate(null), '????.??.??'));
test('pgnDate is unknown for a bad date', () => assert.equal(pgnDate('nope'), '????.??.??'));

/* puzzleTitle */
test('title names the category and opponent', () => assert.equal(puzzleTitle(mine()), 'Missed win vs Rival, move 6'));
test('title for a blunder', () => assert.equal(puzzleTitle(blackP()), 'Blunder vs Rival, move 1'));
test('title for a master game names both players', () => assert.equal(puzzleTitle(masterP()), 'Morphy vs Duke & Count, move 6'));
test('title survives a missing opponent', () => assert.equal(puzzleTitle(mine({ opponent: '' })), 'Missed win vs opponent, move 6'));

/* puzzleToPgn: headers */
test('PGN sets up the puzzle position', () => {
  const t = tagsOf(puzzleToPgn(mine()));
  assert.equal(t.SetUp, '1');
  assert.equal(t.FEN, LEGAL);
});
test('PGN links the original game', () => assert.equal(tagsOf(puzzleToPgn(mine())).Site, 'https://www.chess.com/game/live/1'));
test('PGN has the game date', () => assert.equal(tagsOf(puzzleToPgn(mine())).Date, '2026.12.16'));
test('PGN result is unfinished', () => assert.equal(tagsOf(puzzleToPgn(mine())).Result, '*'));
test('PGN puts the user on their colour (White)', () => {
  const t = tagsOf(puzzleToPgn(mine(), { me: 'Ben' }));
  assert.equal(t.White, 'Ben'); assert.equal(t.Black, 'Rival');
});
test('PGN puts the user on their colour (Black)', () => {
  const t = tagsOf(puzzleToPgn(blackP(), { me: 'Ben' }));
  assert.equal(t.White, 'Rival'); assert.equal(t.Black, 'Ben');
});
test('PGN calls the user "Me" without a name', () => assert.equal(tagsOf(puzzleToPgn(mine())).White, 'Me'));
test('PGN names the chapter for Lichess studies', () => assert.equal(tagsOf(puzzleToPgn(mine())).ChapterName, 'Missed win vs Rival, move 6'));
test('PGN Event matches the chapter name', () => assert.equal(tagsOf(puzzleToPgn(mine())).Event, 'Missed win vs Rival, move 6'));
test('PGN board faces White for a White puzzle', () => assert.equal(tagsOf(puzzleToPgn(mine())).Orientation, 'white'));
test('PGN board faces Black for a Black puzzle', () => assert.equal(tagsOf(puzzleToPgn(blackP())).Orientation, 'black'));
test('PGN lists themes', () => assert.equal(tagsOf(puzzleToPgn(mine())).Themes, 'Fork'));
test('PGN leaves out empty themes', () => assert.equal(tagsOf(puzzleToPgn(mine({ themes: [] }))).Themes, undefined));
test('PGN escapes quotes in names', () => {
  const pgn = puzzleToPgn(mine({ opponent: 'The "Wall"' }));
  assert.match(pgn, /\[Black "The \\"Wall\\""\]/);
  assert.equal(tagsOf(pgn).Black, 'The \\"Wall\\"');
});
test('PGN falls back to the site when there is no game link', () =>
  assert.equal(tagsOf(puzzleToPgn(mine({ gameUrl: null }))).Site, 'Chess.com'));
test('PGN for a master game uses the real players', () => {
  const t = tagsOf(puzzleToPgn(masterP(), { me: 'Ben' }));
  assert.equal(t.White, 'Morphy'); assert.equal(t.Black, 'Duke & Count');
});
test('PGN for an old master game uses the year', () => assert.equal(tagsOf(puzzleToPgn(masterP())).Date, '1858.??.??'));

/* puzzleToPgn: moves */
test('PGN main line is the solution, numbered from the position', () =>
  assert.match(movetext(puzzleToPgn(mine())), /6\. Bxf7\+ .*6\.\.\. Ke7 7\. Nd5# \*$/));
test('PGN shows the move played in the game as a side line', () =>
  assert.match(movetext(puzzleToPgn(mine())), /\(6\. Nxg4 \{Played in the game: 30%\. Your opponent could answer Nxe5\.\}\)/));
test('PGN gives the best move\'s winning chances', () => assert.match(movetext(puzzleToPgn(mine())), /\{Best move: 99% winning chances\.\}/));
test('PGN states the task in the first comment', () => assert.match(movetext(puzzleToPgn(mine())), /^\{Missed win\. You had a winning move here\. Find it\.\}/));
test('PGN numbers a Black move with dots', () => assert.match(movetext(puzzleToPgn(blackP())), /1\.\.\. e5 /));
test('PGN side line for Black is numbered with dots', () => assert.match(movetext(puzzleToPgn(blackP())), /\(1\.\.\. f6 /));
test('PGN without a played alternative has no side line', () =>
  assert.doesNotMatch(movetext(puzzleToPgn(mine({ playedSan: 'Bxf7+' }))), /\(/));
test('PGN without a side line does not repeat the move number for Black', () =>
  assert.match(movetext(puzzleToPgn(mine({ playedSan: 'Bxf7+' }))), /6\. Bxf7\+ \{[^}]*\} 6\.\.\. Ke7/));
test('PGN for a master game shows the next-best move as a side line', () =>
  assert.match(movetext(puzzleToPgn(masterP())), /\(6\. Nxg4 \{Next-best move: 40%\.\}\)/));
test('PGN for a master game says whose move to find', () => assert.match(movetext(puzzleToPgn(masterP())), /find what Morphy found/));
test('PGN for a master game without an alternative has no side line', () =>
  assert.doesNotMatch(movetext(puzzleToPgn(masterP({ altSan: null, altWin: null }))), /\(/));
test('PGN strips braces from comments', () => {
  const pgn = puzzleToPgn(mine({ refutationSan: 'Nx}e5' }));
  assert.match(movetext(pgn), /answer Nxe5\./);
});
test('PGN stops at an illegal move in a broken solution', () => {
  const pgn = puzzleToPgn(mine({ solution: ['c4f7', 'a1a8', 'c3d5'] }));
  assert.match(movetext(pgn), /Bxf7\+/);
  assert.doesNotMatch(pgn, /Nd5/);
});
test('PGN movetext lines stay under 80 characters', () => {
  const long = mine({ opponent: 'x', refutationSan: 'Nxe5', themes: [] });
  for (const line of rawMovetext(puzzleToPgn(long)).split('\n')) assert.ok(line.length < 80, line);
});
test('PGN ends with a newline', () => assert.ok(puzzleToPgn(mine()).endsWith('*\n')));

/* PGN round-trips through a PGN reader */
for (const [name, p] of [['missed win', mine()], ['blunder as Black', blackP()], ['master game', masterP()],
  ['no side line', mine({ playedSan: 'Bxf7+' })], ['one-move puzzle', mine({ solution: ['c4f7'] })]]) {
  test(`PGN for a ${name} loads in chess.js`, () => {
    const c = new Chess();
    c.loadPgn(puzzleToPgn(p));
    assert.equal(c.history().length, p.solution.length);
  });
  test(`PGN for a ${name} keeps the puzzle position`, () => {
    const c = new Chess();
    c.loadPgn(puzzleToPgn(p));
    assert.equal(c.history({ verbose: true })[0].before, p.fen);
  });
}
test('the side line move is legal in the puzzle position', () => {
  const san = movetext(puzzleToPgn(mine())).match(/\(6\. (\S+)/)[1];
  assert.doesNotThrow(() => new Chess(LEGAL).move(san));
});

/* puzzlesToPgn */
test('several puzzles make one file with one game each', () => {
  const pgn = puzzlesToPgn([mine(), blackP(), masterP()]);
  assert.equal((pgn.match(/^\[Event /gm) || []).length, 3);
});
test('games in a file are separated by a blank line', () => assert.match(puzzlesToPgn([mine(), blackP()]), /\*\n\n\[Event/));
test('an empty list makes an empty file', () => assert.equal(puzzlesToPgn([]), ''));
test('every game in a combined file loads on its own', () => {
  const games = puzzlesToPgn([mine(), blackP(), masterP()]).split(/\n\n(?=\[Event)/);
  assert.equal(games.length, 3);
  for (const g of games) { const c = new Chess(); assert.doesNotThrow(() => c.loadPgn(g)); }
});
test('the user name reaches every game', () =>
  assert.equal((puzzlesToPgn([mine(), blackP()], { me: 'Ben' }).match(/"Ben"/g) || []).length, 2));

/* selectPuzzles */
const lib = [mine({ id: 'a', date: 3 }), blackP({ id: 'b', date: 1 }), masterP({ id: 'c' }), mine({ id: 'd', category: 'positional', date: 2 })];
test('"mine" leaves out master games', () => assert.deepEqual(selectPuzzles(lib, 'mine').map((p) => p.id), ['b', 'd', 'a']));
test('"all" keeps everything', () => assert.equal(selectPuzzles(lib, 'all').length, 4));
test('a category keeps only that category', () => assert.deepEqual(selectPuzzles(lib, 'blunder').map((p) => p.id), ['b']));
test('"master" keeps only master games', () => assert.deepEqual(selectPuzzles(lib, 'master').map((p) => p.id), ['c']));
test('the default is my own games', () => assert.equal(selectPuzzles(lib).length, 3));
test('selectPuzzles sorts oldest game first', () => assert.deepEqual(selectPuzzles(lib, 'mine').map((p) => p.date), [1, 2, 3]));
test('selectPuzzles does not change the list it is given', () => {
  const copy = lib.map((p) => p.id);
  selectPuzzles(lib, 'all');
  assert.deepEqual(lib.map((p) => p.id), copy);
});
test('selectPuzzles keeps puzzles from one game in move order', () => {
  const same = [mine({ id: 'g#20', date: 5 }), mine({ id: 'g#12', date: 5 })];
  assert.deepEqual(selectPuzzles(same, 'all').map((p) => p.id), ['g#12', 'g#20']);
});

/* chunks */
test('a Lichess study holds 64 chapters', () => assert.equal(LICHESS_STUDY_MAX, 64));
test('64 puzzles fit in one part', () => assert.equal(chunks(Array(64).fill(0)).length, 1));
test('65 puzzles need two parts', () => assert.deepEqual(chunks(Array(65).fill(0)).map((c) => c.length), [64, 1]));
test('200 puzzles split into 4 parts', () => assert.deepEqual(chunks(Array(200).fill(0)).map((c) => c.length), [64, 64, 64, 8]));
test('no puzzles means no parts', () => assert.deepEqual(chunks([]), []));
test('chunks keeps the order', () => assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]));

/* analysis links */
test('Lichess link puts the FEN in the path with underscores', () =>
  assert.equal(lichessAnalysisUrl(LEGAL), `https://lichess.org/analysis/standard/${LEGAL.replace(/ /g, '_')}?color=white`));
test('Lichess link turns the board for Black', () => assert.match(lichessAnalysisUrl(BLACK_FEN, 'b'), /\?color=black$/));
test('Lichess link has no spaces', () => assert.doesNotMatch(lichessAnalysisUrl(` ${LEGAL} `), /\s/));
test('Lichess link is a valid URL', () => assert.equal(new URL(lichessAnalysisUrl(LEGAL)).host, 'lichess.org'));
test('Chess.com link carries the FEN as a parameter', () =>
  assert.equal(new URL(chessComAnalysisUrl(LEGAL)).searchParams.get('fen'), LEGAL));
test('Chess.com link opens the analysis board', () => assert.equal(new URL(chessComAnalysisUrl(LEGAL)).pathname, '/analysis'));
test('Chess.com link flips the board for Black', () => assert.equal(new URL(chessComAnalysisUrl(BLACK_FEN, 'b')).searchParams.get('flip'), 'true'));
test('Chess.com link does not flip for White', () => assert.equal(new URL(chessComAnalysisUrl(LEGAL, 'w')).searchParams.get('flip'), null));

/* file names */
const NOW = new Date(Date.UTC(2026, 11, 16, 12));
test('file name has the selection and date', () => assert.equal(exportFileName('mine', 0, 1, NOW), 'tactics-mine-2026-12-16.pgn'));
test('file name numbers parts when there are several', () => assert.equal(exportFileName('all', 1, 3, NOW), 'tactics-all-2026-12-16-part2.pgn'));
test('file name ends in .pgn', () => assert.match(exportFileName('blunder', 0, 1), /\.pgn$/));
