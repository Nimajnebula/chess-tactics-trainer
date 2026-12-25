// Practice your openings: you play your side, and the replies are the ones masters choose, as often
// as they choose them. This file has the rules and the words; js/opening-practice-view.js puts them
// on the board. Pure apart from what is saved, so it can be tested in Node.
import { Chess } from './vendor/chess.js';
import { bookAt } from './opening-book.js';
import { usualName } from './opening-ideas.js';
import { gameHref } from './master-games.js';
import { mastersAt, rankOf, pickReply, mainText, percent } from './master-moves.js';

// To pick from before your own games are in, and next to them.
export const COMMON = [
  ['w', 'Italian Game', 'e4 e5 Nf3 Nc6 Bc4'],
  ['w', 'Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
  ['w', "Queen's Gambit", 'd4 d5 c4'],
  ['w', 'London System', 'd4 d5 Bf4'],
  ['w', 'English Opening', 'c4'],
  ['b', 'Sicilian Defense', 'e4 c5'],
  ['b', 'French Defense', 'e4 e6'],
  ['b', 'Caro-Kann Defense', 'e4 c6'],
  ['b', "King's Indian Defense", 'd4 Nf6 c4 g6'],
  ['b', "Queen's Gambit Declined", 'd4 d5 c4 e6'],
].map(([color, name, line]) => ({ color, name, line: line.split(' ') }));

const family = (name) => usualName(name).split(':')[0].trim();

// The part of your usual line that makes it this opening: up to the first position the book calls
// by its name. From there on it is up to you. At most six half-moves when the name never comes up.
export function startLine(book, name, line) {
  const c = new Chess();
  const want = family(name);
  for (let i = 0; i < line.length; i++) {
    try { c.move(line[i]); } catch { return line.slice(0, i); }
    const here = bookAt(book, c.fen())?.name;
    if (here && family(here) === want) return line.slice(0, i + 1);
  }
  return line.slice(0, 6);
}

// Your openings, the most played first: { key, color, name, line, games, wins }. stats: openingStats().
export const yourLines = (book, stats, max = 8) => stats.filter((s) => s.line.length >= 2).slice(0, max)
  .map((s) => ({ key: s.key, color: s.color, name: s.name, line: startLine(book, s.name, s.line), games: s.n, wins: s.wins }));

// The common ones that aren't among yours already.
export const otherLines = (yours) => COMMON.filter((c) => !yours.some((y) => y.color === c.color && family(y.name) === family(c.name)));

// The page of one opening of yours: its lessons, a way to play it, and how your games with it went.
export const openingHref = (key) => `#openings/${encodeURIComponent(key)}`;

// "#lines/b/e4_c5" and back. see: only looking around, not practicing.
export const lineHref = (color, line, see = false) => `#lines/${see ? 'see-' : ''}${color}/${line.map(encodeURIComponent).join('_')}`;
export function readHref(arg, rest = '') {
  const m = String(arg || '').match(/^(see-)?([wb])$/);
  if (!m) return null;
  const c = new Chess();
  const line = [];
  for (const s of rest.split('_').filter(Boolean)) {
    try { line.push(c.move(decodeURIComponent(s)).san); } catch { break; }
  }
  return { color: m[2], see: !!m[1], line };
}

// Where a line stands for the player of `color`: 'reply' (the opponent is to move), 'yours', or
// 'end' when masters' games say nothing more. Only positions with enough games count.
export function stateOf(db, fen, color) {
  const here = mastersAt(db, fen);
  if (!here) return 'end';
  return fen.split(' ')[1] === color ? 'yours' : 'reply';
}

export const replyIn = (db, fen, random) => pickReply(mastersAt(db, fen), random);

// Your move, as masters see it: { kind: 'main' | 'played' | 'new', text }. A move out of the book
// doesn't say which ones are in it: you get another go first.
export function answerTo(db, fen, move) {
  const here = mastersAt(db, fen);
  const kind = rankOf(here, move.uci) || 'new';
  const m = here?.moves.find((x) => x.uci === move.uci);
  if (kind === 'main') return { kind, text: `${move.san}, like masters in ${percent(m.share)} of games.` };
  if (kind === 'played') return { kind, text: `${move.san} is rare: ${percent(m.share)} of master games.` };
  return { kind, text: `Masters hardly ever play ${move.san} here.` };
}

// How much a move out of the book really costs, by Stockfish: both are your winning chances.
export function costWords(before, after) {
  if (before == null || after == null) return '';
  const drop = Math.round(before - after);
  if (drop < 3) return 'Stockfish sees nothing wrong with it, so it is a matter of taste.';
  if (drop < 8) return `It is playable, but takes ${drop}% off your winning chances.`;
  return `It takes ${drop}% off your winning chances.`;
}

// The master games you are still following: how many, and the highest rated ones by name, each a link
// to that position in the game (js/game-view.js). how: 'play', 'see' (the table above has the count already), or
// { until: '5. O-O' } when that move left them.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function followHtml(follow, how = 'play') {
  if (!follow?.count) return '';
  const { count, ply, games = [] } = follow;
  if (how === 'see' && !games.length) return '';
  const many = `<b>${count.toLocaleString('en-US')}</b> master game${count === 1 ? '' : 's'}`;
  const head = how === 'see' ? 'Games that went this way' : how.until ? `You followed ${many} until ${esc(how.until)}` : `You're following ${many}`;
  const rows = games.map((g) => `<li><a href="${gameHref(g, ply)}"><b>${esc(g.white)} – ${esc(g.black)}</b><span>${g.result}, ${esc(g.event)}${g.event.includes(g.year) ? '' : `, ${g.year}`}</span></a></li>`).join('');
  return `<section class="ol-follow" aria-label="Master games"><h3>${head}</h3>${rows ? `<ul>${rows}</ul>` : ''}</section>`;
}

