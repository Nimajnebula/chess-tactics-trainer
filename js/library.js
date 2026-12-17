// Puzzles page: which puzzles the list shows, and one page of them at a time.
export const PAGE_SIZE = 20;
export const KINDS = ['missed_win', 'blunder', 'positional', 'master'];

const text = (p) => [p.opponent, p.white, p.black, p.player, p.event, p.site, p.playedSan, p.bestSan, ...(p.themes || [])]
  .filter(Boolean).join(' ').toLowerCase();

// cat: 'all' or a puzzle kind; q: words to look for; dueOnly: only puzzles due by `now`.
export function filterPuzzles(list, { cat = 'all', q = '', dueOnly = false, now = Date.now() } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((p) => (cat === 'all' || p.category === cat)
    && (!dueOnly || p.due <= now)
    && (!words.length || words.every((w) => text(p).includes(w))));
}

// Puzzles to look at first: the kinds Ben cares most about, then the newest games.
const ORDER = { missed_win: 0, blunder: 1, positional: 2, master: 3 };
export function sortPuzzles(list) {
  return [...list].sort((a, b) => (ORDER[a.category] ?? 9) - (ORDER[b.category] ?? 9) || (b.date || 0) - (a.date || 0));
}

// One page of a list. `page` is clamped, so a page past the end shows the last one.
export function pageOf(list, page = 0, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(0, page | 0), pages - 1);
  return { items: list.slice(p * size, p * size + size), page: p, pages, from: list.length ? p * size + 1 : 0, to: Math.min(list.length, p * size + size), total: list.length };
}

// Counts for the kind tabs: every kind, plus how many of each are due.
export function kindCounts(list, now = Date.now()) {
  const out = { all: { n: list.length, due: 0 } };
  for (const k of KINDS) out[k] = { n: 0, due: 0 };
  for (const p of list) {
    const due = p.due <= now;
    if (due) out.all.due++;
    if (out[p.category]) { out[p.category].n++; if (due) out[p.category].due++; }
  }
  return out;
}

// Numbers for the stat cards at the top of the Puzzles page.
// "Learned" means it has reached box 4 or higher (next review 16+ days away).
export const LEARNED_BOX = 4;
export function libraryStats(list, now = Date.now()) {
  const attempts = list.reduce((s, p) => s + (p.attempts || 0), 0);
  const solved = list.reduce((s, p) => s + (p.solved || 0), 0);
  return {
    total: list.length,
    due: list.filter((p) => p.due <= now).length,
    learned: list.filter((p) => (p.box || 0) >= LEARNED_BOX).length,
    solvedPct: attempts ? Math.round((100 * solved) / attempts) : null,
  };
}

// When a puzzle comes back: "Due now", "Tomorrow", "In 3 days", "In 2 weeks".
export function reviewLabel(p, now = Date.now()) {
  if (p.due <= now) return 'Due now';
  const days = Math.ceil((p.due - now) / 86400000);
  if (days <= 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  return `In ${Math.round(days / 7)} weeks`;
}
