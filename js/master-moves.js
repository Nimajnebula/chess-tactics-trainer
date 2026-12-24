// What masters play: for an opening position, the moves strong players choose and how those games
// ended. data/openings/masters.json is made by tools/build-master-moves.mjs from Lichess broadcasts
// (CC BY-SA 4.0). It ships with the site, so nobody is asked anything while you look around.
// Pure apart from loadMasters, so it can be tested in Node.
import { Chess } from './vendor/chess.js';
import { positionKey } from './opening-book.js';

export const MASTERS_FILE = 'data/openings/masters.json';

// Which games count, and what is kept of them.
export const RULES = {
  rating: 2300, // both players; it is what the FIDE Master title takes
  tooHigh: 2900, // nobody has such a rating over the board: an online number, or a computer
  plies: 32, // the first 16 moves
  minPlies: 10,
  minGames: 8, // a position with fewer games says little
  minMove: 2, // and so does a move played once
};
// How a move ranks: a main move, one that is played now and then, or neither.
export const MAIN = { share: 0.1, games: 3 };

const SLOW = /standard|rapid|classical/i;
// The seconds a player has for 40 moves, from a TimeControl tag, or null when it doesn't say.
export function thinkingTime(tc = '') {
  const m = String(tc).replace(/\s/g, '').match(/^(?:G\/)?(\d+)(?:[;+]+(\d+))?/i);
  if (!m) return null;
  const base = +m[1] < 200 ? +m[1] * 60 : +m[1]; // "90+30" is minutes, "5400+30" seconds
  return base + 40 * (+m[2] || 0);
}
// A finished standard game with both players rated high enough, and not a blitz game.
export function isMasterGame(tags) {
  const w = +tags.WhiteElo, b = +tags.BlackElo;
  if (!(w >= RULES.rating && b >= RULES.rating && w < RULES.tooHigh && b < RULES.tooHigh)) return false;
  if (!['1-0', '0-1', '1/2-1/2'].includes(tags.Result)) return false;
  if (tags.WhiteTitle === 'BOT' || tags.BlackTitle === 'BOT' || tags.FEN) return false;
  if (tags.Variant && !/^(standard|chess)$/i.test(tags.Variant)) return false;
  if (/speed chess/i.test(`${tags.Event} ${tags.BroadcastName}`)) return false; // blitz and bullet under another name
  if (/blitz|bullet/i.test(`${tags.Event} ${tags.BroadcastName}`) && !SLOW.test(tags.Event)) return false;
  const t = thinkingTime(tags.TimeControl);
  return t == null || t >= 600; // FIDE: ten minutes or less for the game is blitz
}

const n36 = (n) => (n ? n.toString(36) : '');
// positions: Map(key -> Map(uci -> [white wins, draws, black wins])).
// Packed: "key uci w,d,b uci w,d,b;..." with counts in base 36, zeros left out, most played first.
export function packPositions(positions, { minGames = RULES.minGames, minMove = RULES.minMove } = {}) {
  const rows = [];
  for (const [key, moves] of positions) {
    const all = [...moves].map(([uci, n]) => ({ uci, n, sum: n[0] + n[1] + n[2] })).sort((a, b) => b.sum - a.sum || (a.uci < b.uci ? -1 : 1));
    if (all.reduce((s, m) => s + m.sum, 0) < minGames) continue;
    const keep = all.filter((m) => m.sum >= minMove);
    // Games that went on with a move played only once still count in the total.
    const rest = all.reduce((s, m) => s + m.sum, 0) - keep.reduce((s, m) => s + m.sum, 0);
    if (keep.length) rows.push(`${key} ${n36(rest)} ${keep.map((m) => `${m.uci} ${m.n.map(n36).join(',')}`).join(' ')}`);
  }
  return { packed: rows.sort().join(';'), count: rows.length };
}

