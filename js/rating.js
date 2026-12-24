// Your puzzle rating: a Glicko-2 rating, the system Lichess uses for its puzzles, kept from the
// puzzles you play on Train. Pure functions, so they can be tested in Node.
//
// How it works, as on Lichess:
//  - Each puzzle has a rating for how hard it is. Lichess's puzzles bring theirs, earned from many
//    solvers; puzzles from players' games get an estimate (js/difficulty.js), which counts for less.
//  - Only your first try at a puzzle counts. Solving it cleanly (no wrong move, no hint, no
//    solution) is a win against the puzzle; anything else is a loss. Replays from the review
//    schedule, and puzzles skipped before a move, change nothing.
//  - A new rating starts at 1500 and moves a lot at first; it settles as you play. It is
//    marked provisional (shown with a "?") until the deviation falls to 110 or below.
//  - One puzzle moves it at most 60 points while provisional and 30 once settled, so a single
//    slip on a puzzle far below your level can't sink it. A provisional rating may move up to 150
//    on a puzzle with a measured rating, so a new player gets to their own level in a few puzzles.

export const START = { r: 1500, rd: 350, vol: 0.06 };
export const PUZZLE_RD = 80; // how sure we are of a puzzle's own rating
export const PROVISIONAL_RD = 110;
export const TAU = 0.75; // Lichess's system constant
export const MIN_RD = 45; // the deviation never falls below this, so the rating keeps moving
export const MAX_CHANGE = { provisional: 60, settled: 30, measured: 150 };
export const KEEP_HISTORY = 200; // points on the chart (one per day: the last rating that day)
const SCALE = 173.7178;

const g = (phi) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const E = (mu, muJ, phiJ) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));

// One Glicko-2 rating period (Glickman's steps 2 to 8). games: [{ r, rd, score }], score 1 for a
// win and 0 for a loss. Returns a new { r, rd, vol }, without the floor and ceiling on rd.
export function glicko2Period({ r, rd, vol }, games, tau = TAU) {
  const mu = (r - 1500) / SCALE, phi = rd / SCALE;
  let vInv = 0, sum = 0;
  for (const o of games) {
    const muJ = (o.r - 1500) / SCALE, phiJ = o.rd / SCALE;
    const gJ = g(phiJ), e = E(mu, muJ, phiJ);
    vInv += gJ * gJ * e * (1 - e);
    sum += gJ * (o.score - e);
  }
  const v = 1 / vInv;
  const delta = v * sum;
  // The new volatility (step 5, the Illinois algorithm).
  const a = Math.log(vol * vol);
  const f = (x) => {
    const ex = Math.exp(x);
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (tau * tau);
  };
  let A = a, B;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else { let k = 1; while (f(a - k * tau) < 0) k++; B = a - k * tau; }
  let fA = f(A), fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) {
    const C = A + ((A - B) * fA) / (fB - fA), fC = f(C);
    if (fC * fB <= 0) { A = B; fA = fB; } else fA /= 2;
    B = C; fB = fC;
  }
  const vol2 = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + vol2 * vol2);
  const phi2 = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const mu2 = mu + phi2 * phi2 * sum;
  return { r: 1500 + SCALE * mu2, rd: SCALE * phi2, vol: vol2 };
}

// One puzzle: a period with one game against a puzzle rated `opp`. score: 1 solved, 0 not.
export function glicko2(player, opp, score, oppRd = PUZZLE_RD) {
  const out = glicko2Period(player, [{ r: opp, rd: oppRd, score }]);
  return { ...out, rd: Math.max(MIN_RD, Math.min(START.rd, out.rd)) };
}

