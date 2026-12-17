import test from 'node:test';
import assert from 'node:assert/strict';
import { coreWeaknesses, trendOf, inView, RULES } from '../js/weaknesses.js';
import { AREAS, area, areaOf, rate, levelOf, skillProfile, trendText, trainingPlan, moveChecklist, focusFinding } from '../js/skills.js';

const FORK_FEN = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const MIDDLE = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 25';
const ENDGAME = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40';
const DAY = 86400000;
const game = (id, i, over = {}) => ({ id, date: 1e12 + i * DAY, userColor: 'w', result: 'draw', timeClass: 'blitz', at15: 50, curve: [[5, 50], [20, 50]], ...over });
const games = (n, over = () => ({})) => Array.from({ length: n }, (_, i) => game(`g${i}`, i, over(i)));
const missedFork = (gameId, over = {}) => ({ id: `${gameId}#fork`, gameId, category: 'missed_win', moveNo: 20, fen: FORK_FEN, solution: ['b5c7'], bestWin: 90, playedWin: 50, playedSan: 'Kd2', ...over });
const blunder = (gameId, over = {}) => ({ id: `${gameId}#bl`, gameId, category: 'blunder', moveNo: 25, fen: MIDDLE, solution: ['a2a3'], bestWin: 50, playedWin: 10, playedSan: 'h3', ...over });
const find = (r, key) => [...r.core, ...r.more].find((f) => f.key === key);

/* ---------- Trends ---------- */
test('trend: fewer hits in recent games is better', () => {
  const gs = games(12);
  const t = trendOf(['g0', 'g1', 'g2', 'g3'], gs);
  assert.equal(t.recent.n, 4);
  assert.equal(t.before.n, 8);
  assert.equal(t.recent.hits, 0);
  assert.equal(t.before.hits, 4);
  assert.equal(t.dir, 'better');
});

test('trend: more hits lately is worse', () => {
  assert.equal(trendOf(['g9', 'g10', 'g11'], games(12)).dir, 'worse');
});

test('trend: a small change is no clear change', () => {
  // 1 of 4 recent (25%) vs 2 of 8 before (25%).
  assert.equal(trendOf(['g0', 'g1', 'g11'], games(12)).dir, 'same');
});

test('trend: too few games says nothing', () => {
  assert.equal(trendOf(['g0'], games(6)).dir, null);
});

test('trend: games without a date are left out', () => {
  const gs = games(12).map((g, i) => (i < 6 ? { ...g, date: null } : g));
  const t = trendOf(['g0'], gs);
  assert.equal(t.recent.n + t.before.n, 6);
  assert.equal(t.dir, null);
});

test('trend: order follows the date, not the list', () => {
  const gs = games(12).reverse();
  assert.equal(trendOf(['g0', 'g1', 'g2', 'g3'], gs).dir, 'better');
});

test('trend text: words for each direction', () => {
  const t = trendText(trendOf(['g0', 'g1', 'g2', 'g3'], games(12)));
  assert.equal(t.label, 'Improving');
  assert.equal(t.text, 'Getting better: 0 of your last 4 games, against 4 of the 8 before.');
  assert.equal(trendText(trendOf(['g9', 'g10', 'g11'], games(12))).label, 'Getting worse');
  assert.equal(trendText({ dir: null }), null);
  assert.equal(trendText(null), null);
});

test('findings carry their games and a trend', () => {
  const gs = games(12);
  const ps = ['g0', 'g1', 'g2', 'g3'].map((g) => missedFork(g));
  const f = find(coreWeaknesses(gs, ps), 'missed:knight-fork');
  assert.deepEqual(f.gameIds.sort(), ['g0', 'g1', 'g2', 'g3']);
  assert.equal(f.trend.dir, 'better');
});

test('color finding: practice the mistakes from that color, trend on its losses', () => {
  const gs = games(12, (i) => (i < 6 ? { userColor: 'w', result: 'loss' } : { userColor: 'b', result: 'win' }));
  const ps = [blunder('g0'), blunder('g7')];
  const f = find(coreWeaknesses(gs, ps), 'color');
  assert.equal(f.color, 'w');
  assert.deepEqual(f.puzzles, ['g0#bl']);
  assert.equal(f.gameIds.length, 6);
});

test('time-control finding: practice the mistakes from that time control', () => {
  const gs = games(12, (i) => ({ timeClass: i < 6 ? 'bullet' : 'rapid' }));
  const ps = [0, 1, 2, 3, 4].map((i) => blunder(`g${i}`));
  const f = find(coreWeaknesses(gs, ps), 'timeClass');
  assert.equal(f.timeClass, 'bullet');
  assert.equal(f.puzzles.length, 5);
  assert.equal(f.gameIds.length, 5);
});

test('inView: filters by color and time control, drops master puzzles', () => {
  const gs = games(4, (i) => ({ userColor: i % 2 ? 'b' : 'w', timeClass: i < 2 ? 'blitz' : 'correspondence' }));
  const ps = [blunder('g0'), { ...blunder('g1'), category: 'master' }];
  assert.equal(inView(gs, ps, { color: 'w' }).gs.length, 2);
  assert.equal(inView(gs, ps, { timeClass: 'daily' }).gs.length, 2);
  assert.equal(inView(gs, ps).ps.length, 1);
});

