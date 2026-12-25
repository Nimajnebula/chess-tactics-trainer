// Core weaknesses: the patterns behind your mistakes across many games. Do you blunder out of
// the opening? Miss knight forks? Let winning positions slip? Pure functions, no DOM.
import { Chess } from './vendor/chess.js';
import { lineMotifs, moveMotifs, pieceMaterial, ENDGAME_MATERIAL } from './motifs.js';
import { AT_MOVE } from './openings.js';
import { isPlayable } from './analyzer.js';
import { tally, wonText } from './results.js';

export const RULES = {
  minGames: 3, // below this, no findings at all
  minCount: 2, // a pattern must show up in at least this many games
  minRate: 0.05, // ...and in at least this share of your games
  core: 3, // how many findings count as "core"
  openingRate: 0.2, // trouble out of the opening in 1 game in 5 or more
  worseAt15: 40, // winning chances after move 15 at or below this = worse
  winning: 75, // winning chances at or above this = a winning position
  convertBelow: 0.7, // converting fewer winning positions than this is a weakness
  endgameMaterial: ENDGAME_MATERIAL, // pieces (not pawns) on the board, both sides, at or below this = endgame
  endgameShare: 0.3, // endgame mistakes are a weakness when this share of all mistakes or more
  clockShare: 0.2, // losses on time: this share of losses or more
  colorGap: 15, // score gap (points out of 100) between White and Black
  colorMinGames: 5,
  timeClassRatio: 2, // mistakes per game in one time control at least this many times another's
  timeClassMinGames: 5,
  trendMin: 4, // games on each side (recent and before) to say whether a weakness is changing
  trendShare: 1 / 3, // the most recent third of your games counts as "recent"
  trendGap: 0.1, // a change in rate smaller than this is "no clear change"
};

const MISTAKES = new Set(['missed_win', 'blunder']);
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Is a weakness getting better? hitIds: games that show it. pool: the games it could show up in
// (records with a date). Splits the pool into your most recent games and the ones before, and
// compares how often it showed up in each. dir: 'better', 'worse', 'same', or null (too few games).
export function trendOf(hitIds, pool, rules = RULES) {
  const hits = new Set(hitIds);
  const dated = pool.filter((g) => g.date).sort((a, b) => a.date - b.date);
  const k = Math.max(rules.trendMin, Math.ceil(dated.length * rules.trendShare));
  const recent = dated.slice(-k);
  const before = dated.slice(0, -k);
  const side = (gs) => ({ hits: gs.filter((g) => hits.has(g.id)).length, n: gs.length });
  const out = { recent: side(recent), before: side(before), dir: null };
  if (out.recent.n < rules.trendMin || out.before.n < rules.trendMin) return out;
  const diff = out.recent.hits / out.recent.n - out.before.hits / out.before.n;
  out.dir = Math.abs(diff) < rules.trendGap ? 'same' : diff < 0 ? 'better' : 'worse';
  return out;
}

// The games and puzzles in view for the page's filters (color, time control).
export function inView(games, puzzles, { color = 'all', timeClass = 'all' } = {}) {
  const tcMatch = (g) => timeClass === 'all' || g.timeClass === timeClass || (timeClass === 'daily' && g.timeClass === 'correspondence');
  const gs = games.filter((g) => g.result && (color === 'all' || g.userColor === color) && tcMatch(g));
  const ids = new Set(gs.map((g) => g.id));
  return { gs, ps: puzzles.filter((p) => p.category !== 'master' && ids.has(p.gameId)) };
}

// Which part of the game a puzzle comes from.
export function phaseOf(p, rules = RULES) {
  if (p.moveNo <= AT_MOVE) return 'opening';
  return pieceMaterial(p.fen) <= rules.endgameMaterial ? 'endgame' : 'middlegame';
}

