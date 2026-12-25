import test from 'node:test';
import assert from 'node:assert/strict';
import { coreWeaknesses, trendOf, inView, RULES } from '../js/weaknesses.js';
import { AREAS, area, areaOf, levelOf, skillsOf, scaleText, EARLY, skillProfile, trendText, trainingPlan, moveChecklist, focusFinding } from '../js/skills.js';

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
// n games with the same skill record, for a 1400 Chess.com blitz player with White.
const skGames = (n, sk, over = () => ({})) => games(n, (i) => ({ site: 'Chess.com', myRating: 1400, oppRating: 1400, sk: { v: 1, ...(typeof sk === 'function' ? sk(i) : sk) }, ...over(i) }));
const areaIn = (gs, key, f) => skillProfile(gs, [], f).areas.find((a) => a.key === key);

test('ratings: better numbers never give a lower rating, in every area', () => {
  const steps = {
    tactics: [0, 0.3, 0.6, 0.8, 1].map((x) => ({ tac: [x * 2, 2] })),
    safety: [20, 10, 5, 2, 0].map((x) => ({ safe: [x, 25] })),
    opening: [10, 35, 50, 65, 90].map((x) => ({ op: x })),
    positional: [200, 120, 80, 40, 0].map((x) => ({ pos: [x, 20] })),
    endgame: [0, 0.5, 1].map((x) => ({ end: [x, 0.5] })),
    converting: [0, 0.5, 1].map((x) => ({ conv: x })),
    defense: [0, 0.5, 1].map((x) => ({ def: x })),
    time: [-0.5, -0.2, 0, 0.2, 0.5].map((x) => ({ clk: x })),
  };
  for (const a of AREAS) {
    const rs = steps[a.key].map((sk) => areaIn(skGames(40, sk), a.key).rating);
    for (let i = 1; i < rs.length; i++) assert.ok(rs[i] >= rs[i - 1], `${a.key}: ${rs}`);
    assert.ok(rs[0] < 40 && rs.at(-1) > 60, `${a.key} uses the scale: ${rs}`);
    assert.ok(rs.every((r) => r >= 1 && r <= 99), a.key);
  }
});

test('levels', () => {
  assert.equal(levelOf(70), 'strong');
  assert.equal(levelOf(69), 'solid');
  assert.equal(levelOf(40), 'solid');
  assert.equal(levelOf(39), 'weak');
  assert.equal(levelOf(null), null);
});

