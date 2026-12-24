// Builds the master game library in data/masters/ from Lichess broadcasts (CC BY-SA 4.0).
// Downloads each event's games, keeps the decisive classical ones, and has Stockfish find the
// moments where the winner found the one strong move. Run it from the repository root:
//
//   node tools/build-master-library.mjs              # every event
//   node tools/build-master-library.mjs tata-2026    # only the events named
//
// It takes a few seconds a game. Events already built are rebuilt; the index is rewritten
// from whatever event files exist.
import fs from 'node:fs';
import path from 'node:path';
import { nodeEngine } from '../test/node-engine.mjs';
import { analyzeMasterGame, MASTER_DEFAULTS } from '../js/analyzer.js';
import { pgnGames } from '../js/importers.js';
import { isLibraryGame, libraryGameFrom, LIBRARY_DIR } from '../js/master-library.js';

// maxRound: games after this round (a playoff) are left out.
// Norway Chess 2025 is left out: its broadcast mixes the armageddon games in with no way to tell them apart.
// tours: Lichess broadcast tournament ids (https://lichess.org/broadcast/<slug>/<id>).
// The gallery opens on the first event, so the newest come first.
export const EVENTS = [
  { id: 'candidates-2026', name: 'Candidates 2026', year: 2026, tours: ['BLA70Vds'] },
  { id: 'candidates-2026-women', name: "Women's Candidates 2026", year: 2026, tours: ['xj4qM8Nw'] },
  { id: 'norway-2026', name: 'Norway Chess 2026', year: 2026, tours: ['kDQUxYbE'] },
  { id: 'sinquefield-2026', name: 'Sinquefield Cup 2026', year: 2026, tours: ['2sMqschv'], maxRound: 9 },
  { id: 'tata-2026', name: 'Tata Steel Masters 2026', year: 2026, tours: ['3COxSfdj'] },
  { id: 'world-cup-2025', name: 'World Cup 2025', year: 2025, tours: ['sOK6GBCf', 'xLyRWYPA', 'zb9ruNEJ', '4Zfj97D4', '25zoKzpI', 'DqmmnYSq'] },
  { id: 'tata-2025', name: 'Tata Steel Masters 2025', year: 2025, tours: ['jR0BiOwR'] },
  { id: 'sinquefield-2025', name: 'Sinquefield Cup 2025', year: 2025, tours: ['09ZG4Ez5'] },
  { id: 'wch-2024', name: 'World Championship 2024', year: 2024, tours: ['n3yHJI5Y'] },
  { id: 'candidates-2024', name: 'Candidates 2024', year: 2024, tours: ['wEuVhT9c'] },
  { id: 'candidates-2024-women', name: "Women's Candidates 2024", year: 2024, tours: ['PqLAYX1D'] },
];

const cache = '/tmp/master-library-cache';

async function download(tour) {
  fs.mkdirSync(cache, { recursive: true });
  const file = path.join(cache, `${tour}.pgn`);
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(`https://lichess.org/api/broadcast/${tour}.pgn`);
    if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 60000)); continue; }
    if (!r.ok) throw new Error(`${tour}: HTTP ${r.status}`);
    const text = await r.text();
    fs.writeFileSync(file, text);
    return text;
  }
  throw new Error(`${tour}: rate limited`);
}

async function build(ev, engine) {
  const games = [];
  const seen = new Set();
  for (const tour of ev.tours) {
    const all = pgnGames(await download(tour), '');
    const round = (g) => parseInt((g.pgn.match(/\[Round "([^"]*)"\]/) || [])[1], 10) || 0;
    const kept = all.filter((g) => isLibraryGame(g.pgn) && (!ev.maxRound || round(g) <= ev.maxRound));
    console.log(`${ev.id}/${tour}: ${kept.length} of ${all.length} games are decisive and classical`);
    for (const [i, g] of kept.entries()) {
      const result = (g.pgn.match(/\[Result "([^"]*)"\]/) || [])[1];
      const puzzles = await analyzeMasterGame({ ...g, studyColor: result === '1-0' ? 'w' : 'b' }, engine, { cfg: MASTER_DEFAULTS });
      const lib = libraryGameFrom(g.pgn, puzzles, ev);
      if (lib && !seen.has(lib.id)) { seen.add(lib.id); games.push(lib); }
      console.log(`  ${i + 1}/${kept.length} ${lib ? `${lib.title}: ${lib.keys.length} moments` : 'nothing to find'}`);
    }
  }
  const byRound = (g) => parseFloat(g.round) || 0;
  games.sort((a, b) => byRound(a) - byRound(b));
  fs.mkdirSync(LIBRARY_DIR, { recursive: true });
  fs.writeFileSync(path.join(LIBRARY_DIR, `${ev.id}.json`), `${JSON.stringify({ id: ev.id, name: ev.name, source: 'Lichess broadcasts (CC BY-SA 4.0)', games })}\n`);
  console.log(`${ev.id}: ${games.length} games written`);
}

export function writeIndex() {
  const collections = EVENTS.filter((ev) => fs.existsSync(path.join(LIBRARY_DIR, `${ev.id}.json`))).map((ev) => {
    const { games } = JSON.parse(fs.readFileSync(path.join(LIBRARY_DIR, `${ev.id}.json`), 'utf8'));
    return { id: ev.id, name: ev.name, year: ev.year, count: games.length };
  }).filter((c) => c.count);
  fs.writeFileSync(path.join(LIBRARY_DIR, 'index.json'), `${JSON.stringify({ source: 'Lichess broadcasts, released under CC BY-SA 4.0', collections }, null, 1)}\n`);
  console.log(`index: ${collections.length} events, ${collections.reduce((n, c) => n + c.count, 0)} games`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.slice(2);
  const engine = await nodeEngine();
  for (const ev of EVENTS) if (!only.length || only.includes(ev.id)) await build(ev, engine);
  engine.terminate();
  writeIndex();
  process.exit(0);
}
