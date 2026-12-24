// Endgames page logic: set endgame positions you play out against Stockfish, what counts as
// done for each one, and your stars. Just for fun: no schedule, no due dates.
import { Chess } from './vendor/chess.js';

// goal: 'mate' (checkmate the computer), 'promote' (make a queen the computer can't win back
// at once) or 'draw' (hold the draw: reach a drawn result, or last HOLD_MOVES moves without
// the position turning lost).
export const GROUPS = [
  { id: 'mates', name: 'Checkmates', blurb: 'The basic mates every player needs. Drive the king to the edge, then finish it.' },
  { id: 'patterns', name: 'Famous checkmate patterns', blurb: 'The mates with names. Learn the picture once and you will spot it in your own games. Each one has a move limit.' },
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

  // Famous patterns: short forced mates. mateIn is the most moves you get, the shortest
  // mate Stockfish finds (checked in the tests).
  { id: 'back-rank', group: 'patterns', level: 1, goal: 'mate', mateIn: 1, title: 'Back-rank mate',
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
    intro: 'The white king is hemmed in by its own pawns. A rook or queen on the back rank is all it takes.',
    hint: 'Your rook can reach the first rank, and the pawns on f2, g2 and h2 leave the king no way out.' },
  { id: 'arabian', group: 'patterns', level: 1, goal: 'mate', mateIn: 1, title: 'Arabian mate',
    fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1',
    intro: 'One of the oldest mates on record: a rook and a knight trap the king in the corner.',
    hint: 'The knight on f6 guards h7 and g8. Put the rook next to the king, where the knight protects it.' },
  { id: 'epaulette', group: 'patterns', level: 1, goal: 'mate', mateIn: 1, title: 'Epaulette mate',
    fen: '3rkr2/ppp3pp/8/8/8/7Q/PPP2PPP/6K1 w - - 0 1',
    intro: 'The black king sits between its own rooks, like the shoulder pieces on a uniform. They block its only ways out.',
    hint: 'A check from straight in front of the king covers both squares beside it. The queen can get there in one move.' },
  { id: 'anastasia', group: 'patterns', level: 2, goal: 'mate', mateIn: 2, title: 'Anastasia\'s mate',
    fen: '5r1k/4Nppp/8/7Q/8/4R3/6PP/6K1 w - - 0 1',
    intro: 'A knight on e7 and a rook on the h-file trap the king against the edge. Open the h-file first.',
    hint: 'Give up the queen on h7 to pull the king out. Then the rook checks on the h-file and the knight covers g6 and g8.' },
  { id: 'boden', group: 'patterns', level: 2, goal: 'mate', mateIn: 2, title: 'Boden\'s mate',
    fen: '2kr1b1r/pp1n1ppp/2p5/8/5B2/3B1Q2/PPP2PPP/R5K1 w - - 0 1',
    intro: 'Two bishops on crossing diagonals mate a king that has castled queenside. First break open its shelter.',
    hint: 'Sacrifice the queen on c6. After b7 takes, the light-squared bishop checks from a6 and the other bishop covers b8 and c7.' },
  { id: 'damiano', group: 'patterns', level: 2, goal: 'mate', mateIn: 2, title: 'Damiano\'s mate',
    fen: 'r4rk1/ppp3p1/4p1P1/8/7R/8/PPP2PP1/3QK3 w - - 0 1',
    intro: 'A pawn on g6 guards h7, so a queen that lands there cannot be taken. Named for a 1512 chess book.',
    hint: 'Bring the queen to the h-file. Black has no way to stop it reaching h7.' },
  { id: 'legal', group: 'patterns', level: 2, goal: 'mate', mateIn: 2, title: 'L\u00e9gal\'s mate',
    fen: 'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6',
    intro: 'The opening trap: you let Black take your queen, and now the minor pieces mate the king in the middle of the board.',
    hint: 'Check on f7 with the bishop. When the king steps to e7, a knight jumps to d5.' },
  { id: 'opera', group: 'patterns', level: 2, goal: 'mate', mateIn: 2, title: 'The Opera mate',
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    intro: 'The finish of Morphy\'s famous game at the Paris Opera in 1858. A rook on the back rank, guarded by a bishop.',
    hint: 'Offer the queen on b8 to pull the knight on d7 away from d8. Then the rook mates, covered by the bishop on g5.' },
  { id: 'smothered', group: 'patterns', level: 3, goal: 'mate', mateIn: 4, title: 'Smothered mate',
    fen: 'r6k/4n1pp/8/6N1/2Q5/8/5PPP/6K1 w - - 0 1',
    intro: 'Philidor\'s legacy: the king is surrounded by its own pieces, and a lone knight mates it. Every move is a check.',
    hint: 'Knight check on f7, then a double check from h6. When the king goes back to h8, offer the queen on g8 so it is boxed in, and the knight returns to f7.' },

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
// The goal in words for one position, with the move limit for the famous patterns.
export const goalText = (eg) => (eg.mateIn ? `Checkmate in ${eg.mateIn === 1 ? 'one move' : `${eg.mateIn} moves`}` : GOALS[eg.goal]);
export const LEVELS = ['', 'Starter', 'Club', 'Tricky', 'Expert'];
// What sets an endgame apart from the others in its set, in a word or two. The basic mates all
// have the same goal, so they say how hard they are.
export const goalShort = (eg) => (eg.group === 'mates' ? LEVELS[eg.level] : eg.mateIn ? `Mate in ${eg.mateIn}`
  : { mate: 'Checkmate', promote: 'Make a queen', draw: 'Hold the draw' }[eg.goal]);

// How strongly the computer plays: full strength defends perfectly; relaxed makes mistakes.
export const STRENGTHS = {
  strong: { label: 'Strong', search: { depth: 14 } },
  relaxed: { label: 'Relaxed', search: { depth: 2 } },
};
// The search used to judge a position (warnings, a held draw), whatever the computer's strength.
export const JUDGE = STRENGTHS.strong.search;
export const searchFor = (strength) => (STRENGTHS[strength] || STRENGTHS.strong).search;

export const endgameById = (id) => ENDGAMES.find((e) => e.id === id) || null;
export const sideToPlay = (eg) => eg.fen.split(' ')[1];

const pieces = (chess, color, type) => chess.board().flat().filter((p) => p && p.color === color && p.type === type).length;

// Your winning chance for the bar behind the board. `win` is what the computer's last search says,
// or null before it has moved: then the goal says what the position is worth.
export function endgameWin(eg, chess, me, win = null) {
  if (chess.isCheckmate()) return chess.turn() === me ? 0 : 100;
  if (chess.isGameOver()) return 50;
  return win ?? (eg.goal === 'draw' ? 50 : 100);
}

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
  if (eg.mateIn && myMoves >= eg.mateIn) return { state: 'lost', reason: 'slow' };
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

const PIECE_NAMES = { k: 'King', q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight', p: 'Pawn' };

// The warning after the computer replies, naming your move that let the result slip, or ''.
// `ev` is the computer's score from its own side; `lastSan` your last move.
export function warnText(eg, ev, lastSan) {
  const yours = lastSan ? `your last move, ${lastSan},` : 'your last move';
  if (eg.goal === 'draw') return lostEval(ev) ? `Careful: ${yours} lets the computer win. No move holds from here, so take it back and try another.` : '';
  return winGone(ev) ? `Stockfish no longer sees a win for you: ${yours} let it slip. Take it back and try another, or play on.` : '';
}

// A hint from Stockfish's best line for the player (`line` scored from the player's side, as the
// engine gives it with the player to move). Shows the whole move: the piece and where it goes.
// When no move keeps the goal, says so instead and points to Take back.
// Returns { msg, from, to } (from/to null when there is no move worth showing).
export function hintFor(eg, chess, line) {
  const u = line?.pv?.[0];
  if (!u) return { msg: 'No hint right now.', from: null, to: null };
  const lost = eg.goal === 'draw'
    ? (line.mate != null ? line.mate < 0 : line.cp <= -300)
    : (line.mate != null ? line.mate < 0 : line.cp < 150);
  if (lost && chess.history().length) {
    return { msg: eg.goal === 'draw'
      ? 'No move holds the draw from here. One of your earlier moves let it slip: take it back and try another.'
      : 'No move wins from here any more. Take back your last move and try another.', from: null, to: null };
  }
  const piece = chess.get(u.slice(0, 2));
  const name = PIECE_NAMES[piece?.type] || 'Piece';
  const promo = u[4] ? ` and make a ${PIECE_NAMES[u[4]].toLowerCase()}` : '';
  return { msg: `Hint: ${name} from ${u.slice(0, 2)} to ${u.slice(2, 4)}${promo}.`, from: u.slice(0, 2), to: u.slice(2, 4) };
}

export const REASONS = {
  checkmate: 'Checkmate!',
  checkmated: 'You were checkmated.',
  stalemate: 'Stalemate: a draw.',
  insufficient: 'Not enough pieces left to mate: a draw.',
  repetition: 'The same position three times: a draw.',
  fifty: 'Fifty moves without a capture or pawn move: a draw.',
  promoted: 'A new queen, and it\'s safe!',
  slow: 'No mate in time: the pattern has a faster way.',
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
// The one to open the page with: the next one to finish, then any still short of three stars.
export const featured = () => nextUp() || ENDGAMES.find((e) => resultOf(e.id).stars < 3) || ENDGAMES[0];
// How far you are in one set, and the endgame its board shows first: the next one to finish in it,
// but not the one already on the big board.
export function setProgress(group) {
  const list = ENDGAMES.filter((e) => e.group === group);
  return { list, done: list.filter((e) => resultOf(e.id)).length, show: list.find((e) => !resultOf(e.id) && e !== featured()) || list.find((e) => e !== featured()) };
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
  return !c.isGameOver() && GOALS[eg.goal] && (eg.mateIn == null || (eg.goal === 'mate' && eg.mateIn >= 1)) && GROUPS.some((g) => g.id === eg.group) && LEVELS[eg.level];
}
