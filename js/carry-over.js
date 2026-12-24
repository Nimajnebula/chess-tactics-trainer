// Does practice carry over? For each tactic you have practiced, how often you found it in your games
// before you started and in the games since. It says "too early" until there is enough to compare,
// and only calls a change a change when luck would rarely make one that big. Pure, no DOM.
import { PATTERNS, puzzleMotifs } from './weaknesses.js';
import { lineMotifs } from './motifs.js';
import { dayKey } from './lounge.js';
import { ENOUGH, note } from './practice-log.js';

export const CARRY = {
  practice: ENOUGH, // times practiced before the games after it count
  chances: 8, // chances needed on each side to compare them
  before: 180, // how many days before the practice still count: older games say little about how you played then
  luck: 0.1, // a change counts when luck alone would make one this big less often than this
};

const MISTAKES = ['missed_win', 'blunder'];
const hasPat = (pat, motifs) => pat.motifs.some((m) => motifs?.includes(m));

// The tactics in a puzzle's answer: what solving it trains. Pattern keys.
export function trains(p) {
  let found = [];
  try { found = p.id && MISTAKES.includes(p.category) ? puzzleMotifs(p).missed : lineMotifs(p.fen, p.solution || []); } catch { /* a damaged puzzle trains nothing */ }
  return PATTERNS.filter((pat) => hasPat(pat, found)).map((pat) => pat.key);
}

// The log for puzzles solved before it was kept. A puzzle only remembers its last try and how many
// there were, so the first one counts as the day the puzzle was made: it can't have been earlier.
export function logFrom(puzzles) {
  let log = {};
  for (const p of puzzles.filter((x) => x.attempts > 0 && x.last).sort((a, b) => a.last - b.last)) {
    log = note(log, trains(p), dayKey(p.last), { times: p.attempts, from: dayKey(Math.min(p.added || p.last, p.last)) });
  }
  return log;
}

const noon = (day) => new Date(`${day}T12:00:00`);
function daysBefore(day, n) {
  const d = noon(day);
  d.setDate(d.getDate() - n);
  return dayKey(d.getTime());
}

// How likely luck alone gives two shares at least this far apart (Fisher's exact test, two-sided):
// a of n found, and b of m.
export function luck(a, n, b, m) {
  const lf = [0];
  for (let i = 1; i <= n + m; i++) lf[i] = lf[i - 1] + Math.log(i);
  const choose = (x, y) => lf[x] - lf[y] - lf[x - y];
  const p = (x) => Math.exp(choose(n, x) + choose(m, a + b - x) - choose(n + m, a + b));
  const seen = p(a);
  let sum = 0;
  for (let x = Math.max(0, a + b - m); x <= Math.min(n, a + b); x++) if (p(x) <= seen * (1 + 1e-9)) sum += p(x);
  return Math.min(1, sum);
}

// log: js/practice-log.js. games, puzzles: your own, already narrowed by the page's filters.
// One row for each practiced tactic: { key, name, n, first, before, since, state, others }, where
// before and since are { found, n, rate } and state is
//   'practice'  not practiced often enough yet
//   'nothing'   too few chances from before the practice to compare with
//   'early'     too few chances since
//   'better', 'worse'   a change that is rarely luck
//   'unclear'   no change, or one that could be luck
// others: { before, since } for the tactics you never practiced over the same games, or null.
export function carryOver({ log, games, puzzles }, rules = CARRY) {
  // Games analyzed before found tactics were saved know only the misses, so they can't count.
  const dated = games.filter((g) => g.date && Array.isArray(g.found)).map((g) => ({ g, day: dayKey(g.date) }));
  const missed = new Map(dated.map(({ g }) => [g.id, []]));
  for (const p of puzzles) if (MISTAKES.includes(p.category)) missed.get(p.gameId)?.push(puzzleMotifs(p).missed);
  // is(motifs): whether a moment with these motifs counts.
  const tally = (is, on) => {
    let found = 0, n = 0;
    for (const { g, day } of dated) {
      if (!on(day)) continue;
      const hit = g.found.filter((f) => is(f.motifs)).length;
      found += hit;
      n += hit + missed.get(g.id).filter(is).length;
    }
    return { found, n, rate: n ? found / n : null };
  };
  // One moment can hold two tactics: a fork that also wins a free piece says nothing about the
  // tactics you left alone when forks are what you practiced.
  const never = (motifs) => PATTERNS.some((pat) => hasPat(pat, motifs)) && !PATTERNS.some((pat) => log[pat.key]?.n && hasPat(pat, motifs));
  const rows = PATTERNS.filter((pat) => log[pat.key]?.n).map((pat) => {
    const { f, r, n } = log[pat.key];
    const from = daysBefore(f, rules.before);
    const early = (day) => day < f && day >= from, late = (day) => !!r && day > r;
    const has = (motifs) => hasPat(pat, motifs);
    const before = tally(has, early), since = tally(has, late);
    const o = { before: tally(never, early), since: tally(never, late) };
    const row = { key: pat.key, name: pat.name, n, first: f, before, since, p: null,
      others: Math.min(o.before.n, o.since.n) >= rules.chances ? o : null };
    if (!r) return { ...row, state: 'practice' };
    if (before.n < rules.chances) return { ...row, state: 'nothing' };
    if (since.n < rules.chances) return { ...row, state: 'early' };
    const p = luck(before.found, before.n, since.found, since.n);
    return { ...row, p, state: p >= rules.luck ? 'unclear' : since.rate > before.rate ? 'better' : 'worse' };
  });
  const compared = rows.filter((x) => x.p != null).sort((a, b) => a.p - b.p || b.since.n - a.since.n);
  const rank = { early: 0, practice: 1, nothing: 2 };
  const waiting = rows.filter((x) => x.p == null).sort((a, b) => rank[a.state] - rank[b.state] || b.since.n - a.since.n || b.n - a.n);
  return { compared, waiting };
}

const pc = (x) => `${Math.round(100 * x)}%`;
const chances = (n) => `${n} chance${n === 1 ? '' : 's'}`;
export const LABEL = { better: 'Found more often', worse: 'Found less often', unclear: 'No clear change' };

// What a row says, in words.
export function carryText(x, rules = CARRY) {
  if (x.state === 'practice') return `Practiced ${x.n} of ${rules.practice} times. The games you play after that count.`;
  if (x.state === 'nothing') return `${x.before.n ? `Only ${chances(x.before.n)}` : 'No chances'} in your games from before you practiced it, and it takes ${rules.chances} to compare.`;
  if (x.state === 'early') return `${x.since.n || 'None'} of the ${rules.chances} chances needed have come up in your games since.`;
  if (x.state !== 'unclear') return `A ${x.state === 'better' ? 'rise' : 'drop'} this big is rarely luck.`;
  const by = Math.round(100 * x.since.rate) - Math.round(100 * x.before.rate);
  return by ? `${by > 0 ? 'Up' : 'Down'} so far, but a difference this size could be luck.` : 'The same as before.';
}
export function othersText({ others: o }) {
  if (!o) return '';
  const [a, b] = [pc(o.before.rate), pc(o.since.rate)];
  return `Tactics you haven't practiced ${a === b ? `stayed at ${a}` : `went from ${a} to ${b}`} over the same games.`;
}
