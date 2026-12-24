// Makes data/level-puzzles.json, the puzzles behind "My level" on Train (js/level.js).
//
//   node tools/build-level-puzzles.mjs download <folder>   # asks Lichess for puzzles, slowly (about 10 minutes)
//   node tools/build-level-puzzles.mjs build <folder>      # picks an even spread of ratings from them
//
// Lichess releases its puzzles into the public domain (CC0). They come from its public API, 50 at a
// time, one request after another as Lichess asks. tools/calibrate-difficulty.mjs uses the same folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { uciToMove } from '../js/analyzer.js';

const LEVELS = ['easiest', 'easier', 'normal', 'harder', 'hardest'];
const THEMES = ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'skewer', 'hangingPiece', 'quietMove', 'defensiveMove', 'discoveredAttack',
  'backRankMate', 'endgame', 'promotion', 'trappedPiece', 'deflection', 'sacrifice', 'equality', 'opening', 'kingsideAttack'];
const MIXED = 10; // downloads of every theme together, per level
export const PER_BAND = 130; // puzzles for each 100 rating points
export const MIN_PLAYS = 250; // fewer tries than this and the rating is still a guess

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function download(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const jobs = [];
  for (let k = 1; k <= MIXED; k++) for (const d of LEVELS) jobs.push(['mix', d, k]);
  for (const t of THEMES) for (const d of LEVELS) jobs.push([t, d, 1]);
  for (const [theme, d, k] of jobs) {
    const file = path.join(dir, `${theme}.${d}.${k}.json`);
    if (fs.existsSync(file)) continue;
    let res = await fetch(`https://lichess.org/api/puzzle/batch/${theme}?difficulty=${d}&nb=50`);
    if (res.status === 429) { await wait(65000); res = await fetch(res.url); }
    if (!res.ok) throw new Error(`Lichess: HTTP ${res.status}`);
    fs.writeFileSync(file, await res.text());
    await wait(1500);
  }
}

// Every puzzle in the folder, once each: { id, fen, last, solution, rating, plays, themes, group }.
export function readPuzzles(dir) {
  const out = new Map();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    for (const { game, puzzle } of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).puzzles || []) {
      if (out.has(puzzle.id)) continue;
      const c = new Chess();
      let last;
      try {
        for (const san of game.pgn.split(' ').slice(0, puzzle.initialPly + 1)) last = c.move(san);
        const fen = c.fen();
        for (const u of puzzle.solution) c.move(uciToMove(u));
        out.set(puzzle.id, { id: puzzle.id, fen, last: last.lan, solution: puzzle.solution, rating: puzzle.rating, plays: puzzle.plays, themes: puzzle.themes, group: f.split('.')[0] });
      } catch { /* a line that can't be played is left out */ }
    }
  }
  return [...out.values()];
}

// Up to PER_BAND puzzles for each 100 points, taking the themes in turn so no kind crowds out the rest.
export function pick(list) {
  const bands = new Map();
  for (const p of list.filter((x) => x.plays >= MIN_PLAYS)) {
    const b = Math.floor(p.rating / 100);
    if (!bands.has(b)) bands.set(b, new Map());
    const groups = bands.get(b);
    if (!groups.has(p.group)) groups.set(p.group, []);
    groups.get(p.group).push(p);
  }
  const out = [];
  for (const groups of bands.values()) {
    const lines = [...groups.values()].map((g) => g.sort((a, b) => b.plays - a.plays));
    const band = [];
    for (let i = 0; band.length < PER_BAND && lines.some((g) => g.length > i); i++) {
      for (const g of lines) if (g[i] && band.length < PER_BAND) band.push(g[i]);
    }
    out.push(...band);
  }
  return out.sort((a, b) => a.rating - b.rating || a.id.localeCompare(b.id));
}

const [cmd, dir] = process.argv.slice(2);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (cmd === 'download' && dir) await download(dir);
  else if (cmd === 'build' && dir) {
    const list = pick(readPuzzles(dir));
    const rows = list.map((p) => JSON.stringify([p.id, p.fen, p.last, p.solution.join(' '), p.rating]));
    fs.writeFileSync(new URL('../data/level-puzzles.json', import.meta.url),
      `{"source":"Lichess puzzles, https://lichess.org/training","license":"CC0","puzzles":[\n${rows.join(',\n')}\n]}\n`);
    console.log(`${list.length} puzzles, rated ${list[0].rating} to ${list.at(-1).rating}`);
  } else console.log('Usage: node tools/build-level-puzzles.mjs download|build <folder>');
}