const num = (x, d) => (Number.isFinite(+x) ? +x : d);
// A saved rating made safe to use (or the starting one).
export function cleanRating(x) {
  if (!x || typeof x !== 'object') return { ...START, n: 0, wins: 0, hist: [] };
  const hist = Array.isArray(x.hist) ? x.hist.filter((h) => Array.isArray(h) && typeof h[0] === 'string' && Number.isFinite(+h[1])).map((h) => [h[0], Math.round(+h[1])]) : [];
  return {
    r: num(x.r, START.r), rd: Math.min(START.rd, Math.max(MIN_RD, num(x.rd, START.rd))), vol: num(x.vol, START.vol),
    n: Math.max(0, num(x.n, 0) | 0), wins: Math.max(0, num(x.wins, 0) | 0), ...(x.lib > 0 ? { lib: x.lib | 0 } : {}), hist: hist.slice(-KEEP_HISTORY), mt: num(x.mt, 0),
    // How it is shared between devices (see mergeRatings).
    ...(Number.isFinite(x.base) ? { base: x.base } : {}), ...(x.from > 0 ? { from: x.from } : {}), ...(x.seen && typeof x.seen === 'object' ? { seen: x.seen } : {}),
  };
}

// Play one rated puzzle. `day`: YYYY-MM-DD of the try (one chart point a day).
// rd: how sure we are of the puzzle's rating; measured: it was earned from solvers, not estimated.
// Returns { rating (the new saved rating), before, after, diff }.
export function ratePuzzle(saved, puzzleRating, solved, day, now = Date.now(), { rd = PUZZLE_RD, measured = false } = {}) {
  const cur = cleanRating(saved);
  const next = glicko2(cur, num(puzzleRating, 1500), solved ? 1 : 0, rd);
  const cap = cur.rd > PROVISIONAL_RD ? (measured ? MAX_CHANGE.measured : MAX_CHANGE.provisional) : MAX_CHANGE.settled;
  next.r = Math.min(cur.r + cap, Math.max(cur.r - cap, next.r));
  const hist = cur.hist.length && cur.hist[cur.hist.length - 1][0] === day ? cur.hist.slice(0, -1) : [...cur.hist];
  if (!hist.length) hist.push(['start', START.r]);
  hist.push([day, Math.round(next.r)]);
  const rating = { ...next, n: cur.n + 1, wins: cur.wins + (solved ? 1 : 0), ...(cur.lib || measured ? { lib: (cur.lib || 0) + (measured ? 1 : 0) } : {}), hist: hist.slice(-KEEP_HISTORY), mt: now };
  const before = Math.round(cur.r), after = Math.round(next.r);
  return { rating, before, after, diff: after - before };
}

export const isProvisional = (x) => cleanRating(x).rd > PROVISIONAL_RD;
// The rating as shown: "1512", or "1512?" while provisional.
export const ratingLabel = (x) => { const c = cleanRating(x); return `${Math.round(c.r)}${c.rd > PROVISIONAL_RD ? '?' : ''}`; };
export const diffLabel = (d) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0');

// Whether this try counts: the first try at a puzzle (it has no attempts yet).
export const counts = (p) => !!p && !(p.attempts > 0);

/* ---------- One rating on every device ----------
   A phone and a laptop can both play before either has heard from the other. So each device keeps a
   list of its own latest tries, and the rating says which of them it already counts:
     base  where the rating began: 0 for a new one, the time of a restart, or, for a rating from
           before tries were kept, when it last changed. Ratings with the same base add up.
     from  the time of a restart (or a restored backup): tries from before it no longer count.
     seen  for each device, the time of its last try that is counted.
   A device that finds the account's rating without some of its tries plays those again on top of it. */
export const KEEP_TRIES = 300; // tries a device can play before it has to sync
const KEEP_DEVICES = 40;
const baseOf = (x) => x?.base ?? num(x?.mt, 0);

