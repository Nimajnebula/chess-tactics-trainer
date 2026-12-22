// Measures what is typical at each playing strength, for the skill ratings (js/skill-peers.js).
//
// It reads real, rated Lichess games (tournament exports, /api/tournament/<id>/games?clocks=true),
// has Stockfish score every position, runs js/skill-stats.js on both players of each game, and
// fits, for each skill area:
//   - the typical value for a player's rating and speed, allowing for the rating gap and the color;
//   - how much players of the same rating really differ from each other (between);
//   - how much one player's games vary by luck alone (within).
//
//   node tools/calibrate-skills.mjs games.ndjson [...] --evals evals.ndjson     # writes js/skill-peers.js
//   node tools/calibrate-skills.mjs games.ndjson [...] --evals evals.ndjson --check   # prints only, no engine
// --no-engine: use only the games already in evals.ndjson.
//
// --depth 2500=low.ndjson --depth 20000=high.ndjson: the same games scored with lighter and deeper
// searches, to measure how much the values move with the search (nodes in the output).
//
// evals.ndjson keeps the scores (one line a game: { id, win: White's winning chances by ply, mat }),
// so a second run only analyzes new games. Scoring takes about half a second a game.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { nodeEngine } from '../test/node-engine.mjs';
import { winPct } from '../js/analyzer.js';
import { pieceMaterial } from '../js/motifs.js';
import { gameSkills, SKILL_RULES } from '../js/skill-stats.js';
import { AREA_VALUES, PEER_NODES, skillScore } from '../js/skill-score.js';

const SPEEDS = ['bullet', 'blitz', 'rapid'];
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const flag = (name) => { const i = args.indexOf(name); return i >= 0 && !!args.splice(i, 1); };

const readLines = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

async function score(g, engine, nodes = PEER_NODES) {
  const c = new Chess();
  for (const s of g.moves.split(' ')) c.move(s);
  const h = c.history({ verbose: true });
  const fens = [h[0].before, ...h.map((m) => m.after)];
  const win = [];
  await engine.newGame();
  for (let k = 0; k < fens.length; k++) {
    if (k < SKILL_RULES.from) { win.push(null); continue; }
    const p = new Chess(fens[k]);
    let w = 50;
    if (p.isCheckmate()) w = 0;
    else if (!p.isDraw()) { const { lines } = await engine.analyse(fens[k], { nodes }); if (lines[0]) w = winPct(lines[0]); }
    win.push(Math.round((p.turn() === 'w' ? w : 100 - w) * 10) / 10);
  }
  return { id: g.id, win, mat: fens.map(pieceMaterial) };
}

// One row per player per game: { player, speed, rating, gap, black, sk }.
export function rowsOf(g, e) {
  const win = e.win.map((w, k) => (w == null ? null : k % 2 ? 100 - w : w)); // side to move
  return ['white', 'black'].map((side) => {
    const me = g.players[side], opp = g.players[side === 'white' ? 'black' : 'white'];
    const result = !g.winner ? 'draw' : g.winner === side ? 'win' : 'loss';
    return {
      player: `${me.user?.id}|${g.speed}`, speed: g.speed, rating: me.rating, gap: opp.rating - me.rating, black: side === 'black' ? 1 : 0, date: g.createdAt,
      sk: gameSkills({ win, material: e.mat, clocks: g.clocks?.map((x) => x / 100), color: side[0], result, onTime: g.status === 'outoftime' }),
    };
  });
}

