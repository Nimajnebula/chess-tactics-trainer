// Your chess profile: the share of the points you take, and the numbers from your
// games. Pure, no DOM: profile-view.js draws it.
import { openingLabel } from './openings.js';

// The overall rating: the average of the rated areas, or null before any area has enough games.
export function overallOf(prof) {
  const r = (prof?.areas || []).filter((a) => a.rating != null);
  return r.length ? Math.round(r.reduce((s, a) => s + a.rating, 0) / r.length) : null;
}

// Each rating's band, from the skills scale (under 40 needs work, 70 or more is strong).
export const BANDS = [
  { key: 'strong', min: 70, label: '70 and up' },
  { key: 'good', min: 55, label: '55 to 69' },
  { key: 'fair', min: 40, label: '40 to 54' },
  { key: 'weak', min: 0, label: 'under 40' },
];
export const bandOf = (rating) => (rating == null ? 'none' : (BANDS.find((b) => rating >= b.min) || BANDS.at(-1)).key);

// The share of the points you take, 0 to 100: a win is one, a draw a half. null without results.
export function pointsShare(games = []) {
  const done = games.filter((g) => ['win', 'loss', 'draw'].includes(g.result));
  if (!done.length) return null;
  return Math.round((100 * done.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0)) / done.length);
}

// The headline row: numbers from your own games and puzzles.
// games: saved game records; puzzles: yours, plus the basic ones everyone has; chances: { found, chances } from coreStrengths.
export function headline(games, puzzles, { found = 0, chances = 0 } = {}, survivalBest = 0) {
  const res = { win: 0, loss: 0, draw: 0 };
  for (const g of games) if (res[g.result] != null) res[g.result]++;
  const solved = puzzles.filter((p) => p.category !== 'master' && (p.solved || 0) > 0).length;
  return {
    games: games.length,
    record: res,
    chances: chances ? Math.round((100 * found) / chances) : null,
    solved,
    survival: survivalBest || 0,
    opening: bestOpening(games),
  };
}

// Your best opening: the highest score over at least 3 games (wins 1, draws a half),
// more games first on a tie. { name, games, score } or null.
export function bestOpening(games, min = 3) {
  const by = new Map();
  for (const g of games) {
    const name = openingLabel(g);
    if (!name || !['win', 'loss', 'draw'].includes(g.result)) continue;
    const o = by.get(name) || { name, games: 0, points: 0 };
    o.games++;
    o.points += g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0;
    by.set(name, o);
  }
  const list = [...by.values()].filter((o) => o.games >= min).map((o) => ({ ...o, score: Math.round((100 * o.points) / o.games) }));
  list.sort((a, b) => b.score - a.score || b.games - a.games);
  const top = list[0];
  return top ? { name: top.name, games: top.games, score: top.score } : null;
}

// Your latest rating on each site, by time control: [{ site, timeClass, rating }].
// A game that doesn't say who played it may be another player's, so its rating is only used
// for a site where no game names its player.
export function latestRatings(games) {
  const by = new Map();
  const named = new Set(games.filter((g) => g.user).map((g) => g.site));
  for (const g of games) {
    if (!Number.isFinite(g.myRating) || !g.site || (!g.user && named.has(g.site))) continue;
    const k = g.site;
    const prev = by.get(k);
    if (!prev || (g.date || 0) > (prev.date || 0)) by.set(k, { site: g.site, timeClass: g.timeClass || '', rating: g.myRating, date: g.date || 0 });
  }
  return [...by.values()].map(({ date, ...r }) => r);
}