test('areas: eight, each with a name, a check and a smallest sample', () => {
  assert.equal(AREAS.length, 8);
  for (const a of AREAS) {
    assert.ok(a.check && a.name, a.key);
    assert.ok(a.min >= 3, a.key);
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
test('profile: tactics from what you kept when the opponent slipped', () => {
  const t = areaIn(skGames(10, { tac: [1.2, 2] }), 'tactics');
  assert.match(t.line, /^When your opponent slipped, you kept 60% of what they gave you \(typical: \d+%\), over 20 chances\.$/);
  assert.equal(t.sample, 10);
  assert.ok(t.rating > 0);
});

test('profile: too few games with chances leaves an area unrated', () => {
  const t = areaIn(skGames(10, (i) => (i < 2 ? { tac: [1, 1] } : {})), 'tactics');
  assert.equal(t.rating, null);
  assert.equal(t.level, null);
});

test('profile: safety is serious slips per move', () => {
  const s = areaIn(skGames(10, { safe: [2, 20] }), 'safety');
  assert.match(s.line, /^10\.0 of every 100 moves were serious slips \(typical: \d+\.\d\)\.$/);
  assert.ok(s.rating > 50, 'fewer slips than typical');
});

test('profile: openings from your winning chances after move 15', () => {
  assert.match(areaIn(skGames(10, (i) => ({ op: i % 2 ? 40 : 60 })), 'opening').line, /after move 15 average 50% \(typical: \d+%\)/);
});

test('profile: endgames only from games that reached one', () => {
  const e = areaIn(skGames(10, (i) => (i < 4 ? { end: [i < 3 ? 1 : 0, 0.5] } : {})), 'endgame');
  assert.equal(e.sample, 4);
  assert.match(e.line, /^You won 75% of 4 endgames, a draw counting half\. From how they began, 50% was expected\.$/);
});

test('profile: converting and defense from the winning-chances curve of older games', () => {
  const gs = games(10, (i) => ({
    curve: i < 4 ? [[20, 80]] : i < 8 ? [[20, 20]] : [[20, 50]],
    result: i < 3 ? 'win' : i < 4 ? 'draw' : i < 5 ? 'draw' : i < 8 ? 'loss' : 'draw',
  }));
  const p = skillProfile(gs, []);
  assert.match(p.areas.find((a) => a.key === 'converting').line, /^You turned 88% of your winning positions into wins, a draw counting half .* in 4 games\.$/);
  assert.match(p.areas.find((a) => a.key === 'defense').line, /^You saved 13% of your losing positions, a draw counting half .* in 4 games\.$/);
  assert.equal(p.older, 10);
});

test('profile: older games still rate the opening, but not areas they have no record of', () => {
  const p = skillProfile(games(10), []);
  assert.notEqual(p.vector.opening, null);
  for (const k of ['tactics', 'safety', 'positional', 'endgame', 'time']) assert.equal(p.vector[k], null, k);
  assert.deepEqual(skillsOf({ at15: 40, result: 'win', curve: [[9, 85]] }), { op: 40, conv: 1 });
});

test('profile: clock from the lead over your opponents and flags in games you could save', () => {
  const t = areaIn(skGames(20, (i) => ({ clk: -0.2, ...(i < 5 ? { flag: 0.6 } : {}) })), 'time');
  assert.equal(t.line, 'You are 20% of your starting time behind your opponents on average, and lost on time in 5 of 20 games with chances left on the board.');
  assert.match(areaIn(skGames(20, { clk: 0 }), 'time').line, /level with your opponents on the clock, and never lost on time in 20 games/);
  assert.equal(t.level, 'weak');
  assert.ok(t.rating < areaIn(skGames(20, { clk: -0.2 }), 'time').rating, 'losing on time costs extra');
});

test('profile: no move times, no clock rating', () => {
  const t = areaIn(skGames(20, { op: 50 }), 'time');
  assert.equal(t.rating, null);
  assert.match(t.line, /move times/);
});

test('profile: a vector with every area, plus the weakest and strongest', () => {
  const p = skillProfile(skGames(30, { clk: -0.4, tac: [2, 2], safe: [3, 20], pos: [70, 20], op: 50 }), []);
  assert.deepEqual(Object.keys(p.vector), AREAS.map((a) => a.key));
  assert.equal(p.weakest.key, 'time');
  assert.equal(p.strongest.key, 'tactics');
  assert.equal(p.rated, p.areas.filter((a) => a.rating != null).length);
});

test('profile: the scale text says who you are compared with', () => {
  assert.match(scaleText(skillProfile(skGames(5, { op: 50 }), [])), /players of your own rating/);
  assert.match(scaleText(skillProfile(games(5), [])), /typical club players, because these games carry no ratings/);
});

test('profile: a few games are marked as an early estimate and stay near 50', () => {
  const few = areaIn(skGames(4, { conv: 1 }), 'converting'), many = areaIn(skGames(200, { conv: 1 }), 'converting');
  assert.ok(few.early && few.trust < EARLY);
  assert.ok(few.rating > 50 && few.rating < 65, String(few.rating));
  assert.ok(!many.early && many.rating > 90, String(many.rating));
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

test('plan: losing on time leads to Your clock, after the habit', () => {
  const f = { key: 'clock', advice: 'Keep a reserve.', puzzles: [] };
  assert.deepEqual(trainingPlan(f).steps.map((s) => s.key), ['habit', 'drill', 'check']);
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
