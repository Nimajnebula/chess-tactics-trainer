// Your skill profile: the areas a chess coach looks at when sizing up a player (tactics,
// safety, openings, positional play, endgames, converting, defense, the clock), each rated
// from your own games, plus a short training plan for your biggest weakness.
// The ratings form one vector (profile.vector), the same for every player, so a later
// "Your Chess Profile" can compare it with the profiles of titled players. Pure, no DOM.
import { inView, phaseOf } from './weaknesses.js';
import { AT_MOVE } from './openings.js';

const MISTAKES = new Set(['missed_win', 'blunder']);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Each area: how it is measured (a share, 0 to 1), the share coaches would call weak and
// strong, the fewest games it needs, a strong player known for it, a habit, and a page to drill it.
export const AREAS = [
  {
    key: 'tactics', name: 'Tactical vision', weak: 0.45, strong: 0.7, min: 4,
    model: 'Mikhail Tal', known: 'was famous for sharp attacks and combinations',
    check: 'Checks, captures and threats: look at all of yours before you choose a move.',
    drill: { href: '#survival', label: 'Puzzle survival' },
  },
  {
    key: 'safety', name: 'Safety (blunder check)', weak: 0.45, strong: 0.7, min: 5,
    model: 'Tigran Petrosian', known: 'was famous for prophylaxis: stopping the opponent\'s ideas before they got going',
    check: 'Before you move: what does their last move threaten, and what does my move leave loose?',
    drill: { href: '#train', label: 'your puzzles' },
  },
  {
    key: 'opening', name: 'Openings', weak: 0.6, strong: 0.8, min: 5,
    model: 'Garry Kasparov', known: 'was famous for deep opening preparation',
    check: 'In the opening: develop, castle, and ask why your opponent\'s move is not a mistake.',
    drill: { href: '#openings', label: 'your openings' },
  },
  {
    key: 'positional', name: 'Positional play', weak: 0.75, strong: 0.9, min: 5,
    model: 'Anatoly Karpov', known: 'was famous for quietly improving his pieces and squeezing his opponents',
    check: 'In quiet positions: which of my pieces is worst, and where would it be better?',
    drill: { href: '#masters', label: 'master games' },
  },
  {
    key: 'endgame', name: 'Endgames', weak: 0.5, strong: 0.75, min: 3,
    model: 'José Raúl Capablanca', known: 'was famous for clean endgame technique; his book Chess Fundamentals starts with endings',
    check: 'Once the queens are off: bring the king forward and push your passed pawns.',
    drill: { href: '#endgames', label: 'Endgames' },
  },
  {
    key: 'converting', name: 'Converting', weak: 0.6, strong: 0.8, min: 3,
    model: 'Magnus Carlsen', known: 'is famous for grinding small edges into wins',
    check: 'When winning: trade pieces, stop their counterplay, and check their checks first.',
    drill: { href: '#endgames', label: 'Endgames' },
  },
  {
    key: 'defense', name: 'Defense', weak: 0.15, strong: 0.35, min: 3,
    model: 'Emanuel Lasker', known: 'was famous for tough defense and for setting problems in bad positions',
    check: 'When worse: don\'t give up material for nothing; make every move a problem for them.',
    drill: { href: '#train', label: 'your puzzles' },
  },
  {
    key: 'time', name: 'Clock management', weak: 0.85, strong: 0.95, min: 5,
    model: 'Hikaru Nakamura', known: 'is one of the best blitz players ever, known for fast, practical play',
    check: 'Play the obvious moves quickly and keep time in hand for the critical moment.',
    drill: null,
  },
];
const BY_KEY = new Map(AREAS.map((a) => [a.key, a]));
export const area = (key) => BY_KEY.get(key) || null;

// Which area a finding from weaknesses.js belongs to.
export function areaOf(findingKey = '') {
  if (findingKey.startsWith('missed:')) return 'tactics';
  if (findingKey.startsWith('allowed:')) return 'safety';
  return { opening: 'opening', color: 'opening', positional: 'positional', endgame: 'endgame', convert: 'converting', clock: 'time', timeClass: 'time' }[findingKey] || null;
}