// A run through an opening. first: moves found at the first try; asked: your turns so far.
export const newRun = () => ({ asked: 0, first: 0, tries: 0 });
export function tally(run, kind) {
  if (kind === 'new') return { ...run, tries: run.tries + 1 };
  return { asked: run.asked + 1, first: run.first + (run.tries ? 0 : 1), tries: 0 };
}

const n = (x, one) => `${x} ${one}${x === 1 ? '' : 's'}`;
// [headline, line under it] at the end of the book.
export function endWords({ asked, first }) {
  if (!asked) return ['The book ends here', 'Too few master games went this way to go on.'];
  if (first === asked) return [asked === 1 ? 'A master move' : `${asked} master moves in a row`, 'Every one at the first try. From here on you are on your own.'];
  return ['The end of the book', `You found ${first} of ${n(asked, 'move')} at the first try. Too few master games go further.`];
}

// Where your usual line parts from the masters: { ply, fen, san, here } for the first of your moves
// they hardly ever play, or null. `line`: moves from the start, both sides.
export function partsAt(db, line, color) {
  const c = new Chess();
  for (let i = 0; i < line.length; i++) {
    const fen = c.fen();
    let m;
    try { m = c.move(line[i]); } catch { return null; }
    if (m.color !== color) continue;
    const here = mastersAt(db, fen);
    if (!here) return null;
    if (rankOf(here, m.lan) !== 'main') return { ply: i, fen, san: m.san, uci: m.lan, here };
  }
  return null;
}
export function partsText(p, { name = true } = {}) {
  const no = `${Math.floor(p.ply / 2) + 1}${p.ply % 2 ? '...' : '.'}`;
  const m = p.here.moves.find((x) => x.uci === p.uci);
  const how = m ? `played in only ${percent(m.share)} of master games` : 'hardly ever played by masters';
  return `You usually play ${no} ${p.san}, ${how}.${name ? ` They choose ${mainText(p.here)}.` : ''}`;
}

/* ---------- What is saved: your best run through each opening ---------- */
export const RUNS_KEY = 'tactics-trainer.openingRuns';
const load = (storage) => { try { return JSON.parse(storage.getItem(RUNS_KEY)) || {}; } catch { return {}; } };
export const runKey = (color, line) => `${color}|${line.join(' ')}`;
export const runsOf = (color, line, storage = globalThis.localStorage) => load(storage)[runKey(color, line)] || null;
export function saveRun(color, line, { asked, first }, storage = globalThis.localStorage) {
  if (!asked) return runsOf(color, line, storage);
  const all = load(storage);
  const k = runKey(color, line);
  const had = all[k];
  const better = !had || first / asked > had.first / had.asked || (first / asked === had.first / had.asked && asked > had.asked);
  all[k] = { runs: (had?.runs || 0) + 1, ...(better ? { first, asked } : { first: had.first, asked: had.asked }) };
  try { storage.setItem(RUNS_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  return all[k];
}
export const runText = (r) => (r ? `Best run: ${r.first} of ${r.asked}` : 'Not practiced yet');