// The tactics in a puzzle: { missed: what the best line had, allowed: what your move let the opponent do }.
// Cached by puzzle: working the motifs out takes chess.js a few hundred moves per puzzle, so
// the page saves them (savedMotifs / seedMotifCache) and only works out puzzles it hasn't seen.
const MOTIF_VERSION = 2; // bump when the motif rules change, so saved answers are worked out again
const motifCache = new Map(); // puzzle id -> [content key, missed, allowed]
let motifDirty = false;
// A short fingerprint of everything the motifs depend on (FNV-1a), so a changed puzzle is redone.
const contentKey = (p) => {
  const s = [MOTIF_VERSION, p.category, p.fen, (p.solution || []).join(' '), p.playedSan, p.refutationSan, p.playedWin, p.mate].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
};
export function puzzleMotifs(p) {
  const key = contentKey(p);
  let hit = motifCache.get(p.id);
  if (!hit || hit[0] !== key) {
    const m = computeMotifs(p);
    hit = [key, m.missed, m.allowed];
    motifCache.set(p.id, hit);
    motifDirty = true;
  }
  return { missed: [...hit[1]], allowed: [...hit[2]] };
}
// Saved motifs to hand back to seedMotifCache later, or null when nothing changed since the last call.
export function savedMotifs(keepIds) {
  if (!motifDirty) return null;
  motifDirty = false;
  const out = {};
  for (const [id, v] of motifCache) if (!keepIds || keepIds.has(id)) out[id] = v;
  return out;
}
export function seedMotifCache(saved) {
  for (const [id, v] of Object.entries(saved || {})) {
    if (Array.isArray(v) && v.length === 3 && !motifCache.has(id)) motifCache.set(id, v);
  }
}

function computeMotifs(p) {
  const missed = new Set();
  const allowed = new Set();
  if (MISTAKES.has(p.category)) {
    for (const m of lineMotifs(p.fen, p.solution || [])) missed.add(m);
    if (p.mate > 0) missed.add('mate');
  }
  // What the opponent could do after your move, when your move gave something away.
  const gaveAway = p.category === 'blunder' || (p.category === 'missed_win' && p.playedWin <= 30);
  if (gaveAway && p.refutationSan && p.playedSan) {
    try {
      const c = new Chess(p.fen);
      const mine = c.move(p.playedSan);
      const fen = c.fen();
      const reply = c.move(p.refutationSan);
      for (const m of moveMotifs(fen, p.refutationSan)) allowed.add(m);
      // Taking back on the square you just captured on is a trade, not a free piece.
      if (mine.captured && reply.to === mine.to) allowed.delete('hanging piece');
    } catch {}
  }
  return { missed: [...missed], allowed: [...allowed] };
}

// The tactic families shown on the page, each built from one or more motif names.
export const PATTERNS = [
  { key: 'knight-fork', motifs: ['knight fork'], missed: 'Missing knight forks', allowed: 'Walking into knight forks', name: 'Knight forks', lets: 'fork two of your pieces with a knight', has: 'a knight fork' },
  { key: 'fork', motifs: ['fork'], missed: 'Missing forks', allowed: 'Walking into forks', name: 'Other forks (queen, bishop, rook, pawn)', lets: 'fork two of your pieces', has: 'a fork' },
  { key: 'pin', motifs: ['pin'], missed: 'Missing pins', allowed: 'Getting pinned', name: 'Pins', lets: 'pin one of your pieces', has: 'a pin' },
  { key: 'skewer', motifs: ['skewer'], missed: 'Missing skewers', allowed: 'Getting skewered', name: 'Skewers', lets: 'skewer your pieces', has: 'a skewer' },
  { key: 'discovered', motifs: ['discovered attack', 'discovered check', 'double check'], missed: 'Missing discovered attacks', allowed: 'Walking into discovered attacks', name: 'Discovered attacks and checks', lets: 'make a discovered attack', has: 'a discovered attack' },
  { key: 'mate', motifs: ['mate'], missed: 'Missing checkmates', allowed: 'Allowing checkmate', name: 'Checkmates', lets: 'force checkmate', has: 'a forced mate' },
  { key: 'back-rank', motifs: ['back-rank mate'], missed: 'Missing back-rank mates', allowed: 'A weak back rank', name: 'Back-rank mates', lets: 'mate you on the back rank', has: 'a back-rank mate' },
  { key: 'hanging', motifs: ['hanging piece'], missed: 'Not taking free pieces', allowed: 'Leaving pieces hanging', name: 'Free (hanging) pieces', lets: 'take one of your pieces for free', has: 'a free piece to take' },
  { key: 'promotion', motifs: ['promotion'], missed: 'Missing promotions', allowed: 'Letting pawns promote', name: 'Promotions', lets: 'promote a pawn', has: 'a pawn promotion' },
];

