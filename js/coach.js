// The coach: says in plain words why a move is the best one, and what a worse move allowed.
// It reads Stockfish's line move by move and only says what it can check on the board: a fork is
// named when the fork really wins something in the line, a threat when Stockfish finds it.
// Everything except coachFor is pure (FEN strings and UCI moves in, sentences out).
import { Chess } from './vendor/chess.js';
import { VAL, toMove, rays, kingSquare, target, pieceMaterial, ENDGAME_MATERIAL } from './motifs.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const other = (c) => (c === 'w' ? 'b' : 'w');
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const at = (p) => `the ${NAME[p.type]} on ${p.square}`;
const bare = (san) => san.replace(/[+#]+$/, '');
const pieces = (c) => c.board().flat().filter(Boolean);
const upTo = (n, xs) => xs.slice(0, n);

// Plays a line (UCI) from a position: the moves that were legal, as chess.js move objects.
export function playLine(fen, line) {
  const c = new Chess(fen);
  const out = [];
  for (const u of line || []) { try { out.push(c.move(toMove(u))); } catch { break; } }
  return out;
}

// The captures on one square right before move i of a game. A move that takes back there wins
// only what the whole exchange wins. { square, mine, theirs }, seen by the player of move i.
export function exchangeBefore(moves, i) {
  const square = moves[i - 1]?.to ?? null;
  const out = { square, mine: [], theirs: [] };
  for (let j = i - 1; j >= 0 && moves[j].captured && moves[j].to === square; j--) {
    out[(i - j) % 2 ? 'theirs' : 'mine'].push(moves[j].captured);
  }
  return out;
}

// What the line wins for the side that starts it, once the captures have stopped:
// { gain (pawns), won, lost (piece letters left after equal trades cancel), by: index of the move
// that takes the biggest piece won }. Null when the line is too short to tell.
export function outcome(moves, prior = null) {
  if (!moves.length) return null;
  const me = moves[0].color;
  const mine = [...(prior?.mine || [])], theirs = [...(prior?.theirs || [])];
  let promoted = 0;
  let last = null;
  for (let k = 0; k < Math.min(moves.length, 10); k++) {
    const m = moves[k];
    if (m.captured) (m.color === me ? mine : theirs).push(m.captured);
    if (m.promotion) promoted += (m.color === me ? 1 : -1) * (VAL[m.promotion] - 1);
    const next = moves[k + 1];
    // Settled: the opponent has answered, and the next move takes and promotes nothing.
    if (m.color !== me && next && !next.captured && !next.promotion) last = { mine: [...mine], theirs: [...theirs], promoted };
  }
  if (!last) return null;
  const sum = (a) => a.reduce((s, t) => s + VAL[t], 0);
  const gain = sum(last.mine) - sum(last.theirs) + last.promoted;
  const won = [...last.mine], lost = [];
  for (const t of last.theirs) {
    const same = won.findIndex((x) => VAL[x] === VAL[t]);
    if (same >= 0) won.splice(same, 1); else lost.push(t);
  }
  const big = [...won].sort((a, b) => VAL[b] - VAL[a])[0];
  const by = big ? moves.findIndex((m) => m.color === me && m.captured && VAL[m.captured] === VAL[big]) : -1;
  return { gain, won, lost, by, promoted: last.promoted };
}

// "wins a rook", "wins the exchange (a rook for a knight)", "wins two pawns". Null when nothing is won.
export function gainText(o) {
  if (!o || o.gain < 1 || !o.won.length || o.promoted) return null;
  const count = (a) => ['q', 'r', 'b', 'n', 'p'].map((t) => [t, a.filter((x) => x === t).length]).filter(([, n]) => n)
    .map(([t, n]) => (n === 1 ? `a ${NAME[t]}` : `${['', '', 'two', 'three', 'four'][n] || n} ${NAME[t]}s`));
  if (!o.lost.length) return `wins ${list(count(o.won))}`;
  if (o.won.join() === 'r' && o.lost.length === 1 && 'bn'.includes(o.lost[0])) return `wins the exchange (a rook for a ${NAME[o.lost[0]]})`;
  return `wins ${list(count(o.won))} for ${list(count(o.lost))}`;
}

// A piece that can be taken for profit: attacked by something cheaper, or attacked and not defended.
function loose(c, p) {
  if (p.type === 'k') return null;
  const by = c.attackers(p.square, other(p.color)).map((s) => ({ ...c.get(s), square: s })).sort((a, b) => VAL[a.type] - VAL[b.type]);
  if (!by.length) return null;
  return VAL[by[0].type] < VAL[p.type] || !c.attackers(p.square, p.color).length ? by[0] : null;
}

/* ---------- Checkmate ---------- */
function mateReason(c, mv) {
  const them = other(mv.color);
  const king = kingSquare(c, them);
  const checkers = c.attackers(king, mv.color);
  const near = pieces(c).filter((p) => Math.max(Math.abs(p.square.charCodeAt(0) - king.charCodeAt(0)), Math.abs(p.square[1] - king[1])) === 1);
  const own = near.filter((p) => p.color === them);
  const files = 'ah'.includes(king[0]) ? 2 : 3;
  const edge = '18'.includes(king[1]);
  if (checkers.length > 1) return 'It is double check, so only a king move could help, and the king has none.';
  const by = { ...c.get(checkers[0]), square: checkers[0] };
  if (by.type === 'n' && own.length === (edge ? (files === 2 ? 3 : 5) : files === 2 ? 5 : 8)) return 'The king is smothered: its own pieces fill every square around it.';
  const front = own.filter((p) => p.square[1] !== king[1]);
  if (edge && by.square[1] === king[1] && 'rq'.includes(by.type) && king[1] === (them === 'w' ? '1' : '8') && front.length === files) {
    return 'The king is shut in on the last rank by its own pieces.';
  }
  if (near.some((p) => p.square === by.square)) {
    const guard = c.attackers(by.square, mv.color)[0];
    if (guard) return `${`The ${NAME[c.get(guard).type]} on ${guard}`} protects the ${NAME[by.type]}, so the king can't take it, and it has nowhere to go.`;
  }
  return 'The king has no safe square, and nothing can block the check or take the piece giving it.';
}

/* ---------- Tactics ---------- */
// The tactic in moves[k], checked against what the line then wins. Returns words that follow the
// move's name ("forks the king on e8 and the rook on a8") with the arrows that show it, or null.
function tactic(moves, k = 0) {
  const mv = moves[k];
  const c = new Chess(mv.after);
  const us = mv.color, them = other(us);
  const type = mv.promotion || mv.piece;
  const rest = moves.slice(k + 1);
  const taken = rest[0]?.to === mv.to; // the piece is simply captured
  const falls = (...sqs) => rest.some((m) => m.color === us && m.captured && sqs.includes(m.to));
  const enemies = pieces(c).filter((p) => p.color === them);

  if (c.inCheck() && c.attackers(kingSquare(c, them), us).length > 1) return { kind: 'double check', text: 'gives double check, so the king has to move', arrows: c.attackers(kingSquare(c, them), us).map((s) => [s, kingSquare(c, them)]) };
  if (!taken) {
    const hits = enemies.filter((p) => c.attackers(p.square, us).includes(mv.to) && target(c, p, type)).sort((a, b) => VAL[b.type] - VAL[a.type]);
    if (hits.length > 1 && mv.piece !== 'k' && falls(...hits.map((p) => p.square))) return { kind: 'fork', text: `forks ${list(upTo(3, hits).map(at))}`, arrows: upTo(3, hits).map((p) => [mv.to, p.square]) };
    for (const [a, b] of rays(c, mv.to, type)) {
      if (!a || !b || a.color !== them || b.color !== them || VAL[a.type] <= VAL[b.type] || VAL[b.type] < 3) continue;
      if (falls(b.square)) return { kind: 'skewer', text: `skewers ${at(a)}: once it moves, ${at(b)} is there to take`, arrows: [[mv.to, b.square]] };
    }
    for (const [a, b] of rays(c, mv.to, type)) {
      if (!a || !b || a.color !== them || b.color !== them || a.type === 'k' || VAL[a.type] < 3 || VAL[b.type] <= VAL[a.type]) continue;
      if (falls(a.square)) return { kind: 'pin', text: `pins ${at(a)} to ${at(b)}`, arrows: [[mv.to, b.square]] };
    }
  }
  const before = new Chess(mv.before);
  for (const p of pieces(c)) {
    if (p.color !== us || p.square === mv.to || !'brq'.includes(p.type)) continue;
    for (const [a] of rays(c, p.square, p.type)) {
      if (!a || a.color !== them || !a.passed.includes(mv.from)) continue;
      if (rays(before, p.square, p.type).some(([x]) => x?.square === a.square)) continue;
      if (a.type === 'k') return { kind: 'discovered check', text: `uncovers a check from ${at(p)}`, arrows: [[p.square, a.square]] };
      if (target(c, a, p.type) && falls(a.square)) return { kind: 'discovered attack', text: `opens the line for ${at(p)}, which now attacks ${at(a)}`, arrows: [[p.square, a.square]] };
    }
  }
  if (mv.promotion) return { kind: 'promotion', text: `turns the pawn into a ${NAME[mv.promotion]}` };
  if (!taken && !mv.captured) {
    const hit = enemies.find((p) => p.type !== 'k' && c.attackers(p.square, us).includes(mv.to) && falls(p.square));
    if (hit) return { kind: 'attack', text: `attacks ${at(hit)}`, arrows: [[mv.to, hit.square]] };
  }
  return null;
}

/* ---------- Quiet moves ---------- */
const enemyPawnCanHit = (c, square, them) => {
  const f = square.charCodeAt(0), r = +square[1];
  return pieces(c).some((p) => p.type === 'p' && p.color === them && Math.abs(p.square.charCodeAt(0) - f) === 1 && (them === 'b' ? +p.square[1] > r : +p.square[1] < r));
};
function reach(fen, square, color) {
  const parts = fen.split(' ');
  parts[1] = color; parts[3] = '-';
  try { return new Chess(parts.join(' '), { skipValidation: true }).moves({ square, verbose: true }).length; } catch { return 0; }
}
const HOME = { w: { c: 'c1', f: 'f1' }, b: { c: 'c8', f: 'f8' } };
const pawnsOf = (c, color) => pieces(c).filter((p) => p.type === 'p' && p.color === color);
const pawnGuards = (color, from, to) => Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 1 && +to[1] - +from[1] === (color === 'w' ? 1 : -1);
// Same position, the other side to move: what the side that just moved could do next.
function again(fen) {
  const parts = fen.split(' ');
  parts[1] = other(parts[1]); parts[3] = '-';
  try { return new Chess(parts.join(' ')); } catch { return null; }
}
const canCastle = (c) => !!c && !c.inCheck() && c.moves().some((m) => m.startsWith('O-O'));
const wing = (sq) => ('abc'.includes(sq[0]) ? 'queenside' : 'fgh'.includes(sq[0]) ? 'kingside' : 'center');

// The plans strong players talk about most when they explain a quiet move in their Lichess studies:
// hitting the center, getting ready for a pawn push, giving a bishop its diagonal, rooks on files,
// clearing the way to castle. Only used when nothing more pressing is true of the move.
function planFacts(mv, before, c) {
  const us = mv.color, them = other(us);
  const up = us === 'w' ? 1 : -1;
  const sq = (file, rank) => (file >= 'a' && file <= 'h' && rank >= 1 && rank <= 8 ? `${file}${rank}` : null);
  const beside = (s, d) => String.fromCharCode(s.charCodeAt(0) + d);
  const moveNo = +mv.before.split(' ')[5];
  const theirPawns = pawnsOf(c, them);
  const out = [];
  const loosePawn = (p) => !theirPawns.some((q) => pawnGuards(them, q.square, p.square));
  if (mv.piece === 'p') {
    // A pawn that hits another pawn: the break. The pawn a chain stands on matters most.
    const hit = theirPawns.find((p) => pawnGuards(us, mv.to, p.square));
    if (hit) {
      const holds = theirPawns.find((q) => pawnGuards(them, hit.square, q.square));
      out.push(holds ? `attacks the pawn on ${hit.square}, which holds up the one on ${holds.square}` : `challenges the pawn on ${hit.square}`);
    }
    // Backs up a center pawn, or gets the next one ready to go.
    const front = [-1, 1].map((d) => sq(beside(mv.to, d), +mv.to[1] + up)).filter(Boolean);
    const backed = front.find((s) => 'de'.includes(s[0]) && c.get(s)?.type === 'p' && c.get(s).color === us);
    if (backed) out.push(`backs up the pawn on ${backed}`);
    const push = front.find((s) => 'de'.includes(s[0]) && '45'.includes(s[1]) && !c.get(s) && [1, 2].some((n) => {
      const from = sq(s[0], +s[1] - n * up), p = from && c.get(from);
      return p?.type === 'p' && p.color === us && (n === 1 || from[1] === (us === 'w' ? '2' : '7') && !c.get(sq(s[0], +s[1] - up)));
    }));
    if (push && !backed) out.push(`gets ready to push a pawn to ${push}`);
    // A bishop at home gets a way out.
    if (moveNo <= 12) {
      const long = { b: 'c', g: 'f' }[mv.from[0]];
      const own = (s) => c.get(s)?.type === 'b' && c.get(s).color === us;
      const doors = long ? [long] : { d: ['c'], e: ['f'] }[mv.from[0]] || [];
      const bishop = doors.map((f) => HOME[us][f]).find(own);
      if (bishop && reach(mv.after, bishop, us) > reach(mv.before, bishop, us)) out.push(long ? `makes room for a bishop on ${mv.from}` : `opens the way for the bishop on ${bishop}`);
    }
    const far = us === 'w' ? +mv.to[1] : 9 - mv.to[1];
    if (!out.length && far >= 4 && wing(mv.to) !== 'center' && !loose(c, { type: 'p', color: us, square: mv.to })) out.push(`takes space on the ${wing(mv.to)}`);
    return out;
  }
  const target1 = theirPawns.find((p) => c.attackers(p.square, us).includes(mv.to) && !before.attackers(p.square, us).includes(mv.from) && loosePawn(p));
  if (mv.piece === 'b' && ['b2', 'g2', 'b7', 'g7'].includes(mv.to)) out.push('puts the bishop on the long diagonal');
  if (mv.piece === 'r' && mv.from[0] !== mv.to[0]) {
    const f = mv.to[0];
    const mine = pawnsOf(c, us).filter((p) => p.square[0] === f), theirs = theirPawns.filter((p) => p.square[0] === f);
    const big = pieces(c).find((p) => p.color === them && 'kq'.includes(p.type) && p.square[0] === f);
    if (!mine.length && theirs.length) out.push(`puts the rook on the half-open ${f}-file, facing the pawn on ${theirs[0].square}`);
    else if (!mine.length && !theirs.length) out.push(`puts the rook on the open ${f}-file`);
    else if (big) out.push(`lines the rook up with the ${NAME[big.type]} on ${big.square}`);
    else if ('de'.includes(f)) out.push(`puts the rook behind the ${f}-pawn, on a center file`);
  }
  if (target1) {
    const n = c.attackers(target1.square, us).length;
    out.push(`${n > 1 ? 'adds pressure on' : 'attacks'} the pawn on ${target1.square}`);
  }
  // In front of a pawn nobody can support from behind: it stays where it is.
  const stopped = c.get(sq(mv.to[0], +mv.to[1] + up) || 'a1');
  if ('nb'.includes(mv.piece) && 'cdef'.includes(mv.to[0]) && stopped?.type === 'p' && stopped.color === them && loosePawn({ square: `${mv.to[0]}${+mv.to[1] + up}` })
    && !theirPawns.some((q) => Math.abs(q.square.charCodeAt(0) - mv.to.charCodeAt(0)) === 1)) out.push(`stands in front of the pawn on ${mv.to[0]}${+mv.to[1] + up} and holds it there`);
  if (mv.piece !== 'k' && 'kqbn'.includes(mv.piece) && ['1', '8'].includes(mv.from[1]) && !canCastle(before) && canCastle(again(mv.after))) out.push('clears the way to castle');
  return out;
}

// What a move without a tactic does, most important first. Each is true on the board as it stands.
function quietFacts(mv) {
  const before = new Chess(mv.before), c = new Chess(mv.after);
  const us = mv.color, them = other(us);
  const out = [];
  const rank = us === 'w' ? +mv.to[1] : 9 - mv.to[1];
  if (/^O-O/.test(mv.san)) return ['tucks the king away and brings the rook into the game'];
  if (before.inCheck()) out.push(mv.piece === 'k' ? 'steps out of check' : mv.captured ? 'gets out of check by taking' : 'blocks the check');
  const was = before.get(mv.from);
  const danger = mv.piece !== 'p' && loose(before, { ...was, square: mv.from });
  if (danger && !loose(c, { type: mv.piece, color: us, square: mv.to })) out.push(`moves the ${NAME[mv.piece]} out of danger from ${at(danger)}`);
  for (const p of pieces(c)) {
    if (p.color !== us || p.square === mv.to || VAL[p.type] > 9) continue;
    if (loose(before, p) && !loose(c, p) && c.attackers(p.square, us).includes(mv.to)) { out.push(`defends ${at(p)}`); break; }
  }
  const taken = loose(c, { type: mv.piece, color: us, square: mv.to });
  if (!taken) {
    const hit = pieces(c).filter((p) => p.color === them && p.type !== 'k' && p.type !== 'p' && c.attackers(p.square, us).includes(mv.to) && target(c, p, mv.piece)).sort((a, b) => VAL[b.type] - VAL[a.type])[0];
    if (hit) out.push(hit.type === mv.piece ? `offers to trade ${NAME[mv.piece]}s` : `attacks ${at(hit)}`);
    for (const [a, b] of rays(c, mv.to, mv.piece)) {
      if (a && b && a.color === them && b.color === them && 'kq'.includes(b.type) && 'nbr'.includes(a.type) && VAL[b.type] > VAL[a.type]) { out.push(`pins ${at(a)} to ${at(b)}`); break; }
    }
  }
  const file = (sq, color) => pieces(c).some((p) => p.type === 'p' && p.square[0] === sq[0] && (!color || p.color === color));
  if (mv.piece === 'p') {
    const f = mv.to.charCodeAt(0);
    const passed = !pieces(c).some((p) => p.type === 'p' && p.color === them && Math.abs(p.square.charCodeAt(0) - f) <= 1 && (us === 'w' ? +p.square[1] > +mv.to[1] : +p.square[1] < +mv.to[1]));
    const hit = pieces(c).find((p) => p.color === them && 'nbrq'.includes(p.type) && c.attackers(p.square, us).includes(mv.to));
    if (hit && !out.some((x) => x.startsWith('attacks'))) out.push(`attacks ${at(hit)}`);
    if (!hit && 'ah'.includes(mv.to[0]) && !passed) {
      // A small pawn move at the edge that takes a square away from a knight or bishop.
      const sq = `${mv.to[0] === 'a' ? 'b' : 'g'}${us === 'w' ? +mv.to[1] + 1 : mv.to[1] - 1}`;
      const kept = !c.get(sq) && before.attackers(sq, them).map((x) => before.get(x)).find((p) => 'nb'.includes(p.type));
      if (kept && !before.attackers(sq, us).some((x) => before.get(x).type === 'p')) out.push(`keeps the ${NAME[kept.type]} out of ${sq}`);
    }
    if (!out.length && 'de'.includes(mv.to[0]) && (rank === 4 || rank === 5)) out.push('takes space in the center');
    if (passed && rank >= 4) out.push(`pushes the passed pawn, ${rank === 7 ? 'one step' : `${8 - rank} steps`} from becoming a queen`);
  }
  if (mv.piece === 'r') {
    if (rank === 7) out.push('puts the rook on the seventh rank, among the pawns');
    else if (mv.to[0] !== mv.from[0] && !file(mv.to) && file(mv.from)) out.push(`puts the rook on the open ${mv.to[0]}-file`);
  }
  if (mv.piece === 'n' && rank >= 4 && rank <= 6 && !enemyPawnCanHit(c, mv.to, them) && c.attackers(mv.to, us).some((s) => c.get(s).type === 'p')) {
    out.push(`settles the knight on ${mv.to}, where no pawn can chase it away`);
  }
  let plans = null;
  const endgame = pieceMaterial(mv.before) <= ENDGAME_MATERIAL / 2;
  const middle = (sq) => Math.max(Math.abs(sq.charCodeAt(0) - 100.5), Math.abs(sq[1] - 4.5));
  if (mv.piece === 'k' && endgame && middle(mv.to) < middle(mv.from)) out.push('brings the king toward the center, where it is strong in an endgame');
  if ('nb'.includes(mv.piece) && mv.from[1] === (us === 'w' ? '1' : '8') && +mv.before.split(' ')[5] <= 15) out.push(`brings the ${NAME[mv.piece]} into the game`);
  if ('nbrq'.includes(mv.piece) && !out.length && !taken) {
    const a = reach(mv.before, mv.from, us), b = reach(mv.after, mv.to, us);
    if (b >= a + 4 && !(plans ||= planFacts(mv, before, c)).length) out.push(`gives the ${NAME[mv.piece]} more room, from ${a} square${a === 1 ? '' : 's'} to ${b}`);
  }
  // A move that is simply lost to a cheaper piece has no plan worth praising.
  // Nothing twice about one square, and no second fact after one that already runs on.
  if (!taken) for (const x of plans || planFacts(mv, before, c)) {
    const about = x.match(/\b[a-h][1-8]\b/g) || [];
    if (!about.some((s) => out.some((o) => o.includes(s))) && !out.at(-1)?.includes(',')) out.push(x);
  }
  return out;
}

/* ---------- One move in words ---------- */
// line: the move and Stockfish's best play after it (UCI). mate: moves to a forced mate, if any.
// prior: exchangeBefore() of this move; `unsure` when it can't be known.
// Returns { san, does: "forks ...", more: ["After Kd7, Nxa8 wins a rook."], strong, kind } or null.
// `show`: { ply, kind, arrows }, the tactic as arrows on the position after that many moves of the line.
// `strong`: it mates or wins material, not just a sensible move. `value`: how much, in pawns (100 for mate).
export function describeMove(fen, line, { mate = null, prior = null, unsure = false } = {}) {
  const moves = playLine(fen, line);
  const mv = moves[0];
  if (!mv) return null;
  const san = mv.san;
  const end = new Chess(mv.after);
  const back = mv.captured && prior?.square === mv.to && prior.theirs.length ? prior : null;
  const shown = (t, ply = 1) => (t?.arrows ? { ply, kind: t.kind, arrows: t.arrows } : null);
  const res = (kind, does, more = [], strong = true, show = null) => ({ san, show, kind, does, more: more.filter(Boolean), strong, value: kind === 'mate' ? 100 : strong ? outcome(moves, back)?.gain ?? 1 : 0 });
  if (end.isCheckmate()) {
    const king = kingSquare(end, other(mv.color));
    return res('mate', 'is checkmate', [mateReason(end, mv)], true, { ply: 1, kind: 'checkmate', arrows: end.attackers(king, mv.color).map((s) => [s, king]) });
  }

  const maybeBack = unsure && !!mv.captured;
  const o = outcome(moves, back);
  // The piece is offered: the opponent takes it on the next move, for less than it is worth.
  const offered = moves[1]?.to === mv.to && VAL[mv.promotion || mv.piece] - VAL[mv.captured || 'p'] * (mv.captured ? 1 : 0) >= 2 && mv.piece !== 'p';
  if (mate > 0) {
    const more = [];
    const all = moves.slice(0, 2 * mate - 1);
    const done = all.length === 2 * mate - 1 && all.at(-1).san.endsWith('#');
    if (done && mate === 2) {
      const only = end.moves().length === 1;
      more.push(only ? `${all[1].san} is the only legal reply, and then ${bare(all[2].san)} is checkmate.` : `If ${all[1].san}, then ${bare(all[2].san)} is checkmate.`);
    } else if (done && mate <= 4) more.push(`One way it ends: ${all.slice(1).map((m) => m.san).join(' ')}.`);
    return res('mate', `${offered ? `gives up the ${NAME[mv.piece]} to force` : 'forces'} mate in ${mate}`, more);
  }
  // A pawn won far down the line isn't what a quiet move is about.
  const wins = maybeBack || (!mv.captured && o?.gain < 2 && o?.by > 2) ? null : gainText(o);
  // How the line collects what it wins.
  const payoff = () => {
    if (!wins || o.by <= 0) return wins && o.by < 0 ? `That ${wins}.` : null;
    if (o.by === 2) return `After ${moves[1].san}, ${moves[2].san} ${wins}.`;
    return `The line ${moves.slice(1, o.by + 1).map((m) => m.san).join(' ')} ${wins}.`;
  };
  if (o?.promoted > 0 && !mv.promotion) {
    const k = moves.findIndex((m) => m.promotion && m.color === mv.color);
    if (k > 0 && o.gain >= 3) return res('promotion', mv.piece === 'p' && moves[k].from[0] === mv.to[0] ? 'pushes the pawn toward promotion' : 'clears the way for a pawn to promote', [`The line is ${moves.slice(1, k + 1).map((m) => m.san).join(' ')}.`]);
  }
  const profit = !!wins || (!maybeBack && o?.gain >= (mv.captured ? 1 : 2));

  if (mv.captured) {
    const it = `the ${NAME[mv.captured]} on ${mv.to}`;
    const free = !mv.flags.includes('e') && !end.attackers(mv.to, other(mv.color)).length;
    const t = profit || maybeBack ? tactic(moves) : null;
    const extra = t && !['attack', 'promotion'].includes(t.kind) && (o?.by !== 0 || !wins) ? ` and ${t.text}` : '';
    if (back && !profit) return res('recapture', `takes back ${it}${o && o.gain === 0 ? ' and keeps the material even' : ''}`, [], false);
    const near = mv.captured === 'p' && mv.to[1] === (mv.color === 'w' ? '2' : '7') ? ', one step from becoming a queen' : '';
    if (mv.promotion) return res('promotion', `takes ${it} and turns the pawn into a ${NAME[mv.promotion]}`);
    if (free && mv.captured !== 'p' && (profit || !o || maybeBack)) return res('free piece', `takes the undefended ${NAME[mv.captured]} on ${mv.to}${extra}`, [], true, extra ? shown(t) : null);
    if (profit) {
      const retaken = moves[1]?.to === mv.to;
      const kept = !retaken && o.gain >= VAL[mv.captured] - 1;
      const dearer = retaken && VAL[mv.captured] > VAL[mv.piece];
      return res('wins material', `${kept ? 'wins' : 'takes'} ${it}${near}${extra}`, [dearer ? `That wins a ${NAME[mv.captured]} for a ${NAME[mv.piece]}.` : !kept && o.by > 0 ? payoff() : null], true, extra ? shown(t) : null);
    }
    if (maybeBack && VAL[mv.captured] > VAL[mv.piece]) return res('wins material', `takes ${it} with a ${NAME[mv.piece]}`);
    if (o && o.gain <= -2 && !maybeBack) return res('sacrifice', `gives up material: it takes ${it} but loses ${offered ? `the ${NAME[mv.piece]}` : 'more than that'}`, [], false);
    if (moves[1]?.to === mv.to && VAL[mv.piece] === VAL[mv.captured]) return res('trade', mv.piece === mv.captured ? `trades ${NAME[mv.piece]}s` : `trades a ${NAME[mv.piece]} for a ${NAME[mv.captured]}`, [], false);
    return res('capture', `takes ${it}${near}`, [], false);
  }
  const t = profit || mv.promotion ? tactic(moves) : null;
  if (t) return res(t.kind, `${offered ? `gives up the ${NAME[mv.piece]} but ` : ''}${t.text}`, [payoff()], true, shown(t));
  if (profit) {
    // The tactic comes a move or two later.
    for (const k of [2, 4]) {
      if (!moves[k] || (o.by >= 0 && k > o.by)) break;
      const later = tactic(moves, k);
      if (later && later.kind !== 'attack') {
        return res(later.kind, `${offered ? `gives up the ${NAME[mv.piece]} and ` : ''}prepares ${moves[k].san}`, [`After ${moves.slice(1, k).map((m) => m.san).join(' ')}, ${moves[k].san} ${later.text}${wins ? `, and that ${wins}` : ''}.`], true, shown(later, k + 1));
      }
    }
    if (wins) return res('wins material', offered ? `gives up the ${NAME[mv.piece]} to win it back with more` : wins, offered ? [payoff()] : [o.by > 0 ? `The line: ${moves.slice(0, o.by + 1).map((m) => m.san).join(' ')}.` : null]);
  }
  if (offered && o && o.gain <= -2) return res('sacrifice', `gives up the ${NAME[mv.piece]}${end.inCheck() ? ' to drag the king out' : ''}`, [], false);
  const facts = quietFacts(mv);
  return res('quiet', facts.length ? upTo(2, facts).join(' and ') : null, [], false);
}

// The tactic of a puzzle's first move as arrows, for a puzzle known to be sound (the basic ones):
// its line is too short to count what it wins.
export function tacticShow(fen, line, mate = null) {
  const show = describeMove(fen, line, { mate })?.show;
  if (show) return show;
  const t = tactic(playLine(fen, line));
  return t?.arrows ? { ply: 1, kind: t.kind, arrows: t.arrows } : null;
}

/* ---------- The whole explanation ---------- */
const sentence = (d, name = d.san) => `${name} ${d.does}.`;

// input: {
//   best: { fen, line, mate, prior, unsure }, the best move and the play after it
//   played: { san, fen (after it), line (the best answer), mate, prior } or null, the move played instead
//   by: who played it ("You" or a name), foe: who answered ("Rival", "your opponent")
//   bestWin, secondWin: winning chances, when known
//   book: from bookBest() in opening-book.js, or null; intro: say which opening it is
//   threat, stopped: from coachFor
// }
// Returns { best, played }: a few sentences each, '' when there is nothing sure to say.
// `short` is the same in one or two sentences, for beside the board. `show`: the tactic as arrows,
// { line, ply, kind, arrows }. `lines`: the moves the words are about, for coach-links.js.
export function coachText({ best = null, played = null, by = 'You', foe = 'your opponent', bestWin = null, secondWin = null, threat = null, stopped = null, famous = false, book = null, intro = false }) {
  const out = { best: '', played: '' };
  const short = { best: '', played: '' };
  let show = null;
  const d = best && describeMove(best.fen, best.line, best);
  if (d) {
    const lines = [];
    // What the opponent was about to do, before the move that stops it.
    if (stopped) lines.push(`There was a threat: ${stopped.san}, which ${stopped.does}. ${d.san} stops it${d.does && d.strong ? ` and ${d.does}` : ''}.`);
    else if (d.does) lines.push(sentence(d));
    lines.push(...d.more);
    // "Attacks the queen on a5" already says that taking it is the threat.
    if (threat && !(d.does && new RegExp(`(attacks [^.]* on ${threat.to}|offers to trade)`).test(d.does))) lines.push(`${lines.length ? 'It also threatens' : `${d.san} threatens`} ${threat.san}, which ${threat.does}.`);
    const only = secondWin != null && bestWin != null && bestWin - secondWin >= 20;
    if (!d.strong && only) lines.push(`It is the only good move: the next best leaves ${Math.round(secondWin)}% winning chances instead of ${Math.round(bestWin)}%.`);
    // A famous move is the one played, not always Stockfish's own choice.
    // The opening book knows the move: say so, by name when that is new.
    if (book?.known && !d.strong) lines.push(`${lines.length ? 'It is a book move' : `${d.san} is the book move here`}${book.name ? `, the ${book.name}` : ''}.`);
    if (!lines.length && !famous) {
      const next = playLine(best.fen, best.line).slice(1, 4).map((m) => m.san).join(' ');
      lines.push(`${d.san} is ${/\+$/.test(d.san) ? 'a useful check' : 'a quiet move'}, with no tactic behind it.${next ? ` Stockfish expects ${next} next.` : ''}`);
    }
    short.best = [...upTo(2, lines), ...(intro && book && lines.length < 2 ? [`This is from the ${book.opening}.`] : [])].join(' ');
    if (intro && book) lines.unshift(`This is from the ${book.opening}.`);
    out.best = lines.join(' ');
    if (d.show) show = { ...d.show, line: best.line };
  }
  if (played) {
    const r = played.line?.length ? describeMove(played.fen, played.line, played) : null;
    const mover = by === 'You' ? 'Your ' : '';
    // Losing a pawn is beside the point when a bigger chance was missed.
    if (r?.strong && r.does && (r.value >= 2 || !d?.strong || d.value < 2)) out.played = [`${mover}${played.san} let ${foe} play ${r.san}, which ${r.does}.`, ...r.more].join(' ');
    else if (d?.strong) out.played = `${mover}${played.san} let that chance go.`;
    short.played = out.played && (r?.strong && r.does && out.played.startsWith(`${mover}${played.san} let ${foe} play`) ? `${mover}${played.san} let ${foe} play ${r.san}, which ${r.does}.` : out.played);
  }
  if (!out.best && !out.played) return out;
  out.short = short;
  if (show) out.show = show;
  return out;
}

/* ---------- Asking Stockfish for what the line doesn't show ---------- */
// The same position with the other side to move, or null when that isn't a legal position.
export function passMove(fen) {
  const c = new Chess(fen);
  if (c.inCheck() || c.isGameOver()) return null;
  const parts = fen.split(' ');
  parts[1] = other(parts[1]); parts[3] = '-';
  const pass = parts.join(' ');
  try { return new Chess(pass).isGameOver() ? null : pass; } catch { return null; }
}
const chance = (l) => (l.mate != null ? (l.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * l.cp)));

async function threatIn(pass, engine, depth) {
  const l = pass && (await engine.analyse(pass, { depth, multipv: 1 })).lines[0];
  if (!l) return null;
  const d = describeMove(pass, l.pv, { mate: l.mate });
  const o = outcome(playLine(pass, l.pv));
  if (!d?.strong || !d.does || !(l.mate > 0 || o?.gain >= 2)) return null;
  return { san: d.san, does: d.does, uci: l.pv[0], to: l.pv[0].slice(2, 4), left: 100 - chance(l) };
}

// The explanation of a move, with Stockfish filling in what isn't known yet: the play after the
// best move and after the move played, and for a quiet move the threat it makes or stops.
// q: { fen, best (UCI), line, mate, playedUci, playedSan, prior, unsure, reply: { line, mate }, playedPrior, by, foe, bestWin, secondWin }
// A saved puzzle as a question for coachFor. `moves`: the whole game, when it is at hand.
export function puzzleQuestion(p, { moves = null } = {}) {
  const best = p.solution?.[0];
  const landed = p.lastMove?.slice(2, 4);
  const played = p.category === 'master' || p.community || !p.playedSan ? null : playLine(p.fen, [p.playedSan])[0];
  const own = played && played.lan !== best ? played : null;
  return {
    fen: p.fen, best, line: p.solution, mate: p.mate,
    ...(own ? { playedUci: own.lan, playedSan: own.san, playedPrior: moves ? exchangeBefore(moves, p.ply + 1) : exchangeBefore([own], 1) } : {}),
    // Without the game, a capture where the last move landed may only be taking back.
    ...(moves ? { prior: exchangeBefore(moves, p.ply) } : { unsure: !!landed && best?.slice(2, 4) === landed }),
    foe: p.opponent || 'your opponent', bestWin: p.bestWin, famous: !!p.famous,
    secondWin: p.altWin ?? null,
  };
}

export async function coachFor(q, engine, { depth = 12, threatDepth = 10 } = {}) {
  const after = (uci) => playLine(q.fen, [uci])[0]?.after;
  const look = async (fen) => {
    if (!fen || new Chess(fen).isGameOver()) return null;
    return (await engine.analyse(fen, { depth, multipv: 1 })).lines[0] || null;
  };
  const here = after(q.best);
  if (!here) return { best: '', played: '' };
  let { line, mate = null } = q;
  // A line that already ends in mate says it all. A shorter one is played on by Stockfish.
  if (!line || !(mate > 0 && playLine(q.fen, line).at(-1)?.san.endsWith('#'))) {
    if (!line || line.length < 6) {
      const l = await look(here);
      line = l ? [q.best, ...l.pv] : [q.best];
      if (l?.mate < 0) mate = mate > 0 ? mate : 1 - l.mate;
    }
  }
  const input = { best: { fen: q.fen, line, mate, prior: q.prior, unsure: q.unsure }, by: q.by, foe: q.foe, bestWin: q.bestWin, secondWin: q.secondWin, famous: q.famous, book: q.book, intro: q.intro };
  if (q.playedUci) {
    const fen = after(q.playedUci);
    const r = q.reply || await look(fen);
    if (fen) input.played = { san: q.playedSan, fen, line: r?.line || r?.pv || [], mate: r?.mate, prior: q.playedPrior };
  }
  const d = describeMove(q.fen, line, input.best);
  if (d && !d.strong && !['recapture', 'trade'].includes(d.kind)) {
    // Was something coming, and does this move deal with it?
    const foe = await threatIn(passMove(q.fen), engine, threatDepth);
    // Only a threat that would really hurt, and that this move really answers.
    const bestWin = q.bestWin ?? 50;
    const next = foe && playLine(here, [foe.uci])[0];
    if (foe && foe.left <= bestWin - 15 && !(next && playLine(q.fen, [q.best])[0].captured)) {
      const l = next && await look(next.after);
      const now = !next ? 100 : next.san.endsWith('#') ? 0 : l ? chance(l) : 50;
      if (now >= bestWin - 5) input.stopped = foe;
    }
    input.threat = await threatIn(passMove(here), engine, threatDepth);
  }
  const text = coachText(input);
  // The lines the words are about, from the position before the move, so each move can be played.
  text.lines = { best: line, played: input.played ? [q.playedUci, ...input.played.line] : null, not: [input.threat, input.stopped].filter(Boolean).map((t) => t.san) };
  return text;
}
