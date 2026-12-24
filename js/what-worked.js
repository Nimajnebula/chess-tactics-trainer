// What worked well for you in a game you won: a comeback, a chance you took, a lead you never let
// go. Every line is read off the game itself (your winning chances before each of your moves), so
// it only says what the numbers show. Pure, so it can be tested in Node.
import { chancesTaken } from './analyzer.js';

export const WORKED = {
  lost: 30, // winning chances a comeback starts from, at most
  better: 65, // clearly better
  won: 75, // a winning position
  hold: 60, // the chances never went under this again
  holdMoves: 6, // for at least this many moves
  slip: 15, // a drop of this much is a real mistake
  clean: 10, // moves without one, to call it steady
  even: [38, 62],
};

const onTime = (how) => /time/i.test(how || '');
const byMate = (how) => /mate/i.test(how || '') && !/stale/i.test(how);

// What a move that took a chance did, to go after the move itself: "44... Rh2 punished a mistake with a pin".
function tookChance(motifs = []) {
  const has = (m) => motifs.includes(m);
  if (has('mate') || has('back-rank mate')) return 'delivered checkmate';
  if (has('promotion')) return 'took your chance by promoting a pawn';
  const idea = ['knight fork', 'fork', 'pin', 'skewer', 'discovered attack', 'discovered check', 'double check'].find(has);
  if (idea) return `punished a mistake with a ${idea}`;
  if (has('hanging piece')) return 'won a piece that was left hanging';
  if (has('winning capture')) return 'won material after a mistake';
  return 'punished a mistake';
}

// game: { result, how, curve: [[move number, your chances before it], ...], found, at15, endgameAt, plies }.
// The best reasons first, each as { key, no, text } and for a move also { ply, san }: `text` goes
// after the move, or stands on its own when there is none. Empty when you didn't win.
export function whatWorked(game, n = 3, cfg = WORKED) {
  if (!game || game.result !== 'win') return [];
  const curve = (game.curve || []).filter((x) => Array.isArray(x) && Number.isFinite(x[1]));
  const wins = curve.map(([, w]) => w);
  const last = wins.at(-1);
  const out = [];
  const add = (key, no, text, more = {}) => out.push({ key, no, text, ...more });

  // The lowest point, when the game was turned around after it.
  const low = wins.indexOf(Math.min(...wins));
  if (wins[low] <= cfg.lost && Math.max(...wins.slice(low)) >= cfg.better) add('comeback', curve[low][0], `Came back from a losing position on move ${curve[low][0]}`);

  // The biggest chance the opponent gave that you took.
  const gain = (f) => {
    const k = curve.findIndex(([no]) => no === f.moveNo);
    return k > 0 ? wins[k] - wins[k - 1] : 0;
  };
  const best = [...(game.found || [])].filter((f) => f.san).sort((a, b) => gain(b) - gain(a))[0];
  if (best) add('chance', best.moveNo, tookChance(best.motifs), { ply: best.ply, san: best.san });

  // Winning from some move on, and never in danger again.
  const from = wins.findIndex((w, k) => w >= cfg.won && wins.slice(k).every((x) => x >= cfg.hold));
  if (from >= 0 && wins.length - from >= cfg.holdMoves) add('held', curve[from][0], `Winning from move ${curve[from][0]}, and you never let go`);

  // Level when the endgame began, won by the end of it.
  const eg = game.endgameAt == null ? -1 : curve.findIndex(([no]) => no >= game.endgameAt);
  if (eg >= 0 && wins[eg] >= cfg.even[0] && wins[eg] <= cfg.even[1] && last >= cfg.better) add('endgame', curve[eg][0], 'Outplayed your opponent in the endgame');

  if (game.at15 >= cfg.better) add('opening', 15, 'Came out of the opening with the better position');

  const slips = wins.filter((w, k) => k && wins[k - 1] - w >= cfg.slip).length;
  if (wins.length >= cfg.clean && !slips) add('steady', null, 'Steady all the way, without a single big mistake');

  if (byMate(game.how) && !best?.motifs?.includes('mate')) add('mate', null, 'Finished it with checkmate');
  if (onTime(game.how)) add('clock', null, last < 50 ? 'Kept fighting and won on the clock' : 'Handled the clock better than your opponent');

  if (!out.length) add('won', null, game.plies ? `Won it in ${Math.ceil(game.plies / 2)} moves` : 'Got the win');
  return out.slice(0, n);
}

// The same record as the import keeps, from a game gone through on the analysis board.
// wins[k]: your winning chances in position k (0 to 100), or null when it wasn't checked.
export function recordOf(game, moves, wins, { puzzles = [], skipMoves = 5 } = {}) {
  const track = [];
  moves.forEach((m, i) => {
    const moveNo = +m.before.split(' ')[5];
    if (m.color === game.userColor && moveNo >= skipMoves && Number.isFinite(wins[i])) track.push({ i, moveNo, win: wins[i] });
  });
  return { result: game.result, how: game.how, plies: moves.length, curve: track.map((t) => [t.moveNo, Math.round(t.win)]), found: chancesTaken(moves, track, puzzles).found, at15: Number.isFinite(wins[30]) ? Math.round(wins[30]) : null };
}

// A lost game without one costly move: how it went, in words.
export function howLost(game) {
  const wins = (game?.curve || []).map((x) => x?.[1]).filter(Number.isFinite);
  if (onTime(game?.how) && wins.at(-1) >= 40) return 'Lost on the clock, not on the board';
  return wins.length && wins.at(-1) <= 35 ? 'Slipped away bit by bit' : 'No single move cost you much';
}
