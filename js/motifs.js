// Names the tactical pattern in a move: forks, pins, skewers, discovered attacks, mates,
// free pieces. Pure functions on FEN strings, no engine and no DOM.
import { Chess } from './vendor/chess.js';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const FILES = 'abcdefgh';
const DIRS = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
};
DIRS.q = [...DIRS.b, ...DIRS.r];

const sq = (f, r) => `${FILES[f]}${r + 1}`;
const coords = (s) => [FILES.indexOf(s[0]), +s[1] - 1];
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
export const toMove = (m) => (typeof m === 'string' && UCI.test(m) ? { from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] } : m);

// Walk from `from` in each direction of a sliding piece: the pieces met, in order, with the squares passed.
export function rays(chess, from, type) {
  const out = [];
  const [f0, r0] = coords(from);
  for (const [df, dr] of DIRS[type] || []) {
    const hits = [];
    const passed = [];
    for (let f = f0 + df, r = r0 + dr; f >= 0 && f < 8 && r >= 0 && r < 8 && hits.length < 2; f += df, r += dr) {
      const s = sq(f, r);
      const p = chess.get(s);
      if (p) hits.push({ ...p, square: s, passed: [...passed] });
      passed.push(s);
    }
    out.push(hits);
  }
  return out;
}

export const kingSquare = (chess, color) => {
  for (const row of chess.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
};

// Is this enemy piece a real target: the king, something worth more than the attacker, or undefended?
export function target(chess, p, attackerType) {
  if (p.type === 'k') return true;
  if (VAL[p.type] > VAL[attackerType]) return true;
  return VAL[p.type] >= 3 && chess.attackers(p.square, p.color).length === 0;
}

// Motifs of one move (UCI like "e2e4" or SAN like "Nf7+") from `fen`. Returns a list of names.
export function moveMotifs(fen, move) {
  const before = new Chess(fen);
  const c = new Chess(fen);
  let mv;
  try { mv = c.move(toMove(move)); } catch { return []; }
  const us = mv.color;
  const them = us === 'w' ? 'b' : 'w';
  const type = mv.promotion || mv.piece;
  const out = new Set();
  const theirKing = kingSquare(c, them);
  const checkers = theirKing ? c.attackers(theirKing, us) : [];

  if (c.isCheckmate()) {
    out.add('mate');
    const back = them === 'w' ? '1' : '8';
    if (theirKing[1] === back && checkers.some((s) => s[1] === back && 'rq'.includes(c.get(s).type))) out.add('back-rank mate');
  }
  if (checkers.length >= 2) out.add('double check');
  if (mv.promotion) out.add('promotion');

  // Capturing a piece that nobody was guarding is a free piece. Taking a guarded piece worth
  // more than the capturer wins material too, but the piece was not left hanging.
  if (mv.captured && mv.captured !== 'p') {
    const guarded = c.attackers(mv.to, them).length > 0;
    if (!guarded) out.add('hanging piece');
    else if (VAL[mv.captured] > VAL[mv.piece]) out.add('winning capture');
  }

  // Fork: the moved piece attacks two or more real targets.
  if (mv.piece !== 'k') {
    let targets = 0;
    for (const row of c.board()) for (const p of row) {
      if (p && p.color === them && c.attackers(p.square, us).includes(mv.to) && target(c, p, type)) targets++;
    }
    if (targets >= 2) out.add(type === 'n' ? 'knight fork' : 'fork');
  }

  // Pin and skewer: two enemy pieces in a line from the moved piece.
  for (const [a, b] of rays(c, mv.to, type)) {
    if (!a || !b || a.color !== them || b.color !== them) continue;
    if (a.type !== 'k' && VAL[a.type] >= 3 && VAL[b.type] > VAL[a.type]) out.add('pin');
    else if (VAL[a.type] > VAL[b.type] && VAL[b.type] >= 3) out.add('skewer');
  }

  // Discovered attack: moving this piece opened a line for another of ours.
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== us || p.square === mv.to || !DIRS[p.type]) continue;
    for (const [a] of rays(c, p.square, p.type)) {
      if (!a || a.color !== them || !a.passed.includes(mv.from)) continue;
      if (a.type === 'k') out.add('discovered check');
      else if (target(c, a, p.type) && !rays(before, p.square, p.type).some(([x]) => x?.square === a.square)) out.add('discovered attack');
    }
  }
  return [...out];
}

// Motifs of a puzzle line (UCI moves, solver first). Only the solver's moves count.
export function lineMotifs(fen, moves) {
  const c = new Chess(fen);
  const out = new Set();
  for (let i = 0; i < moves.length; i++) {
    if (i % 2 === 0) for (const m of moveMotifs(c.fen(), moves[i])) out.add(m);
    try { c.move(toMove(moves[i])); } catch { break; }
  }
  return [...out];
}

// At or below this much piece material (both sides, pawns and kings not counted) it is an endgame.
export const ENDGAME_MATERIAL = 26;

// Material on the board without pawns and kings, both sides together (62 at the start).
export function pieceMaterial(fen) {
  let s = 0;
  for (const ch of fen.split(' ')[0]) {
    const v = VAL[ch.toLowerCase()];
    if (v && v < 100 && ch.toLowerCase() !== 'p') s += v;
  }
  return s;
}
