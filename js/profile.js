// Your chess profile, laid out like a player card: the eight skill areas (skills.js) as wedges
// around one overall rating, a headline row of numbers from your games, and the players to learn
// from. Pure, no DOM: profile-view.js draws it.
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

// A word for the player's style, from the strongest area: "Endgame player".
const STYLE = { tactics: 'Tactician', safety: 'Solid player', opening: 'Opening expert', positional: 'Positional player', endgame: 'Endgame player', converting: 'Closer', defense: 'Defender', time: 'Fast player' };
export const styleOf = (prof) => (prof?.strongest && prof.strongest.rating >= 55 ? STYLE[prof.strongest.key] : null);

const round = (n) => Math.round(n * 100) / 100;
const pt = (r, a) => [round(r * Math.cos(a)), round(r * Math.sin(a))];

// The wedges as SVG path data, clockwise from the top, one per area, in the given order.
// inner and outer are radii; a rating of 100 reaches outer, 0 stays at inner. An area with no
// rating gets a full-length outline (empty: true) so the chart keeps its shape.
export function wedges(areas, { inner = 48, outer = 150, gap = 0.015 } = {}) {
  const n = areas.length || 1;
  const step = (2 * Math.PI) / n;
  return areas.map((a, i) => {
    const a0 = -Math.PI / 2 + i * step + gap, a1 = a0 + step - 2 * gap;
    const empty = a.rating == null;
    const r = empty ? outer : inner + ((outer - inner) * Math.max(0, Math.min(100, a.rating))) / 100;
    const [x0, y0] = pt(inner, a0), [x1, y1] = pt(r, a0), [x2, y2] = pt(r, a1), [x3, y3] = pt(inner, a1);
    const mid = (a0 + a1) / 2;
    const [lx, ly] = pt(outer + 20, mid);
    return {
      key: a.key, name: a.name, rating: a.rating, band: bandOf(a.rating), empty,
      d: `M${x0},${y0} L${x1},${y1} A${round(r)},${round(r)} 0 0 1 ${x2},${y2} L${x3},${y3} A${inner},${inner} 0 0 0 ${x0},${y0}Z`,
      label: { x: lx, y: ly, anchor: Math.abs(lx) < 20 ? 'middle' : lx > 0 ? 'start' : 'end' },
    };
  });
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

// The players to learn from: the model for your two strongest areas and for your weakest one.
export function learnFrom(prof) {
  const rated = (prof?.areas || []).filter((a) => a.rating != null);
  if (!rated.length) return [];
  const top = [...rated].sort((a, b) => b.rating - a.rating);
  const picks = [...top.slice(0, 2).map((a) => ({ ...a, why: 'strength' }))];
  const low = top.at(-1);
  if (!picks.some((p) => p.key === low.key)) picks.push({ ...low, why: 'weakness' });
  return picks.map((a) => ({ key: a.key, name: a.name, rating: a.rating, model: a.model, known: a.known, why: a.why }));
}

// Modern players whose style matches yours. Each stands for one trait that shows in your games:
// a skill area rated 55 or more, or drawing often (Matthias Bluebaum, a solid player known for
// his many draws). Drawing often is a style of its own, so it always makes the list; the areas
// are ranked by how strongly they show. This compares styles, not strength.
export const MODERN = [
  { trait: 'draws', player: 'Matthias Bluebaum', short: 'Bluebaum', known: 'is a solid German grandmaster known for drawing a lot of his games' },
  { trait: 'tactics', player: 'Alireza Firouzja', short: 'Firouzja', known: 'is known for sharp, attacking chess' },
  { trait: 'safety', player: 'Wesley So', short: 'So', known: 'is known for solid play and very few blunders' },
  { trait: 'opening', player: 'Fabiano Caruana', short: 'Caruana', known: 'is known for deep opening preparation' },
  { trait: 'positional', player: 'Ding Liren', short: 'Ding', known: 'is known for deep positional understanding' },
  { trait: 'endgame', player: 'Magnus Carlsen', short: 'Carlsen', known: 'is famous for his endgame technique' },
  { trait: 'converting', player: 'Gukesh Dommaraju', short: 'Gukesh', known: 'is known for grinding out long games until they are won' },
  { trait: 'defense', player: 'Sergey Karjakin', short: 'Karjakin', known: 'was nicknamed "the Minister of Defense" for saving bad positions' },
  { trait: 'time', player: 'Hikaru Nakamura', short: 'Nakamura', known: 'is one of the best blitz players ever, known for fast, practical play' },
];
export const DRAWS = { min: 10, share: 0.15 }; // at least 10 games and 15% of them drawn

// games: saved game records; prof: skillProfile(). Returns up to max matches, best first:
// [{ player, known, trait, label, strength (0 to 100), why }].
export function styleMatches(games, prof, max = 3) {
  const out = [];
  const done = games.filter((g) => ['win', 'loss', 'draw'].includes(g.result));
  const draws = done.filter((g) => g.result === 'draw').length;
  if (done.length >= DRAWS.min && draws / done.length >= DRAWS.share) {
    const share = Math.round((100 * draws) / done.length);
    // 15% drawn is a fair match, 40% or more a perfect one.
    out.push({ trait: 'draws', label: 'Draws', strength: Math.min(100, Math.round(55 + ((share - 15) * 45) / 25)), why: `You drew ${share}% of your games` });
  }
  for (const a of prof?.areas || []) {
    if (a.rating == null || a.rating < 55) continue;
    out.push({ trait: a.key, label: a.name, strength: a.rating, why: `${a.name} ${a.rating}` });
  }
  out.sort((x, y) => (y.trait === 'draws') - (x.trait === 'draws') || y.strength - x.strength);
  return out.slice(0, max).map((m) => {
    const p = MODERN.find((x) => x.trait === m.trait);
    return { ...m, player: p.player, short: p.short, known: p.known, grade: m.strength >= 80 ? 'A' : m.strength >= 70 ? 'B' : 'C' };
  });
}
