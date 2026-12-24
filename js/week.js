// Your week: what got better, what cost you the most points, and three puzzles against it, from the
// games of seven days next to those of the four weeks before. Pure, so it can be tested in Node;
// js/week-view.js draws it.
import { puzzleMotifs, phaseOf, PATTERNS } from './weaknesses.js';
import { pointsShare } from './profile.js';
import { isPlayable } from './analyzer.js';
import { dayKey } from './lounge.js';

export const WEEK = {
  days: 7,
  baseline: 28, // the days before the week it is compared with
  minGames: 3, // games needed on each side to say that something changed
  improved: 3, // how many improvements to name at most
};

const MISTAKES = ['missed_win', 'blunder'];
const POINTS = { win: 1, draw: 0.5, loss: 0 };

// The week that ends `back` weeks ago, in whole local days: [from, to), and where its baseline starts.
export function weekRange(back = 0, now = Date.now()) {
  const at = (days) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); return d.getTime(); };
  const end = 1 - back * WEEK.days;
  return { from: at(end - WEEK.days), to: at(end), base: at(end - WEEK.days - WEEK.baseline) };
}

// "December 18 to 24", "November 28 to December 4".
export function rangeText({ from, to }) {
  const a = new Date(from), b = new Date(to - 1);
  const month = (d) => d.toLocaleDateString('en-US', { month: 'long' });
  return `${month(a)} ${a.getDate()} to ${a.getMonth() === b.getMonth() ? '' : `${month(b)} `}${b.getDate()}`;
}

const drop = (p) => (p.bestWin ?? 0) - (p.playedWin ?? 0);
const onTime = (g) => g.result === 'loss' && /time|outoftime|timeout/i.test(g.how || '');

// What a mistake is about: { key, title }. The tactic you missed or let happen, else the part of the game.
export function causeOf(p) {
  const { missed, allowed } = puzzleMotifs(p);
  const side = p.category === 'blunder' && allowed.length ? 'allowed' : 'missed';
  const found = side === 'allowed' ? allowed : missed;
  const pat = PATTERNS.find((x) => x.motifs.some((m) => found.includes(m)));
  if (pat) return { key: `${side}:${pat.key}`, title: pat[side] };
  const phase = phaseOf(p);
  return { key: `phase:${phase}`, title: { opening: 'Slips in the opening', middlegame: 'Slips in the middlegame', endgame: 'Slips in the endgame' }[phase] };
}

// Where the points of lost and drawn games went. Each game's points go to one cause: its most
// expensive mistake, or the clock when it was lost on time without one. Most points first:
// [{ key, title, points, games: [ids], puzzles: [ids] }].
export function costs(games, puzzles) {
  const by = new Map();
  for (const g of games) {
    const lost = 1 - (POINTS[g.result] ?? 1);
    if (!lost) continue;
    const worst = puzzles.filter((p) => p.gameId === g.id).sort((a, b) => drop(b) - drop(a))[0];
    const c = worst ? causeOf(worst) : onTime(g) ? { key: 'clock', title: 'Running out of time' } : null;
    if (!c) continue; // nothing found that decided it
    const x = by.get(c.key) || { ...c, points: 0, games: [], puzzles: [] };
    x.points += lost;
    x.games.push(g.id);
    if (worst) x.puzzles.push(worst.id);
    by.set(c.key, x);
  }
  return [...by.values()].sort((a, b) => b.points - a.points || b.games.length - a.games.length || (a.key < b.key ? -1 : 1));
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const one = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, '');

// The numbers a week is compared by: value(games, puzzles) or null, the smallest change worth
// naming, and the words.
const MEASURES = [
  { key: 'points', min: 5, up: true, value: (gs) => pointsShare(gs),
    title: 'More points', text: (a, b) => `You took ${a}% of them, up from ${b}%.` },
  { key: 'mistakes', min: 0.3, up: false, value: (gs, ps) => (gs.length ? ps.filter((p) => MISTAKES.includes(p.category)).length / gs.length : null),
    title: 'Fewer big mistakes', text: (a, b) => `${one(a)} a game, down from ${one(b)}.` },
  { key: 'opening', min: 4, up: true, value: (gs) => { const x = gs.filter((g) => g.at15 != null); return x.length >= WEEK.minGames ? Math.round(mean(x.map((g) => g.at15))) : null; },
    title: 'Better out of the opening', text: (a, b) => `${a}% winning chances after move 15, up from ${b}%.` },
  { key: 'chances', min: 8, up: true, value: (gs) => { const t = gs.map((g) => g.sk?.tac).filter(Boolean), n = t.reduce((s, x) => s + x[1], 0); return n >= 5 ? Math.round((100 * t.reduce((s, x) => s + x[0], 0)) / n) : null; },
    title: 'More of your chances taken', text: (a, b) => `When your opponent slipped you kept ${a}% of it, up from ${b}%.` },
  { key: 'slips', min: 1.5, up: false, value: (gs) => { const t = gs.map((g) => g.sk?.safe).filter(Boolean), n = t.reduce((s, x) => s + x[1], 0); return n >= 40 ? (100 * t.reduce((s, x) => s + x[0], 0)) / n : null; },
    title: 'Steadier moves', text: (a, b) => `${one(a)} serious slips in every 100 moves, down from ${one(b)}.` },
];

