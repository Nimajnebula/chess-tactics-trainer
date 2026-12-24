// What changed between two positions, so the board can slide the pieces that moved.
// Pure, so it can be tested in Node.

// The pieces on the board: square -> "wN".
export function piecesOf(chess) {
  const out = new Map();
  for (const row of chess.board()) for (const p of row) if (p) out.set(p.square, p.color + p.type);
  return out;
}

const far = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a[1] - b[1]));

// before, after: from piecesOf(). Returns null when it is not one move (a new puzzle, a jump
// through the line), else { glides: [{ from, to }], taken: [{ square, piece }], color }.
export function moveBetween(before, after) {
  const gone = [], come = [];
  for (const sq of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(sq), b = after.get(sq);
    if (a === b) continue;
    if (a) gone.push({ sq, piece: a });
    if (b) come.push({ sq, piece: b });
  }
  if (!come.length || come.length > 2 || gone.length > 3) return null;
  const color = come[0].piece[0];
  if (come.some((c) => c.piece[0] !== color)) return backTo(gone, come);
  const left = gone.filter((g) => g.piece[0] === color);
  if (left.length !== come.length) return null;
  const glides = [];
  for (const c of come) {
    // The same piece, else a pawn that promoted (or, going back, the piece it had become).
    const i = [(g) => g.piece === c.piece, (g) => far(g.sq, c.sq) === 1 && (g.piece[1] === 'p' || c.piece[1] === 'p')].map((f) => left.findIndex(f)).find((k) => k >= 0);
    if (i == null) return null;
    glides.push({ from: left.splice(i, 1)[0].sq, to: c.sq });
  }
  return { glides, taken: gone.filter((g) => g.piece[0] !== color).map((g) => ({ square: g.sq, piece: g.piece })), color };
}

// A capture taken back: the piece that was captured is there again, the other one goes home.
function backTo(gone, come) {
  if (gone.length !== 1 || come.length !== 2) return null;
  const home = come.find((c) => c.piece[0] === gone[0].piece[0]);
  if (!home || (home.piece !== gone[0].piece && home.piece[1] !== 'p')) return null;
  return { glides: [{ from: gone[0].sq, to: home.sq }], taken: [], color: home.piece[0] };
}
