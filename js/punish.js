// Why a wrong move fails: the move is played, Stockfish answers it on the board, and a sentence says
// what that answer does. Only for a player who asks, and it never says what the right move was.
// Pure, so it can be tested in Node.
import { Chess } from './vendor/chess.js';
import { uciToMove } from './analyzer.js';
import { describeMove, exchangeBefore, playLine } from './coach.js';

const SIDE = { w: 'White', b: 'Black' };

// fen: the position before the wrong move. uci: that move. line: Stockfish's { pv, mate, cp } from the
// position after it, for the side to answer (null when the game is over there).
// Returns { after, san, reply (UCI) or null, replySan, text, arrows }.
export function punishment(fen, uci, line) {
  const c = new Chess(fen);
  const mv = c.move(uciToMove(uci));
  const after = c.fen();
  const foe = SIDE[c.turn()];
  const out = { after, san: mv.san, reply: null, replySan: '', text: '', arrows: [] };
  if (c.isGameOver()) return { ...out, text: `${mv.san} ends the game right here: ${c.isStalemate() ? 'stalemate, a draw' : 'a draw'}.` };
  const reply = playLine(after, line?.pv?.slice(0, 1))[0];
  if (!reply) return { ...out, text: 'Stockfish has no answer to show right now.' };
  const mate = line.mate > 0 ? line.mate : null;
  const d = describeMove(after, line.pv, { mate, prior: exchangeBefore([mv], 1) });
  const words = [];
  if (d?.does) words.push(`${foe} answers ${reply.san}, which ${d.does}.`);
  else words.push(`${foe} answers ${reply.san}.`);
  if (d?.strong) words.push(...d.more.slice(0, 1));
  else words.push('Nothing is lost at once, but your best chance is gone.');
  return { ...out, reply: reply.lan, replySan: reply.san, text: words.join(' '), arrows: d?.show?.ply === 1 ? d.show.arrows : [] };
}
