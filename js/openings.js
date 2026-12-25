// Opening report: which openings you score best and worst with, your winning chances
// after move 15, and why the games were won or lost. Pure functions, no DOM.

import { wonText } from './results.js';

export const AT_MOVE = 15; // "winning chances after 15 moves"
const AHEAD = 60;
const BEHIND = 40;

/* ---------- Results ---------- */

const CHESSCOM_DRAWS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];

// Normalize a result to 'win' | 'loss' | 'draw' for the user.
export function userResult(game) {
  const r = game.result;
  if (r === 'win' || r === 'loss' || r === 'draw') return r;
  if (r && CHESSCOM_DRAWS.includes(r)) return 'draw';
  if (r) return 'loss'; // checkmated, resigned, timeout, abandoned, ...
  const tag = pgnTag(game.pgn, 'Result');
  if (tag === '1/2-1/2') return 'draw';
  if (tag === '1-0') return game.userColor === 'w' ? 'win' : 'loss';
  if (tag === '0-1') return game.userColor === 'b' ? 'win' : 'loss';
  return null; // unfinished or unknown
}

export function pgnTag(pgn, key) {
  return ((pgn || '').match(new RegExp(`\\[${key} "([^"]*)"\\]`)) || [])[1] || '';
}

export const lostOnTime = (how) => /time|outoftime|timeout/i.test(how || '');

/* ---------- Opening names ---------- */

const FIX = [[/\bCaro Kann\b/g, 'Caro-Kann'], [/\bKings\b/g, "King's"], [/\bQueens\b/g, "Queen's"], [/\bAlekhines\b/g, "Alekhine's"],
  [/\bPetrovs\b/g, "Petrov's"], [/\bBishops\b/g, "Bishop's"], [/\bOwens\b/g, "Owen's"], [/\bBirds\b/g, "Bird's"], [/\bPhilidors\b/g, "Philidor's"],
  [/\bSemi Slav\b/g, 'Semi-Slav'], [/\bNimzo Indian\b/g, 'Nimzo-Indian'], [/\bNimzo Larsen\b/g, 'Nimzo-Larsen'], [/\bRuy Lopez Opening\b/g, 'Ruy Lopez']];
const FAMILY_END = /^(Defense|Defence|Opening|Game|Gambit|Countergambit|Attack|System)$/;

