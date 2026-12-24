// Makes data/openings/masters.json, "What masters play here", from Lichess broadcasts.
// The games are released by Lichess under CC BY-SA 4.0 (https://database.lichess.org/#broadcasts),
// so the file made from them is shared under the same license.
//
//   node tools/build-master-moves.mjs <folder with .pgn files>
//
// PGN: the monthly files on database.lichess.org, unpacked, or https://lichess.org/api/broadcast/<id>.pgn
// (add ?clocks=false&comments=false, and ask for one at a time).
// Who counts as a master, and what is kept: RULES in js/master-moves.js.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';
import { RULES, isMasterGame, packPositions } from '../js/master-moves.js';

const dir = process.argv[2];
if (!dir) { console.error('Usage: node tools/build-master-moves.mjs <folder with .pgn files>'); process.exit(1); }

const START = new Chess().fen();
const root = { fen: START, key: positionKey(START), next: new Map() };
const seen = new Set();
const positions = new Map(); // key -> Map(uci -> [white wins, draws, black wins])
const stats = { read: 0, used: 0, from: '9999', to: '0000' };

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
  const r = { '1-0': 0, '1/2-1/2': 1, '0-1': 2 }[tags.Result];
  let at = root;
  const been = new Set();
  for (const san of sans.slice(0, RULES.plies)) {
    let to = at.next.get(san);
    if (!to) {
      const c = new Chess(at.fen);
      let m;
      try { m = c.move(san); } catch { break; }
      to = { fen: m.after, key: positionKey(m.after), uci: m.lan, next: new Map() };
      at.next.set(san, to);
    }
    // A repeated position counts once in a game.
    if (!been.has(at.key)) {
      been.add(at.key);
      let moves = positions.get(at.key);
      if (!moves) positions.set(at.key, moves = new Map());
      let n = moves.get(to.uci);
      if (!n) moves.set(to.uci, n = [0, 0, 0]);
      n[r]++;
    }
    at = to;
  }
  stats.used++;
  const day = (tags.Date || tags.UTCDate || '').slice(0, 4);
  if (/^\d{4}$/.test(day)) { if (day < stats.from) stats.from = day; if (day > stats.to) stats.to = day; }
}

for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.pgn')).sort()) {
  let tags = {}, text = '';
  const flush = () => { if (text.trim()) add(tags, text); tags = {}; text = ''; };
  for await (const line of readline.createInterface({ input: fs.createReadStream(path.join(dir, f)), crlfDelay: Infinity })) {
    const t = line.match(/^\[(\w+) "(.*)"\]$/);
    if (t) { if (text) flush(); tags[t[1]] = t[2]; } else if (line) text += ` ${line}`;
  }
  flush();
}

const { packed, count } = packPositions(positions);
const out = new URL('../data/openings/masters.json', import.meta.url);
fs.writeFileSync(out, `${JSON.stringify({
  source: 'Lichess broadcasts, https://lichess.org/broadcast',
  license: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
  changes: `Counted by position: the first ${RULES.plies / 2} moves of games between players rated ${RULES.rating} or higher.`,
  games: stats.used, from: +stats.from, to: +stats.to, rating: RULES.rating, count, positions: packed,
})}\n`);
console.log(`${stats.read} games read, ${stats.used} used (${stats.from} to ${stats.to}), ${count} positions, ${Math.round(fs.statSync(out).size / 1024)} KB`);