// A share on the area's own scale turned into a rating out of 100: its "weak" line is 40 and its
// "strong" line is 70, with 0 and 100 at the ends, so every area reads the same way, whatever it measures.
export function rate(share, a) {
  const s = Math.max(0, Math.min(1, share));
  const r = s < a.weak ? (40 * s) / a.weak
    : s < a.strong ? 40 + (30 * (s - a.weak)) / (a.strong - a.weak)
    : 70 + (30 * (s - a.strong)) / (1 - a.strong);
  return Math.round(r);
}
export const levelOf = (rating) => (rating == null ? null : rating >= 70 ? 'strong' : rating < 40 ? 'weak' : 'solid');

// games, puzzles: the saved records. filters: the page's color and time control. found: the tactics
// you played when they were there (coreStrengths().tactics: [{ found }]); missed: how many you didn't.
export function skillProfile(games, puzzles, filters = {}, { found = 0, missed = 0 } = {}) {
  const { gs, ps } = inView(games, puzzles, filters);
  const n = gs.length;
  const byGame = new Map(gs.map((g) => [g.id, []]));
  for (const p of ps) byGame.get(p.gameId).push(p);
  const mistakesIn = (g) => (byGame.get(g.id) || []).filter((p) => MISTAKES.has(p.category));
  const m = {}; // key -> [good, out of, line]

  m.tactics = [found, found + missed, `You played ${found} of the ${found + missed} tactics you had.`];

  const blundered = gs.filter((g) => (byGame.get(g.id) || []).some((p) => p.category === 'blunder'));
  m.safety = [n - blundered.length, n, `${plural(n - blundered.length, 'game')} of ${n} with no blunder.`];

  const with15 = gs.filter((g) => g.at15 != null);
  const earlyBlunder = (g) => mistakesIn(g).some((p) => p.category === 'blunder' && phaseOf(p) === 'opening');
  const okOut = with15.filter((g) => g.at15 > 40 && !earlyBlunder(g));
  m.opening = [okOut.length, with15.length, `Fine or better at move ${AT_MOVE}, with no early blunder, in ${okOut.length} of ${plural(with15.length, 'game')}.`];

  const quiet = new Set(ps.filter((p) => p.category === 'positional').map((p) => p.gameId));
  m.positional = [n - quiet.size, n, `Missed the key quiet move in ${plural(quiet.size, 'game')} of ${n}.`];

  const endGames = gs.filter((g) => g.endgameAt != null);
  const cleanEnd = endGames.filter((g) => !mistakesIn(g).some((p) => phaseOf(p) === 'endgame'));
  m.endgame = [cleanEnd.length, endGames.length, `No big mistake in ${cleanEnd.length} of the ${plural(endGames.length, 'game')} that reached an endgame.`];

  const reached = gs.filter((g) => (g.curve || []).some(([, w]) => w >= 75) || (byGame.get(g.id) || []).some((p) => p.bestWin >= 75));
  const won = reached.filter((g) => g.result === 'win').length;
  m.converting = [won, reached.length, `Won ${won} of the ${plural(reached.length, 'game')} where you were winning.`];

  const trouble = gs.filter((g) => (g.curve || []).some(([, w]) => w <= 25));
  const saved = trouble.filter((g) => g.result !== 'loss').length;
  m.defense = [saved, trouble.length, `Saved ${saved} of the ${plural(trouble.length, 'game')} where you were losing.`];

  const onTime = gs.filter((g) => g.result === 'loss' && /time|outoftime|timeout/i.test(g.how || '')).length;
  m.time = [n - onTime, n, `Lost on time in ${plural(onTime, 'game')} of ${n}.`];

  const areas = AREAS.map((a) => {
    const [good, of, line] = m[a.key];
    const rating = of >= a.min ? rate(good / of, a) : null;
    return { key: a.key, name: a.name, rating, level: levelOf(rating), sample: of, line, model: a.model, known: a.known };
  });
  const rated = areas.filter((a) => a.rating != null);
  return {
    n,
    areas,
    rated: rated.length,
    // Weakest and strongest rated areas, for "start here" and for the profile later on.
    weakest: [...rated].sort((a, b) => a.rating - b.rating)[0] || null,
    strongest: [...rated].sort((a, b) => b.rating - a.rating)[0] || null,
    vector: Object.fromEntries(areas.map((a) => [a.key, a.rating])),
  };
}

