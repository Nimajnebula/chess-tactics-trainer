// Makes data/openings/masters.json ("What masters play here") and data/openings/games/ (the games
// you follow in Opening practice) from Lichess broadcasts.
// The games are released by Lichess under CC BY-SA 4.0 (https://database.lichess.org/#broadcasts),
// so the files made from them are shared under the same license.
//
//   mkdir /tmp/broadcasts && cd /tmp/broadcasts
//   curl -s https://database.lichess.org/broadcast/list.txt | xargs -n1 curl -O
//   node tools/build-master-moves.mjs /tmp/broadcasts      # about five minutes
//
// It reads .pgn.zst (Node 22.15 or newer) and .pgn files. A second argument names another folder to write to.
// Who counts as a master, and what is kept: RULES in js/master-moves.js.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';
import { KEEP, fileOf, isName, packGames, sayName, sayEvent, weight } from '../js/master-games.js';
import { RULES, isMasterGame, thinkingTime, packPositions } from '../js/master-moves.js';

const dir = process.argv[2];
if (!dir) { console.error('Usage: node tools/build-master-moves.mjs <folder with .pgn or .pgn.zst files>'); process.exit(1); }

const seen = new Set();
const games = []; // "san san san|number", the number of the game in info
const info = [];
const stats = { read: 0, from: '9999', to: '0000' };

// A piece of a big string keeps all of it in memory. This makes a copy that doesn't, once per text.
const texts = new Map();
const own = (t) => { if (!texts.has(t)) { const copy = Buffer.from(t).toString(); texts.set(copy, copy); } return texts.get(t); };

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
  const year = (tags.Date || tags.UTCDate || '').slice(0, 4);
  games.push(`${sans.slice(0, RULES.plies).join(' ')}|${info.length}`);
  info.push({ white: own(sayName(tags.White)), black: own(sayName(tags.Black)), year: +year || 0, result: { '1-0': 0, '1/2-1/2': 1, '0-1': 2 }[tags.Result],
    event: own(sayEvent(tags.BroadcastName || tags.Event, year)), url: own((tags.GameURL || '').split('/').slice(-2).join('/')), first: weight(+tags.WhiteElo + +tags.BlackElo, thinkingTime(tags.TimeControl), `${tags.Event} ${tags.BroadcastName}`) });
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

// The games named for a position have to say who played, when, and where to see them.
const named = (g) => g.year && isName(g.white) && isName(g.black) && /^\w{8}\/\w{8}$/.test(g.url);
const examples = new Map(); // key -> the numbers of its games, by weight
const positions = new Map(); // key -> Map(uci -> [white wins, draws, black wins])
games.forEach((g, n) => {
  const no = +g.slice(g.indexOf('|') + 1), { result: r } = info[no];
  for (let at = n * RULES.plies; at < (n + 1) * RULES.plies; at++) {
    if (!moves[at] || times.get(keys[at]) < RULES.minGames) continue;
    const key = keys[at].toString(36), uci = ucis[moves[at] - 1];
    if (!positions.has(key)) positions.set(key, new Map());
    const all = positions.get(key);
    if (!all.has(uci)) all.set(uci, [0, 0, 0]);
    all.get(uci)[r]++;
    if (!named(info[no])) continue;
    const best = examples.get(key) || [];
    examples.set(key, best);
    const i = best.findIndex((x) => info[x].first < info[no].first || (info[x].first === info[no].first && x > no));
    best.splice(i < 0 ? best.length : i, 0, no);
    best.length = Math.min(best.length, KEEP);
  }
});

const { packed, count } = packPositions(positions);
const folder = process.argv[3] || fileURLToPath(new URL('../data/openings', import.meta.url));
const out = path.join(folder, 'masters.json');
fs.writeFileSync(out, `${JSON.stringify({
  source: 'Lichess broadcasts, https://lichess.org/broadcast',
  license: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
  changes: `Counted by position: the first ${RULES.plies / 2} moves of games between players rated ${RULES.rating} or higher.`,
  games: games.length, from: +stats.from, to: +stats.to, rating: RULES.rating, count, positions: packed,
})}\n`);
console.log(`${stats.read} games read, ${games.length} used (${stats.from} to ${stats.to}), ${count} positions, ${Math.round(fs.statSync(out).size / 1024)} KB`);

const shown = (no) => { const [round, id] = info[no].url.split('/'); return { ...info[no], round, id }; };
const files = new Map();
for (const [key, best] of examples) {
  const name = fileOf(key);
  if (!files.has(name)) files.set(name, new Map());
  files.get(name).set(key, best.map(shown));
}
const gamesDir = path.join(folder, 'games');
fs.mkdirSync(gamesDir, { recursive: true });
let size = 0;
for (const [name, at] of files) { const text = `${JSON.stringify(packGames(at))}\n`; size += text.length; fs.writeFileSync(path.join(gamesDir, `${name}.json`), text); }
console.log(`${files.size} files of games to follow, ${Math.round(size / files.size / 1024)} KB each`);
