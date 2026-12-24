// Finish what you started: the games where you were winning and didn't win, each at the last
// position where the win was still there. You play it against Stockfish until you win it.
// Which games and which position, and the words. Pure, so it can be tested in Node;
// js/finish-view.js puts them on the page.
import { SKILL_RULES } from './skill-stats.js';
import { lostOnTime } from './openings.js';

export const FINISH = {
  winning: SKILL_RULES.winning, // winning chances that count as winning: the same line Converting uses
  looks: 3, // how many positions of one game get the longer look before giving up on it
};

// moves: the game's moves (chess.js, verbose). track: [{ i, moveNo, win }], your chances before
// your moves (i = index in moves). look(fen): a longer search of one position, your chances there.
// Returns the last position where you were winning, as saved with the game (`lead`), or null:
//   { ply, moveNo, fen, lastMove, san (the move you played there), win }
export async function findLead(moves, track, look, R = FINISH) {
  const from = track.filter((t) => t.win >= R.winning && moves[t.i]).slice(-R.looks).reverse();
  for (const t of from) {
    const m = moves[t.i];
    const win = await look(m.before);
    if (win == null || win < R.winning) continue; // the quick search was too hopeful
    return { ply: t.i, moveNo: t.moveNo, fen: m.before, lastMove: moves[t.i - 1]?.lan ?? null, san: m.san, win: Math.round(win) };
  }
  return null;
}

// The moves of `color` by the move numbers in a saved curve [[moveNo, win], ...], as a track.
export function trackOf(moves, curve = [], color = 'w') {
  const at = new Map();
  moves.forEach((m, i) => { if (m.color === color) at.set(+m.before.split(' ')[5], i); });
  return curve.filter(([no]) => at.has(no)).map(([no, win]) => ({ i: at.get(no), moveNo: no, win }));
}

const notWon = (g) => g?.result === 'loss' || g?.result === 'draw';
const wasWinning = (g, R) => (g.curve || []).some(([, w]) => w >= R.winning);

// games, puzzles: your saved ones. Returns { list, missing }.
// list: one entry per game, the ones still to win first, newest first. Games imported before
// `lead` was saved use their latest puzzle where you were winning.
// missing: games you were winning whose position isn't known yet (their moves have to be fetched).
export function unfinished(games = [], puzzles = [], R = FINISH) {
  const best = new Map();
  for (const p of puzzles) {
    if (!p?.fen || !(p.bestWin >= R.winning)) continue;
    if (!best.has(p.gameId) || best.get(p.gameId).ply < p.ply) best.set(p.gameId, p);
  }
  const list = [], missing = [];
  for (const g of games) {
    if (!notWon(g)) continue;
    const p = best.get(g.id);
    const at = g.lead?.fen ? g.lead : p && { ply: p.ply, moveNo: p.moveNo, fen: p.fen, lastMove: p.lastMove ?? null, san: p.playedSan, win: p.bestWin };
    if (at) list.push({ id: g.id, game: g, color: g.userColor || at.fen.split(' ')[1], ...at, won: +g.wonOut || 0, moves: g.wonOutMoves || 0 });
    // lead === false: looked for, and there was none.
    else if (g.lead !== false && wasWinning(g, R)) missing.push(g);
  }
  list.sort((a, b) => !!a.won - !!b.won || (b.game.date || 0) - (a.game.date || 0));
  return { list, missing: missing.sort((a, b) => (b.date || 0) - (a.date || 0)) };
}

export const openCount = (list) => list.filter((e) => !e.won).length;
// The next one still to win, after this one in the list and round again.
export function nextOpen(list, id) {
  const k = list.findIndex((e) => e.id === id);
  return [...list.slice(k + 1), ...list.slice(0, Math.max(0, k))].find((e) => !e.won && e.id !== id) || null;
}

// How the game ended, in words.
export const endedText = (g) => (g.result === 'draw' ? 'drew' : lostOnTime(g.how) ? 'lost on time' : 'lost');
export const cardText = (e) => `${e.win}% on move ${e.moveNo}, but you ${endedText(e.game)}`;
export const beforeText = (e) => `On move ${e.moveNo} you had a ${e.win}% chance of winning, but you ${endedText(e.game)}.`;
export const afterText = (e) => `In the game you played ${e.moveNo}${e.color === 'b' ? '...' : '.'} ${e.san} here and ${endedText(e.game)}.`;
export const wonText = (e) => (e.moves ? `Won in ${e.moves} move${e.moves === 1 ? '' : 's'}` : 'Won');