/* ---------- Ratings ---------- */
test('rate: weak line is 40, strong line is 70, ends at 0 and 100', () => {
  const a = { weak: 0.5, strong: 0.8 };
  assert.equal(rate(0, a), 0);
  assert.equal(rate(0.5, a), 40);
  assert.equal(rate(0.8, a), 70);
  assert.equal(rate(1, a), 100);
  assert.equal(rate(0.65, a), 55);
  assert.equal(rate(1.5, a), 100);
  assert.equal(rate(-1, a), 0);
});

test('rate: higher share never gives a lower rating', () => {
  for (const a of AREAS) {
    let last = -1;
    for (let s = 0; s <= 1.0001; s += 0.05) {
      const r = rate(s, a);
      assert.ok(r >= last, `${a.key} at ${s}`);
      last = r;
    }
  }
});

test('levels', () => {
  assert.equal(levelOf(70), 'strong');
  assert.equal(levelOf(69), 'solid');
  assert.equal(levelOf(40), 'solid');
  assert.equal(levelOf(39), 'weak');
  assert.equal(levelOf(null), null);
});

test('areas: eight, each with a model player, a check and sensible lines', () => {
  assert.equal(AREAS.length, 8);
  for (const a of AREAS) {
    assert.ok(a.model && a.known && a.check && a.name, a.key);
    assert.ok(a.weak < a.strong && a.strong < 1, a.key);
  }
});

test('areaOf: every finding maps to an area', () => {
  assert.equal(areaOf('missed:fork'), 'tactics');
  assert.equal(areaOf('allowed:hanging'), 'safety');
  assert.equal(areaOf('opening'), 'opening');
  assert.equal(areaOf('color'), 'opening');
  assert.equal(areaOf('positional'), 'positional');
  assert.equal(areaOf('endgame'), 'endgame');
  assert.equal(areaOf('convert'), 'converting');
  assert.equal(areaOf('clock'), 'time');
  assert.equal(areaOf('timeClass'), 'time');
  assert.equal(areaOf('nonsense'), null);
  assert.equal(area('nonsense'), null);
});

/* ---------- The profile ---------- */
test('profile: tactics from found and missed', () => {
  const p = skillProfile(games(10), [], {}, { found: 6, missed: 4 });
  const t = p.areas.find((a) => a.key === 'tactics');
  assert.equal(t.rating, rate(0.6, area('tactics')));
  assert.equal(t.line, 'You played 6 of the 10 tactics you had.');
});

test('profile: too few chances leaves an area unrated', () => {
  const p = skillProfile(games(10), [], {}, { found: 1, missed: 1 });
  const t = p.areas.find((a) => a.key === 'tactics');
  assert.equal(t.rating, null);
  assert.equal(t.level, null);
});

test('profile: safety counts games with no blunder', () => {
  const p = skillProfile(games(10), [blunder('g0'), blunder('g1'), { ...blunder('g1'), id: 'x' }]);
  const s = p.areas.find((a) => a.key === 'safety');
  assert.equal(s.line, '8 games of 10 with no blunder.');
  assert.equal(s.rating, rate(0.8, area('safety')));
});

