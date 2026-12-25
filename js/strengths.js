// Core strengths: what is going right across your games. The counterpart to weaknesses.js:
// tactics you find when they are there, punishing the opponent's mistakes, good openings,
// converting, fighting back, clean games. Pure functions, no DOM.
import { coreWeaknesses, PATTERNS, phaseOf, puzzleMotifs } from './weaknesses.js';
import { AT_MOVE, openingStats } from './openings.js';
import { tally, wonText } from './results.js';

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
  upsetGap: 100, // an opponent rated this much higher counts as stronger
  upsetMin: 3, // games against stronger players
  upsetScore: 40, // score against them, out of 100
  bestOpeningMin: 3, // games with one opening (and color)
  bestOpeningScore: 60,
  timeClassMin: 5,
  timeClassScore: 55,
  timeClassGap: 10, // points above your weakest time control
  safeOpeningShare: 0.85, // games with no blunder by move 15
  safeOpeningMin: 5,
  endgameMin: 3, // games that reached an endgame
  endgamePerGame: 0.25, // big endgame mistakes per endgame game, at most
  mateMin: 3, // wins by checkmate
  mateShare: 0.25, // ...as a share of your wins
  quickPlies: 50, // a win in 25 moves or fewer
  quickMin: 3,
  quickShare: 0.25,
  formWindow: 10, // recent games compared with the ones before
  formGain: 15, // points better than before
  formScore: 50,
  trickMin: 10, // games, for "hard to trick"
  trickShare: 0.1, // games where you walked into a fork, pin, skewer or discovery, at most
  quietPerGame: 0.1, // critical positional misses per game, at most
  eyeMin: 5, // named tactics found, for "sharp tactical eye"
  eyeShare: 0.6,
  relativeMin: 3, // fewer strengths than this: add your best color or time control anyway
  relativeGap: 10,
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
  color: 'Look at Openings on You for the openings behind this.',
  clock: 'You rarely lose on time, so you can afford to think at the critical moments.',
  safe: 'Your pieces are rarely left loose. Keep making the safety check before you move.',
  upset: 'You raise your game against stronger players. Do not be afraid of a higher rating.',
  bestOpening: 'This opening suits you. Play it whenever you can and learn its main ideas deeper.',
  timeClass: 'This is your best speed. Play more of it when results matter.',
  safeOpening: 'You get through the opening without throwing anything away. That gives you a game every time.',
  endgame: 'You stay accurate when few pieces are left. Trading into an endgame is a good plan for you.',
  mate: 'You know how to finish. Keep looking for checks against an exposed king.',
  quick: 'You punish weak play fast. Keep up the pressure in the opening and early middlegame.',
  form: 'Your recent results are better than before. Whatever you changed, keep doing it.',
  trick: 'Opponents rarely catch you with a fork, pin or skewer. Your safety checks work.',
  positional: 'You rarely miss the key quiet move. Your sense for where pieces belong is good.',
  eye: 'You spot tactics when they are there. Keep training them to keep it sharp.',
  relative: 'This is where you do best right now. Build on it.',
};

