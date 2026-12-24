// Spot the threat: positions from your own games where your opponent was already threatening
// something, and your move let it happen. First you find the threat, then the move that deals
// with it. Which mistakes count and what is said about them. Pure, so it can be tested in Node;
// js/threat-view.js puts them on the page.
import { Chess } from './vendor/chess.js';
import { winPct, sameMove, isPlayable, DEFAULTS } from './analyzer.js';
import { describeMove, outcome, passMove, playLine } from './coach.js';
import { isOwn } from './basics.js';

export const THREAT = {
  cost: 20, // winning chances you lose if the threat is carried out, at least
  same: 8, // another move this close to the threat is as good a threat
  still: 10, // after your move in the game it was still about as strong as their best move
  lines: 4, // moves of the opponent looked at
  quickNodes: 40000, // a short look first: most positions have no threat at all
};

// The position with the opponent to move, or null when this puzzle can't be one: in check the
// threat is on the board already, and with a mate of your own there is nothing to be afraid of.
export function threatPass(p) {
  if (!isOwn(p) || !p.fen || !p.playedSan || p.mate > 0 || !isPlayable(p)) return null;
  return passMove(p.fen);
}

// A move that wins something you can name, not one that is only strong.
function hurts(pass, l) {
  const d = describeMove(pass, l.pv, { mate: l.mate });
  return !!d?.strong && !!d.does && (d.kind !== 'attack' || d.more.length > 0) && (l.mate > 0 || outcome(playLine(pass, l.pv))?.gain >= 1);
}

// Your move in the game left the threat on the board. Returns the position after both, or null.
function carriedOut(p, pass, uci) {
  const mine = playLine(p.fen, [p.playedSan])[0];
  const before = playLine(pass, [uci])[0], after = mine && playLine(mine.after, [uci])[0];
  // Taking the piece you just moved there is not the threat that was on the board before.
  return before && after && before.captured === after.captured && after.to !== mine.to ? after : null;
}

