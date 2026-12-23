// A whole game as one shape: your winning chances from the first move to the last, black on a pale
// ground, with one yellow line at the move that cost the most. Small wobbles are smoothed; the drop
// at that move stays sharp. Pure, so it can be tested in Node.

export const COSTLY = 10; // points of winning chances a move has to lose to be the costly one

// The most expensive of a game's puzzles, or null for a clean game.
export function costly(puzzles = []) {
  const lost = (p) => (p.bestWin ?? 0) - (p.playedWin ?? 0);
  const list = puzzles.filter((p) => p.playedSan && ['missed_win', 'blunder', 'positional'].includes(p.category) && lost(p) >= COSTLY);
  return list.sort((a, b) => lost(b) - lost(a) || (a.ply || 0) - (b.ply || 0))[0] || null;
}

// The saved record of a game ([[move number, your chances], ...], your moves only) as plain values,
// and where in them the costly move is (the drop shows between it and the next one).
export function fromRecord(game, p = null) {
  const curve = (game?.curve || []).filter((x) => Array.isArray(x) && Number.isFinite(x[1]));
  const values = curve.map(([, w]) => w);
  let turn = null;
  if (p) {
    const k = curve.findIndex(([no]) => no === p.moveNo);
    if (k >= 0) {
      // The move may be the last one you played: what it left is on the puzzle.
      if (k === values.length - 1 && p.playedWin != null) values.push(p.playedWin);
      turn = k;
    }
  }
  return { values, turn };
}

// A smooth version of the values, worked out on each side of the costly move on its own.
export function calm(values, turn = null) {
  const smooth = (a) => a.map((_, i) => {
    let s = 0, w = 0;
    for (let k = -4; k <= 4; k++) {
      const x = a[Math.min(a.length - 1, Math.max(0, i + k))], q = Math.exp((-k * k) / 5);
      s += x * q; w += q;
    }
    return s / w;
  });
  return turn == null ? smooth(values) : [...smooth(values.slice(0, turn + 1)), ...smooth(values.slice(turn + 1))];
}

const f = (n) => String(Math.round(n * 10) / 10);
export const W = 1000, H = 100;
// The shape's outline: one flowing curve, broken only at the costly move.
export function flow(values, turn = null) {
  const n = values.length;
  if (n < 2) return '';
  const p = values.map((v, i) => [(i / (n - 1)) * W, H - Math.max(0, Math.min(100, v))]);
  let d = `M0 ${H}L0 ${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const b = p[i], c = p[i + 1];
    if (i === turn) { d += `L${f((b[0] + c[0]) / 2)} ${f(b[1])}V${f(c[1])}L${f(c[0])} ${f(c[1])}`; continue; }
    const a = p[i - 1] && i - 1 !== turn ? p[i - 1] : b, e = p[i + 2] && i + 1 !== turn ? p[i + 2] : c;
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return `${d}L${W} ${H}Z`;
}
// Where the yellow line stands, in percent from the left.
export const turnAt = (n, turn) => (turn == null || n < 2 ? null : ((turn + 0.5) / (n - 1)) * 100);

// now: how far through the game you are (0 to 1), for going through it move by move.
export function graphHtml({ values, turn = null, now = null, label = 'Your winning chances through the game', id = '' }) {
  if (values.length < 2) return '';
  const x = turnAt(values.length, turn);
  return `<span class="gg"${id ? ` id="${id}"` : ''} role="img" aria-label="${label}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${flow(calm(values, turn), turn)}"/></svg><i class="gg-mid"></i>${x == null ? '' : `<i class="gg-turn" style="left:${f(x)}%"></i>`}${now == null ? '' : `<i class="gg-now" style="left:${f(now * 100)}%"></i>`}</span>`;
}