// { games, from, to, rating, at: Map(key -> its row) }. Rows are read when they are asked for.
export function readMasters(raw) {
  const at = new Map();
  for (const row of raw.positions.split(';')) { const i = row.indexOf(' '); if (i > 0) at.set(row.slice(0, i), row.slice(i + 1)); }
  return { games: raw.games, from: raw.from, to: raw.to, rating: raw.rating, at };
}

let loading = null;
export function loadMasters(fetchFn = (...a) => fetch(...a)) {
  if (!loading) {
    loading = fetchFn(MASTERS_FILE).then((r) => { if (!r.ok) throw new Error('The master games did not load.'); return r.json(); }).then(readMasters);
    loading.catch(() => { loading = null; }); // try again next time
  }
  return loading;
}

const num = (s) => (s ? parseInt(s, 36) : 0);
// What masters did in a position: { games, moves: [{ uci, san, after, games, share, white, draw, black, points }] },
// most played first, or null when it isn't in the file. points: what the move scored for the side
// that played it, from 0 to 100, a draw counting half.
export function mastersAt(db, fen) {
  const row = db?.at.get(positionKey(fen));
  if (!row) return null;
  const [rest, ...p] = row.split(' ');
  const legal = new Map(new Chess(fen).moves({ verbose: true }).map((m) => [m.lan, m]));
  const moves = [];
  let games = num(rest);
  for (let i = 0; i < p.length; i += 2) {
    const [white, draw, black] = p[i + 1].split(',').map(num);
    const m = legal.get(p[i]);
    games += white + draw + black;
    if (m) moves.push({ uci: m.lan, san: m.san, after: m.after, color: m.color, games: white + draw + black, white, draw, black });
  }
  if (!moves.length) return null;
  for (const m of moves) {
    m.share = m.games / games;
    m.points = Math.round((100 * ((m.color === 'w' ? m.white : m.black) + m.draw / 2)) / m.games);
  }
  return { games, moves };
}

// How masters see one move in a position: 'main', 'played' (now and then) or 'new'. null without data.
export function rankOf(here, uci) {
  if (!here) return null;
  const m = here.moves.find((x) => x.uci === uci);
  if (!m) return 'new';
  return m === here.moves[0] || (m.share >= MAIN.share && m.games >= MAIN.games) ? 'main' : 'played';
}

// The moves worth naming: the main ones, at most `max`.
export const mainMoves = (here, max = 3) => (here?.moves || []).filter((m) => rankOf(here, m.uci) === 'main').slice(0, max);

export const percent = (share) => { const p = Math.round(100 * share); return p < 1 ? 'under 1%' : `${p}%`; };
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);
// "Nf3 (62%), Nc3 (21%) or c3 (12%)"
export const mainText = (here, max = 3) => list(mainMoves(here, max).map((m) => `${m.san} (${percent(m.share)})`));

// One sentence about a move that was played, next to what masters do. '' when nothing is known.
// free: the moves they do play may be named.
export function moveWords(here, uci, { free = true } = {}) {
  const kind = rankOf(here, uci);
  if (!kind) return '';
  const m = here.moves.find((x) => x.uci === uci);
  if (kind === 'main' && m.share >= 0.95) return 'Masters nearly always play this here.';
  if (kind === 'main') return m === here.moves[0] ? `Masters play this most often here, in ${percent(m.share)} of games.` : `Masters play this in ${percent(m.share)} of games here.`;
  const first = kind === 'played' ? `Masters rarely play this (${percent(m.share)} of games).` : 'Masters hardly ever play this.';
  return free ? `${first} They choose ${mainText(here)}.` : first;
}

// A reply the way masters choose it: the more games, the more often. Rare tries are left out.
export function pickReply(here, random = Math.random) {
  const pool = mainMoves(here, 6);
  let r = random() * pool.reduce((s, m) => s + m.games, 0);
  return pool.find((m) => (r -= m.games) < 0) || pool.at(-1) || null;
}