// What got better, the biggest change first: [{ key, title, text }].
export function improvements(now, before) {
  if (now.games.length < WEEK.minGames || before.games.length < WEEK.minGames) return [];
  return MEASURES.map((m) => {
    const a = m.value(now.games, now.puzzles), b = m.value(before.games, before.puzzles);
    if (a == null || b == null) return null;
    const by = (m.up ? a - b : b - a) / m.min;
    return by >= 1 ? { key: m.key, title: m.title, text: m.text(a, b), by } : null;
  }).filter(Boolean).sort((a, b) => b.by - a.by).slice(0, WEEK.improved).map(({ by, ...x }) => x);
}

// How your puzzle rating moved in the week: { from, to } or null. hist: [[day, rating], ...].
export function ratingMove(rating, range) {
  const hist = (rating?.hist || []).filter((h) => h[0] === 'start' || h[0] < dayKey(range.to));
  const first = dayKey(range.from);
  const inside = hist.filter((h) => h[0] !== 'start' && h[0] >= first);
  const prior = hist.filter((h) => h[0] === 'start' || h[0] < first).at(-1);
  return inside.length && prior ? { from: prior[1], to: inside.at(-1)[1] } : null;
}

// Three puzzles against the week's biggest cost: first the ones that cost the points, then the same
// mistake in older games, then the week's other mistakes. Unsolved ones go first.
export function fixes(top, week, all, n = 3) {
  const own = all.filter((p) => isPlayable(p) && p.solution?.length);
  const open = (p) => (p.box ? 1 : 0);
  const same = (p) => !!top && top.key !== 'clock' && causeOf(p).key === top.key;
  const rank = (p) => (top?.puzzles.includes(p.id) ? 0 : same(p) ? 1 : week.puzzles.includes(p) ? 2 : 3);
  return own.map((p) => ({ p, r: rank(p) })).filter((x) => x.r < 3)
    .sort((a, b) => open(a.p) - open(b.p) || a.r - b.r || (b.p.date || 0) - (a.p.date || 0) || drop(b.p) - drop(a.p))
    .slice(0, n).map((x) => x.p);
}

// The whole report. games, puzzles: your own (js/your-play.js).
export function weekReport({ games, puzzles, rating = null, back = 0, now = Date.now() }) {
  const range = weekRange(back, now);
  const own = puzzles.filter((p) => p.gameId && !['master', 'basic'].includes(p.category));
  const pick = (from, to) => {
    const gs = games.filter((g) => g.result in POINTS && g.date >= from && g.date < to);
    const ids = new Set(gs.map((g) => g.id));
    return { games: gs, puzzles: own.filter((p) => ids.has(p.gameId)) };
  };
  const week = pick(range.from, range.to), before = pick(range.base, range.from);
  const count = (r) => week.games.filter((g) => g.result === r).length;
  const cost = costs(week.games, week.puzzles);
  return {
    range, back,
    n: week.games.length,
    record: { win: count('win'), loss: count('loss'), draw: count('draw') },
    share: pointsShare(week.games),
    before: before.games.length >= WEEK.minGames ? pointsShare(before.games) : null,
    compared: week.games.length >= WEEK.minGames && before.games.length >= WEEK.minGames,
    better: improvements(week, before),
    costs: cost,
    fix: week.games.length ? fixes(cost[0], week, own) : [],
    solved: puzzles.filter((p) => p.box > 0 && p.last >= range.from && p.last < range.to).length,
    playedOut: puzzles.filter((p) => p.wonOut >= range.from && p.wonOut < range.to).length,
    rating: ratingMove(rating, range),
    earlier: games.some((g) => g.result in POINTS && g.date && g.date < range.from),
  };
}

const plural = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;
export const pointsText = (x) => (x === 0.5 ? 'half a point' : `${String(x).replace('.5', '½')} point${x === 1 ? '' : 's'}`);

// The headline and the line under it.
export function weekTitle(r) {
  if (!r.n) return r.back ? 'No games that week' : 'No games this week';
  return `${r.share}% of the points`;
}
export function weekLine(r) {
  if (!r.n) return `${rangeText(r.range)}. ${r.earlier ? 'The report covers seven days at a time. Look at the week before, or add your latest games.' : 'Games you play turn up here with what they cost you.'}`;
  const { win, loss, draw } = r.record;
  const vs = r.before == null ? '' : r.share === r.before ? ', the same as in the four weeks before' : `, against ${r.before}% in the four weeks before`;
  return `${rangeText(r.range)}${vs}. ${plural(r.n, 'game')}: ${win} won, ${loss} lost, ${draw} drawn.`;
}
