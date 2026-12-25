// A whole game as one graph, drawn the way Lichess draws its own: White's winning chances after
// every move, joined by straight lines. In a game of yours you are on top: the line goes up when
// things go your way, whichever color you had, and the part above the middle has your color.
// Without a color it is White on top. Nothing is smoothed. Pure, so it can be tested in Node.

export const COSTLY = 10; // points of winning chances a move has to lose to be the costly one

// The most expensive of a game's puzzles, or null for a clean game.
export function costly(puzzles = []) {
  const lost = (p) => (p.bestWin ?? 0) - (p.playedWin ?? 0);
  const list = puzzles.filter((p) => p.playedSan && ['missed_win', 'blunder', 'positional'].includes(p.category) && lost(p) >= COSTLY);
  return list.sort((a, b) => lost(b) - lost(a) || (a.ply || 0) - (b.ply || 0))[0] || null;
}

// What the costly move did, in plain words, to go after the move itself: "42... Rh1 let the win slip".
export function costWords(p) {
  const was = p.bestWin ?? 50, left = p.playedWin ?? 50;
  const at = (v) => (v >= 65 ? 'won' : v > 35 ? 'even' : 'lost');
  return {
    'won won': 'gave back part of your lead', 'won even': 'let the win slip', 'won lost': 'turned a winning position into a losing one',
    'even even': 'gave up some ground', 'even lost': 'gave away an even position', 'lost lost': 'made a bad position worse',
  }[`${at(was)} ${at(left)}`] || 'gave up some ground';
}

const white = (color, win) => (color === 'b' ? 100 - win : win);

// The saved record of a game ([[move number, your chances], ...], your moves only) as White's
// chances, and which of them is the costly move (the next one shows what it left).
export function fromRecord(game, p = null) {
  const curve = (game?.curve || []).filter((x) => Array.isArray(x) && Number.isFinite(x[1]));
  const color = game?.userColor;
  const values = curve.map(([, w]) => white(color, w));
  let turn = null;
  if (p) {
    const k = curve.findIndex(([no]) => no === p.moveNo);
    if (k >= 0) {
      // The move may be the last one you played: what it left is on the puzzle.
      if (k === values.length - 1 && p.playedWin != null) values.push(white(color, p.playedWin));
      turn = k;
    }
  }
  return { values, turn };
}

const f = (n) => String(Math.round(n * 100) / 100);
export const W = 1000, H = 100;
const clamp = (v) => Math.max(0, Math.min(100, v));

// The graph's three outlines: the line itself, White's part above the middle and Black's below it.
export function outlines(values) {
  const n = values.length;
  if (n < 2) return null;
  const pts = [];
  values.map(clamp).forEach((v, i, all) => {
    const x = (i / (n - 1)) * W;
    // Where the line goes through the middle, both parts have a corner there.
    const was = all[i - 1];
    if (i && (was - 50) * (v - 50) < 0) pts.push([x - (W / (n - 1)) * ((v - 50) / (v - was)), 50]);
    pts.push([x, v]);
  });
  const path = (list) => list.map(([x, v], i) => `${i ? 'L' : 'M'}${f(x)} ${f(H - v)}`).join('');
  const part = (keep) => `M0 50${path(pts.map(([x, v]) => [x, keep(v, 50)])).replace('M', 'L')}L${W} 50Z`;
  return { line: path(pts), white: part(Math.max), black: part(Math.min) };
}

// Where the dot for the costly move sits: on the position it left. In percent from the left and top.
export function dotAt(values, turn) {
  if (turn == null || turn + 1 >= values.length) return null;
  return { x: ((turn + 1) / (values.length - 1)) * 100, y: 100 - clamp(values[turn + 1]) };
}

// now: how far through the game you are (0 to 1), for going through it move by move.
// With an id the graph also has room for a label under the mouse.
export function graphHtml({ values, turn = null, now = null, color = null, label = `${color ? 'Your' : "White's"} winning chances through the game`, id = '' }) {
  const mine = color === 'b' ? values.map((v) => 100 - v) : values;
  const d = outlines(mine);
  if (!d) return '';
  const dot = dotAt(mine, turn);
  const [up, down] = color === 'b' ? ['gg-b', 'gg-w'] : ['gg-w', 'gg-b'];
  return `<span class="gg"${id ? ` id="${id}"` : ''} role="img" aria-label="${label}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="${up}" d="${d.white}"/><path class="${down}" d="${d.black}"/><path class="gg-line" d="${d.line}"/></svg><i class="gg-mid"></i>${now == null ? '' : `<i class="gg-now" style="left:${f(now * 100)}%"></i>`}${dot ? `<i class="gg-turn" style="left:clamp(9px,${f(dot.x)}%,calc(100% - 9px));top:${f(dot.y)}%"></i>` : ''}${id ? '<i class="gg-at" hidden></i><span class="gg-tip" hidden></span>' : ''}</span>`;
}
