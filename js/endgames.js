// Endgames page logic: set endgame positions you play out against Stockfish, what counts as
// done for each one, and your stars. Just for fun: no schedule, no due dates.
import { Chess } from './vendor/chess.js';

// goal: 'mate' (checkmate the computer), 'promote' (make a queen the computer can't win back
// at once) or 'draw' (hold the draw: reach a drawn result, or last HOLD_MOVES moves without
// the position turning lost).
export const GROUPS = [
  { id: 'mates', name: 'Checkmates', blurb: 'The basic mates every player needs. Drive the king to the edge, then finish it.' },
  { id: 'pawns', name: 'Pawn endings', blurb: 'Kings and pawns: the opposition, key squares and the breakthrough.' },
  { id: 'rooks', name: 'Rook endings', blurb: 'The two rook endings every club player meets: build a bridge, or hold the line.' },
  { id: 'tricks', name: 'Tricks and traps', blurb: 'Positions where knowing one idea turns the result around.' },
];

export const ENDGAMES = [
  { id: 'queen-mate', group: 'mates', level: 1, goal: 'mate', title: 'Queen and king',
    fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
    intro: 'Checkmate with a queen. Use the queen to box the king in, a knight\'s move away, then bring your own king up to help.',
    hint: 'Keep the queen a knight\'s move from the king so its box keeps shrinking. Watch out for stalemate!' },
  { id: 'two-rooks', group: 'mates', level: 1, goal: 'mate', title: 'Two rooks (the ladder)',
    fen: '8/8/3k4/8/8/8/8/R3K2R w - - 0 1',
    intro: 'Checkmate with two rooks. No king needed: the rooks take turns checking and cutting off a rank, like climbing a ladder.',
    hint: 'One rook cuts off a rank while the other gives check on the next one. If the king attacks a rook, move it to the far side of the board.' },
  { id: 'rook-mate', group: 'mates', level: 2, goal: 'mate', title: 'Rook and king',
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    intro: 'Checkmate with one rook. The rook cuts the king off, and your king pushes it back one rank at a time.',
    hint: 'Put your king opposite theirs (the opposition), then check with the rook. When you have nothing useful to do, make a waiting move with the rook.' },
  { id: 'two-bishops', group: 'mates', level: 3, goal: 'mate', title: 'Two bishops',
    fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1',
    intro: 'Checkmate with two bishops. Side by side they make a wall the king cannot cross. Drive it into a corner.',
    hint: 'Keep the bishops next to each other on the same rank or file and walk the wall forward, with your king close behind.' },
  { id: 'bishop-knight', group: 'mates', level: 4, goal: 'mate', title: 'Bishop and knight',
    fen: '8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1',
    intro: 'The hardest basic mate. You can only mate in a corner your bishop can reach, and you have 50 moves to do it.',
    hint: 'Drive the king to the edge first, then herd it along the edge (the "W" maneuver with the knight) toward a corner of your bishop\'s color.' },

  { id: 'king-in-front', group: 'pawns', level: 1, goal: 'promote', title: 'King in front of the pawn',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    intro: 'Your king is in front of its pawn on the sixth rank, so this wins whoever moves. Make a queen.',
    hint: 'Keep your king beside or in front of the pawn. Push the pawn only when the king has cleared its path.' },
  { id: 'opposition', group: 'pawns', level: 2, goal: 'promote', title: 'Take the opposition',
    fen: '8/8/3k4/8/2K5/3P4/8/8 w - - 0 1',
    intro: 'King and pawn against king. Walk your king in front of the pawn first, and take the opposition when the kings meet.',
    hint: 'Lead with the king, not the pawn. Aim for the squares two ranks in front of the pawn.' },
  { id: 'hold-pawn', group: 'pawns', level: 2, goal: 'draw', title: 'Stop the pawn',
    fen: '8/8/4k3/8/4P3/4K3/8/8 b - - 0 1',
    intro: 'Now you defend. Keep your king in front of the pawn and take the opposition, and it can never make a queen.',
    hint: 'When the kings face each other with one square between them, the side that just moved has the opposition. Step back straight, not to the side.' },
  { id: 'breakthrough', group: 'pawns', level: 2, goal: 'promote', title: 'The breakthrough',
    fen: '8/ppp3k1/8/PPP5/8/8/8/6K1 w - - 0 1',
    intro: 'Three pawns against three, and the black king is too far away. Sacrifice two pawns so the third gets through.',
    hint: 'Push the middle pawn first. Whatever takes it, push the pawn next to the one that took.' },

  { id: 'lucena', group: 'rooks', level: 3, goal: 'promote', title: 'Lucena: build a bridge',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    intro: 'The most important winning rook ending. Your king is stuck in front of the pawn. Build a bridge with your rook so it can come out.',
    hint: 'Check the king one file further away first, then lift your rook to the fourth rank. It will block the checks later.' },
  { id: 'philidor', group: 'rooks', level: 3, goal: 'draw', title: 'Philidor: hold the line',
    fen: '4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1',
    intro: 'The most important drawing rook ending. Keep your rook on your third rank so the white king can\'t come forward.',
    hint: 'Rook to the sixth rank now. Only when the pawn steps onto it, go to the back of the board and check from behind.' },

  { id: 'wrong-bishop', group: 'tricks', level: 1, goal: 'draw', title: 'The wrong bishop',
    fen: '7k/8/6K1/7P/8/3B4/8/8 b - - 0 1',
    intro: 'A bishop and a pawn up, but the bishop can\'t cover the corner square. Stay in the corner and it\'s a draw.',
    hint: 'Shuffle between h8 and g8. Their bishop can never drive you out of the corner.' },
  { id: 'queen-vs-pawn', group: 'tricks', level: 3, goal: 'mate', title: 'Queen against a pawn',
    fen: '8/8/8/8/8/8/3pk3/K6Q w - - 0 1',
    intro: 'The pawn is one step from queening. Check and pin until the king has to stand in front of it, then bring your king closer. Then mate.',
    hint: 'Each time the king blocks its own pawn, you get one free move to bring your king closer.' },
];

