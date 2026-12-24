// The master games that went through a position: the ones you are still following in Opening practice.
// data/openings/games/ is made by tools/build-master-moves.mjs, together with the counts in
// data/openings/masters.json (CC BY-SA 4.0). It is split into many small files, and only the one
// with the position on the board is loaded.
// Pure apart from loadGames, so it can be tested in Node.
import { positionKey } from './opening-book.js';

export const GAMES_DIR = 'data/openings/games';
export const FILES = 256;
export const KEEP = 3; // games named for each position
// Which come first: games at the board with an hour or more for each player, then the highest rated players.
export const weight = (rating, seconds, event = '') => rating + (seconds >= 3600 && !/online|chess\.com|lichess|chess24/i.test(event) ? 10000 : 0);
// A first and a last name. Online events list some players by their nickname.
export const isName = (name) => /^\S+ .*\S$/.test(name) && !/[\d_?]/.test(name);

export const fileOf = (key, files = FILES) => (parseInt(key, 36) % files).toString(16).padStart(2, '0');

// "Carlsen, Magnus" as people say it. Titles and spare spaces go.
export function sayName(name) {
  const [last, first, ...more] = String(name || '').replace(/^(GM|IM|FM|WGM|WIM|WFM|CM)\s+/, '').split(',').map((x) => x.replace(/\s+/g, ' ').trim());
  return first && !more.length ? `${first} ${last}` : [last, first, ...more].filter(Boolean).join(' ');
}
// "Norway Chess 2026 | Open" or "Tata Steel - Round 13", as the event alone. The year is shown next to it.
export const sayEvent = (name, year) => {
  const all = String(name || '').replace(/\s+/g, ' ').trim();
  const said = all.replace(/\s+-\s+(Day|Round)\s+\d+.*$|\s*\(\d+\/\d+\)$/i, '') || all;
  const short = !/^\d{4}$/.test(year) ? said : said.split(' | ')[0].replace(new RegExp(`(^|[\\s,])${year}(?=$|[\\s,:])`), '$1').replace(/\s+/g, ' ').replace(/ :/g, ':').replace(/^[\s,:-]+|[\s,:-]+$/g, '');
  return short || said;
};

// One file: names once, then the games as numbers into them, then the games of each position.
// positions: Map(key -> [game]); game: { white, black, year, result, event, round, id }.
export function packGames(positions) {
  const names = [], nameNo = new Map(), games = [], gameNo = new Map(), at = {};
  const no = (s) => { if (!nameNo.has(s)) { nameNo.set(s, names.length); names.push(s); } return nameNo.get(s); };
  for (const [key, list] of [...positions].sort(([a], [b]) => (a < b ? -1 : 1))) {
    at[key] = list.map((g) => {
      const id = `${g.round}/${g.id}`;
      if (!gameNo.has(id)) { gameNo.set(id, games.length); games.push([no(g.white), no(g.black), g.year, g.result, no(g.event), id]); }
      return gameNo.get(id);
    });
  }
  return { license: 'Lichess broadcasts, CC BY-SA 4.0', names, games, at };
}
export function readGames(raw, key) {
  return (raw.at[key] || []).map((i) => {
    const [w, b, year, result, event, id] = raw.games[i];
    return { white: raw.names[w], black: raw.names[b], year, result: ['1-0', '½-½', '0-1'][result], event: raw.names[event], id };
  });
}

// The game on Lichess, at the position after `ply` half-moves.
export const gameUrl = (g, ply = 0) => `https://lichess.org/broadcast/-/-/${g.id}${ply ? `#${ply}` : ''}`;

const files = new Map();
// The games named for a position, best players first. [] when there are none.
export function loadGames(fen, fetchFn = (...a) => fetch(...a)) {
  const key = positionKey(fen), name = fileOf(key);
  if (!files.has(name)) {
    const p = fetchFn(`${GAMES_DIR}/${name}.json`).then((r) => { if (!r.ok) throw new Error('The master games did not load.'); return r.json(); });
    files.set(name, p);
    p.catch(() => files.delete(name)); // try again next time
  }
  return files.get(name).then((raw) => readGames(raw, key));
}
