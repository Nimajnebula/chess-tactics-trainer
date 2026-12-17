// The master game library: games from top classical events, shipped with the site.
// Stockfish found each game's moments ahead of time (tools/build-master-library.mjs), so
// the Masters page only has to download a small JSON file per event, never analyze.
// The games come from Lichess broadcasts, whose game exports Lichess releases under CC0.
import { Chess } from './vendor/chess.js';

export const LIBRARY_DIR = 'data/masters';
export const PAGE_SIZE = 24; // cards shown at a time in the gallery
export const MAX_KEYS = 4; // moments kept per game

// "Carlsen, Magnus" -> "Magnus Carlsen"; names without a comma stay as they are.
export function displayName(name) {
  const n = String(name || '').trim();
  const m = n.match(/^([^,]+),\s*(.+)$/);
  return m ? `${m[2]} ${m[1]}` : n;
}

// The name to use in a sentence: the family name, as FIDE writes it before the comma.
// "Gukesh D" (no comma) keeps its first word.
export function shortName(name) {
  const n = String(name || '').trim();
  if (n.includes(',')) return n.split(',')[0].trim();
  return n.split(/\s+/)[0] || n;
}

// Comments back to back ("{ a } { b }") trip up the PGN reader: merge them first.
const loadable = (pgn) => String(pgn).replace(/\}\s*\{/g, ' ');
const tagOf = (pgn, k) => (pgn.match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';

// Seconds on the clock at the start, from a PGN TimeControl such as "40/7200:1800+30" or "5400+30".
// Some broadcasts write it out instead: "90 minutes for the first 40 moves, ...".
export function baseSeconds(tc) {
  const words = String(tc || '').match(/(\d+)\s*min/i);
  if (words) return +words[1] * 60;
  const first = String(tc || '').split(':')[0];
  const m = first.match(/(?:\d+\/)?(\d+)/);
  return m ? +m[1] : 0;
}

// Whether a broadcast game belongs in the library: classical, finished with a winner,
// long enough to have a story, and not an armageddon or tiebreak.
export function isLibraryGame(pgn) {
  const result = tagOf(pgn, 'Result');
  if (result !== '1-0' && result !== '0-1') return false;
  const tc = tagOf(pgn, 'TimeControl');
  if (tc && baseSeconds(tc) < 3600) return false;
  if (/armageddon|tie-?break|blitz|rapid/i.test(`${tagOf(pgn, 'Round')} ${tagOf(pgn, 'BroadcastName')} ${tagOf(pgn, 'Event')}`)) return false;
  try {
    const c = new Chess();
    c.loadPgn(loadable(pgn));
    return c.history().length >= 30;
  } catch { return false; }
}

// Plain movetext, without comments, clocks or evals: "1. e4 e5 2. Nf3 ... 1-0".
export function cleanMoves(pgn) {
  const c = new Chess();
  c.loadPgn(loadable(pgn));
  const out = [];
  c.history().forEach((san, i) => out.push(i % 2 ? san : `${i / 2 + 1}. ${san}`));
  return `${out.join(' ')} ${tagOf(pgn, 'Result')}`;
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

// A library game from a broadcast PGN and the puzzles analyzeMasterGame found in it.
// collection: { id, name }. Returns null when nothing worth finding was found.
export function libraryGameFrom(pgn, puzzles, collection) {
  const c = new Chess();
  c.loadPgn(loadable(pgn));
  const labels = c.history({ verbose: true }).map((m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}${m.san}`);
  const keys = puzzles.slice(0, MAX_KEYS).map((p) => {
    const at = `${p.moveNo}${p.userColor === 'w' ? '.' : '...'}${p.playedSan}`;
    // The moment follows the game, so it can't ask for more moves than were played (a resignation).
    const left = labels.length - labels.indexOf(at);
    return { at, p, moves: Math.min(Math.ceil(p.solution.length / 2), Math.ceil(left / 2)) };
  }).filter((k) => k.moves > 0 && labels.includes(k.at)).map(({ at, p, moves }) => ({
    at,
    moves,
    note: p.mate > 0 ? `Mate in ${p.mate}.`
      : p.altSan && p.altWin != null ? `The only strong move. ${p.altSan} instead would have dropped from ${p.playedWin}% to ${p.altWin}% winning chances.` : '',
  }));
  if (!keys.length) return null;
  const white = tagOf(pgn, 'White');
  const black = tagOf(pgn, 'Black');
  const round = tagOf(pgn, 'Round');
  const moves = cleanMoves(pgn);
  return {
    id: `${collection.id}-${hash(`${white}|${black}|${round}|${moves}`)}`,
    title: `${shortName(white)} vs ${shortName(black)}`,
    white: displayName(white),
    black: displayName(black),
    wShort: shortName(white),
    bShort: shortName(black),
    event: collection.name,
    round: round && round !== '?' ? round : '',
    year: parseInt(tagOf(pgn, 'Date'), 10) || null,
    result: tagOf(pgn, 'Result'),
    url: tagOf(pgn, 'GameURL') || null,
    collection: collection.id,
    keys,
    moves,
  };
}

/* ---------- In the browser ---------- */
let index = null; // the index, or the download of it under way
const loaded = new Map(); // collection id -> games
const loading = new Map(); // collection id -> download under way

// The list of events: [{ id, name, year, count }]. Cached after the first call; calls made while
// it downloads share that download, and a failed download is tried again on the next call.
export function libraryIndex(fetchFn = fetch) {
  index ??= (async () => {
    const r = await fetchFn(`${LIBRARY_DIR}/index.json`);
    if (!r.ok) throw new Error(`Could not load the master library (${r.status}).`);
    return (await r.json()).collections;
  })().catch((err) => { index = null; throw err; });
  return index;
}

// The games of one event, downloaded the first time it is opened. A search asks for every
// event on each key press, so calls made while an event downloads share that one download.
export async function libraryGames(id, fetchFn = fetch) {
  if (loaded.has(id)) return loaded.get(id);
  if (!loading.has(id)) {
    loading.set(id, (async () => {
      try {
        const r = await fetchFn(`${LIBRARY_DIR}/${encodeURIComponent(id)}.json`);
        if (!r.ok) throw new Error(`Could not load these games (${r.status}).`);
        const games = (await r.json()).games;
        loaded.set(id, games);
        return games;
      } finally { loading.delete(id); }
    })());
  }
  return loading.get(id);
}

// A game already downloaded, by id (for links straight to a game).
export function loadedGame(id) {
  for (const games of loaded.values()) {
    const g = games.find((x) => x.id === id);
    if (g) return g;
  }
  return null;
}

// The collection a library game id belongs to: ids are "<collection>-<hash>".
export const collectionOf = (id) => String(id).replace(/-[a-z0-9]+$/, '');

// Games whose players or round match the search text.
export function searchGames(games, q) {
  const t = String(q || '').trim().toLowerCase();
  if (!t) return games;
  return games.filter((g) => `${g.white} ${g.black} ${g.event} ${g.round ? `round ${g.round}` : ''}`.toLowerCase().includes(t));
}

export function _resetCache() { index = null; loaded.clear(); loading.clear(); } // tests
