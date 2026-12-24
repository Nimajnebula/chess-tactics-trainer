// Your skill profile: the areas a chess coach looks at when sizing up a player (tactics,
// safety, openings, positional play, endgames, converting, defense, the clock), each rated
// from your own games against players of your strength, plus a short training plan for your
// biggest weakness.
// The ratings form one vector (profile.vector), the same for every player, so a later
// "Your Chess Profile" can compare it with the profiles of titled players. Pure, no DOM.
import { inView } from './weaknesses.js';
import { AT_MOVE } from './openings.js';
import { SKILL_RULES } from './skill-stats.js';
import { AREA_VALUES, placeOf, scoreArea } from './skill-score.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Each area: the fewest games it needs, a strong player known for it, a habit, and a page to
// drill it. How it is measured is in js/skill-stats.js.
export const AREAS = [
  {
    key: 'tactics', name: 'Tactical vision', min: 5,
    model: 'Mikhail Tal', known: 'was famous for sharp attacks and combinations',
    check: 'Checks, captures and threats: look at all of yours before you choose a move.',
    drill: { href: '#survival', label: 'Puzzle survival' },
  },
  {
    key: 'safety', name: 'Safety (blunder check)', min: 5,
    model: 'Tigran Petrosian', known: 'was famous for prophylaxis: stopping the opponent\'s ideas before they got going',
    check: 'Before you move: what does their last move threaten, and what does my move leave loose?',
    drill: { href: '#train', label: 'your puzzles' },
  },
  {
    key: 'opening', name: 'Openings', min: 5,
    model: 'Garry Kasparov', known: 'was famous for deep opening preparation',
    check: 'In the opening: develop, castle, and ask why your opponent\'s move is not a mistake.',
    drill: { href: '#openings', label: 'your openings' },
  },
  {
    key: 'positional', name: 'Positional play', min: 5,
    model: 'Anatoly Karpov', known: 'was famous for quietly improving his pieces and squeezing his opponents',
    check: 'In quiet positions: which of my pieces is worst, and where would it be better?',
    drill: { href: '#masters', label: 'master games' },
  },
  {
    key: 'endgame', name: 'Endgames', min: 3,
    model: 'José Raúl Capablanca', known: 'was famous for clean endgame technique; his book Chess Fundamentals starts with endings',
    check: 'Once the queens are off: bring the king forward and push your passed pawns.',
    drill: { href: '#endgames', label: 'Endgames' },
  },
  {
    key: 'converting', name: 'Converting', min: 3,
    model: 'Magnus Carlsen', known: 'is famous for grinding small edges into wins',
    check: 'When winning: trade pieces, stop their counterplay, and check their checks first.',
    drill: { href: '#finish', label: 'your unfinished wins' },
  },
  {
    key: 'defense', name: 'Defense', min: 3,
    model: 'Emanuel Lasker', known: 'was famous for tough defense and for setting problems in bad positions',
    check: 'When worse: don\'t give up material for nothing; make every move a problem for them.',
    drill: { href: '#train', label: 'your puzzles' },
  },
  {
    key: 'time', name: 'Clock management', min: 5,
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

export const levelOf = (rating) => (rating == null ? null : rating >= 70 ? 'strong' : rating < 40 ? 'weak' : 'solid');

// What a saved game says about each skill (js/skill-stats.js). Games analyzed before those
// records existed still tell how the opening went, and whether won and lost positions were kept.
export function skillsOf(g) {
  if (g.sk) return g.sk;
  const points = { win: 1, draw: 0.5, loss: 0 }[g.result];
  const curve = g.curve || [];
  return {
    ...(g.at15 != null ? { op: g.at15 } : {}),
    ...(points != null && curve.some(([, w]) => w >= SKILL_RULES.winning) ? { conv: points } : {}),
    ...(points != null && curve.some(([, w]) => w <= SKILL_RULES.losing) ? { def: points } : {}),
  };
}

const pc = (x) => `${Math.round(100 * x)}%`;
const d1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
// Each area's measurement in words: s is skillScore's answer, k the number of games behind it.
const LINES = {
  tactics: (s) => `When your opponent slipped, you kept ${pc(s.you)} of what they gave you (typical: ${pc(s.peers)}), over ${plural(s.n, 'chance')}.`,
  safety: (s) => `${d1(100 * s.you)} of every 100 moves were serious slips (typical: ${d1(100 * s.peers)}).`,
  opening: (s) => `Your winning chances after move ${AT_MOVE} average ${Math.round(s.you)}% (typical: ${Math.round(s.peers)}%).`,
  positional: (s) => `In balanced positions, a move costs you ${d1(s.you)} points of winning chances on average (typical: ${d1(s.peers)}).`,
  converting: (s, k) => `You scored ${pc(s.you)} in the ${plural(k, 'game')} where you were winning (typical: ${pc(s.peers)}).`,
  defense: (s, k) => `You scored ${pc(s.you)} in the ${plural(k, 'game')} where you were losing (typical: ${pc(s.peers)}).`,
};
function endgameLine(sks) {
  const avg = (i) => pc(sks.reduce((t, x) => t + x.end[i], 0) / sks.length);
  return `You scored ${avg(0)} in ${plural(sks.length, 'endgame')} that were worth ${avg(1)} to you when they began.`;
}
function clockLine(sks) {
  const lead = Math.round((100 * sks.reduce((t, x) => t + x.clk, 0)) / sks.length);
  const flags = sks.filter((x) => x.flag >= 0.2).length;
  const where = lead === 0 ? 'You keep level with your opponents on the clock' : `You are ${Math.abs(lead)}% of your starting time ${lead > 0 ? 'ahead of' : 'behind'} your opponents on average`;
  return `${where}, and ${flags ? `lost on time in ${flags} of ${plural(sks.length, 'game')}` : `never lost on time in ${plural(sks.length, 'game')}`} with chances left on the board.`;
}
const WHOLE = { endgame: endgameLine, time: clockLine }; // lines written from the games themselves
const NO_DATA = {
  time: 'Needs games with move times (Chess.com and Lichess games have them).',
  converting: 'Needs more games where you were winning.',
  defense: 'Needs more games where you were losing.',
  endgame: 'Needs more games that reached an endgame.',
};

// How to read the ratings, in one or two sentences.
export const scaleText = (prof) => `Each area is compared with ${prof?.guessed ? 'typical club players, because these games carry no ratings' : 'players of your own rating, in games at the same speed'}: 50 is typical, 70 means better than about 70% of them. Under 40 needs work. With few games a rating stays close to 50.`;

export const EARLY = 0.3; // below this trust, a rating is still mostly the starting 50: an early estimate

// The rating to assume for games that carry none: your middle rating in the games that do, or
// a typical club player's when none does (guessed: true).
function assumedRating(gs) {
  const known = gs.map((g) => placeOf(g)?.rating).filter((r) => r != null).sort((a, b) => a - b);
  return known.length ? { rating: known[known.length >> 1], guessed: false } : { rating: 1600, guessed: true };
}

// games, puzzles: the saved records. filters: the page's color and time control. Each area is
// rated against players of your own strength (js/skill-score.js): 50 is typical, 70 is better
// than about 70% of them.
export function skillProfile(games, puzzles, filters = {}) {
  const { gs } = inView(games, puzzles, filters);
  const { rating: fallback, guessed } = assumedRating(gs);
  const seen = gs.map((g) => ({ sk: skillsOf(g), at: { ...placeOf(g, fallback), nodes: g.sk?.nodes } }));
  const areas = AREAS.map((a) => {
    const used = seen.map(({ sk, at }) => ({ v: AREA_VALUES[a.key].value(sk), at, sk })).filter((o) => o.v);
    const s = used.length >= a.min ? scoreArea(a.key, used) : null;
    const rating = s ? s.score : null;
    const line = !s ? NO_DATA[a.key] || 'Needs a few more analyzed games.' : WHOLE[a.key] ? WHOLE[a.key](used.map((o) => o.sk)) : LINES[a.key](s, used.length);
    return { key: a.key, name: a.name, rating, level: levelOf(rating), early: !!s && s.trust < EARLY, trust: s ? s.trust : 0, sample: used.length, line, model: a.model, known: a.known };
  });
  const rated = areas.filter((a) => a.rating != null);
  return {
    n: gs.length,
    areas,
    rated: rated.length,
    older: gs.filter((g) => !g.sk).length, // games analyzed before the skill records: they only count in part
    guessed, // no game says how strong you are, so the ratings compare you with a typical club player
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
      converting: 'Play the winning positions you let slip against the computer until you win them.',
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