test('profile: openings need a fine position at move 15 and no early blunder', () => {
  const gs = games(10, (i) => ({ at15: i < 2 ? 30 : 55 }));
  const early = { ...blunder('g5'), moveNo: 10, fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' };
  const o = skillProfile(gs, [early]).areas.find((a) => a.key === 'opening');
  assert.match(o.line, /in 7 of 10 games/);
});

test('profile: endgames only from games that reached one', () => {
  const gs = games(10, (i) => (i < 4 ? { endgameAt: 60 } : {}));
  const slip = { ...blunder('g0'), moveNo: 40, fen: ENDGAME };
  const e = skillProfile(gs, [slip]).areas.find((a) => a.key === 'endgame');
  assert.equal(e.sample, 4);
  assert.match(e.line, /3 of the 4 games/);
});

test('profile: converting and defense from the winning-chances curve', () => {
  const gs = games(10, (i) => ({
    curve: i < 4 ? [[20, 80]] : i < 8 ? [[20, 20]] : [[20, 50]],
    result: i < 3 ? 'win' : i < 4 ? 'draw' : i < 5 ? 'draw' : i < 8 ? 'loss' : 'draw',
  }));
  const p = skillProfile(gs, []);
  const c = p.areas.find((a) => a.key === 'converting');
  const d = p.areas.find((a) => a.key === 'defense');
  assert.equal(c.line, 'Won 3 of the 4 games where you were winning.');
  assert.equal(d.line, 'Saved 1 of the 4 games where you were losing.');
});

test('profile: clock from losses on time', () => {
  const gs = games(10, (i) => (i < 2 ? { result: 'loss', how: 'timeout' } : {}));
  const t = skillProfile(gs, []).areas.find((a) => a.key === 'time');
  assert.equal(t.rating, rate(0.8, area('time')));
  assert.equal(t.level, 'weak');
});

test('profile: a vector with every area, plus the weakest and strongest', () => {
  const gs = games(10, (i) => (i < 3 ? { result: 'loss', how: 'timeout' } : {}));
  const p = skillProfile(gs, [], {}, { found: 9, missed: 1 });
  assert.deepEqual(Object.keys(p.vector), AREAS.map((a) => a.key));
  assert.equal(p.weakest.key, 'time');
  assert.ok(['tactics', 'safety', 'positional'].includes(p.strongest.key));
  assert.equal(p.rated, p.areas.filter((a) => a.rating != null).length);
});

test('profile: no games, nothing rated', () => {
  const p = skillProfile([], []);
  assert.equal(p.n, 0);
  assert.equal(p.rated, 0);
  assert.equal(p.weakest, null);
});

test('profile: follows the color filter', () => {
  const gs = games(10, (i) => ({ userColor: i < 5 ? 'w' : 'b' }));
  assert.equal(skillProfile(gs, [], { color: 'b' }).n, 5);
});

/* ---------- The plan ---------- */
const forkFinding = () => {
  const gs = games(12);
  return find(coreWeaknesses(gs, ['g0', 'g1', 'g2', 'g3'].map((g) => missedFork(g))), 'missed:knight-fork');
};

test('plan: practice, habit, drill, check back', () => {
  const pl = trainingPlan(forkFinding());
  assert.deepEqual(pl.steps.map((s) => s.key), ['practice', 'habit', 'drill', 'check']);
  assert.equal(pl.steps[0].action.label, 'Practice 4');
  assert.equal(pl.steps[0].action.set, 'missed:knight-fork');
  assert.equal(pl.steps[2].action.href, '#survival');
  assert.equal(pl.area.key, 'tactics');
  assert.equal(pl.area.model, 'Mikhail Tal');
  assert.equal(pl.trend.dir, 'better');
});

test('plan: counts down as positions are solved', () => {
  const pl = trainingPlan(forkFinding(), { solved: 1 });
  assert.match(pl.steps[0].text, /1 done, 3 to go/);
  assert.equal(pl.steps[0].action.label, 'Practice 3');
  assert.ok(!pl.steps[0].done);
});

test('plan: all solved turns into a review', () => {
  const pl = trainingPlan(forkFinding(), { solved: 4 });
  assert.equal(pl.steps[0].action.label, 'Review 4');
  assert.ok(pl.steps[0].done);
  assert.match(pl.steps[0].text, /Play them again in a few days/);
});

test('plan: weaker with a color links to the openings for that color', () => {
  const gs = games(12, (i) => (i < 6 ? { userColor: 'b', result: 'loss' } : { userColor: 'w', result: 'win' }));
  const f = find(coreWeaknesses(gs, []), 'color');
  const pl = trainingPlan(f);
  const drill = pl.steps.find((s) => s.key === 'drill');
  assert.equal(drill.action.href, '#openings/b');
  assert.match(drill.text, /Black/);
  assert.ok(!pl.steps.some((s) => s.key === 'practice'), 'no positions to practice');
});

test('plan: losing on time has no page to drill, still a habit and a check', () => {
  const f = { key: 'clock', advice: 'Keep a reserve.', puzzles: [] };
  assert.deepEqual(trainingPlan(f).steps.map((s) => s.key), ['habit', 'check']);
});

test('plan: endgame mistakes drill on the Endgames page', () => {
  const f = { key: 'endgame', advice: 'x', puzzles: ['a'] };
  assert.equal(trainingPlan(f).steps.find((s) => s.key === 'drill').action.href, '#endgames');
});

test('plan: none without a finding', () => {
  assert.equal(trainingPlan(null), null);
});

test('focus: a tactic or phase with positions comes before a result', () => {
  const core = [{ key: 'color', kind: 'result', puzzles: ['a'] }, { key: 'missed:fork', kind: 'tactic', puzzles: ['b'] }];
  assert.equal(focusFinding(core).key, 'missed:fork');
  assert.equal(focusFinding([{ key: 'clock', kind: 'result' }]).key, 'clock');
  assert.equal(focusFinding([]), null);
});

test('move checklist: one check per area, at most three', () => {
  const list = moveChecklist([{ key: 'missed:fork' }, { key: 'missed:pin' }, { key: 'allowed:hanging' }, { key: 'clock' }, { key: 'endgame' }]);
  assert.deepEqual(list.map((c) => c.area), ['tactics', 'safety', 'time']);
  assert.ok(list.every((c) => c.text));
});

test('American spelling in the new text', () => {
  const text = JSON.stringify(AREAS);
  for (const w of ['practise', 'colour', 'analyse', 'favourite', 'defence', 'centre']) assert.ok(!text.includes(w), w);
});

test('rules: trend settings are sensible', () => {
  assert.ok(RULES.trendMin >= 3 && RULES.trendShare > 0 && RULES.trendShare < 1 && RULES.trendGap > 0);
});
