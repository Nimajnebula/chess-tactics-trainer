// Puzzle of the week: which positions are interesting, which week it is, and which puzzle
// everyone sees this week. Pure functions, so they can be tested in Node without a browser.
import { Chess } from './vendor/chess.js';
import { VALUES, uciToMove, themesFor } from './analyzer.js';
import { CLASSICS, classicPgn } from './masters.js';

const DAY = 86400000;
const WEEK = 7 * DAY;
const CATEGORIES = ['missed_win', 'blunder', 'positional', 'master'];
export const MAX_SOLUTION = 15;

// Weeks run Monday to Sunday in UTC, so every player sees the same pick at the same time.
export function weekStart(t = Date.now()) {
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * DAY;
}

// ISO week name, such as "2026-W51".
export function weekKey(t = Date.now()) {
  const start = weekStart(t);
  const thursday = new Date(start + 3 * DAY);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / WEEK) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

// "Week of Dec 14"
export function weekLabel(t = Date.now()) {
  return `Week of ${new Date(weekStart(t)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
}

// Does the first move give up material? The piece lands where it can be taken and is worth
// clearly more than what it took (a capture defended by a pawn, a queen offered, and so on).
export function isSacrifice(fen, uci) {
  let c;
  try { c = new Chess(fen); } catch { return false; }
  let mv;
  try { mv = c.move(uciToMove(uci)); } catch { return false; }
  if (!mv || mv.piece === 'k' || mv.piece === 'p') return false;
  if (c.isCheckmate()) return false;
  const them = mv.color === 'w' ? 'b' : 'w';
  const attackers = c.attackers(mv.to, them);
  if (!attackers.length) return false;
  const given = VALUES[mv.piece];
  const taken = mv.captured ? VALUES[mv.captured] : 0;
  const defended = c.attackers(mv.to, mv.color).length > 0;
  // A cheap attacker can take it, or nothing defends it.
  const cheapest = Math.min(...attackers.map((sq) => VALUES[c.get(sq).type] || 100));
  return given - taken >= 2 && (!defended || cheapest < given);
}

// How interesting a puzzle is, with the reasons, for picking the puzzle of the week.
// Rewards sacrifices, quiet moves, forks, longer mates and big swings; a plain capture
// or a mate in one scores low.
export function interest(p) {
  const reasons = [];
  let score = { missed_win: 30, master: 30, positional: 25, blunder: 15 }[p.category] ?? 10;
  const themes = p.themes || [];
  const first = p.solution?.[0];
  if (first && isSacrifice(p.fen, first)) { score += 30; reasons.push('Sacrifice'); }
  if (p.mate != null && p.mate >= 2) { score += 8 * Math.min(p.mate, 5); reasons.push(`Mate in ${p.mate}`); }
  else if (p.mate === 1) score += 3;
  if (themes.includes('quiet move')) { score += 15; reasons.push('Quiet move'); }
  if (themes.includes('fork')) { score += 12; reasons.push('Fork'); }
  if (themes.includes('promotion')) { score += 6; reasons.push('Promotion'); }
  if (themes.includes('capture') && !reasons.length) score -= 5;
  const userMoves = Math.ceil((p.solution?.length || 1) / 2);
  if (userMoves > 1) { score += 4 * Math.min(userMoves - 1, 4); reasons.push(`${userMoves}-move combination`); }
  if (p.famous) { score += 15; reasons.push('Famous game'); }
  if (p.bestWin != null && p.playedWin != null && p.category !== 'master') score += Math.max(0, p.bestWin - p.playedWin) * 0.3;
  return { score: Math.round(score), reasons };
}

// A small stable hash, so a week maps to the same pick for everyone.
export function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// Highest score wins; ties go to the one the week's hash favours, so the result never
// depends on the order the puzzles arrived in.
export function best(puzzles, week) {
  let top = null;
  for (const p of puzzles) {
    const s = interest(p).score;
    const tie = hash(`${week}|${p.fen}`);
    if (!top || s > top.s || (s === top.s && tie > top.tie)) top = { p, s, tie };
  }
  return top?.p || null;
}

// The famous combinations that ship with the site, as puzzles (no engine needed: the
// solution follows the game). Same ids as the Masters page, so solving one twice is one puzzle.
export function classicPuzzles(classics = CLASSICS) {
  const out = [];
  for (const g of classics) {
    const c = new Chess();
    c.loadPgn(classicPgn(g));
    const moves = c.history({ verbose: true });
    for (const k of g.keys || []) {
      const i = moves.findIndex((m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}` === k.at);
      if (i < 0) continue;
      const m = moves[i];
      const solution = moves.slice(i, i + 2 * (k.moves || 1) - 1).map((x) => x.lan);
      const end = new Chess(moves[i + solution.length - 1].after);
      const mate = end.isCheckmate() ? Math.ceil(solution.length / 2) : null;
      out.push({
        id: `classic:${g.id}#${i}`, gameId: `classic:${g.id}`, source: 'master', category: 'master',
        site: 'Classic game', event: g.event, year: g.year, white: g.white, black: g.black,
        player: m.color === 'w' ? g.white : g.black, opponent: m.color === 'w' ? g.black : g.white,
        userColor: m.color, ply: i, moveNo: +m.before.split(' ')[5], fen: m.before,
        lastMove: moves[i - 1]?.lan || null, themes: themesFor(m.before, { pv: [m.lan], mate }),
        solution, famous: true, bestSan: m.san, playedSan: m.san, mate, title: g.title,
      });
    }
  }
  return out;
}

