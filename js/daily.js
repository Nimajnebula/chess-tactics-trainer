// Move of the day: which positions are interesting, which day it is, and which position
// everyone sees today. Only positions from players' own imported games are used (never the
// built-in master games), and only flashy or hard-to-spot ones. Pure functions, so they can
// be tested in Node without a browser.
import { Chess } from './vendor/chess.js';
import { VALUES, uciToMove, themesFor } from './analyzer.js';
import { cleanTitle } from './titles.js';
import { siteOf } from './players.js';

const DAY = 86400000;
const CATEGORIES = ['missed_win', 'blunder', 'positional'];
export const MAX_SOLUTION = 15;

// A new move of the day starts at 7:00 AM Eastern Time (New York), daylight saving time
// included, so every player sees the same pick at the same moment wherever they are.
export const ZONE = 'America/New_York';
export const START_HOUR = 7;
const zoneParts = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});
// The wall clock in New York at time t: { y, m, d, h, min, s }.
function nyClock(t) {
  const o = {};
  for (const { type, value } of zoneParts.formatToParts(new Date(t))) o[type] = +value;
  return { y: o.year, m: o.month, d: o.day, h: o.hour % 24, min: o.minute, s: o.second };
}
// How far New York's clock is ahead of UTC at time t, in ms (negative: -5 or -4 hours).
function nyOffset(t) {
  const c = nyClock(t);
  return Date.UTC(c.y, c.m - 1, c.d, c.h, c.min, c.s) - Math.floor(t / 1000) * 1000;
}
// The moment New York's clock reads y-m-d at the given hour.
function nyTime(y, m, d, hour) {
  const guess = Date.UTC(y, m - 1, d, hour);
  const t = guess - nyOffset(guess);
  return guess - nyOffset(t);
}

// When the move of the day that is showing at time t started (the last 7:00 AM Eastern).
export function dayStart(t = Date.now()) {
  const c = nyClock(t);
  let { y, m, d } = c;
  if (c.h < START_HOUR) {
    const prev = new Date(Date.UTC(y, m - 1, d - 1));
    y = prev.getUTCFullYear(); m = prev.getUTCMonth() + 1; d = prev.getUTCDate();
  }
  return nyTime(y, m, d, START_HOUR);
}

// When the next one starts. Days are 23 or 25 hours long when the clocks change.
export const nextDayStart = (t = Date.now()) => dayStart(dayStart(t) + DAY + 3 * 3600000);

// The day's name: the date in New York when it started, such as "2026-12-17".
export function dayKey(t = Date.now()) {
  const c = nyClock(dayStart(t));
  return `${c.y}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}`;
}

// "Dec 17"
export function dayLabel(t = Date.now()) {
  return new Date(dayStart(t)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ZONE });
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

// How interesting a puzzle is, with the reasons, for picking the move of the day.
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