// look(fen, { nodes, multipv }): Stockfish's lines there. Returns what is saved with the puzzle, or null:
//   { uci, pv, mate, left (your chances once it is carried out), also: [{ uci, pv, mate }, other threats as good] }
export async function findThreat(p, look) {
  const pass = threatPass(p);
  if (!pass) return null;
  const linesOf = async (nodes, multipv) => (await look(pass, { nodes, multipv })).filter((l) => l.pv?.length).map((l) => ({ ...l, win: winPct(l) }));
  const [quick] = await linesOf(THREAT.quickNodes, 1);
  if (!quick || p.bestWin - (100 - quick.win) < THREAT.cost - 5) return null;

  const lines = await linesOf(DEFAULTS.confirmNodes, THREAT.lines);
  if (!lines.length) return null;
  const top = Math.max(...lines.map((l) => l.win));
  const near = lines.filter((l) => l.win >= top - THREAT.same);
  // Every one of them has to be a threat: otherwise the opponent is simply better.
  if (p.bestWin - (100 - top) < THREAT.cost || !near.every((l) => hurts(pass, l))) return null;
  // One that takes something right away is the easiest to see, then the one that came true in the
  // game, then the strongest.
  const rank = (l) => 2 * +(outcome(playLine(pass, l.pv))?.by === 0) + isAnswer(p, pass, l);
  for (const it of [...near].sort((a, b) => rank(b) - rank(a) || b.win - a.win)) {
    const after = carriedOut(p, pass, it.pv[0]);
    if (!after || p.bestWin - (100 - it.win) < THREAT.cost) continue;
    if (!isAnswer(p, pass, it)) {
      const yours = overWin(after.after) != null ? 100 - overWin(after.after) : winPct((await look(after.after, { nodes: DEFAULTS.confirmNodes, multipv: 1 }))[0] || { cp: 0 });
      if (yours > p.playedWin + THREAT.still) continue;
    }
    return { ...lineOf(it), left: Math.round(100 - it.win), also: near.filter((l) => l !== it).map(lineOf) };
  }
  return null;
}
const lineOf = (l) => ({ uci: l.pv[0], pv: l.pv.slice(0, 10), mate: l.mate > 0 ? l.mate : null });
const isAnswer = (p, pass, l) => +(!!p.refutationSan && playLine(pass, [l.pv[0]])[0]?.san.replace(/[+#]/, '') === p.refutationSan.replace(/[+#]/, ''));

export const threatLook = (engine) => async (fen, opts) => (await engine.analyse(fen, opts)).lines;

// puzzles: yours. Returns { list, unchecked }: the ones with a threat, those still to spot first and
// newest first, and older puzzles nobody has looked at yet. none: ids known to have no threat.
export function threatList(puzzles = [], none = new Set()) {
  const list = [], unchecked = [];
  for (const p of puzzles) {
    if (p.threat?.uci) list.push(p);
    else if (p.threat === undefined && isOwn(p) && !none.has(p.id)) unchecked.push(p);
  }
  const newest = (a, b) => (b.date || 0) - (a.date || 0) || b.ply - a.ply;
  return { list: list.sort((a, b) => !!a.spotted - !!b.spotted || newest(a, b)), unchecked: unchecked.sort(newest) };
}
export const toSpot = (list) => list.filter((p) => !p.spotted).length;
// The next one still to spot, after this one in the list and round again.
export function nextThreat(list, id) {
  const k = list.findIndex((p) => p.id === id);
  return [...list.slice(k + 1), ...list.slice(0, Math.max(0, k))].find((p) => !p.spotted && p.id !== id) || null;
}

/* ---------- Judging a try ---------- */
// One of the threats already known, or null.
export const knownThreat = (p, uci) => [p.threat, ...p.threat.also].find((t) => sameMove(t.uci, uci)) || null;
// Your chances once this move of the opponent is played: is it as bad for you as the threat?
export const isThreatToo = (p, yours) => yours <= p.threat.left + 5;
// The same line as on Train: about as good as the best move.
export const holds = (p, yours) => yours >= p.bestWin - 5 && (p.category !== 'missed_win' || yours >= DEFAULTS.missedWin.bestAtLeast);

/* ---------- Words ---------- */
const SIDE = { w: 'White', b: 'Black' };
const other = (c) => (c === 'w' ? 'b' : 'w');
export const foeSide = (p) => SIDE[other(p.userColor)];
export const mySide = (p) => SIDE[p.userColor];

// The threat in words, with arrows: { san, text, arrows }. t: another threat that is as good.
export function threatWords(p, t = p.threat) {
  const pass = passMove(p.fen);
  const d = describeMove(pass, t.pv, { mate: t.mate });
  const mv = playLine(pass, [t.uci])[0];
  const more = (d?.more || []).slice(0, 1);
  // It takes little at once, and the real damage comes after: the moves that follow show it.
  const on = playLine(pass, t.pv).slice(1, 6).map((m) => m.san);
  if (!more.length && p.bestWin - p.threat.left >= 30 && d?.value < 3 && on.length > 1) more.push(`It goes on ${on.join(' ')}.`);
  return { san: mv.san, text: [d?.does ? `${mv.san} ${d.does}.` : `${mv.san} is the threat.`, ...more].join(' '),
    arrows: d?.show?.ply === 1 ? d.show.arrows : [[mv.from, mv.to]] };
}

// After a wrong answer to the threat. reply: Stockfish's best move against it (UCI), if known.
export function wrongText(p, san, reply = null) {
  const threat = threatWords(p).san;
  const still = reply && knownThreat(p, reply);
  if (san === p.playedSan) return `That is what you played in the game, and ${threat} was still there. Try again.`;
  if (still) return `${san} doesn't stop ${threatWords(p, still).san}. Try again.`;
  return 'There is something stronger. Try again.';
}
export const gameText = (p) => `In the game you played ${p.moveNo}${p.userColor === 'b' ? '...' : '.'} ${p.playedSan}, and ${threatWords(p).san} was still there.`;
// Is this a finished game after the move? The chances it leaves the side that made it, or null.
export const overWin = (fen) => { const c = new Chess(fen); return c.isCheckmate() ? 100 : c.isGameOver() ? 50 : null; };
