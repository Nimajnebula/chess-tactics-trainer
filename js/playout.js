// Play it out: once a puzzle is over, you go on from that position against Stockfish and show that
// you can bring it home. The rules and the words; js/playout-view.js puts them on the board.
// Pure, so they can be tested in Node.
import { clampWin } from './winbar.js';

export const PLAY = {
  moves: 10, // after this many of your moves it can end without a checkmate
  winning: 70, // you start with at least this: the goal is to win
  resigns: 95, // Stockfish gives up when your chances are at least this
  holds: 35, // the goal is to hold: your chances are still at least this
  slipped: 60, // a win that falls below this has slipped
};

// 'win' or 'hold', by your chances where the game starts. A puzzle can win a queen and still leave
// an even position, so Stockfish's look at that position decides, not the puzzle's own number.
export const goalOf = (win) => (win >= PLAY.winning ? 'win' : 'hold');
// Something is left to play: not after a checkmate or a draw.
export const canPlayOut = (chess) => !chess.isGameOver();

// Where it stands. win: your chances (0 to 100) by Stockfish's last search, null before it.
// Only a finished game ends on your own move; the rest is judged once Stockfish has answered.
export function outcomeOf({ goal, chess, me, moves, win = null }) {
  if (chess.isCheckmate()) return chess.turn() === me ? { state: 'lost', reason: 'checkmated' } : { state: 'won', reason: 'checkmate' };
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return { state: goal === 'hold' ? 'won' : 'lost', reason: chess.isStalemate() ? 'stalemate' : 'draw' };
  }
  if (chess.turn() === me && moves >= PLAY.moves && win != null) {
    if (win >= PLAY.resigns) return { state: 'won', reason: 'resigned' };
    if (goal === 'hold' && win >= PLAY.holds) return { state: 'won', reason: 'held' };
  }
  return { state: 'playing', reason: '' };
}

export const goalText = (goal) => (goal === 'win'
  ? `Checkmate, or still be winning clearly after ${PLAY.moves} moves.`
  : `Keep the balance for ${PLAY.moves} moves.`);

// [headline, line under it] for a finished game.
export function overText({ state, reason }, goal, moves) {
  const n = `${moves} move${moves === 1 ? '' : 's'}`;
  const line = {
    checkmate: `You finished it off in ${n}.`,
    resigned: `After ${n} there was nothing left for it to play for.`,
    held: `${n} against Stockfish and you are still standing.`,
    checkmated: 'Take back a move and try something else, or start over.',
    stalemate: goal === 'hold' ? 'A draw is what this position was worth.' : 'It has no legal move, so it is only a draw. Leave the king a square next time.',
    draw: goal === 'hold' ? 'A draw is what this position was worth.' : 'The win got away. Take back a move and try again.',
  }[reason];
  const head = { checkmate: 'Checkmate', resigned: 'Stockfish resigns', held: 'You held it', checkmated: 'Stockfish mated you', stalemate: 'Stalemate', draw: state === 'won' ? 'You held the draw' : 'It ended in a draw' }[reason];
  return [head, line];
}

// After Stockfish's answer: a word when your last move cost the goal, or ''.
export function slipText({ goal, before, now, san }) {
  const was = clampWin(before), is = clampWin(now);
  if (was == null || is == null || was - is < 10) return '';
  if (goal === 'win' && was >= PLAY.slipped && is < PLAY.slipped) return `${san} let the win slip. Take it back, or play on.`;
  if (goal === 'hold' && was >= PLAY.holds && is < PLAY.holds) return `${san} puts you in trouble. Take it back, or play on.`;
  return '';
}