// The trend of a finding, in words: { dir, text } or null when there are too few dated games.
export function trendText(t) {
  if (!t?.dir) return null;
  const text = `${t.recent.hits} of your last ${t.recent.n} games, against ${t.before.hits} of the ${t.before.n} before`;
  return {
    dir: t.dir,
    label: { better: 'Improving', worse: 'Getting worse', same: 'No clear change' }[t.dir],
    text: t.dir === 'better' ? `Getting better: ${text}.` : t.dir === 'worse' ? `More often lately: ${text}.` : `About the same lately: ${text}.`,
  };
}

// A short plan for one weakness (a finding from coreWeaknesses), in the order a coach would set it:
// work through your own positions, build one habit, drill it more, then check back.
// solved: how many of its puzzles you have solved already.
export function trainingPlan(f, { solved = 0 } = {}) {
  if (!f) return null;
  const a = area(areaOf(f.key));
  const ids = f.puzzles || [];
  const steps = [];
  if (ids.length) {
    const left = ids.length - solved;
    steps.push({
      key: 'practice',
      text: left > 0
        ? `Solve the ${plural(ids.length, 'position')} from your games where this happened${solved ? ` (${solved} done, ${left} to go)` : ''}.`
        : `You have solved all ${plural(ids.length, 'position')} from your games. Play them again in a few days to make the pattern stick.`,
      action: { set: f.key, label: left > 0 ? `Practice ${left}` : `Review ${ids.length}` },
      done: left <= 0,
    });
  }
  steps.push({ key: 'habit', text: f.advice });
  if (f.key === 'color') {
    steps.push({ key: 'drill', text: `See which openings with ${f.color === 'w' ? 'White' : 'Black'} cost you the most points.`, action: { href: `#openings/${f.color}`, label: 'Your openings' } });
  } else if (a?.drill && !(a.drill.href === '#train' && ids.length)) {
    const why = {
      tactics: 'Then train the pattern in fresh positions from other players\' games.',
      opening: 'See which of your openings lead to these games.',
      positional: 'Play through master games and guess the quiet moves before you see them.',
      endgame: 'Play endgame positions out against the computer until the technique is automatic.',
      converting: 'Practice winning won positions: play endgames out against the computer.',
    }[a.key] || 'Drill it on more positions.';
    steps.push({ key: 'drill', text: why, action: { href: a.drill.href, label: a.drill.label } });
  }
  steps.push({ key: 'check', text: 'Play your next games, then come back: this card shows whether it happens less in your recent games.' });
  return { area: a ? { key: a.key, name: a.name, model: a.model, known: a.known } : null, steps, trend: trendText(f.trend) };
}

// Which weakness to start with: a coach starts with what can be trained on positions from your own
// games, so the first core finding that is a tactic or a phase of the game, else the first one.
export function focusFinding(core = []) {
  return core.find((f) => (f.kind === 'tactic' || f.kind === 'phase') && f.puzzles?.length) || core[0] || null;
}

// The few checks to make before each move, from your core weaknesses (one per area, worst first).
export function moveChecklist(findings = [], max = 3) {
  const keys = [...new Set(findings.map((f) => areaOf(f.key)).filter(Boolean))];
  return keys.slice(0, max).map((k) => ({ area: k, text: area(k).check }));
}