export const HOLD_MOVES = 15; // a draw is held after this many of your moves
export const GOALS = {
  mate: 'Checkmate the computer',
  promote: 'Make a queen and keep it',
  draw: `Hold the draw for ${HOLD_MOVES} moves`,
};
export const LEVELS = ['', 'Starter', 'Club', 'Tricky', 'Expert'];

// How strongly the computer plays: full strength defends perfectly; relaxed makes mistakes.
export const STRENGTHS = {
  strong: { label: 'Strong', search: { depth: 14 } },
  relaxed: { label: 'Relaxed', search: { depth: 2 } },
};
export const searchFor = (strength) => (STRENGTHS[strength] || STRENGTHS.strong).search;

export const endgameById = (id) => ENDGAMES.find((e) => e.id === id) || null;
export const sideToPlay = (eg) => eg.fen.split(' ')[1];

const pieces = (chess, color, type) => chess.board().flat().filter((p) => p && p.color === color && p.type === type).length;

// Where the game stands after a move. `chess` is the position now, `me` the player's color,
// `myMoves` how many moves the player has made, `eval` the computer's last score from its own
// side ({ cp } or { mate }), if any.
// Returns { state: 'won' | 'lost' | 'playing', reason }.
export function outcome(eg, chess, me, myMoves = 0, ev = null) {
  const them = me === 'w' ? 'b' : 'w';
  if (chess.isCheckmate()) {
    return chess.turn() === me ? { state: 'lost', reason: 'checkmated' } : { state: 'won', reason: 'checkmate' };
  }
  const drawn = chess.isStalemate() ? 'stalemate'
    : chess.isInsufficientMaterial() ? 'insufficient'
    : chess.isThreefoldRepetition() ? 'repetition'
    : chess.isDraw() ? 'fifty' : null;
  if (drawn) return eg.goal === 'draw' ? { state: 'won', reason: drawn } : { state: 'lost', reason: drawn };
  if (eg.goal === 'promote' && chess.turn() === me && pieces(chess, me, 'q') > pieces(chess, them, 'q') && pieces(chess, them, 'q') === 0) {
    return { state: 'won', reason: 'promoted' };
  }
  if (eg.goal === 'draw' && chess.turn() === me && myMoves >= HOLD_MOVES && !lostEval(ev)) {
    return { state: 'won', reason: 'held' };
  }
  return { state: 'playing', reason: '' };
}