// "https://www.chess.com/openings/Sicilian-Defense-Old-Sicilian-Variation-3.d4" -> "Sicilian Defense: Old Sicilian Variation"
export function nameFromChessComUrl(url) {
  const slug = decodeURIComponent((url || '').split('/openings/')[1] || '').split(/[?#]/)[0];
  if (!slug) return '';
  const words = [];
  for (const w of slug.split('-')) {
    if (/^\d/.test(w) || w.includes('...')) break; // move list starts ("3.d4", "6...e5")
    if (w) words.push(w);
  }
  let cut = words.findIndex((w) => FAMILY_END.test(w));
  if (cut >= 0 && /^(Declined|Accepted|Refused)$/.test(words[cut + 1] || '')) cut++;
  const fix = (s) => FIX.reduce((t, [re, to]) => t.replace(re, to), s);
  if (cut < 0 || cut === words.length - 1) return fix(words.join(' '));
  return `${fix(words.slice(0, cut + 1).join(' '))}: ${fix(words.slice(cut + 1).join(' '))}`;
}

// The usual first moves and what they are called, for games that come without a name. The longest
// line that a game starts with is its opening. The names are the families Chess.com uses.
const BOOK = Object.fromEntries(`
e4: King's Pawn Opening|e4 e5: King's Pawn Opening|e4 e5 f4: King's Gambit|e4 e5 Nc3: Vienna Game|e4 e5 Bc4: Bishop's Opening
e4 e5 d4: Center Game|e4 e5 Nf3: King's Knight Opening|e4 e5 Nf3 d6: Philidor Defense|e4 e5 Nf3 Nf6: Petrov's Defense|e4 e5 Nf3 f5: Latvian Gambit
e4 e5 Nf3 Nc6 Bb5: Ruy Lopez|e4 e5 Nf3 Nc6 Bc4: Italian Game|e4 e5 Nf3 Nc6 d4: Scotch Game|e4 e5 Nf3 Nc6 c3: Ponziani Opening
e4 e5 Nf3 Nc6 Nc3: Three Knights Opening|e4 e5 Nf3 Nc6 Nc3 Nf6: Four Knights Game
e4 c5: Sicilian Defense|e4 e6: French Defense|e4 c6: Caro-Kann Defense|e4 d5: Scandinavian Defense|e4 Nf6: Alekhine's Defense
e4 d6: Pirc Defense|e4 g6: Modern Defense|e4 Nc6: Nimzowitsch Defense|e4 b6: Owen's Defense
d4: Queen's Pawn Opening|d4 d5: Queen's Pawn Opening|d4 d5 c4: Queen's Gambit|d4 d5 c4 c6: Slav Defense|d4 d5 c4 dxc4: Queen's Gambit Accepted|d4 d5 c4 e6: Queen's Gambit Declined
d4 d5 Bf4: London System|d4 d5 Nf3 Nf6 Bf4: London System|d4 Nf6 Bf4: London System|d4 Nf6 Nf3 e6 Bf4: London System|d4 Nf6 Nf3 g6 Bf4: London System|d4 Nf6 Nf3 d5 Bf4: London System
d4 Nf6: Indian Game|d4 Nf6 Bg5: Trompowsky Attack|d4 Nf6 c4 g6: King's Indian Defense|d4 Nf6 c4 g6 Nc3 d5: Grunfeld Defense|d4 Nf6 c4 e6 Nc3 Bb4: Nimzo-Indian Defense
d4 Nf6 c4 e6 Nf3 b6: Queen's Indian Defense|d4 Nf6 c4 e6 g3: Catalan Opening|d4 Nf6 c4 c5: Benoni Defense|d4 Nf6 c4 e5: Budapest Gambit|d4 f5: Dutch Defense|d4 g6: Modern Defense|d4 e5: Englund Gambit
c4: English Opening|Nf3: Reti Opening|f4: Bird's Opening|b3: Nimzo-Larsen Attack|b4: Polish Opening|g3: King's Fianchetto Opening|g4: Grob Opening|Nc3: Van Geet Opening|e3: Van't Kruijs Opening|d3: Mieses Opening
`.trim().split(/[|\n]/).map((x) => x.split(': ')));
export function nameFromMoves(line = []) {
  for (let n = Math.min(line.length, 6); n; n--) {
    const name = BOOK[line.slice(0, n).join(' ')];
    if (name) return name;
  }
  return '';
}

// Raw opening info from whatever the source gave us: { eco, name }.
export function openingInfo(game) {
  if (game.opening?.name) return { eco: game.opening.eco || '', name: game.opening.name };
  const url = game.opening?.url || pgnTag(game.pgn, 'ECOUrl');
  const name = (url && nameFromChessComUrl(url)) || pgnTag(game.pgn, 'Opening');
  return { eco: game.opening?.eco || pgnTag(game.pgn, 'ECO'), name: name && name !== '?' ? name : '' };
}

// The label a game is grouped under. level: 'family' ("Sicilian Defense") or 'variation' ("Sicilian Defense: Najdorf Variation").
export function openingLabel(summary, level = 'family') {
  const { eco, name } = summary.opening || {};
  if (name) {
    const [family, rest = ''] = name.split(/:\s*/);
    if (level === 'family' || !rest) return family.trim();
    return `${family.trim()}: ${rest.split(',')[0].trim()}`;
  }
  const known = nameFromMoves(summary.line);
  if (known) return known;
  if (eco) return `ECO ${eco}`;
  return summary.line?.length ? `Starts ${movesText(summary.line.slice(0, 2))}` : 'Unknown opening';
}

// Moves on one line, from half-move `from` on: of many only the last ones, so nothing under them moves.
export const lastMoves = (sans, from = 0, most = 8) => {
  const cut = Math.max(0, sans.length - most);
  return `${cut ? '… ' : ''}${movesText(sans.slice(cut), from + cut)}`;
};

export function movesText(sans, startPly = 0) {
  return sans.map((s, i) => {
    const ply = startPly + i;
    const no = Math.floor(ply / 2) + 1;
    if (ply % 2 === 0) return `${no}. ${s}`;
    return i === 0 ? `${no}... ${s}` : s;
  }).join(' ');
}

/* ---------- Stats ---------- */

const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// summaries: per-game records saved after analysis. puzzles: all saved puzzles (for mistakes).
export function openingStats(summaries, puzzles = [], { color = 'all', level = 'family', timeClass = 'all' } = {}) {
  const byGame = new Map();
  for (const p of puzzles) {
    if (!byGame.has(p.gameId)) byGame.set(p.gameId, []);
    byGame.get(p.gameId).push(p);
  }
  const groups = new Map();
  for (const g of summaries) {
    if (!g.result) continue;
    if (color !== 'all' && g.userColor !== color) continue;
    if (timeClass !== 'all' && g.timeClass !== timeClass && !(timeClass === 'daily' && g.timeClass === 'correspondence')) continue;
    const name = openingLabel(g, level);
    const key = `${g.userColor}|${name}`;
    if (!groups.has(key)) groups.set(key, { key, name, color: g.userColor, games: [] });
    groups.get(key).games.push({ ...g, puzzles: (byGame.get(g.id) || []).sort((a, b) => a.ply - b.ply) });
  }
  return [...groups.values()].map(summarize).sort((a, b) => b.n - a.n || b.score - a.score);
}

function summarize(grp) {
  const gs = grp.games.sort((a, b) => (b.date || 0) - (a.date || 0));
  const count = (r) => gs.filter((g) => g.result === r).length;
  const n = gs.length;
  const wins = count('win');
  const draws = count('draw');
  const losses = count('loss');
  const with15 = gs.filter((g) => g.at15 != null);
  const at15 = avg(with15.map((g) => g.at15));
  return {
    ...grp,
    games: gs,
    n,
    wins,
    draws,
    losses,
    score: pct(wins + draws / 2, n), // points per game, as a percentage
    at15: at15 == null ? null : Math.round(at15),
    n15: with15.length,
    ahead15: with15.filter((g) => g.at15 >= AHEAD).length,
    behind15: with15.filter((g) => g.at15 <= BEHIND).length,
    curve: averageCurve(gs),
    line: commonLine(gs),
  };
}

// Average winning chances at each move number, where at least two games (or the only game) got there.
export function averageCurve(games) {
  const by = new Map();
  for (const g of games) for (const [mv, w] of g.curve || []) {
    if (!by.has(mv)) by.set(mv, []);
    by.get(mv).push(w);
  }
  const need = Math.min(2, games.length);
  return [...by.entries()].filter(([, ws]) => ws.length >= need)
    .sort((a, b) => a[0] - b[0])
    .map(([mv, ws]) => ({ move: mv, win: Math.round(avg(ws)), n: ws.length }));
}

// The longest move sequence shared by most of the games (at least half), up to 12 plies.
export function commonLine(games) {
  const lines = games.map((g) => g.line || []).filter((l) => l.length);
  if (!lines.length) return [];
  const out = [];
  for (let i = 0; i < 12; i++) {
    const tally = new Map();
    for (const l of lines) {
      if (l.length <= i || out.some((s, j) => l[j] !== s)) continue;
      tally.set(l[i], (tally.get(l[i]) || 0) + 1);
    }
    const [best, k] = [...tally.entries()].sort((a, b) => b[1] - a[1])[0] || [];
    if (!best || k < Math.max(1, Math.ceil(lines.length / 2))) break;
    out.push(best);
  }
  return out;
}

/* ---------- Why: turning the numbers into reasons ---------- */

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const BAD = new Set(['missed_win', 'blunder']);

// The first big mistake in a game (missed win or blunder), if any.
export const firstMistake = (g) => (g.puzzles || []).find((p) => BAD.has(p.category)) || null;

// Why each loss happened, in plain categories.
export function lossReason(g) {
  const m = firstMistake(g);
  if (g.at15 != null && g.at15 <= BEHIND && (!m || m.moveNo <= AT_MOVE)) return { kind: 'opening', move: m };
  if (m) return { kind: m.moveNo <= AT_MOVE ? 'early' : 'later', move: m };
  if (lostOnTime(g.how) && (g.curve?.at(-1)?.[1] ?? 0) >= BEHIND) return { kind: 'clock' };
  return { kind: 'slide' };
}

// Repeated mistakes: same position and same move played in two or more games.
export function repeatedMistakes(games) {
  const seen = new Map();
  for (const g of games) for (const p of g.puzzles || []) {
    const key = `${p.fen.split(' ').slice(0, 4).join(' ')}|${p.playedSan}`;
    if (!seen.has(key)) seen.set(key, []);
    seen.get(key).push(p);
  }
  return [...seen.values()].filter((ps) => ps.length >= 2).sort((a, b) => b.length - a.length);
}

// Plain-language findings for one opening group. Returns an array of sentences (HTML-safe text only).
// One sentence that answers "how does this opening treat me?", before any of the numbers.
export function verdict(s) {
  const kinds = s.games.filter((g) => g.result === 'loss').map((g) => lossReason(g).kind), n = (k) => kinds.filter((x) => x === k).length;
  const won = s.wins / s.n;
  if (s.n < 3) return `Only ${plural(s.n, 'game')} so far. Play it a few more times to see a pattern.`;
  if (s.n15 && s.behind15 > s.n15 / 2) return won >= 0.5 ? 'You start out worse, but you win anyway.' : 'The trouble starts in the opening itself.';
  if (won >= 0.6) return 'This one works for you. Keep playing it.';
  if (n('early') > kinds.length / 2) return 'An early mistake is what usually costs you.';
  if (s.n15 && s.ahead15 > s.n15 / 2 && won < 0.5) return 'You get good positions, then let them go.';
  if (n('later') > kinds.length / 2) return 'You come out fine. The mistakes come later in the game.';
  return won >= 0.45 ? 'You hold your own here.' : 'You lose more than you win here, for different reasons.';
}

export function explain(s) {
  const out = [];
  if (s.n15) {
    const parts = [];
    if (s.ahead15) parts.push(`better in ${s.ahead15}`);
    if (s.behind15) parts.push(`worse in ${s.behind15}`);
    const even = s.n15 - s.ahead15 - s.behind15;
    if (even) parts.push(`about level in ${even}`);
    out.push(`After move ${AT_MOVE} your winning chances average ${s.at15}%: you were ${parts.join(', ')} of ${plural(s.n15, 'game')}.`);
  } else {
    out.push(`None of these games reached move ${AT_MOVE}, so there is no move-${AT_MOVE} figure yet.`);
  }

  const ahead = s.games.filter((g) => g.at15 != null && g.at15 >= AHEAD);
  if (ahead.length) {
    const won = ahead.filter((g) => g.result === 'win').length;
    out.push(won === ahead.length
      ? `You won every game where you were better after move ${AT_MOVE} (${won} of ${ahead.length}).`
      : `When you were better after move ${AT_MOVE}, you went on to win ${won} of ${ahead.length}${won / ahead.length < 0.6 ? ', so converting good positions is costing you wins here' : ''}.`);
  }
  const behind = s.games.filter((g) => g.at15 != null && g.at15 <= BEHIND);
  if (behind.length >= 2 && behind.length >= s.n15 / 2) {
    out.push(`You were worse after move ${AT_MOVE} in ${behind.length} of ${s.n15} games, so the trouble starts in the opening itself.`);
  }

  const losses = s.games.filter((g) => g.result === 'loss');
  if (losses.length) {
    const reasons = losses.map(lossReason);
    const tally = (k) => reasons.filter((r) => r.kind === k);
    const moves = (rs) => rs.filter((r) => r.move).map((r) => r.move.moveNo).sort((a, b) => a - b);
    const bits = [];
    const op = tally('opening');
    if (op.length) bits.push(`${op.length} came out of the opening already worse`);
    const early = tally('early');
    if (early.length) bits.push(`${early.length} turned on an early mistake (move ${moves(early).join(', ')})`);
    const later = tally('later');
    if (later.length) bits.push(`${later.length} turned on a mistake after move ${AT_MOVE} (move ${moves(later).join(', ')})`);
    const clock = tally('clock');
    if (clock.length) bits.push(`${clock.length} ${clock.length === 1 ? 'was' : 'were'} lost on time from a playable position`);
    const slide = tally('slide');
    if (slide.length) bits.push(`${slide.length} slipped away slowly with no single big blunder`);
    out.push(`Of your ${plural(losses.length, 'loss', 'losses')}: ${bits.join('; ')}.`);
  }

  const wins = s.games.filter((g) => g.result === 'win');
  if (wins.length >= 2) {
    const early = wins.filter((g) => g.at15 != null && g.at15 >= AHEAD).length;
    if (early >= wins.length / 2) out.push(`Most of your wins (${early} of ${wins.length}) came from an advantage you already had by move ${AT_MOVE}.`);
    else out.push(`Most of your wins came later in the game, after a level or worse position at move ${AT_MOVE}.`);
  }
  return out;
}

// Headline picks for the top of the page.
export function highlights(stats, minGames = 3) {
  const enough = stats.filter((s) => s.n >= minGames);
  const pool = enough.length >= 2 ? enough : stats.filter((s) => s.n >= 2);
  const byScore = [...pool].sort((a, b) => b.score - a.score || b.n - a.n);
  return {
    favorite: stats[0] || null,
    best: byScore[0] || null,
    worst: byScore.length > 1 ? byScore.at(-1) : null,
    minGames: pool === enough ? minGames : 2,
  };
}

// "12 won, 2 drawn, 9 lost"
export const recordText = ({ wins, draws, losses }) => [`${wins} won`, draws && `${draws} drawn`, `${losses} lost`].filter(Boolean).join(', ');

// The answer at the top of Openings, from highlights(). The rows under it say the rest.
export function openingsAnswer({ favorite, best, worst }) {
  if (!favorite) return { title: 'Openings', text: '' };
  if (!best || !worst || best.score === worst.score) return { title: `You play the ${favorite.name} most`, text: `You ${wonText(favorite, true)} with it.` };
  return { title: `Your best opening: ${best.name}`, text: `You ${wonText(best, true)} with it.` };
}