// Weighted least squares by the normal equations.
function solve(X, y, w) {
  const n = X[0].length;
  const A = Array.from({ length: n }, () => Array(n + 1).fill(0));
  X.forEach((x, r) => { for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += w[r] * x[i] * x[j]; A[i][n] += w[r] * x[i] * y[r]; } });
  for (let i = 0; i < n; i++) {
    const p = A.slice(i).reduce((b, row, k) => (Math.abs(row[i]) > Math.abs(A[b][i]) ? k + i : b), i);
    [A[i], A[p]] = [A[p], A[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
  }
  return A.map((row, i) => row[n] / row[i]);
}

export function fitArea(rows, valueOf) {
  const data = rows.map((r) => ({ r, v: valueOf(r.sk) })).filter((d) => d.v);
  const y = data.map((d) => d.v[0] / d.v[1]), w = data.map((d) => d.v[1]);
  const X = data.map(({ r }) => [...SPEEDS.map((s) => +(r.speed === s)), (r.rating - 1600) / 400, r.gap / 400, r.black]);
  const b = solve(X, y, w);
  // Split what is left over into luck (within a player) and real differences (between players).
  const by = new Map();
  data.forEach(({ r }, i) => { const e = y[i] - X[i].reduce((s, x, j) => s + x * b[j], 0); if (!by.has(r.player)) by.set(r.player, []); by.get(r.player).push([e, w[i]]); });
  const groups = [...by.values()].filter((g) => g.length >= 4).map((g) => { const sw = g.reduce((s, [, x]) => s + x, 0); return { g, sw, m: g.reduce((s, [e, x]) => s + e * x, 0) / sw }; });
  const W = groups.reduce((s, x) => s + x.sw, 0), gm = groups.reduce((s, x) => s + x.sw * x.m, 0) / W;
  const within = groups.reduce((s, x) => s + x.g.reduce((t, [e, k]) => t + k * (e - x.m) ** 2, 0), 0) / groups.reduce((s, x) => s + x.g.length - 1, 0);
  const msb = groups.reduce((s, x) => s + x.sw * (x.m - gm) ** 2, 0) / (groups.length - 1);
  const n0 = (W - groups.reduce((s, x) => s + x.sw ** 2, 0) / W) / (groups.length - 1);
  const between = Math.sqrt(Math.max(1e-9, (msb - within) / n0));
  const f = (x) => +x.toPrecision(4);
  return { fit: { at: Object.fromEntries(SPEEDS.map((s, i) => [s, f(b[i])])), rating: f(b[3]), gap: f(b[4]), black: f(b[5]), between: f(between), within: f(Math.sqrt(within)) }, n: data.length, players: groups.length };
}

const corr = (p) => {
  const m = (i) => p.reduce((s, x) => s + x[i], 0) / p.length, a = m(0), b = m(1);
  const c = (i, j, u, v) => p.reduce((s, x) => s + (x[i] - u) * (x[j] - v), 0);
  return c(0, 1, a, b) / Math.sqrt(c(0, 0, a, a) * c(1, 1, b, b));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const depths = [];
  for (let d; (d = opt('--depth'));) { const [nodes, file] = d.split('='); depths.push([+nodes, new Map(readLines(file).map((e) => [e.id, e]))]); }
  const evalsFile = opt('--evals'), check = flag('--check'), noEngine = flag('--no-engine');
  const games = new Map(args.flatMap(readLines).filter((g) => g.variant === 'standard' && SPEEDS.includes(g.speed) && g.rated
    && !g.players.white.berserk && !g.players.black.berserk // berserk: a player gave up half their clock
    && (g.moves || '').split(' ').length >= 20 && g.players.white.rating && g.players.black.rating && (g.winner || ['draw', 'stalemate', 'outoftime'].includes(g.status))).map((g) => [g.id, g]));
  const evals = new Map((fs.existsSync(evalsFile) ? readLines(evalsFile) : []).map((e) => [e.id, e]));
  const todo = [...games.values()].filter((g) => !evals.has(g.id));
  if (todo.length && !check && !noEngine) {
    const engine = await nodeEngine();
    for (const g of todo) { const e = await score(g, engine); evals.set(g.id, e); fs.appendFileSync(evalsFile, `${JSON.stringify(e)}\n`); }
  }
  const used = [...games.values()].filter((g) => evals.has(g.id));
  const rows = used.flatMap((g) => rowsOf(g, evals.get(g.id)));
  const peers = {};
  for (const [key, a] of Object.entries(AREA_VALUES)) {
    const { fit, n, players } = fitArea(rows, a.value);
    if (depths.length) {
      // The same games at each search size: the slope of the average value against log(nodes).
      const sets = [[PEER_NODES, evals], ...depths];
      const ids = [...depths[0][1].keys()].filter((id) => games.has(id) && sets.every(([, m]) => m.has(id)));
      const pts = sets.map(([nodes, m]) => {
        const vs = ids.flatMap((id) => rowsOf(games.get(id), m.get(id))).map((r) => a.value(r.sk)).filter(Boolean);
        return [Math.log(nodes / PEER_NODES), vs.reduce((s, v) => s + v[0], 0) / vs.reduce((s, v) => s + v[1], 0)];
      });
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      fit.nodes = +(pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0)).toPrecision(3);
    }
    peers[key] = fit;
    // Does it measure the player? Rate each player's odd and even games apart and compare.
    const by = new Map();
    for (const r of rows) { if (!by.has(r.player)) by.set(r.player, []); by.get(r.player).push(r); }
    const pairs = [], all = [];
    for (const rs of by.values()) {
      const obs = (list) => list.map((r) => ({ v: a.value(r.sk), at: { speed: r.speed, rating: r.rating, gap: r.gap, black: r.black } })).filter((o) => o.v);
      const s = [0, 1].map((h) => skillScore(obs(rs.filter((_, i) => i % 2 === h)), { ...a, peer: fit }));
      if (rs.length >= 12 && s[0] && s[1]) pairs.push(s.map((x) => x.z));
      const t = skillScore(obs(rs), { ...a, peer: fit });
      if (rs.length >= 8 && t) all.push([t.score, rs[0].rating]);
    }
    const sc = all.map((x) => x[0]).sort((p, q) => p - q), q = (f) => sc[Math.floor(f * (sc.length - 1))];
    console.log(key.padEnd(11), `games ${n}, players ${players}, halves agree ${corr(pairs).toFixed(2)} (${pairs.length}), scores 10/50/90%: ${q(0.1)} ${q(0.5)} ${q(0.9)}, with rating ${corr(all).toFixed(2)}`, JSON.stringify(fit));
  }
  if (!check) {
    fs.writeFileSync(new URL('../js/skill-peers.js', import.meta.url), `// What is typical at each playing strength, for the skill ratings. Generated by
// tools/calibrate-skills.mjs from ${used.length} rated Lichess games (both players of each); don't edit by hand.
// at: the typical value for a 1600-rated Lichess player at each speed; rating and gap: the change for
// 400 more rating points, and against an opponent rated 400 points higher; black: the change with Black;
// nodes: the change for each e-fold of Stockfish's search;
// between: how much players of one rating differ (standard deviation); within: luck, for one observation.
export const PEERS_VERSION = ${SKILL_RULES.version};
export const PEER_GAMES = ${used.length};
export const PEERS = ${JSON.stringify(peers, null, 2).replace(/\{\n\s+"bullet": (\S+),\n\s+"blitz": (\S+),\n\s+"rapid": (\S+)\n\s+\}/g, '{ "bullet": $1, "blitz": $2, "rapid": $3 }')};
`);
    console.log(`Wrote js/skill-peers.js from ${used.length} games.`);
  }
  process.exit(0);
}
