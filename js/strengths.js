// Core strengths: what is going right across your games. The counterpart to weaknesses.js:
// tactics you find when they are there, punishing the opponent's mistakes, good openings,
// converting, fighting back, clean games. Pure functions, no DOM.
import { coreWeaknesses, PATTERNS, phaseOf, puzzleMotifs } from './weaknesses.js';
import { AT_MOVE } from './openings.js';

export const STRENGTH_RULES = {
  minGames: 3,
  core: 3,
  tacticMin: 3, // found a pattern at least this many times...
  tacticShare: 0.75, // ...and at least this share of the times it was there
  punishMin: 5, // opponent's mistakes: at least this many chances
  punishShare: 0.75,
  openingAvg: 55, // winning chances after move 15, on average
  opening15Min: 5,
  convertMin: 3,
  convertShare: 0.8,
  winning: 75,
  comebackBelow: 25, // winning chances this low or lower = in trouble
  comebackMin: 2,
  comebackShare: 0.3,
  cleanShare: 0.4, // games with no missed win or blunder
  cleanMin: 5,
  colorScore: 60,
  colorMinGames: 5,
  clockMinLosses: 3,
  clockMinGames: 10,
  quietMin: 10, // games with no "allowed" pattern at all
};

const MISTAKES = new Set(['missed_win', 'blunder']);
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const KEEP = {
  tactic: 'Keep looking for it: this is a pattern your eye already catches.',
  punish: 'Opponents who blunder against you pay for it. Keep checking what their last move left loose.',
  opening: 'Your openings are doing their job. Keep playing them.',
  convert: 'When you get ahead, you finish the job. Steer towards positions where you can get an edge.',
  comeback: 'You keep fighting in bad positions. Keep setting problems when you are worse.',
  clean: 'Many of your games have no big mistake at all. Steady play wins games.',
  color: 'Look at the Openings page for the openings behind this.',
  clock: 'You rarely lose on time, so you can afford to think at the critical moments.',
  safe: 'Your pieces are rarely left loose. Keep making the safety check before you move.',
};