// One try, remembered: { t, opp, solved, day, rd, measured }, played on device `dev`.
// Returns what ratePuzzle returns.
export function rateTry(saved, dev, { t, opp, solved, day, rd, measured }) {
  const cur = cleanRating(saved);
  // The chart stays in order when an older try is added later.
  const lastDay = cur.hist.at(-1)?.[0];
  const on = lastDay && lastDay !== 'start' && lastDay > day ? lastDay : day;
  const res = ratePuzzle(cur, opp, solved, on, Math.max(cur.mt, t), { rd: rd ?? PUZZLE_RD, measured });
  const seen = Object.entries({ ...cur.seen, [dev]: t }).sort((a, b) => b[1] - a[1]).slice(0, KEEP_DEVICES);
  return { ...res, rating: { ...res.rating, base: baseOf(cur), ...(cur.from ? { from: cur.from } : {}), seen: Object.fromEntries(seen) } };
}

// A rating that starts again (or is restored) at time t: it replaces every rating before it.
export const restartRating = (x, t) => { const { seen, ...rest } = cleanRating(x); return { ...rest, mt: t, base: t, from: t }; };

// Whether a counts every try that b counts.
const covers = (a, b) => Object.entries(b.seen || {}).every(([dev, t]) => (a.seen?.[dev] || 0) >= t);
export const sameRating = (a, b) => !!a && !!b && num(a.r, 0) === num(b.r, 0) && num(a.n, 0) === num(b.n, 0) && num(a.mt, 0) === num(b.mt, 0)
  && baseOf(a) === baseOf(b) && covers(a, b) && covers(b, a);

// This browser's rating and the account's, made one. tries: this browser's own (oldest first).
// Ratings with different bases can't be added up: the one that began last counts, and the tries it lacks are added.
// Returns { rating, tries (those still worth keeping), aside (a rating that had to give way, or null) }.
export function mergeRatings(mine, account, tries = [], dev = '') {
  if (!account) return { rating: mine, tries, aside: null };
  if (!mine) return { rating: account, tries: [], aside: null };
  const a = baseOf(mine), b = baseOf(account);
  if (a > b) return { rating: mine, tries, aside: gaveWay(account, mine) };
  if (a === b && covers(mine, account) && !covers(account, mine)) return { rating: mine, tries, aside: null };
  // A rating without a base doesn't say what it counts, so only tries made after it are added.
  const after = Math.max(num(account.from, 0), account.base === undefined ? num(account.mt, 0) : 0);
  const keep = tries.filter((x) => x.t > after);
  let rating = account;
  for (const x of keep) if (x.t > (account.seen?.[dev] || 0)) rating = rateTry(rating, dev, x).rating;
  return { rating, tries: keep, aside: a === b ? null : gaveWay(mine, account) };
}
const gaveWay = (old, now) => (num(old.n, 0) > 0 && !now.from ? old : null);

// The chart: points scaled into a width × height box. Returns { line, pts, min, max, ticks }.
export function chartPoints(hist, { width = 600, height = 160, pad = 8 } = {}) {
  const ys = hist.map((h) => h[1]);
  if (!ys.length) return { line: '', pts: [], min: 0, max: 0, ticks: [] };
  let min = Math.min(...ys), max = Math.max(...ys);
  // A flat line still gets some room: at least 100 points from bottom to top, on round hundreds.
  min = Math.floor((min - 20) / 50) * 50; max = Math.ceil((max + 20) / 50) * 50;
  if (max - min < 100) { const mid = (max + min) / 2; min = Math.floor((mid - 50) / 50) * 50; max = min + 100; }
  const x = (i) => (ys.length === 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (ys.length - 1));
  const y = (v) => pad + ((max - v) * (height - 2 * pad)) / (max - min);
  const pts = hist.map((h, i) => ({ x: Math.round(x(i) * 10) / 10, y: Math.round(y(h[1]) * 10) / 10, day: h[0], r: h[1] }));
  const step = max - min > 800 ? 200 : max - min > 300 ? 100 : 50;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push({ v, y: Math.round(y(v) * 10) / 10 });
  return { line: pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' '), pts, min, max, ticks };
}