// The computer's score (from its side) says it is winning.
export const lostEval = (ev) => !!ev && (ev.mate != null ? ev.mate > 0 : ev.cp >= 300);
// The computer's score says the player's win has gone.
export const winGone = (ev) => !!ev && (ev.mate != null ? ev.mate > 0 : ev.cp > -150);

export const REASONS = {
  checkmate: 'Checkmate!',
  checkmated: 'You were checkmated.',
  stalemate: 'Stalemate: a draw.',
  insufficient: 'Not enough pieces left to mate: a draw.',
  repetition: 'The same position three times: a draw.',
  fifty: 'Fifty moves without a capture or pawn move: a draw.',
  promoted: 'A new queen, and it\'s safe!',
  held: 'Held! The computer can\'t make progress.',
};

// Stars for a finished endgame: 3 without help, 2 with a little, 1 with a lot.
export const starsFor = (helps) => (helps <= 0 ? 3 : helps <= 2 ? 2 : 1);

/* ---------- Your stars, kept apart from the puzzle collection ---------- */
const KEY = 'tactics-trainer.endgames.v1';
let state = null;
const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);
function load() {
  if (state) return state;
  try { state = JSON.parse(ls()?.getItem(KEY)); } catch { state = null; }
  if (!state || typeof state !== 'object' || !state.done) state = { done: {}, strength: 'strong' };
  return state;
}
function save() { try { ls()?.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Could not save', e); } }

// Record a finished endgame. Keeps the best stars and the fewest moves.
export function recordWin(id, { helps = 0, moves = 0 } = {}) {
  const s = load();
  const prev = s.done[id] || { stars: 0, best: null, wins: 0 };
  const stars = starsFor(helps);
  s.done[id] = {
    stars: Math.max(prev.stars, stars),
    best: prev.best == null ? moves : Math.min(prev.best, moves),
    wins: prev.wins + 1,
  };
  save();
  // stars: earned this time (the saved record keeps the best).
  return { ...s.done[id], stars, newBest: prev.best == null || moves < prev.best };
}
export const resultOf = (id) => load().done[id] || null;
export function totals() {
  const d = load().done;
  const stars = ENDGAMES.reduce((n, e) => n + (d[e.id]?.stars || 0), 0);
  return { stars, maxStars: ENDGAMES.length * 3, done: ENDGAMES.filter((e) => d[e.id]).length, total: ENDGAMES.length };
}
export const strength = () => (STRENGTHS[load().strength] ? load().strength : 'strong');
export function setStrength(v) { if (STRENGTHS[v]) { load().strength = v; save(); } }
// The first endgame you haven't finished yet, easiest first.
export function nextUp() {
  const d = load().done;
  return [...ENDGAMES].sort((a, b) => a.level - b.level).find((e) => !d[e.id]) || null;
}
export function _reset() { state = { done: {}, strength: 'strong' }; save(); } // tests

// Move list text like "1. Kf2 Ke6 2. Ke3" for moves played from `fen`.
export function movesText(fen, sans) {
  if (!sans.length) return '';
  const [, turn, , , , full] = fen.split(' ');
  let n = +full || 1;
  let white = turn === 'w';
  let out = white ? '' : `${n}... `;
  for (const san of sans) {
    if (white) out += `${n}. ${san} `;
    else { out += `${san} `; n++; }
    white = !white;
  }
  return out.trim();
}

// Check that every position is legal and the player is to move with a sensible goal (tests).
export function validate(eg) {
  const c = new Chess(eg.fen);
  return !c.isGameOver() && GOALS[eg.goal] && GROUPS.some((g) => g.id === eg.group) && LEVELS[eg.level];
}