// Without shared puzzles, the week's pick rotates through the famous combinations.
export function classicOfWeek(t = Date.now(), pool = classicPuzzles()) {
  if (!pool.length) return null;
  const sorted = [...pool].sort((a, b) => (a.id < b.id ? -1 : 1));
  return sorted[hash(weekKey(t)) % sorted.length];
}

// The one of your own puzzles you would most enjoy showing someone.
export function yourBest(puzzles, t = Date.now()) {
  return best(puzzles.filter((p) => p.category !== 'master'), weekKey(t));
}

/* ---------- Sharing ---------- */

// What leaves the browser when a player shares a puzzle: the position and the answer only.
// No usernames, opponents, game links or dates.
export function toShared(p) {
  return {
    fen: p.fen,
    solution: p.solution,
    category: p.category,
    themes: (p.themes || []).slice(0, 8),
    move_no: p.moveNo ?? null,
    side: p.userColor,
    last_move: p.lastMove || null,
    mate: p.mate ?? null,
    best_win: p.bestWin ?? null,
    played_win: p.playedWin ?? null,
    time_class: p.timeClass || null,
  };
}

// Anyone can write to the shared table, so every row is checked before it is shown:
// a real position, legal moves, a sensible length.
export function fromShared(row) {
  if (!row || typeof row.fen !== 'string' || !Array.isArray(row.solution)) return null;
  if (!row.solution.length || row.solution.length > MAX_SOLUTION) return null;
  if (!CATEGORIES.includes(row.category) || !['w', 'b'].includes(row.side)) return null;
  let c;
  try { c = new Chess(row.fen); } catch { return null; }
  if (c.turn() !== row.side) return null;
  const sans = [];
  for (const u of row.solution) {
    if (typeof u !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) return null;
    try { sans.push(c.move(uciToMove(u)).san); } catch { return null; }
  }
  let lastMove = typeof row.last_move === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(row.last_move) ? row.last_move : null;
  const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : null);
  // Themes are worked out again here rather than trusted.
  const mate = c.isCheckmate() ? Math.ceil(row.solution.length / 2) : num(row.mate, 1, 30);
  return {
    fen: row.fen, solution: row.solution, category: row.category, side: row.side,
    userColor: row.side, moveNo: num(row.move_no, 1, 500) ?? +row.fen.split(' ')[5],
    lastMove, mate, themes: themesFor(row.fen, { pv: row.solution, mate }),
    bestSan: sans[0], bestWin: num(row.best_win, 0, 100), playedWin: num(row.played_win, 0, 100),
    timeClass: typeof row.time_class === 'string' ? row.time_class.slice(0, 20) : null,
    sharedAt: row.created_at || null,
  };
}

// The puzzle of the week from shared puzzles: the most interesting one shared last week.
export function sharedOfWeek(rows, t = Date.now()) {
  const puzzles = rows.map(fromShared).filter(Boolean);
  return best(puzzles, weekKey(t));
}

// As a puzzle for the Train page: it plays like a master puzzle ("find the strongest move").
export function asTrainPuzzle(p, t = Date.now()) {
  const week = weekKey(t);
  return {
    ...p, id: `weekly:${week}`, gameId: `weekly:${week}`, source: 'weekly', category: 'master', weekly: week,
    player: p.userColor === 'w' ? 'White' : 'Black', white: 'White', black: 'Black',
    event: `Puzzle of the week, ${weekLabel(t).replace('Week of ', '')}`, playedSan: p.bestSan, famous: false,
  };
}

// Which of a player's puzzles to share: the most interesting ones not shared yet.
export function toShare(puzzles, sharedIds, n = 5, minScore = 40) {
  return puzzles
    .filter((p) => p.category !== 'master' && !sharedIds.has(p.id) && Array.isArray(p.solution) && p.solution.length)
    .map((p) => ({ p, s: interest(p).score }))
    .filter((x) => x.s >= minScore)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.p);
}

export const lastWeek = (t = Date.now()) => ({ from: weekStart(t) - WEEK, to: weekStart(t) });
