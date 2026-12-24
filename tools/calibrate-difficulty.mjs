// Works out the WEIGHTS in js/difficulty.js from Lichess puzzles, whose ratings were earned from
// real solvers, and says how close the estimate comes on puzzles it was not fitted to.
//
//   node tools/build-level-puzzles.mjs download <folder>
//   node tools/calibrate-difficulty.mjs <folder>
//
// This site stops many answers after one move where Lichess plays the whole line out. Finding the
// move is just as hard either way, so longer Lichess puzzles are also fitted cut short.
import { readPuzzles } from './build-level-puzzles.mjs';
import { features } from '../js/difficulty.js';

const list = readPuzzles(process.argv[2]).filter((p) => p.plays >= 50);
const rows = [];
list.forEach((p, g) => {
  const mate = +(p.themes.find((t) => /^mateIn\d/.test(t)) || '').slice(6) || null;
  const add = (solution, w, kind) => rows.push({ x: Object.values(features({ fen: p.fen, lastMove: p.last, solution, mate })), y: p.rating, w, kind, fold: g % 5 });
  add(p.solution, 1, mate ? 'mates' : 'whole lines');
  if (mate || p.solution.length < 3) return;
  add(p.solution.slice(0, 1), 0.6, 'first move only');
  if (p.solution.length > 5) add(p.solution.slice(0, 5), 0.3, 'first three moves');
});
const names = Object.keys(features({ fen: list[0].fen, solution: list[0].solution }));

// Weighted least squares with a small pull toward 0.
function fit(data) {
  const n = names.length;
  const A = names.map((_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j && i ? 3 : 0)));
  for (const r of data) for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i][j] += r.w * r.x[i] * r.x[j];
    A[i][n] += r.w * r.x[i] * r.y;
  }
  for (let i = 0; i < n; i++) {
    let top = i;
    for (let k = i; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[top][i])) top = k;
    [A[i], A[top]] = [A[top], A[i]];
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = A[k][i] / A[i][i];
      for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j];
    }
  }
  return A.map((r, i) => r[n] / r[i]);
}
const guess = (w, x) => w.reduce((s, a, i) => s + a * x[i], 0);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

for (let k = 0; k < 5; k++) {
  const w = fit(rows.filter((r) => r.fold !== k));
  for (const r of rows) if (r.fold === k) r.guess = guess(w, r.x);
}
console.log(`${list.length} puzzles. On puzzles not used for the fit:`);
for (const kind of new Set(rows.map((r) => r.kind))) {
  const R = rows.filter((r) => r.kind === kind);
  const my = mean(R.map((r) => r.y)), mg = mean(R.map((r) => r.guess));
  const cov = mean(R.map((r) => (r.y - my) * (r.guess - mg)));
  const corr = cov / Math.sqrt(mean(R.map((r) => (r.y - my) ** 2)) * mean(R.map((r) => (r.guess - mg) ** 2)));
  console.log(`  ${kind}: off by ${Math.round(mean(R.map((r) => Math.abs(r.y - r.guess))))} on average (root mean square ${Math.round(Math.sqrt(mean(R.map((r) => (r.y - r.guess) ** 2))))}), correlation ${corr.toFixed(2)}, ${R.length} answers`);
}
const w = fit(rows);
console.log(`\nWEIGHTS = {\n  ${names.map((n, i) => `${n}: ${Math.round(w[i])}`).join(', ')},\n};`);