// games: per-game records (store.games()). puzzles: all saved puzzles. Returns the report.
export function coreStrengths(games, puzzles, filters = {}, rules = STRENGTH_RULES, weakReport = null) {
  const { color = 'all', timeClass = 'all' } = filters;
  const tcMatch = (g) => timeClass === 'all' || g.timeClass === timeClass || (timeClass === 'daily' && g.timeClass === 'correspondence');
  const gs = games.filter((g) => g.result && (color === 'all' || g.userColor === color) && tcMatch(g));
  const n = gs.length;
  const ids = new Set(gs.map((g) => g.id));
  const ps = puzzles.filter((p) => p.category !== 'master' && ids.has(p.gameId));
  const byGame = new Map(gs.map((g) => [g.id, []]));
  for (const p of ps) byGame.get(p.gameId).push(p);
  const weak = weakReport || coreWeaknesses(games, puzzles, filters);
  const found = []; // [{ ...moment, gameId }]
  const withData = gs.filter((g) => Array.isArray(g.found));
  for (const g of withData) for (const f of g.found) found.push({ ...f, gameId: g.id });
  const dataIds = new Set(withData.map((g) => g.id));

  const list = [];
  const add = (s) => list.push({ stat: `${s.count} of ${n} games`, ...s });

  // Tactics you find: found moments with the pattern vs puzzles where you missed it.
  const missedBy = ps.filter((p) => dataIds.has(p.gameId) && MISTAKES.has(p.category)).map((p) => puzzleMotifs(p).missed);
  const tactics = PATTERNS.map((pat) => {
    const has = (ms) => ms.some((m) => pat.motifs.includes(m));
    const hits = found.filter((f) => has(f.motifs));
    const misses = missedBy.filter(has);
    return { key: pat.key, name: pat.name, found: hits.length, missed: misses.length, examples: hits };
  });
  for (const t of tactics) {
    const total = t.found + t.missed;
    if (t.found >= rules.tacticMin && t.found / total >= rules.tacticShare) {
      add({
        key: `found:${t.key}`,
        kind: 'tactic',
        title: `Finding ${t.name.toLowerCase().replace(/ \(.*\)/, '')}`,
        count: t.found,
        rate: t.found / total,
        stat: `${t.found} of ${total} found`,
        detail: `When one of these was on the board, you played it ${t.found} time${t.found === 1 ? '' : 's'} out of ${total}${t.missed ? '' : ', every time'}.`,
        advice: KEEP.tactic,
        examples: t.examples.slice(-3).map((f) => `${f.moveNo}. ${f.san}`),
      });
    }
  }

  // Punishing the opponent's mistakes.
  const missedChances = withData.reduce((s, g) => s + (g.chancesMissed || 0), 0);
  const chances = found.length + missedChances;
  if (chances >= rules.punishMin && found.length / chances >= rules.punishShare) {
    add({
      key: 'punish',
      kind: 'tactic',
      title: 'Punishing mistakes',
      count: found.length,
      rate: found.length / chances,
      stat: `${found.length} of ${chances} chances taken`,
      detail: `When your opponent's move handed you a winning position, you kept it ${found.length} times out of ${chances} (${pct(found.length, chances)}%).`,
      advice: KEEP.punish,
    });
  }

  // Openings.
  const with15 = gs.filter((g) => g.at15 != null);
  if (with15.length >= rules.opening15Min) {
    const avg = Math.round(with15.reduce((s, g) => s + g.at15, 0) / with15.length);
    const worse = with15.filter((g) => g.at15 <= 40).length;
    if (avg >= rules.openingAvg) {
      add({
        key: 'opening',
        kind: 'phase',
        title: 'Good openings',
        count: with15.length - worse,
        rate: avg / 100,
        stat: `${avg}% after move ${AT_MOVE}`,
        detail: `Your winning chances after move ${AT_MOVE} average ${avg}%, and you were worse in only ${worse} of ${plural(with15.length, 'game')}.`,
        advice: KEEP.opening,
      });
    }
  }

  // Converting winning positions.
  const reached = gs.filter((g) => (g.curve || []).some(([, w]) => w >= rules.winning) || (byGame.get(g.id) || []).some((p) => p.bestWin >= rules.winning));
  const converted = reached.filter((g) => g.result === 'win').length;
  if (reached.length >= rules.convertMin && converted / reached.length >= rules.convertShare) {
    add({
      key: 'convert',
      kind: 'result',
      title: 'Converting winning positions',
      count: converted,
      rate: converted / reached.length,
      stat: `${converted} of ${reached.length} won`,
      detail: `You reached a winning position (${rules.winning}%+) in ${reached.length} games and won ${converted} of them.`,
      advice: KEEP.convert,
    });
  }

  // Fighting back from bad positions.
  const trouble = gs.filter((g) => (g.curve || []).some(([, w]) => w <= rules.comebackBelow));
  const saved = trouble.filter((g) => g.result !== 'loss');
  if (saved.length >= rules.comebackMin && saved.length / trouble.length >= rules.comebackShare) {
    const wins = saved.filter((g) => g.result === 'win').length;
    add({
      key: 'comeback',
      kind: 'result',
      title: 'Fighting back',
      count: saved.length,
      rate: saved.length / trouble.length,
      stat: `${saved.length} of ${trouble.length} saved`,
      detail: `You were in real trouble (${rules.comebackBelow}% or less) in ${trouble.length} games and still won ${wins} and drew ${saved.length - wins}.`,
      advice: KEEP.comeback,
    });
  }

  // Clean games: no missed win and no blunder.
  const clean = gs.filter((g) => !(byGame.get(g.id) || []).some((p) => MISTAKES.has(p.category)));
  if (n >= rules.cleanMin && clean.length / n >= rules.cleanShare) {
    add({
      key: 'clean',
      kind: 'result',
      title: 'Clean games',
      count: clean.length,
      rate: clean.length / n,
      detail: `${clean.length} of your ${n} games had no missed win and no blunder.`,
      advice: KEEP.clean,
    });
  }

  // Color: a strong score with one color.
  if (color === 'all') {
    for (const c of ['w', 'b']) {
      const cg = gs.filter((g) => g.userColor === c);
      const score = pct(cg.filter((g) => g.result === 'win').length + cg.filter((g) => g.result === 'draw').length / 2, cg.length);
      if (cg.length >= rules.colorMinGames && score >= rules.colorScore) {
        const name = c === 'w' ? 'White' : 'Black';
        add({
          key: `color:${c}`,
          kind: 'result',
          title: `Strong with ${name}`,
          count: cg.length,
          rate: score / 100,
          stat: `${score}% score`,
          detail: `You score ${score}% with ${name} over ${cg.length} games.`,
          advice: KEEP.color,
        });
      }
    }
  }

  // The clock.
  const losses = gs.filter((g) => g.result === 'loss');
  const onTime = losses.filter((g) => /time|outoftime|timeout/i.test(g.how || '')).length;
  if (n >= rules.clockMinGames && losses.length >= rules.clockMinLosses && onTime === 0) {
    add({
      key: 'clock',
      kind: 'result',
      title: 'Good clock handling',
      count: n,
      rate: 0.6,
      stat: `0 of ${losses.length} losses on time`,
      detail: `None of your ${losses.length} losses was on time.`,
      advice: KEEP.clock,
    });
  }

  // Piece safety: no pieces left hanging, no forks walked into.
  if (n >= rules.quietMin) {
    const hang = weak.patterns.find((p) => p.key === 'hanging').allowed;
    if (hang / n < 0.05) {
      add({
        key: 'safe',
        kind: 'tactic',
        title: 'Keeping your pieces safe',
        count: n - hang,
        rate: 0.7, // a quiet virtue: shown, but behind the things you actively do well
        stat: hang ? `${hang} hanging in ${n} games` : `None hanging in ${n} games`,
        detail: hang ? `You left a piece hanging in only ${plural(hang, 'game')} out of ${n}.` : `You didn't leave a piece hanging in any of your ${n} games.`,
        advice: KEEP.safe,
      });
    }
  }

  list.sort((a, b) => b.rate - a.rate || b.count - a.count);
  const enough = n >= rules.minGames;
  return {
    n,
    enough,
    missingData: gs.length - withData.length, // games analyzed before this report existed
    core: enough ? list.slice(0, rules.core) : [],
    more: enough ? list.slice(rules.core) : [],
    tactics: tactics.map(({ key, name, found: f, missed }) => ({ key, name, found: f, missed })),
    phases: weak.phases,
    found: found.length,
    chances,
  };
}

export { phaseOf };
