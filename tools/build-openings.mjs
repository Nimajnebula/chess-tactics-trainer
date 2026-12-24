// Makes data/openings/book.json from Lichess's list of openings (public domain / CC0).
//   git clone https://github.com/lichess-org/chess-openings /tmp/chess-openings
//   node tools/build-openings.mjs /tmp/chess-openings
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';

const dir = process.argv[2];
if (!dir) { console.error('Usage: node tools/build-openings.mjs <folder with a.tsv to e.tsv>'); process.exit(1); }
const rows = ['a', 'b', 'c', 'd', 'e'].flatMap((f) => fs.readFileSync(path.join(dir, `${f}.tsv`), 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t')));

const lines = rows.map(([, name, pgn]) => { const c = new Chess(); c.loadPgn(pgn); return { name, fens: c.history({ verbose: true }).map((m) => m.after) }; });
const named = new Map(lines.map((l) => [positionKey(l.fens.at(-1)), l.name]));
const START = new Chess().fen();
const book = new Map([[positionKey(START), { fen: START, name: 'Starting Position', lines: lines.length }]]);
// A position without a name of its own goes by the last named one before it. When several lines
// meet there, the shortest line decides.
for (const l of [...lines].sort((a, b) => a.fens.length - b.fens.length)) {
  let name = 'Starting Position';
  for (const fen of l.fens) {
    const key = positionKey(fen);
    name = named.get(key) || name;
    const cut = fen.split(' ').slice(0, 4).join(' ');
    const had = book.get(key);
    if (had && had.fen.split(' ').slice(0, 4).join(' ') !== cut) throw new Error(`Two positions share a key: ${cut}`);
    if (had) had.lines++; else book.set(key, { fen, name, lines: 1 });
  }
}
const names = [...new Set([...book.values()].map((p) => p.name))].sort();
const at = new Map(names.map((n, i) => [n, i]));
const positions = [...book].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, p]) => `${k} ${at.get(p.name).toString(36)} ${p.lines.toString(36)}`).join(';');
const out = new URL('../data/openings/book.json', import.meta.url);
fs.mkdirSync(new URL('.', out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify({ source: 'https://github.com/lichess-org/chess-openings (CC0)', names, positions })}\n`);
console.log(`${lines.length} openings, ${names.length} names, ${book.size} positions, ${Math.round(fs.statSync(out).size / 1024)} KB`);