const ADVICE = {
  'knight-fork': 'Before each move, look at every square an enemy knight can jump to next, and every square yours can.',
  fork: 'Look for one move that attacks two things at once, especially with checks.',
  pin: 'Notice when two enemy pieces, or a piece and the king, stand on one line.',
  skewer: 'When the enemy king or queen sits on an open line with a piece behind it, look for a check or attack along it.',
  discovered: 'When one of your pieces stands in front of your bishop, rook or queen, ask what moving it would uncover.',
  mate: 'Check every check: in sharp positions, look at all your checks before any other move.',
  'back-rank': 'Give your king an escape square (a pawn move such as h3) once the back rank could be attacked.',
  hanging: 'Before you move, ask "what does this leave undefended?" and "is anything of theirs undefended?"',
  promotion: 'Count pawn races and watch passed pawns: one push can decide the game.',
  opening: 'Learn the first ten moves and the main ideas of the openings you play most (Openings on You shows which).',
  convert: 'When you are winning, slow down: trade pieces, remove the opponent\'s counterplay, and check their checks and captures.',
  endgame: 'Practice basic endgames (king activity, passed pawns, rook endings) and take extra care once the queens come off.',
  clock: 'Spend less time early on and keep a reserve for the end; a slower time control may help.',
  color: 'Pick one opening with this color and learn its first ten moves and main plans, instead of a new one each game.',
  timeClass: 'Your accuracy drops with less time; play more of the slower games or pre-plan simple moves.',
  positional: 'In quiet positions, compare a few candidate moves and ask what each one does for your worst piece.',
};

