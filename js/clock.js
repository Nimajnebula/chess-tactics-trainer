// How you use your clock: which of your big mistakes were rushed, which came in time trouble, and
// where time went on easy moves. What is saved with a game (`tm`), and the sums over many games.
// Pure, so it can be tested in Node; js/clock-view.js puts it on the page.
import { Chess } from './vendor/chess.js';
import { pgnClocks } from './skill-stats.js';
import { lostOnTime } from './openings.js';
import { isPlayable, isDaily } from './analyzer.js';

export const CLOCK = {
  moves: 40, // a game's time is shared out over this many moves: that share is the usual pace
  rushed: 1 / 3, // a move played in this part of the usual pace, or less, was rushed
  trouble: 0.1, // time trouble: this part of your starting time left, or less
  slow: 1.5, // an easy move that took this many times the usual pace was slow
  won: 97, // winning chances from which the game is as good as won
  from: 5, // mistakes are only looked for from this move on (skipMoves in js/analyzer.js)
  minMistakes: 5, // fewer say nothing about a habit
  often: 0.2, // a share of your mistakes worth a headline
  dots: 150, // the newest mistakes the chart picks from
  worst: 3, // the ones it marks
};
const MISTAKES = ['missed_win', 'blunder', 'positional'];
const r1 = (x) => Math.round(x * 10) / 10;

// "600", "180+2", "40/7200:1800+30": { b: seconds at the start, i: seconds added per move }, or null.
export function parseControl(tc) {
  const m = String(tc || '').match(/^(?:\d+\/)?(\d+(?:\.\d+)?)(?:\+(\d+(?:\.\d+)?))?(?::.*)?$/);
  if (!m || !+m[1] || /^1\/\d+$/.test(tc)) return null;
  const late = String(tc).match(/\+(\d+)$/); // the increment may only be written on the last stage
  return { b: +m[1], i: +(m[2] ?? late?.[1] ?? 0) };
}

