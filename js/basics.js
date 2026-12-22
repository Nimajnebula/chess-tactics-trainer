// Five basic puzzles that ship with the site, for trying it out before (or without) importing
// games. They sit in the collection like any other puzzle, but they aren't from your games: they
// never count toward your reports, your puzzle rating or Survival, and are never shared.
import { Chess } from './vendor/chess.js';
import { uciToMove } from './analyzer.js';

export const isBasic = (p) => p?.category === 'basic';
// A puzzle from one of your own games (not a basic one, not a master game).
export const isOwn = (p) => !!p && p.category !== 'basic' && p.category !== 'master';

const LIST = [
  { key: 'back-rank', name: 'Back-rank mate', fen: '6k1/5ppp/8/8/8/8/r4PPP/3R2K1 w - - 0 1', solution: ['d1d8'], mate: 1,
    idea: 'The king is shut in by its own pawns, so a rook on the last rank is checkmate.' },
  { key: 'queen-f7', name: 'Scholar\'s mate', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solution: ['h5f7'], mate: 1,
    idea: 'The bishop protects the queen on f7, so the king can\'t take it and has nowhere to go.' },
  { key: 'knight-fork', name: 'Knight fork', fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7', 'e8d7', 'c7a8'], mate: null,
    idea: 'The knight attacks the king and the queen at once. The king has to move, and the queen is lost.' },
  { key: 'skewer', name: 'Rook skewer', fen: '3Q4/6pk/7p/8/3K4/8/6PP/r7 b - - 0 1', solution: ['a1d1', 'd4e3', 'd1d8'], mate: null,
    idea: 'The check makes the king step aside, and the queen behind it on the same file is lost.' },
  { key: 'queen-sacrifice', name: 'Queen sacrifice', fen: '3r2k1/5ppp/8/8/8/2q5/4QPPP/4R1K1 w - - 0 1', solution: ['e2e8', 'd8e8', 'e1e8'], mate: 2,
    idea: 'Giving up the queen pulls the only defender off the last rank, and the rook mates there.' },
];

export function basicPuzzles() {
  return LIST.map(({ key, name, fen, solution, mate, idea }) => {
    const c = new Chess(fen);
    return {
      id: `basic:${key}`, gameId: null, site: '', source: 'basic', category: 'basic', name, idea,
      fen, solution: [...solution], userColor: c.turn(), moveNo: +fen.split(' ')[5], lastMove: null,
      themes: [name.toLowerCase()], bestSan: c.move(uciToMove(solution[0])).san, bestWin: 100, mate,
    };
  });
}