// Is this a move worth featuring as the move of the day? Only flashy or hard-to-spot moves
// qualify, and the first one that fits names it:
//   Sacrifice       the first move gives up material (and it still wins)
//   Mate in N       a forced mate in two or more (a mate in one never counts)
//   Underpromotion  promoting to a rook, bishop or knight because a queen would not do
//   Quiet move      no check, no capture, no promotion, yet it turns the game into a win
//   Fork            a double attack that turns the game into a win
//   Combination     two or more forcing moves in a row that turn the game into a win
// "Turns the game into a win" means the move takes the winning chances to at least 70% and
// is at least 30 points better than what was played in the game (so the player missed it).
// A plain capture, a simple check or a one-move tactic is never featured.
export const STANDOUT = { win: 70, swing: 30, sacrificeWin: 60 };
export function standout(p) {
  const first = p?.solution?.[0];
  if (!first || p.mate === 1) return null;
  let c, mv;
  try { c = new Chess(p.fen); mv = c.move(uciToMove(first)); } catch { return null; }
  if (!mv) return null;
  const known = p.bestWin != null && p.playedWin != null;
  const wins = known && p.bestWin >= STANDOUT.win && p.bestWin - p.playedWin >= STANDOUT.swing;
  const themes = p.themes || [];
  if (isSacrifice(p.fen, first) && (p.bestWin == null || p.bestWin >= STANDOUT.sacrificeWin || p.mate > 0)) return 'Sacrifice';
  if (p.mate != null && p.mate >= 2) return `Mate in ${p.mate}`;
  if (mv.promotion && mv.promotion !== 'q' && (wins || p.mate > 0)) return 'Underpromotion';
  if (!wins) return null;
  if (!mv.captured && !mv.promotion && !/[+#]/.test(mv.san)) return 'Quiet move';
  if (themes.includes('fork') && p.solution.length >= 3) return 'Fork';
  if (Math.ceil(p.solution.length / 2) >= 2 && !mv.captured) return 'Combination';
  return null;
}

// A small stable hash, so a day maps to the same pick for everyone.
export function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// Highest score wins; ties go to the one the day's hash favors, so the result never
// depends on the order the puzzles arrived in.
export function best(puzzles, day, score = (p) => interest(p).score) {
  let top = null;
  for (const p of puzzles) {
    const s = score(p);
    const tie = hash(`${day}|${p.fen}`);
    if (!top || s > top.s || (s === top.s && tie > top.tie)) top = { p, s, tie };
  }
  return top?.p || null;
}

// The one of your own puzzles you would most enjoy showing someone.
// Only flashy or hard-to-spot moves (see standout()).
export function yourBest(puzzles, t = Date.now()) {
  return best(puzzles.filter((p) => CATEGORIES.includes(p.category) && standout(p)), dayKey(t));
}

/* ---------- Sharing ---------- */

// What leaves the browser when a player shares a puzzle: the position, the answer, and the
// two players' names, ratings and titles with the game's time control and site, so others see
// who played it. No game links or dates.
export function toShared(p) {
  const pl = sharedPlayers(p);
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
    white: pl?.w.name || null,
    black: pl?.b.name || null,
    white_elo: pl?.w.elo ?? null,
    black_elo: pl?.b.elo ?? null,
    white_title: pl?.w.title || null,
    black_title: pl?.b.title || null,
    time_control: cleanTc(p.timeControl),
    site: cleanSite(siteOf(p)),
  };
}
// The columns shared before names were (for a database that hasn't added the new ones yet).
export const BASE_COLUMNS = ['fen', 'solution', 'category', 'themes', 'move_no', 'side', 'last_move', 'mate', 'best_win', 'played_win', 'time_class'];

const NAME = /^[\p{L}\p{N}_. ,'()-]{1,40}$/u;
const cleanName = (v) => (typeof v === 'string' && NAME.test(v.trim()) ? v.trim() : null);
const cleanElo = (v) => (Number.isFinite(+v) && v !== null && v !== '' && +v >= 100 && +v <= 4000 ? Math.round(+v) : null);
const cleanTc = (v) => (typeof v === 'string' && /^(\d{1,5}(\+\d{1,3})?|1\/\d{1,7})$/.test(v) ? v : null);
const cleanSite = (v) => (['Lichess', 'Chess.com'].includes(v) ? v : null);

// Both players of one of your puzzles, as shared: { w: { name, elo, title }, b: {...} }, or
// null when the puzzle names neither.
export function sharedPlayers(p) {
  const mine = p?.userColor === 'b' ? 'b' : 'w';
  const you = { name: cleanName(p?.user), elo: cleanElo(p?.myRating), title: cleanTitle(p?.userTitle) };
  const them = { name: cleanName(p?.opponent), elo: cleanElo(p?.oppRating), title: cleanTitle(p?.opponentTitle) };
  if (!you.name && !them.name) return null;
  return mine === 'w' ? { w: you, b: them } : { w: them, b: you };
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
    timeControl: cleanTc(row.time_control) || cleanTc(readTags(row.themes).tc?.[0]),
    players: playersFromRow(row),
    ...(cleanSite(row.site) || cleanSite(readTags(row.themes).site?.[0]) ? { from: cleanSite(row.site) || cleanSite(readTags(row.themes).site?.[0]) } : {}),
    sharedAt: row.created_at || null,
  };
}

// The players a shared row names, checked like everything else in it, or null. They come
// from the name columns, else from the tags in its themes (see playerTags()).
function playersFromRow(row) {
  const tags = readTags(row.themes);
  const side = (c) => {
    const t = tags[c === 'white' ? 'w' : 'b'] || [];
    return { name: cleanName(row[c]) || cleanName(t[0]), elo: cleanElo(row[`${c}_elo`]) ?? cleanElo(t[1]), title: cleanTitle(row[`${c}_title`]) || cleanTitle(t[2]) };
  };
  const w = side('white'), b = side('black');
  return w.name || b.name ? { w, b } : null;
}

// A table made before the name columns only takes the old ones. Its themes column takes any
// short strings, and themes are always worked out again on reading (fromShared), so the
// players ride along there as tags: "@w|Name|1850|IM", "@b|Name|1790|", "@tc|180+2", "@site|Lichess".
export function playerTags(shared) {
  const tag = (k, ...v) => `@${k}|${v.map((x) => x ?? '').join('|')}`;
  const out = [];
  if (shared.white) out.push(tag('w', shared.white, shared.white_elo, shared.white_title));
  if (shared.black) out.push(tag('b', shared.black, shared.black_elo, shared.black_title));
  if (shared.time_control) out.push(tag('tc', shared.time_control));
  if (shared.site) out.push(tag('site', shared.site));
  return out;
}
// The old columns of a shared row, with the players moved into its themes as tags.
export function withPlayerTags(shared) {
  const tags = playerTags(shared);
  const base = Object.fromEntries(BASE_COLUMNS.map((k) => [k, shared[k]]));
  return { ...base, themes: [...(shared.themes || []).slice(0, 8 - tags.length), ...tags] };
}
function readTags(themes) {
  const out = {};
  for (const t of Array.isArray(themes) ? themes : []) {
    if (typeof t !== 'string' || !t.startsWith('@') || t.length > 80) continue;
    const [k, ...v] = t.slice(1).split('|');
    if (['w', 'b', 'tc', 'site'].includes(k) && !out[k]) out[k] = v;
  }
  return out;
}

// The move of the day from shared positions: only flashy or hard-to-spot moves (see
// standout()) are in the running. Each day takes the most interesting one that no earlier day
// has shown; once every one has been shown, a new round starts. The days are replayed from the
// first day anything was shared, so the history is the same for everyone and never changes:
// a position shared today joins from tomorrow on.
// Positions shared with the players' names win over unnamed ones of about the same interest,
// so the move of the day can say who played it. (Only rows shared since names were kept have
// them, and a day's pool is fixed before it starts, so earlier days never change.)
// Rows shared since AUTO_SINCE never have names (js/shared.js), so they don't lose out for it.
export const NAMED_BONUS = 25;
export const AUTO_SINCE = Date.UTC(2026, 11, 25, 2); // sharing without a box to tick
export function sharedOfDay(rows, t = Date.now()) {
  const today = dayStart(t);
  const puzzles = rows.map(fromShared).filter((p) => p && standout(p))
    .map((p) => ({ p, at: Date.parse(p.sharedAt) || 0 }))
    .map((x) => ({ ...x, score: interest(x.p).score + (x.p.players || x.at >= AUTO_SINCE ? NAMED_BONUS : 0) }))
    .filter((x) => x.at < today)
    .sort((a, b) => a.at - b.at || (a.p.fen < b.p.fen ? -1 : 1));
  if (!puzzles.length) return null;
  const scores = new Map(puzzles.map((x) => [x.p, x.score]));
  const score = (p) => scores.get(p);
  const used = new Set();
  const ready = [];
  let next = 0;
  let pick = null;
  for (let d = nextDayStart(puzzles[0].at); d <= today; d = nextDayStart(d)) {
    while (next < puzzles.length && puzzles[next].at < d) ready.push(puzzles[next++].p);
    if (ready.every((p) => used.has(p.fen))) used.clear(); // all shown: start a new round
    pick = best(ready.filter((p) => !used.has(p.fen)), dayKey(d), score);
    if (pick) used.add(pick.fen);
  }
  return pick;
}

// As a puzzle for the Train page: it plays like a master puzzle ("find the strongest move"),
// with the players' names when the row has them. own: one of your own puzzles on the same
// position (you probably shared it), to name the players of positions shared before names were.
export function asTrainPuzzle(p, t = Date.now(), own = null) {
  const day = dayKey(t);
  const players = p.players || (own ? sharedPlayers(own) : null);
  const timeControl = p.timeControl || (own ? cleanTc(own.timeControl) : null);
  const name = (c) => players?.[c]?.name || (c === 'w' ? 'White' : 'Black');
  return {
    ...p, id: `daily:${day}`, gameId: `daily:${day}`, source: 'daily', category: 'master', daily: day, players, timeControl,
    player: name(p.userColor), white: name('w'), black: name('b'),
    event: `Move of the day, ${dayLabel(t)}`, playedSan: p.bestSan, famous: false,
  };
}

// Which of a player's puzzles to share: every one not shared before that others could play, standout
// moves first (the ones that can be the move of the day), then the most interesting others.
export function toShare(puzzles, sharedIds, n = Infinity) {
  return puzzles
    .filter((p) => !sharedIds.has(p.id) && fromShared(toShared(p)))
    .map((p) => ({ p, s: interest(p).score, star: standout(p) ? 1 : 0 }))
    .sort((a, b) => b.star - a.star || b.s - a.s)
    .slice(0, n)
    .map((x) => x.p);
}

// Every position shared before today's move started is in the running (later shares wait
// for the next day).
export const poolEnd = (t = Date.now()) => dayStart(t);