/* ---------- Saved with each game ---------- */
// game: { pgn, userColor, site, timeControl, timeClass }. moves: chess.js moves. curve: your chances
// before your moves, [[move number, win], ...].
// Returns { b, i, l: [seconds left after each of your moves], e: [[ply, san, why], ...] } where e
// lists your easy moves ('only': the one legal move, 'back': a recapture, 'won': the game was won).
// false: the game has no usable clock times, so there is nothing to look up later.
export function clockRecord(game, moves, curve = [], R = CLOCK) {
  const all = pgnClocks(game.pgn);
  if (!all || isDaily(game) || !moves.length || all.length !== moves.length || moves[0].color !== 'w') return false;
  const own = (_, k) => moves[k].color === game.userColor;
  const l = all.filter(own).map(r1);
  if (!l.length) return false;
  const tag = (String(game.pgn).match(/\[TimeControl "([^"]*)"\]/) || [])[1];
  let tc = parseControl(game.timeControl) || parseControl(tag);
  if (!tc) {
    // Not said: the first clock tells the start, unless time was added along the way.
    if (l.some((x, j) => j && x > l[j - 1])) return false;
    tc = { b: Math.ceil(Math.max(all[0], all[1] || 0) / 60) * 60, i: 0 };
  }
  // Lichess "berserk": half the time and no increment, for an extra tournament point.
  if (/lichess/i.test(game.site || '') && l[0] === tc.b / 2) tc = { b: tc.b / 2, i: 0 };
  if (!tc.b) return false;
  const wins = new Map(curve);
  const e = [];
  moves.forEach((m, k) => {
    if (!own(m, k) || k < 2) return;
    const prev = moves[k - 1];
    const why = prev.san.includes('+') && new Chess(m.before).moves().length === 1 ? 'only'
      : prev.captured && m.captured && prev.to === m.to ? 'back'
      : wins.get(+m.before.split(' ')[5]) >= R.won ? 'won' : null;
    if (why) e.push([k, m.san, why]);
  });
  return { ...tc, l, e };
}

// The usual pace of a game, in seconds a move.
export const pace = ({ b, i }, R = CLOCK) => (b + R.moves * i) / R.moves;

// Your move at `ply` in a saved game: { left: seconds you had before it, spent }, or null.
export function moveTime(tm, ply) {
  const j = ply >> 1;
  if (!tm || !(j in tm.l)) return null;
  const left = j ? tm.l[j - 1] : tm.b;
  const spent = left - tm.l[j] + (j ? tm.i : 0);
  // More time than the increment came in (a second time control, or a gift): no telling.
  return spent < -1 ? null : { left, spent: Math.max(0, r1(spent)) };
}

// 'trouble', 'rushed' or 'time' (there was time, and you took it). Time trouble goes first.
export function kindOf(tm, t, R = CLOCK) {
  return t.left <= tm.b * R.trouble ? 'trouble' : t.spent <= pace(tm, R) * R.rushed ? 'rushed' : 'time';
}

/* ---------- Over many games ---------- */
const onSite = (g) => /^(lichess|chesscom):/.test(g.id || '') || /(lichess\.org|chess\.com)\//.test(g.url || '');
export const needsLookup = (g) => g.tm === undefined && !isDaily(g) && onSite(g);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// games, puzzles: your own. Returns
// { n, daily, without (no clock times), missing: [games to look up],
//   total, groups: { rushed, trouble, time }: { n, moves, ids, left }, dots, line,
//   easy: { n, spent, list }, unused, flagged, enough }
export function clockReport(games = [], puzzles = [], R = CLOCK) {
  const timed = games.filter((g) => g.tm);
  const missing = games.filter(needsLookup).sort((a, b) => (b.date || 0) - (a.date || 0));
  const daily = games.filter((g) => !g.tm && isDaily(g)).length;
  const by = new Map();
  for (const p of puzzles) {
    if (!MISTAKES.includes(p.category) || p.ply == null) continue;
    if (!by.has(p.gameId)) by.set(p.gameId, []);
    by.get(p.gameId).push(p);
  }
  const groups = Object.fromEntries(['rushed', 'trouble', 'time'].map((k) => [k, { n: 0, moves: 0, ids: [], lefts: [] }]));
  const dots = [], easy = [], line = [];
  for (const g of timed) {
    const mine = by.get(g.id) || [], bad = new Set(mine.map((p) => p.ply));
    const odd = g.userColor === 'b' ? 1 : 0;
    g.tm.l.forEach((left, j) => {
      (line[j] ||= []).push(Math.min(1, left / g.tm.b));
      const t = j + 1 >= R.from && moveTime(g.tm, 2 * j + odd);
      if (t) groups[kindOf(g.tm, t, R)].moves++;
    });
    for (const p of mine) {
      const t = moveTime(g.tm, p.ply);
      if (!t) continue;
      const kind = kindOf(g.tm, t, R), x = groups[kind];
      x.n++;
      x.lefts.push(t.left);
      if (isPlayable(p) && p.solution?.length) x.ids.push(p.id);
      dots.push({ id: p.id, kind, moveNo: (p.ply >> 1) + 1, share: Math.min(1, t.left / g.tm.b), ...t, san: p.playedSan, color: g.userColor, opponent: g.opponent, date: g.date || 0,
        cost: Math.max(0, (p.bestWin ?? 0) - (p.playedWin ?? 0)), play: isPlayable(p) && !!p.solution?.length });
    }
    for (const [ply, san, why] of g.tm.e || []) {
      const t = moveTime(g.tm, ply);
      if (!t || bad.has(ply) || t.spent < pace(g.tm, R) * R.slow) continue;
      easy.push({ gameId: g.id, opponent: g.opponent, color: g.userColor, moveNo: (ply >> 1) + 1, san, why, spent: t.spent, share: t.spent / g.tm.b });
    }
  }
  for (const x of Object.values(groups)) { x.left = mean(x.lefts); delete x.lefts; }
  const total = groups.rushed.n + groups.trouble.n + groups.time.n;
  const losses = timed.filter((g) => g.result === 'loss');
  const calm = losses.filter((g) => !lostOnTime(g.how));
  // The line stops where too few games are left to speak of an average.
  const least = Math.max(1, Math.ceil(timed.length / 5));
  const end = line.findIndex((x) => x.length < least);
  easy.sort((a, b) => b.share - a.share);
  return {
    n: timed.length, daily, missing, without: games.length - timed.length - daily - missing.length,
    total, groups, enough: total >= R.minMistakes,
    dots: dots.sort((a, b) => b.date - a.date).slice(0, R.dots),
    line: (end < 0 ? line : line.slice(0, end)).map(mean),
    easy: { n: easy.length, spent: easy.reduce((s, x) => s + x.spent, 0), list: easy },
    unused: calm.length >= 3 ? Math.round(100 * mean(calm.map((g) => Math.min(1, g.tm.l.at(-1) / g.tm.b)))) : null,
    flagged: losses.length - calm.length,
  };
}

// The few moments worth marking on the chart, in the order of their moves: the ones that cost the most
// winning chances, rushed or in time trouble before the rest, and not on top of each other.
export function worstMoments(dots, last = Infinity, n = CLOCK.worst) {
  const out = [];
  const list = dots.filter((d) => d.moveNo <= last).sort((a, b) => (a.kind === 'time') - (b.kind === 'time') || b.cost - a.cost || b.date - a.date);
  for (const d of list) {
    if (out.length === n) break;
    if (!out.some((x) => Math.abs(x.moveNo - d.moveNo) < 4 && Math.abs(x.share - d.share) < 0.15)) out.push(d);
  }
  return out.sort((a, b) => a.moveNo - b.moveNo);
}

/* ---------- Words ---------- */
// 4.5 -> "4.5 seconds", 75 -> "1:15".
export function timeText(s) {
  if (s < 60) { const v = s < 10 ? r1(s) : Math.round(s); return `${v} second${v === 1 ? '' : 's'}`; }
  const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, two = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(t % 60)}` : `${m}:${two(t % 60)}`;
}
const plural = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;

// What stands out: 'rushed', 'trouble' or null.
export function mainHabit(r, R = CLOCK) {
  if (!r.enough) return null;
  const k = r.groups.trouble.n > r.groups.rushed.n ? 'trouble' : 'rushed';
  return r.groups[k].n / r.total >= R.often ? k : null;
}
export function clockTitle(r, R = CLOCK) {
  const k = mainHabit(r, R);
  if (k) return `${r.groups[k].n} of your ${r.total} big mistakes ${k === 'rushed' ? (r.groups[k].n === 1 ? 'was' : 'were') + ' rushed' : 'came in time trouble'}`;
  return r.enough ? 'Your clock is not the problem' : 'Your clock';
}
export function clockLine(r, R = CLOCK) {
  const k = mainHabit(r, R), from = `From ${plural(r.n, 'game')} with clock times.`;
  if (k === 'rushed') return `You still had ${timeText(r.groups.rushed.left)} left on average when you played them. ${from}`;
  if (k === 'trouble') return `You had a tenth of your time left, or less. ${from}`;
  if (r.enough) return `Most of your big mistakes came on moves you took time for. ${from}`;
  return `${r.total ? `Only ${plural(r.total, 'big mistake')} so far, too few to see a habit.` : 'No big mistakes to look at yet.'} ${from}`;
}
// How often a kind of move goes wrong: "1 in 14".
export const rateText = (x) => (x.n && x.moves ? `1 in ${Math.max(1, Math.round(x.moves / x.n))}` : '');
export const WHY = { only: 'the only legal move', back: 'taking back', won: 'already winning easily' };
