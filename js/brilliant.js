// Your brilliant moves: the ones the Games page marks with !! (gradeMove in js/review.js), which is
// a sound sacrifice of at least two pawns' worth that is the best move or nearly, in a game that
// isn't won yet. As a puzzle it also has to be an offer: the piece that moves can be taken for less
// than it is worth. (A piece that was lost anyway counts for the grade, but is nothing to find.)
// They are kept with the game, and friends get them as puzzles (js/friends.js).
import { gradeMove, sacrificed, bookPlies, DROPS } from './review.js';
import { buildSolution } from './analyzer.js';
import { isSacrifice } from './daily.js';
import { Chess } from './vendor/chess.js';

export const BRILLIANT = {
  slack: 4, // the quick search may be this many points off before a move is passed over
  perGame: 3,
};

// The grade of one move from a longer look at the position before it (two lines) and after it.
function gradeOf(m, before, after) {
  const playedWin = 100 - after.win;
  const near = before.win - playedWin < DROPS.excellent;
  return gradeMove({
    played: m.lan, bestUci: before.lines[0]?.pv[0], bestWin: before.win, secondWin: before.lines[1]?.win, playedWin,
    legal: new Chess(m.before).moves().length, capture: !!m.captured,
    sacrifice: near ? sacrificed(m.before, m.lan, after.lines[0]?.pv) : 0,
  });
}

// As saved with the game: the position, and the moves to find from it.
function moment(moves, i, after) {
  const m = moves[i], reply = after.lines[0];
  const line = { pv: [m.lan, ...(reply?.pv || [])], mate: reply?.mate < 0 ? 1 - reply.mate : null };
  return {
    ply: i, moveNo: +m.before.split(' ')[5], fen: m.before, lastMove: moves[i - 1]?.lan ?? null, san: m.san,
    solution: buildSolution(m.before, line, 'missed_win'), win: Math.round(100 - after.win), mate: line.mate,
  };
}

// The move at ply i if a longer look agrees that it is brilliant, or null.
// look(fen, lines): that look, as { win, lines } for the side to move.
export async function checkBrilliant(moves, i, look) {
  if (!isSacrifice(moves[i].before, moves[i].lan)) return null;
  const before = await look(moves[i].before, 2);
  const after = await look(moves[i].after, 1);
  return gradeOf(moves[i], before, after) === 'brilliant' ? moment(moves, i, after) : null;
}

// screen: { win, pv } of every position from a quick search, indexed by ply.
// Only moves that could be brilliant by those numbers get the longer look.
export async function findBrilliant(moves, color, screen, look, { headers = {}, openingPly = null } = {}, R = BRILLIANT) {
  const book = bookPlies(headers, moves.map((m) => m.san), openingPly);
  const out = [];
  for (let i = book; i < moves.length && out.length < R.perGame; i++) {
    const m = moves[i], b = screen.win[i], a = screen.win[i + 1];
    if (m.color !== color || b == null || a == null) continue;
    if (b - (100 - a) >= DROPS.excellent + R.slack || b >= 90 + R.slack || 100 - a < 45 - R.slack) continue;
    if (!isSacrifice(m.before, m.lan) || sacrificed(m.before, m.lan, screen.pv?.[i + 1]) < 2) continue;
    const found = await checkBrilliant(moves, i, look);
    if (found) out.push(found);
  }
  return out;
}
