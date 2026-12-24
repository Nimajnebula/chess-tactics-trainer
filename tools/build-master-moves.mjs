// Makes data/openings/masters.json, "What masters play here", from Lichess broadcasts.
// The games are released by Lichess under CC BY-SA 4.0 (https://database.lichess.org/#broadcasts),
// so the file made from them is shared under the same license.
//
//   mkdir /tmp/broadcasts && cd /tmp/broadcasts
//   curl -s https://database.lichess.org/broadcast/list.txt | xargs -n1 curl -O
//   node tools/build-master-moves.mjs /tmp/broadcasts      # about five minutes
//
// It reads .pgn.zst (Node 22.15 or newer) and .pgn files. A second argument names another file to write.
// Who counts as a master, and what is kept: RULES in js/master-moves.js.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';
import { RULES, isMasterGame, packPositions } from '../js/master-moves.js';

const dir = process.argv[2];
if (!dir) { console.error('Usage: node tools/build-master-moves.mjs <folder with .pgn or .pgn.zst files>'); process.exit(1); }

const seen = new Set();
const games = []; // "san san san|result"
const stats = { read: 0, from: '9999', to: '0000' };

// The first moves of a game, without comments, side lines, numbers and marks.
const sansOf = (text) => text.replace(/\{[^}]*\}/g, ' ').replace(/\([^()]*\)/g, ' ').replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ')
  .split(/\s+/).filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)).map((t) => t.replace(/[!?]+$/, ''));

function add(tags, text) {
  stats.read++;
  if (!isMasterGame(tags)) return;
  const sans = sansOf(text);
  if (sans.length < RULES.minPlies) return;
  // The same game can be in two broadcasts.
  const id = [tags.WhiteFideId || tags.White, tags.BlackFideId || tags.Black, tags.Result, sans.slice(0, 40).join(' ')].join('|');
  if (seen.has(id)) return;
  seen.add(id);
  games.push(`${sans.slice(0, RULES.plies).join(' ')}|${{ '1-0': 0, '1/2-1/2': 1, '0-1': 2 }[tags.Result]}`);
  const year = (tags.Date || tags.UTCDate || '').slice(0, 4);
  if (/^20[12]\d$/.test(year)) { if (year < stats.from) stats.from = year; if (year > stats.to) stats.to = year; }
}

// Lichess packs its files in parts, each after a 12-byte note with the part's length ("pzstd").
// Node's own reader stops at such a note, so the parts are opened one by one.
function* unpacked(file) {
  const all = fs.readFileSync(file);
  for (let at = 0; at < all.length;) {
    const noted = all.readUInt32LE(at) === 0x184D2A50 && all.readUInt32LE(at + 4) === 4;
    const from = noted ? at + 12 : at, to = noted ? from + all.readUInt32LE(at + 8) : all.length;
    yield zlib.zstdDecompressSync(all.subarray(from, to));
    at = to;
  }
}

for (const f of fs.readdirSync(dir).filter((x) => /\.pgn(\.zst)?$/.test(x)).sort()) {
  const file = path.join(dir, f);
  let tags = {}, text = '';
  const flush = () => { if (text) add(tags, text); tags = {}; text = ''; };
  for await (const line of readline.createInterface({ input: f.endsWith('.zst') ? Readable.from(unpacked(file)) : fs.createReadStream(file), crlfDelay: Infinity })) {
    const t = line.startsWith('[') && line.match(/^\[(\w+) "(.*)"\]$/);
    if (t) { if (text) flush(); tags[t[1]] = t[2]; } else if (line) text += ` ${line}`;
  }
  flush();
  console.log(`${f}: ${stats.read} games read, ${games.length} used`);
}
seen.clear();

// In alphabetical order, games that start alike are neighbors: only the moves where one differs
// from the one before have to be played on a board.
games.sort();
const START = new Chess().fen();
const ucis = [], uciNo = new Map(); // a move as a number
const keys = new Float64Array(games.length * RULES.plies), moves = new Uint16Array(games.length * RULES.plies); // per game and move
const times = new Map(); // position -> games
const line = [{ san: '', fen: START, key: parseInt(positionKey(START), 36) }];
games.forEach((g, n) => {
  const sans = g.slice(0, g.indexOf('|')).split(' ');
  let same = 0;
  while (same < sans.length && line[same + 1]?.san === sans[same]) same++;
  line.length = same + 1;
  for (let i = same; i < sans.length; i++) {
    let m;
    try { m = new Chess(line[i].fen).move(sans[i]); } catch { break; }
    if (!uciNo.has(m.lan)) { ucis.push(m.lan); uciNo.set(m.lan, ucis.length); }
    line.push({ san: sans[i], fen: m.after, key: parseInt(positionKey(m.after), 36), uci: uciNo.get(m.lan) });
  }
  for (let i = 0; i + 1 < line.length; i++) {
    const { key } = line[i], at = n * RULES.plies + i;
    if (keys.subarray(at - i, at).includes(key)) continue; // a repeated position counts once in a game
    keys[at] = key;
    moves[at] = line[i + 1].uci;
    times.set(key, (times.get(key) || 0) + 1);
  }
});

const positions = new Map(); // key -> Map(uci -> [white wins, draws, black wins])
games.forEach((g, n) => {
  const r = +g.at(-1);
  for (let at = n * RULES.plies; at < (n + 1) * RULES.plies; at++) {
    if (!moves[at] || times.get(keys[at]) < RULES.minGames) continue;
    const key = keys[at].toString(36), uci = ucis[moves[at] - 1];
    if (!positions.has(key)) positions.set(key, new Map());
    const all = positions.get(key);
    if (!all.has(uci)) all.set(uci, [0, 0, 0]);
    all.get(uci)[r]++;
  }
});

const { packed, count } = packPositions(positions);
const out = process.argv[3] || new URL('../data/openings/masters.json', import.meta.url);
fs.writeFileSync(out, `${JSON.stringify({
  source: 'Lichess broadcasts, https://lichess.org/broadcast',
  license: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
  changes: `Counted by position: the first ${RULES.plies / 2} moves of games between players rated ${RULES.rating} or higher.`,
  games: games.length, from: +stats.from, to: +stats.to, rating: RULES.rating, count, positions: packed,
})}\n`);
console.log(`${stats.read} games read, ${games.length} used (${stats.from} to ${stats.to}), ${count} positions, ${Math.round(fs.statSync(out).size / 1024)} KB`);
