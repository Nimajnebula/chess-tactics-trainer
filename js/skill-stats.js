// The raw material of the skill ratings: what one game says about each area of your play.
// Everything here comes from the winning chances in every position, both players' clocks and
// the result, and is saved with the game as a small record (summary.sk). js/skills.js adds the
// records up and compares them with players of the same strength (js/skill-peers.js), which were
// measured with this same function (tools/calibrate-skills.mjs). Change a rule here and the
// peer numbers must be measured again. Pure, no DOM.
import { ENDGAME_MATERIAL } from './motifs.js';

export const SKILL_RULES = {
  version: 1,
  from: 8, // the first ply looked at (move 5), past the opening book
  openingPly: 30, // the position after move 15
  chance: 20, // the opponent's move cost them this many points of winning chances: a chance for you
  live: [10, 90], // outside these winning chances the game is as good as decided, so slips say little
  slip: 10, // a move that costs this much is a serious slip
  quiet: [20, 80], // positional play is measured in balanced positions
  quietCap: 10, // ...and one move counts for at most this much, so a blunder isn't counted here too
  endgamePlies: 6, // an endgame shorter than this (3 moves each) says nothing
  winning: 80, // a winning position
  losing: 20,
  clockFrom: 6, // clocks are compared from this move on
};

const r1 = (x) => Math.round(x * 10) / 10;
const r3 = (x) => Math.round(x * 1000) / 1000;
const within = (x, [lo, hi]) => x >= lo && x <= hi;

// Seconds left after each move, from the PGN's [%clk] comments (Chess.com and Lichess write them), or null.
export function pgnClocks(pgn) {
  const out = [...String(pgn || '').matchAll(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => +m[1] * 3600 + +m[2] * 60 + +m[3]);
  return out.length ? out : null;
}

// win: winning chances (0..100) for the side to move, by ply (index n = the final position; gaps allowed).
// material: piece material by ply (motifs.js pieceMaterial). clocks: seconds left after each ply, or null.
// nodes: how much Stockfish searched per position (a lighter search is noisier; the peers allow for it).
// first: the color to move at ply 0. result: 'win' | 'loss' | 'draw'. onTime: the game ended on time.
// Returns, all from the player's side:
//   { v, op, tac: [kept, chances], safe: [slips, moves], pos: [lost, moves], end: [points scored, chances (0 to 1) you entered the endgame with],
//     conv, def (points scored, 0 to 1, from a winning / losing position), clk, flag }
// An area the game says nothing about is left out.
export function gameSkills({ win, material, clocks = null, color, first = 'w', result, onTime = false, nodes = 0 }, R = SKILL_RULES) {
  const n = win.length - 1;
  const odd = color === first ? 0 : 1; // your moves are the plies with this parity
  const mine = (k) => (win[k] == null ? null : k % 2 === odd ? win[k] : 100 - win[k]);
  const points = { win: 1, draw: 0.5, loss: 0 }[result];
  const sk = { v: R.version, ...(nodes ? { nodes } : {}) };
  const tac = [0, 0], safe = [0, 0], pos = [0, 0];
  let best = -1, worst = 101;
  for (let k = R.from; k <= n; k++) {
    const w = mine(k);
    if (w == null) continue;
    if (k === n) break; // the final position is the result itself, not something to convert or save
    best = Math.max(best, w);
    worst = Math.min(worst, w);
    if (k % 2 !== odd || mine(k + 1) == null) continue;
    const lost = Math.max(0, w - mine(k + 1));
    const gift = k > R.from && mine(k - 1) != null ? Math.max(0, w - mine(k - 1)) : 0;
    const ending = material[k] <= ENDGAME_MATERIAL;
    if (gift >= R.chance) {
      tac[0] += 1 - Math.min(1, lost / gift);
      tac[1]++;
    } else {
      if (within(w, R.live)) { safe[1]++; if (lost >= R.slip) safe[0]++; }
      if (!ending && within(w, R.quiet)) { pos[0] += Math.min(lost, R.quietCap); pos[1]++; }
    }
  }
  // Where the opening left you: after move 15, or at the end of a shorter game.
  const op = n > R.from ? mine(Math.min(R.openingPly, n)) : null;
  if (op != null) sk.op = r1(op);
  if (tac[1]) sk.tac = [r3(tac[0]), tac[1]];
  if (safe[1]) sk.safe = safe;
  if (pos[1]) sk.pos = [r1(pos[0]), pos[1]];
  if (points != null) {
    if (best >= R.winning) sk.conv = points;
    if (worst <= R.losing) sk.def = points;
    // The endgame: what you scored, next to the winning chances you entered it with.
    const e = material.findIndex((m, k) => k >= R.from && m <= ENDGAME_MATERIAL);
    if (e >= 0 && n - e >= R.endgamePlies && mine(e) != null) sk.end = [points, r3(mine(e) / 100)];
  }
  const clk = clockLead(clocks, odd, R);
  if (clk != null) {
    sk.clk = r3(clk);
    // Your flag fell: the winning chances (0 to 1) you still had on the board.
    if (onTime && points === 0) sk.flag = r3((mine(n) ?? 50) / 100);
  }
  return sk;
}

// How far ahead on the clock you were, on average: the share of your starting time you had left
// minus your opponent's, from move 6 on (0.1 = 10% of the starting time ahead). Null without clocks.
export function clockLead(clocks, odd, R = SKILL_RULES) {
  if (!clocks) return null;
  const me = clocks.filter((_, k) => k % 2 === odd), opp = clocks.filter((_, k) => k % 2 !== odd);
  if (!(me[0] > 0) || !(opp[0] > 0)) return null;
  let sum = 0, moves = 0;
  for (let j = R.clockFrom - 1; j < Math.min(me.length, opp.length); j++) { sum += me[j] / me[0] - opp[j] / opp[0]; moves++; }
  return moves >= 5 ? sum / moves : null;
}
