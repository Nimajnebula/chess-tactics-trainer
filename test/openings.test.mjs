import test from 'node:test';
import assert from 'node:assert/strict';
import { nameFromChessComUrl, openingLabel, userResult, openingStats, explain, commonLine, lossReason, highlights, openingInfo, nameFromMoves } from '../js/openings.js';

test('chess.com opening URLs become readable names', () => {
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Sicilian-Defense-Old-Sicilian-Variation-3.d4'), 'Sicilian Defense: Old Sicilian Variation');
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Caro-Kann-Defense-Advance-Variation'), 'Caro-Kann Defense: Advance Variation');
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Queens-Gambit-Declined-3.Nc3'), "Queen's Gambit Declined");
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3'), 'Italian Game: Two Knights Defense');
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Kings-Pawn-Opening-2...Nc6'), "King's Pawn Opening");
});

test('opening info comes from Lichess data, chess.com URL or PGN tags', () => {
  assert.equal(openingInfo({ opening: { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation, English Attack' } }).name, 'Sicilian Defense: Najdorf Variation, English Attack');
  assert.equal(openingInfo({ opening: { url: 'https://www.chess.com/openings/French-Defense-Winawer-Variation' } }).name, 'French Defense: Winawer Variation');
  assert.equal(openingInfo({ pgn: '[ECO "C20"]\n[Opening "King\'s Pawn Game"]\n\n1. e4 e5 *' }).name, "King's Pawn Game");
  const g = { opening: { name: 'Sicilian Defense: Najdorf Variation, English Attack' } };
  assert.equal(openingLabel(g, 'family'), 'Sicilian Defense');
  assert.equal(openingLabel(g, 'variation'), 'Sicilian Defense: Najdorf Variation');
  assert.equal(openingLabel({ opening: { eco: 'A00', name: '' } }), 'ECO A00');
});

test('results are normalized from each source', () => {
  assert.equal(userResult({ result: 'win' }), 'win');
  assert.equal(userResult({ result: 'repetition' }), 'draw');
  assert.equal(userResult({ result: 'timeout' }), 'loss');
  assert.equal(userResult({ pgn: '[Result "0-1"]', userColor: 'b' }), 'win');
  assert.equal(userResult({ pgn: '[Result "*"]', userColor: 'b' }), null);
});

const sic = { name: 'Sicilian Defense: Najdorf Variation' };
const games = [
  { id: 'a', userColor: 'b', result: 'win', opening: sic, at15: 70, curve: [[5, 50], [15, 70]], line: ['e4', 'c5', 'Nf3', 'd6'] },
  { id: 'b', userColor: 'b', result: 'loss', opening: sic, at15: 30, curve: [[5, 50], [15, 30]], line: ['e4', 'c5', 'Nf3', 'd6'] },
  { id: 'c', userColor: 'b', result: 'loss', opening: sic, at15: 55, curve: [[5, 50], [15, 55], [25, 20]], line: ['e4', 'c5', 'Nc3'] },
  { id: 'd', userColor: 'w', result: 'draw', opening: { name: 'Italian Game' }, at15: null, curve: [[5, 50]], line: ['e4', 'e5'] },
];
const puzzles = [
  { id: 'c#40', gameId: 'c', ply: 40, moveNo: 21, category: 'blunder', fen: 'x w - - 0 21', playedSan: 'Qd7' },
];

test('openings are grouped by name and colour with scores and move-15 chances', () => {
  const st = openingStats(games, puzzles);
  assert.equal(st.length, 2);
  const s = st[0];
  assert.equal(s.name, 'Sicilian Defense');
  assert.equal(s.color, 'b');
  assert.deepEqual([s.n, s.wins, s.draws, s.losses, s.score], [3, 1, 0, 2, 33]);
  assert.equal(s.at15, 52);
  assert.equal(s.ahead15, 1);
  assert.equal(s.behind15, 1);
  assert.deepEqual(s.line, ['e4', 'c5', 'Nf3', 'd6']);
  assert.deepEqual(s.curve.map((p) => p.move), [5, 15]);
  assert.equal(openingStats(games, puzzles, { color: 'w' }).length, 1);
});

test('losses are explained', () => {
  const s = openingStats(games, puzzles)[0];
  assert.equal(lossReason(s.games.find((g) => g.id === 'b')).kind, 'opening');
  assert.equal(lossReason(s.games.find((g) => g.id === 'c')).kind, 'later');
  const text = explain(s).join(' ');
  assert.match(text, /average 52%/);
  assert.match(text, /1 came out of the opening already worse/);
  assert.match(text, /after move 15 \(move 21\)/);
  assert.match(text, /won every game where you were better/);
});

test('highlights pick favourite, best and worst', () => {
  const h = highlights(openingStats(games, puzzles));
  assert.equal(h.favorite.name, 'Sicilian Defense');
  assert.ok(h.best);
});

test('commonLine keeps the moves most games share', () => {
  assert.deepEqual(commonLine([{ line: ['e4', 'c5', 'Nf3'] }, { line: ['e4', 'c5', 'Nc3'] }, { line: ['e4', 'e5'] }]), ['e4', 'c5']);
});

/* ---------- More cases ---------- */
import { averageCurve, repeatedMistakes, firstMistake, movesText, lastMoves, AT_MOVE } from '../js/openings.js';

const URLS = [
  ['Sicilian-Defense', 'Sicilian Defense'],
  ['Sicilian-Defense-Najdorf-Variation-6.Be3-e5', 'Sicilian Defense: Najdorf Variation'],
  ['French-Defense-Advance-Variation-3...c5', 'French Defense: Advance Variation'],
  ['Kings-Indian-Defense-Fianchetto-Variation', "King's Indian Defense: Fianchetto Variation"],
  ['Queens-Pawn-Opening-Accelerated-London-System', "Queen's Pawn Opening: Accelerated London System"],
  ['London-System', 'London System'],
  ['Scandinavian-Defense-Mieses-Kotroc-Variation', 'Scandinavian Defense: Mieses Kotroc Variation'],
  ['Kings-Gambit-Accepted-Fischer-Defense', "King's Gambit Accepted: Fischer Defense"],
  ['Queens-Gambit-Accepted', "Queen's Gambit Accepted"],
  ['Alekhines-Defense-Modern-Variation', "Alekhine's Defense: Modern Variation"],
  ['Petrovs-Defense-Classical-Attack', "Petrov's Defense: Classical Attack"],
  ['Bishops-Opening', "Bishop's Opening"],
  ['Owens-Defense', "Owen's Defense"],
  ['Semi-Slav-Defense-Meran-Variation', 'Semi-Slav Defense: Meran Variation'],
  ['Nimzo-Indian-Defense-Rubinstein-Variation', 'Nimzo-Indian Defense: Rubinstein Variation'],
  ['Ruy-Lopez-Opening-Morphy-Defense', 'Ruy Lopez: Morphy Defense'],
  ['Vienna-Game-Max-Lange-Defense', 'Vienna Game: Max Lange Defense'],
  ['English-Opening-Kings-English-Variation', "English Opening: King's English Variation"],
  ['Nimzowitsch-Larsen-Attack', 'Nimzowitsch-Larsen Attack'.replace('-', ' ')],
  ['Englund-Gambit', 'Englund Gambit'],
];
for (const [slug, want] of URLS) {
  test(`chess.com name: ${slug}`, () => assert.equal(nameFromChessComUrl(`https://www.chess.com/openings/${slug}`), want));
}
test('chess.com name: empty or foreign URL gives empty string', () => {
  assert.equal(nameFromChessComUrl(''), '');
  assert.equal(nameFromChessComUrl('https://example.com/x'), '');
});
test('chess.com name: query string ignored', () => {
  assert.equal(nameFromChessComUrl('https://www.chess.com/openings/Italian-Game?ref=x'), 'Italian Game');
});

const RESULTS = [
  [{ result: 'loss' }, 'loss'], [{ result: 'draw' }, 'draw'], [{ result: 'agreed' }, 'draw'], [{ result: 'stalemate' }, 'draw'],
  [{ result: 'resigned' }, 'loss'], [{ result: 'checkmated' }, 'loss'], [{ result: 'abandoned' }, 'loss'],
  [{ pgn: '[Result "1-0"]', userColor: 'w' }, 'win'], [{ pgn: '[Result "1-0"]', userColor: 'b' }, 'loss'],
  [{ pgn: '[Result "0-1"]', userColor: 'w' }, 'loss'], [{ pgn: '[Result "1/2-1/2"]', userColor: 'w' }, 'draw'], [{}, null],
];
RESULTS.forEach(([g, want], i) => test(`userResult case ${i + 1}: ${JSON.stringify(g)} -> ${want}`, () => assert.equal(userResult(g), want)));

test('label falls back to the first moves when there is no name or ECO', () => {
  assert.equal(openingLabel({ opening: {}, line: ['e4', 'c5', 'Nf3'] }), 'Sicilian Defense');
  assert.equal(openingLabel({ opening: {}, line: ['a3', 'e5'] }), 'Starts 1. a3 e5');
  assert.equal(openingLabel({}), 'Unknown opening');
});
test('variation label with no variation is the family', () => assert.equal(openingLabel({ opening: { name: 'Italian Game' } }, 'variation'), 'Italian Game'));
test('lichess-style "?" opening tag is ignored', () => assert.equal(openingInfo({ pgn: '[Opening "?"]\n[ECO "?"]' }).name, ''));

test('movesText numbers white and black moves', () => assert.equal(movesText(['e4', 'e5', 'Nf3']), '1. e4 e5 2. Nf3'));
test('movesText from a black move', () => assert.equal(movesText(['e5', 'Nf3'], 1), '1... e5 2. Nf3'));
const TEN = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'.split(' ');
test('lastMoves of a short line is the whole line', () => assert.equal(lastMoves(TEN.slice(0, 8)), '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6'));
test('lastMoves of a long line is its end, with the right numbers', () => assert.equal(lastMoves(TEN), '… 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7'));
test('lastMoves cut before a black move says so', () => assert.equal(lastMoves(TEN, 0, 3), '… 4... Nf6 5. O-O Be7'));
test('lastMoves of a line that leaves a game counts from there', () => assert.equal(lastMoves(['Bc4', 'Bc5', 'c3'], 4, 2), '… 3... Bc5 4. c3'));
test('lastMoves of nothing is empty', () => assert.equal(lastMoves([]), ''));
test('movesText of nothing is empty', () => assert.equal(movesText([]), ''));

test('averageCurve needs two games at a move when there are two or more', () => {
  const c = averageCurve([{ curve: [[5, 40], [6, 50]] }, { curve: [[5, 60]] }]);
  assert.deepEqual(c, [{ move: 5, win: 50, n: 2 }]);
});
test('averageCurve with a single game keeps every point', () => {
  assert.deepEqual(averageCurve([{ curve: [[5, 40], [6, 50]] }]).map((p) => p.move), [5, 6]);
});
test('averageCurve sorts by move', () => {
  assert.deepEqual(averageCurve([{ curve: [[9, 1], [5, 2]] }]).map((p) => p.move), [5, 9]);
});
test('averageCurve of games without curves is empty', () => assert.deepEqual(averageCurve([{}, {}]), []));

test('commonLine of no games is empty', () => assert.deepEqual(commonLine([]), []));
test('commonLine of one game is its first 12 plies', () => {
  const l = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3'.split(' ');
  assert.equal(commonLine([{ line: l }]).length, 12);
});
test('commonLine stops where games split evenly three ways', () => {
  assert.deepEqual(commonLine([{ line: ['d4', 'd5'] }, { line: ['d4', 'Nf6'] }, { line: ['d4', 'e6'] }]), ['d4']);
});

const pz = (gameId, ply, moveNo, category, over = {}) => ({ id: `${gameId}#${ply}`, gameId, ply, moveNo, category, fen: `f${ply} w - - 0 ${moveNo}`, playedSan: 'Nf3', bestSan: 'd4', ...over });
test('firstMistake skips positional puzzles', () => {
  assert.equal(firstMistake({ puzzles: [pz('g', 10, 6, 'positional'), pz('g', 20, 11, 'blunder')] }).moveNo, 11);
});
test('firstMistake of a clean game is null', () => assert.equal(firstMistake({ puzzles: [] }), null));
test('missed wins count as mistakes', () => assert.equal(firstMistake({ puzzles: [pz('g', 12, 7, 'missed_win')] }).category, 'missed_win'));

test('loss reason: early mistake while level at move 15', () => {
  assert.equal(lossReason({ at15: 50, puzzles: [pz('g', 16, 9, 'blunder')] }).kind, 'early');
});
test('loss reason: worse at move 15 with no mistake found', () => assert.equal(lossReason({ at15: 20, puzzles: [] }).kind, 'opening'));
test('loss reason: worse at move 15 but the mistake came later still counts as later', () => {
  assert.equal(lossReason({ at15: 30, puzzles: [pz('g', 50, 26, 'blunder')] }).kind, 'later');
});
test('loss reason: lost on time from a playable position', () => {
  assert.equal(lossReason({ at15: 55, how: 'timeout', curve: [[30, 50]], puzzles: [] }).kind, 'clock');
});
test('loss reason: lichess outoftime', () => assert.equal(lossReason({ at15: 55, how: 'outoftime', curve: [[30, 45]] }).kind, 'clock'));
test('loss reason: on time but already lost is a slow slide', () => {
  assert.equal(lossReason({ at15: 55, how: 'timeout', curve: [[30, 5]] }).kind, 'slide');
});
test('loss reason: resigned with no big mistake is a slow slide', () => assert.equal(lossReason({ at15: 50, how: 'resigned', curve: [[30, 10]] }).kind, 'slide'));
test('loss reason: short game with no move-15 figure uses the mistake', () => {
  assert.equal(lossReason({ at15: null, puzzles: [pz('g', 10, 6, 'blunder')] }).kind, 'early');
});

test('repeated mistakes match the same position and move', () => {
  const a = pz('a', 10, 6, 'blunder', { fen: 'X w KQkq - 0 6' });
  const b = pz('b', 10, 6, 'blunder', { fen: 'X w KQkq - 3 6' });
  assert.equal(repeatedMistakes([{ puzzles: [a] }, { puzzles: [b] }]).length, 1);
});
test('different moves in the same position are not a repeat', () => {
  const a = pz('a', 10, 6, 'blunder', { fen: 'X w - - 0 6' });
  const b = pz('b', 10, 6, 'blunder', { fen: 'X w - - 0 6', playedSan: 'Bc4' });
  assert.equal(repeatedMistakes([{ puzzles: [a] }, { puzzles: [b] }]).length, 0);
});

const g = (id, result, at15, color = 'w', name = 'Italian Game', over = {}) => ({ id, result, at15, userColor: color, opening: { name }, curve: [[5, 50]], line: ['e4', 'e5'], ...over });
test('games with no result are left out', () => assert.equal(openingStats([g('a', null, 50)]).length, 0));
test('same opening with both colours makes two rows', () => {
  assert.equal(openingStats([g('a', 'win', 50, 'w'), g('b', 'win', 50, 'b')]).length, 2);
});
test('time control filter', () => {
  const gs = [g('a', 'win', 50, 'w', 'X', { timeClass: 'blitz' }), g('b', 'win', 50, 'w', 'Y', { timeClass: 'rapid' })];
  assert.deepEqual(openingStats(gs, [], { timeClass: 'rapid' }).map((s) => s.name), ['Y']);
});
test('daily filter also matches lichess correspondence', () => {
  assert.equal(openingStats([g('a', 'win', 50, 'w', 'X', { timeClass: 'correspondence' })], [], { timeClass: 'daily' }).length, 1);
});
test('score counts draws as half', () => {
  const [s] = openingStats([g('a', 'win', 50), g('b', 'draw', 50), g('c', 'loss', 50), g('d', 'draw', 50)]);
  assert.equal(s.score, 50);
});
test('move-15 average ignores games that ended early', () => {
  const [s] = openingStats([g('a', 'win', 70), g('b', 'loss', null)]);
  assert.deepEqual([s.at15, s.n15], [70, 1]);
});
test('no game reached move 15', () => {
  const [s] = openingStats([g('a', 'win', null)]);
  assert.equal(s.at15, null);
  assert.match(explain(s)[0], /None of these games reached move 15/);
});
test('rows sorted by games played', () => {
  const st = openingStats([g('a', 'win', 50, 'w', 'A'), g('b', 'win', 50, 'w', 'B'), g('c', 'win', 50, 'w', 'B')]);
  assert.deepEqual(st.map((s) => s.name), ['B', 'A']);
});
test('games inside a row are newest first', () => {
  const [s] = openingStats([g('a', 'win', 50, 'w', 'A', { date: 1 }), g('b', 'win', 50, 'w', 'A', { date: 2 })]);
  assert.deepEqual(s.games.map((x) => x.id), ['b', 'a']);
});
test('puzzles are attached to their game in move order', () => {
  const [s] = openingStats([g('a', 'loss', 50)], [pz('a', 30, 16, 'blunder'), pz('a', 10, 6, 'blunder')]);
  assert.deepEqual(s.games[0].puzzles.map((p) => p.ply), [10, 30]);
});

test('explain: poor conversion is called out', () => {
  const [s] = openingStats([g('a', 'loss', 70), g('b', 'draw', 75), g('c', 'win', 65)]);
  assert.match(explain(s).join(' '), /win 1 of 3, so converting good positions is costing you wins/);
});
test('explain: worse out of the opening in most games', () => {
  const [s] = openingStats([g('a', 'loss', 20), g('b', 'loss', 30), g('c', 'win', 50)]);
  assert.match(explain(s).join(' '), /worse after move 15 in 2 of 3 games, so the trouble starts in the opening/);
});
test('explain: wins built on an early edge', () => {
  const [s] = openingStats([g('a', 'win', 70), g('b', 'win', 80)]);
  assert.match(explain(s).join(' '), /Most of your wins \(2 of 2\) came from an advantage/);
});
test('explain: wins that came later', () => {
  const [s] = openingStats([g('a', 'win', 45), g('b', 'win', 30)]);
  assert.match(explain(s).join(' '), /came later in the game/);
});
test('explain: clock losses', () => {
  const [s] = openingStats([g('a', 'loss', 55, 'w', 'X', { how: 'timeout', curve: [[30, 60]] })]);
  assert.match(explain(s).join(' '), /1 was lost on time/);
});
test(`AT_MOVE is ${AT_MOVE}`, () => assert.equal(AT_MOVE, 15));

test('highlights: best and worst need enough games', () => {
  const gs = [g('a', 'win', 50, 'w', 'A'), g('b', 'win', 50, 'w', 'A'), g('c', 'win', 50, 'w', 'A'),
    g('d', 'loss', 50, 'w', 'B'), g('e', 'loss', 50, 'w', 'B'), g('f', 'loss', 50, 'w', 'B'), g('h', 'win', 50, 'w', 'C')];
  const h = highlights(openingStats(gs));
  assert.equal(h.best.name, 'A');
  assert.equal(h.worst.name, 'B');
  assert.equal(h.minGames, 3);
});
test('highlights: with little data, drop to two games', () => {
  const h = highlights(openingStats([g('a', 'win', 50, 'w', 'A'), g('b', 'win', 50, 'w', 'A'), g('c', 'loss', 50, 'w', 'B'), g('d', 'loss', 50, 'w', 'B')]));
  assert.equal(h.minGames, 2);
  assert.equal(h.worst.name, 'B');
});
test('highlights of nothing', () => {
  const h = highlights([]);
  assert.equal(h.favorite, null);
  assert.equal(h.worst, null);
});

test('games without an opening name get one from their first moves', () => {
  const name = (line) => nameFromMoves(line.split(' '));
  assert.equal(name('e4 e6 d4 d5'), 'French Defense');
  assert.equal(name('e4 c6 d4 d5'), 'Caro-Kann Defense');
  assert.equal(name('e4 e5 Nf3 Nc6 Bb5 a6 Ba4'), 'Ruy Lopez');
  assert.equal(name('e4 e5 Nf3 Nc6 Bc4 Bc5'), 'Italian Game');
  assert.equal(name('d4 Nf6 c4 g6 Nc3 Bg7'), "King's Indian Defense");
  assert.equal(name('d4 Nf6 Nf3 g6 Bf4'), 'London System');
  assert.equal(name('Nf3 Nf6'), 'Reti Opening');
  assert.equal(name('a3 e5'), '');
});
test('the longest known line names the opening', () => {
  assert.equal(nameFromMoves(['e4', 'e5']), "King's Pawn Opening");
  assert.equal(nameFromMoves(['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5']), "Petrov's Defense");
  assert.equal(nameFromMoves([]), '');
});
test("the site's own opening name wins over the one from the moves", () => {
  assert.equal(openingLabel({ opening: { name: 'French Defense: Advance Variation' }, line: ['e4', 'e6'] }), 'French Defense');
  assert.equal(openingLabel({ opening: { eco: 'C00' }, line: ['e4', 'e6'] }), 'French Defense');
  assert.equal(openingLabel({ opening: { eco: 'A00' }, line: ['a3'] }), 'ECO A00');
});