// games: per-game records (store.games()). puzzles: all saved puzzles. Returns the report.
export function coreWeaknesses(games, puzzles, { color = 'all', timeClass = 'all' } = {}, rules = RULES) {
  const { gs, ps } = inView(games, puzzles, { color, timeClass });
  const n = gs.length;
  const byGame = new Map(gs.map((g) => [g.id, []]));
  for (const p of ps) byGame.get(p.gameId).push(p);

  const mistakes = ps.filter((p) => MISTAKES.has(p.category));
  const phases = { opening: [], middlegame: [], endgame: [] };
  for (const p of mistakes) phases[phaseOf(p, rules)].push(p);

  // Tactic patterns: how many games each was missed / allowed in, and the puzzles that show it.
  const tagged = ps.map((p) => ({ p, ...puzzleMotifs(p) }));
  const patterns = PATTERNS.map((pat) => {
    const side = (k) => {
      const hits = tagged.filter((t) => t[k].some((m) => pat.motifs.includes(m))).map((t) => t.p);
      return { puzzles: hits, games: new Set(hits.map((p) => p.gameId)).size };
    };
    return { ...pat, missedHits: side('missed'), allowedHits: side('allowed') };
  });

  const findings = [];
  // Each finding keeps the games that show it (gameIds) out of the games it could show up in
  // (pool, all games by default), so the page can say whether it is getting better lately.
  const add = ({ gameIds = [], pool = gs, ...f }) => findings.push({ stat: `${f.count} of ${n} games`, ...f, rate: f.rate ?? (n ? f.count / n : 0),
    puzzles: (f.puzzles || []).filter((p) => isPlayable(p)).map((p) => p.id), gameIds: [...gameIds], trend: trendOf(gameIds, pool, rules) });
  const often = (count) => count >= rules.minCount && n && count / n >= rules.minRate;

  for (const pat of patterns) {
    for (const [side, hits] of [['missed', pat.missedHits], ['allowed', pat.allowedHits]]) {
      if (!often(hits.games)) continue;
      add({
        key: `${side}:${pat.key}`,
        kind: 'tactic',
        title: pat[side],
        count: hits.games,
        detail: side === 'missed'
          ? `You had ${pat.name.toLowerCase()} in ${plural(hits.games, 'game')} of ${n} and didn't play ${hits.puzzles.length === 1 ? 'it' : 'them'}.`
          : `Your move let the opponent play one of these in ${plural(hits.games, 'game')} of ${n}.`,
        advice: ADVICE[pat.key],
        puzzles: hits.puzzles,
        gameIds: new Set(hits.puzzles.map((p) => p.gameId)),
      });
    }
  }

  // Out of the opening: a blunder by move 15, or already worse at move 15.
  const early = new Set(phases.opening.filter((p) => p.category === 'blunder').map((p) => p.gameId));
  const worse = gs.filter((g) => g.at15 != null && g.at15 <= rules.worseAt15);
  const n15 = gs.filter((g) => g.at15 != null).length;
  const openingGames = new Set([...early, ...worse.map((g) => g.id)]);
  if (openingGames.size >= rules.minCount && openingGames.size / n >= rules.openingRate) {
    const bits = [];
    if (early.size) bits.push(`you blundered by move ${AT_MOVE} in ${plural(early.size, 'game')}`);
    if (worse.length) bits.push(`you were already worse at move ${AT_MOVE} in ${worse.length} of ${plural(n15, 'game')} that got that far`);
    add({
      key: 'opening',
      kind: 'phase',
      title: 'Trouble out of the opening',
      count: openingGames.size,
      detail: `In ${openingGames.size} of ${n} games the opening went wrong: ${bits.join(', and ')}.`,
      advice: ADVICE.opening,
      puzzles: phases.opening,
      gameIds: openingGames,
    });
  }

  // Converting: games where you reached a winning position and didn't win.
  const reached = gs.filter((g) => (g.curve || []).some(([, w]) => w >= rules.winning) || (byGame.get(g.id) || []).some((p) => p.bestWin >= rules.winning));
  const slipped = reached.filter((g) => g.result !== 'win');
  if (slipped.length >= rules.minCount && reached.length && (reached.length - slipped.length) / reached.length < rules.convertBelow) {
    add({
      key: 'convert',
      kind: 'result',
      title: 'Letting winning positions slip',
      count: slipped.length,
      detail: `You reached a winning position (${rules.winning}%+ winning chances) in ${reached.length} games and won only ${reached.length - slipped.length} of them.`,
      advice: ADVICE.convert,
      puzzles: slipped.flatMap((g) => byGame.get(g.id) || []).filter((p) => MISTAKES.has(p.category)),
      gameIds: slipped.map((g) => g.id),
      pool: reached,
    });
  }

  // Endgames: a big share of your mistakes once most pieces are off.
  const endGames = new Set(phases.endgame.map((p) => p.gameId));
  if (often(endGames.size) && mistakes.length && phases.endgame.length / mistakes.length >= rules.endgameShare) {
    add({
      key: 'endgame',
      kind: 'phase',
      title: 'Endgame mistakes',
      count: endGames.size,
      detail: `${phases.endgame.length} of your ${mistakes.length} big mistakes (${pct(phases.endgame.length, mistakes.length)}%) came in the endgame, in ${plural(endGames.size, 'game')}.`,
      advice: ADVICE.endgame,
      puzzles: phases.endgame,
      gameIds: endGames,
    });
  }

  // The clock.
  const losses = gs.filter((g) => g.result === 'loss');
  const onTime = losses.filter((g) => /time|outoftime|timeout/i.test(g.how || ''));
  if (onTime.length >= rules.minCount && onTime.length / losses.length >= rules.clockShare) {
    add({
      key: 'clock',
      kind: 'result',
      title: 'Losing on time',
      count: onTime.length,
      detail: `${onTime.length} of your ${losses.length} losses (${pct(onTime.length, losses.length)}%) were on time.`,
      advice: ADVICE.clock,
      gameIds: onTime.map((g) => g.id),
    });
  }

  // Quiet moves.
  const quiet = ps.filter((p) => p.category === 'positional');
  const quietGames = new Set(quiet.map((p) => p.gameId)).size;
  if (often(quietGames) && quietGames / n >= 0.15) {
    add({
      key: 'positional',
      kind: 'tactic',
      title: 'Missing the key quiet move',
      count: quietGames,
      detail: `In ${quietGames} of ${n} games one quiet move (no check or capture) decided the result and you played something else.`,
      advice: ADVICE.positional,
      puzzles: quiet,
      gameIds: new Set(quiet.map((p) => p.gameId)),
    });
  }

  // Color: only when both colors are in view.
  const colorScore = {};
  for (const c of ['w', 'b']) {
    const cg = gs.filter((g) => g.userColor === c);
    colorScore[c] = { ...tally(cg), score: pct(cg.filter((g) => g.result === 'win').length + cg.filter((g) => g.result === 'draw').length / 2, cg.length) };
  }
  if (color === 'all' && colorScore.w.n >= rules.colorMinGames && colorScore.b.n >= rules.colorMinGames &&
      Math.abs(colorScore.w.score - colorScore.b.score) >= rules.colorGap) {
    const weak = colorScore.w.score < colorScore.b.score ? 'w' : 'b';
    const strong = weak === 'w' ? 'b' : 'w';
    const name = { w: 'White', b: 'Black' };
    const weakGames = gs.filter((g) => g.userColor === weak);
    add({
      key: 'color',
      kind: 'result',
      title: `Weaker with ${name[weak]}`,
      count: colorScore[weak].n,
      rate: (colorScore[strong].score - colorScore[weak].score) / 100,
      stat: `${colorScore[weak].wins} of ${colorScore[weak].n} won, and ${colorScore[strong].wins} of ${colorScore[strong].n} with ${name[strong]}`,
      detail: `You ${wonText(colorScore[weak], true)} with ${name[weak]}, and ${wonText(colorScore[strong])} with ${name[strong]}.`,
      advice: ADVICE.color,
      color: weak,
      // The big mistakes from those games, to practice; the trend follows your losses with that color.
      puzzles: weakGames.flatMap((g) => byGame.get(g.id) || []).filter((p) => MISTAKES.has(p.category)),
      gameIds: weakGames.filter((g) => g.result === 'loss').map((g) => g.id),
      pool: weakGames,
    });
  }

  // Time controls: far more mistakes per game in one than in another.
  if (timeClass === 'all') {
    const rates = [];
    for (const tc of new Set(gs.map((g) => g.timeClass).filter(Boolean))) {
      const tg = gs.filter((g) => g.timeClass === tc);
      if (tg.length < rules.timeClassMinGames) continue;
      const m = tg.reduce((s, g) => s + (byGame.get(g.id) || []).filter((p) => MISTAKES.has(p.category)).length, 0);
      rates.push({ tc, n: tg.length, per: m / tg.length, games: tg });
    }
    rates.sort((a, b) => b.per - a.per);
    const [hi, lo] = [rates[0], rates.at(-1)];
    if (rates.length >= 2 && hi.per >= 0.5 && hi.per >= rules.timeClassRatio * Math.max(lo.per, 0.05)) {
      add({
        key: 'timeClass',
        kind: 'result',
        title: `More mistakes in ${hi.tc}`,
        count: hi.n,
        rate: Math.min(1, (hi.per - lo.per) / 2),
        stat: `${hi.per.toFixed(1)} vs ${lo.per.toFixed(1)} mistakes a game`,
        detail: `You make ${hi.per.toFixed(1)} big mistakes per ${hi.tc} game and ${lo.per.toFixed(1)} per ${lo.tc} game.`,
        advice: ADVICE.timeClass,
        timeClass: hi.tc,
        puzzles: hi.games.flatMap((g) => byGame.get(g.id) || []).filter((p) => MISTAKES.has(p.category)),
        gameIds: hi.games.filter((g) => (byGame.get(g.id) || []).some((p) => MISTAKES.has(p.category))).map((g) => g.id),
        pool: hi.games,
      });
    }
  }

  findings.sort((a, b) => b.rate - a.rate || b.count - a.count);

  // Strengths: things that are clearly going well, so the page isn't only bad news.
  const strengths = [];
  if (n >= 10) {
    const hang = patterns.find((p) => p.key === 'hanging').allowedHits.games;
    if (hang / n < 0.05) strengths.push(`You rarely leave pieces hanging (${plural(hang, 'game')} in ${n}).`);
    const kf = patterns.find((p) => p.key === 'knight-fork');
    if (kf.allowedHits.games / n < 0.03 && kf.missedHits.games / n < 0.03) strengths.push('Knight forks hardly ever decide your games, either way.');
  }
  if (reached.length >= 3 && (reached.length - slipped.length) / reached.length >= 0.8) {
    strengths.push(`You convert winning positions: ${reached.length - slipped.length} of ${reached.length} won.`);
  }
  if (n15 >= 5) {
    const avg = Math.round(gs.filter((g) => g.at15 != null).reduce((s, g) => s + g.at15, 0) / n15);
    if (avg >= 55) strengths.push(`You come out of the opening well: ${avg}% winning chances after move ${AT_MOVE} on average.`);
  }

  return {
    n,
    enough: n >= rules.minGames,
    mistakes: mistakes.length,
    phases: Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, v.length])),
    core: n >= rules.minGames ? findings.slice(0, rules.core) : [],
    more: n >= rules.minGames ? findings.slice(rules.core) : [],
    patterns: patterns.map((p) => ({ key: p.key, name: p.name, missed: p.missedHits.games, allowed: p.allowedHits.games,
      missedIds: p.missedHits.puzzles.filter((x) => isPlayable(x)).map((x) => x.id), allowedIds: p.allowedHits.puzzles.filter((x) => isPlayable(x)).map((x) => x.id) })),
    strengths,
  };
}