const scoreOf = (gs) => pct(gs.filter((g) => g.result === 'win').length + gs.filter((g) => g.result === 'draw').length / 2, gs.length);
const MATE = /checkmated|^mate$/i;
const TRICKS = new Set(['knight fork', 'fork', 'pin', 'skewer', 'discovered attack', 'discovered check', 'double check']);
const TC_NAME = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', daily: 'daily', correspondence: 'daily' };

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
          stat: `${tally(cg).wins} of ${cg.length} won`,
          detail: `You ${wonText(tally(cg), true)} with ${name}.`,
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


  // Beating stronger players (ratings saved with the game).
  const rated = gs.filter((g) => g.myRating && g.oppRating);
  const stronger = rated.filter((g) => g.oppRating - g.myRating >= rules.upsetGap);
  if (stronger.length >= rules.upsetMin) {
    const score = scoreOf(stronger);
    const wins = stronger.filter((g) => g.result === 'win').length;
    const draws = stronger.filter((g) => g.result === 'draw').length;
    if (score >= rules.upsetScore && wins + draws > 0) {
      const gap = Math.round(stronger.reduce((t, g) => t + g.oppRating - g.myRating, 0) / stronger.length);
      add({
        key: 'upset',
        kind: 'result',
        title: 'Beating stronger players',
        count: wins,
        rate: Math.min(1, score / 60),
        stat: `${wins} of ${stronger.length} won`,
        detail: `Against ${stronger.length} opponents rated ${rules.upsetGap}+ points above you (${gap} on average), you won ${wins} and drew ${draws}.`,
        advice: KEEP.upset,
      });
    }
  }

  // Your best opening.
  const op = openingStats(gs.filter((g) => g.opening?.name), [], { level: 'family' })
    .filter((o) => o.n >= rules.bestOpeningMin && o.score >= rules.bestOpeningScore)
    .sort((a, b) => b.score - a.score || b.n - a.n)[0];
  if (op) {
    const side = op.color === 'w' ? 'White' : 'Black';
    add({
      key: 'bestOpening',
      kind: 'phase',
      title: `${op.name} as ${side}`,
      count: op.n,
      rate: op.score / 100,
      stat: `${op.wins} of ${op.n} won`,
      detail: `Your best opening: ${op.wins} wins, ${op.draws} draws and ${op.losses} losses in ${plural(op.n, 'game')} with the ${op.name} as ${side}.`,
      advice: KEEP.bestOpening,
    });
  }

  // Your best time control.
  if (timeClass === 'all') {
    const tcs = [];
    for (const tc of new Set(gs.map((g) => TC_NAME[g.timeClass]).filter(Boolean))) {
      const tg = gs.filter((g) => TC_NAME[g.timeClass] === tc);
      if (tg.length >= rules.timeClassMin) tcs.push({ tc, n: tg.length, score: scoreOf(tg), t: tally(tg) });
    }
    tcs.sort((a, b) => b.score - a.score);
    const [best, worst] = [tcs[0], tcs.at(-1)];
    if (tcs.length >= 2 && best.score >= rules.timeClassScore && best.score - worst.score >= rules.timeClassGap) {
      add({
        key: 'timeClass',
        kind: 'result',
        title: `Strongest in ${best.tc}`,
        count: best.n,
        rate: best.score / 100,
        stat: `${best.t.wins} of ${best.n} won`,
        detail: `You ${wonText(best.t, true)} in ${best.tc}, and ${wonText(worst.t)} in ${worst.tc}.`,
        advice: KEEP.timeClass,
      });
    }
  }

  // Safe openings: no blunder by move 15.
  if (n >= rules.safeOpeningMin) {
    const early = new Set(ps.filter((p) => p.category === 'blunder' && p.moveNo <= AT_MOVE).map((p) => p.gameId));
    const safe = n - early.size;
    if (safe / n >= rules.safeOpeningShare) {
      add({
        key: 'safeOpening',
        kind: 'phase',
        title: 'No early blunders',
        count: safe,
        rate: safe / n,
        detail: early.size ? `You got through the first ${AT_MOVE} moves without a blunder in ${safe} of ${n} games.` : `You didn't blunder in the first ${AT_MOVE} moves of any of your ${n} games.`,
        advice: KEEP.safeOpening,
      });
    }
  }

  // Steady in endgames (games analyzed with the endgame marker).
  const endGames = gs.filter((g) => g.endgameAt != null);
  if (endGames.length >= rules.endgameMin) {
    const endIds = new Set(endGames.map((g) => g.id));
    const slips = ps.filter((p) => endIds.has(p.gameId) && MISTAKES.has(p.category) && phaseOf(p) === 'endgame').length;
    if (slips / endGames.length <= rules.endgamePerGame) {
      const won = endGames.filter((g) => g.result === 'win').length;
      add({
        key: 'endgame',
        kind: 'phase',
        title: 'Steady in endgames',
        count: endGames.length,
        rate: 1 - slips / endGames.length / 2,
        stat: `${plural(slips, 'slip')} in ${endGames.length} endgames`,
        detail: `${endGames.length} of your games reached an endgame and you made ${slips ? `only ${plural(slips, 'big mistake')}` : 'no big mistakes'} there. You won ${won} of them.`,
        advice: KEEP.endgame,
      });
    }
  }

  // Finishing with checkmate.
  const wins = gs.filter((g) => g.result === 'win');
  const mates = wins.filter((g) => MATE.test(g.how || ''));
  if (mates.length >= rules.mateMin && mates.length / wins.length >= rules.mateShare) {
    add({
      key: 'mate',
      kind: 'result',
      title: 'Finishing with checkmate',
      count: mates.length,
      rate: Math.min(1, 0.4 + mates.length / wins.length),
      stat: `${mates.length} of ${wins.length} wins`,
      detail: `${mates.length} of your ${wins.length} wins ended in checkmate.`,
      advice: KEEP.mate,
    });
  }

  // Quick wins.
  const quick = wins.filter((g) => g.plies && g.plies <= rules.quickPlies);
  if (quick.length >= rules.quickMin && quick.length / wins.length >= rules.quickShare) {
    add({
      key: 'quick',
      kind: 'result',
      title: 'Quick wins',
      count: quick.length,
      rate: Math.min(1, 0.3 + quick.length / wins.length),
      stat: `${quick.length} of ${wins.length} wins`,
      detail: `${quick.length} of your ${wins.length} wins took ${rules.quickPlies / 2} moves or fewer.`,
      advice: KEEP.quick,
    });
  }

  // Recent form: the newest games against the ones before them.
  const dated = gs.filter((g) => g.date).sort((a, b) => b.date - a.date);
  if (dated.length >= 2 * rules.formWindow) {
    const last = dated.slice(0, rules.formWindow), prior = dated.slice(rules.formWindow, 2 * rules.formWindow);
    const now = scoreOf(last), before = scoreOf(prior);
    if (now >= rules.formScore && now - before >= rules.formGain) {
      add({
        key: 'form',
        kind: 'result',
        title: 'Improving',
        count: rules.formWindow,
        rate: now / 100,
        stat: `${tally(last).wins} of your last ${rules.formWindow} won`,
        detail: `You ${wonText(tally(last))} in your latest games. In the ${rules.formWindow} before, you ${wonText(tally(prior))}.`,
        advice: KEEP.form,
      });
    }
  }

  // Hard to trick: rarely walking into forks, pins, skewers or discoveries.
  if (n >= rules.trickMin) {
    const tricked = new Set(ps.filter((p) => puzzleMotifs(p).allowed.some((m) => TRICKS.has(m))).map((p) => p.gameId)).size;
    if (tricked / n <= rules.trickShare) {
      add({
        key: 'trick',
        kind: 'tactic',
        title: 'Hard to trick',
        count: n - tricked,
        rate: 0.65,
        stat: tricked ? `${tricked} of ${n} games` : `None in ${n} games`,
        detail: tricked ? `You walked into a fork, pin, skewer or discovered attack in only ${plural(tricked, 'game')} out of ${n}.` : `You never walked into a fork, pin, skewer or discovered attack in ${n} games.`,
        advice: KEEP.trick,
      });
    }
  }

  // Solid in quiet positions: few critical positional misses.
  if (n >= rules.trickMin) {
    const quiet = ps.filter((p) => p.category === 'positional').length;
    if (quiet / n <= rules.quietPerGame) {
      add({
        key: 'positional',
        kind: 'tactic',
        title: 'Solid in quiet positions',
        count: n,
        rate: 0.6,
        stat: quiet ? `${quiet} slips in ${n} games` : `None missed in ${n} games`,
        detail: quiet ? `You missed the key quiet move only ${plural(quiet, 'time')} in ${n} games.` : `You never missed a game-deciding quiet move in ${n} games.`,
        advice: KEEP.positional,
      });
    }
  }

  // A sharp tactical eye: named tactics found vs missed, all kinds together.
  const named = found.filter((f) => f.motifs?.length).length;
  const namedMissed = missedBy.filter((ms) => ms.length).length;
  if (named >= rules.eyeMin && named / (named + namedMissed) >= rules.eyeShare && !list.some((x) => x.key.startsWith('found:'))) {
    add({
      key: 'eye',
      kind: 'tactic',
      title: 'Sharp tactical eye',
      count: named,
      rate: named / (named + namedMissed),
      stat: `${named} of ${named + namedMissed} found`,
      detail: `When a tactic was on the board (a fork, pin, free piece, mate and so on), you found it ${named} times out of ${named + namedMissed}.`,
      advice: KEEP.eye,
    });
  }

  // Too few strengths: show where you do best anyway (your better color, your best time control).
  if (list.length < rules.relativeMin && color === 'all') {
    const w = gs.filter((g) => g.userColor === 'w'), b = gs.filter((g) => g.userColor === 'b');
    if (w.length >= 3 && b.length >= 3 && !list.some((x) => x.key.startsWith('color:'))) {
      const [sw, sb] = [scoreOf(w), scoreOf(b)];
      if (Math.abs(sw - sb) >= rules.relativeGap) {
        const [name, hi, lo, k] = sw > sb ? ['White', tally(w), tally(b), w.length] : ['Black', tally(b), tally(w), b.length];
        add({
          key: 'better:color',
          kind: 'relative',
          title: `Better with ${name}`,
          count: k,
          rate: 0.3,
          stat: `${hi.wins} of ${hi.n} won, and ${lo.wins} of ${lo.n} with ${name === 'White' ? 'Black' : 'White'}`,
          detail: `You ${wonText(hi, true)} with ${name}, and ${wonText(lo)} with ${name === 'White' ? 'Black' : 'White'}.`,
          advice: KEEP.relative,
        });
      }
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
