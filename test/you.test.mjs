// The You page (js/you-view.js), the Settings groups (js/settings-view.js) and the names of the pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ??= { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {}, style: { setProperty() {} } } };
const { weeklyShares, nextPage, weekAnswer, weekWords, mostCostly, costText } = await import('../js/you-view.js');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = read('index.html'), app = read('js/app.js');
const NOW = new Date(2026, 11, 24, 15).getTime(), DAY = 86400000;
const g = (days, result) => ({ id: `${days}${result}`, date: NOW - days * DAY, result });

test('six weeks of wins, the oldest first and this week last', () => {
  const w = weeklyShares([g(0, 'win'), g(1, 'loss'), g(8, 'draw'), g(36, 'win')], NOW);
  assert.deepEqual(w.map((x) => x.back), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(w.map((x) => x.share), [100, null, null, null, 0, 50]);
  assert.deepEqual(w.map((x) => x.n), [1, 0, 0, 0, 1, 2]);
});
test('a week without games has no number, not a zero', () => assert.ok(weeklyShares([], NOW).every((w) => w.share === null && w.n === 0)));
test('games older than the six weeks are left out', () => assert.equal(weeklyShares([g(60, 'win')], NOW).reduce((s, w) => s + w.n, 0), 0));
test('the weeks follow on from each other', () => {
  const w = weeklyShares([], NOW);
  for (let i = 1; i < w.length; i++) assert.equal(w[i - 1].range.to, w[i].range.from);
});
test('each page under You ends with a row to the next one, and the last has none', () => {
  const was = document.getElementById;
  try {
    for (const [v, next] of [['weaknesses', 'scorecard'], ['scorecard', 'clock'], ['clock', 'ratings'], ['ratings', null], ['profile', null]]) {
      const box = { innerHTML: '' };
      document.getElementById = () => ({ querySelector: () => box });
      nextPage(v);
      assert.equal(box.innerHTML.match(/href="#(\w+)"/)?.[1] ?? null, next, v);
    }
  } finally { document.getElementById = was; }
});
const week = (o) => ({ n: 20, back: 0, compared: true, share: 50, before: 51, record: { n: 20, wins: 10, losses: 8, draws: 2 }, range: { from: NOW - 7 * DAY, to: NOW }, ...o });
test('You answers how it is going in words', () => {
  assert.equal(weekAnswer(week()), "You're holding steady");
  assert.equal(weekAnswer(week({ before: 40 })), "You're winning more than usual");
  assert.equal(weekAnswer(week({ before: 60 })), "You're winning less than usual");
  assert.equal(weekAnswer(week({ back: 1, before: 40 })), 'You won more than usual');
  assert.equal(weekAnswer(week({ compared: false })), 'You won 10 of 20 games and drew 2');
  assert.equal(weekAnswer(week({ n: 0 })), 'No games this week');
});
test('and in wins, losses and draws', () => {
  assert.equal(weekWords(week()), "You won 10 of 20 games this week, lost 8 and drew 2. That's 50%, and it was 51% in the month before.");
  assert.equal(weekWords(week({ before: 50, record: { n: 20, wins: 10, losses: 10, draws: 0 } })), "You won 10 of 20 games this week, lost 10. That's 50%, the same as in the month before.");
  assert.equal(weekWords(week({ before: null, n: 1, record: { n: 1, wins: 1, losses: 0, draws: 0 } })), 'You won 1 of 1 game this week, lost none.');
});

/* ---------- The one message ---------- */
const cost = (points, title = 'Missing forks') => ({ key: 'missed:fork', title, points, games: ['a'], puzzles: [] });
const rep = (costs, back = 0, record = { losses: 4, draws: 0 }) => ({ costs, back, record, fix: [], range: { from: NOW - 7 * DAY, to: NOW } });
test('You leads with the biggest cost of the week', () => {
  const m = mostCostly(rep([cost(4), cost(3)]), [], []);
  assert.equal(m.cost.points, 4);
  assert.equal(costText(m), 'The main reason in 1 of the 4 games you lost this week.');
});
test('one cause for everything says so', () => assert.equal(costText(mostCostly(rep([{ ...cost(2), games: ['a', 'b'] }], 0, { losses: 1, draws: 1 }), [], [])), 'The main reason in every game you lost or drew this week.'));
test('an earlier week says which one', () => assert.match(costText(mostCostly(rep([cost(2), cost(0.5)], 2), [], [])), /^The main reason in 1 of the 4 games you lost from December \d+ to \d+\.$/));
test('a week that cost nothing leads with the biggest cost in all your games', () => {
  const games = [{ id: 'x', date: NOW - 30 * DAY, result: 'loss' }, { id: 'y', date: NOW - 31 * DAY, result: 'win' }];
  const p = { id: 'x#1', gameId: 'x', category: 'blunder', moveNo: 5, ply: 9, fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', solution: ['e1e2'], bestWin: 60, playedWin: 20, userColor: 'w' };
  const m = mostCostly(rep([]), games, [p]);
  assert.equal(m.cost.points, 1);
  assert.equal(costText(m), 'The main reason in the one game you lost out of your last 2.');
});
test('nothing to blame, no message', () => assert.equal(mostCostly(rep([]), [{ id: 'y', date: NOW, result: 'win' }], []), null));

/* ---------- One set of sizes and colors ---------- */
test('every text size is one of the nine in the stylesheet, none under 13px', () => {
  const css = read('css/app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const sizes = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => !/\.c[rf]\b|@font-face|:root/.test(sel))
    .flatMap(([, sel, body]) => [...body.matchAll(/(?:^|[;\s])font(?:-size)?:\s*([^;]+)/g)].map((m) => [sel.trim(), m[1]]));
  assert.ok(sizes.length > 200);
  for (const [sel, v] of sizes) if (/\d(px|rem|em|vw|cqi)\b/.test(v.replace(/\/[^ ]+/, ''))) assert.fail(`${sel}: ${v}`);
  assert.ok([...css.matchAll(/--t-[\w]+: (\d+)px/g)].every((m) => +m[1] >= 13));
});
test('colors have names: only the themes, the boards and the list at the top spell them out', () => {
  const css = read('css/app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const loose = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => !/:root|data-colors|data-board/.test(sel)).flatMap(([, sel, body]) => (body.match(/#[0-9a-f]{6}\b/gi) || []).map((c) => `${sel.trim()} ${c}`));
  assert.deepEqual(loose, []);
});

/* ---------- Settings ---------- */
test('every section of Settings is in one of the five groups, and no group is empty', () => {
  const page = html.slice(html.indexOf('<div class="settings">'), html.indexOf('<dialog id="del-dialog"'));
  const groups = [...read('js/settings-view.js').matchAll(/^ {2}\['(\w+)', '[^']+', \(\) =>/gm)].map((m) => m[1]);
  assert.deepEqual(groups, ['account', 'games', 'training', 'look', 'data']);
  const used = [...page.matchAll(/<section [^>]*>/g)].map((m) => m[0].match(/data-group="(\w+)"/)?.[1]);
  assert.ok(used.every((x) => groups.includes(x)), used.join());
  for (const k of groups) assert.ok(used.includes(k), k);
});

/* ---------- Names in the browser's tab ---------- */
test('every page has its own name in the browser tab', () => {
  const views = [...app.match(/const VIEWS = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  const names = Object.fromEntries([...app.slice(app.indexOf('const PAGE_NAMES'), app.indexOf('};', app.indexOf('const PAGE_NAMES'))).matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
  for (const v of views) assert.ok(names[v], v);
  assert.equal(new Set(Object.values(names)).size, views.length);
  assert.match(app, /document\.title = `\$\{[^`]+\} \| Winning Side`/);
});

/* ---------- The board for screen readers ---------- */
test('the squares are buttons in a named group, with one stop for Tab and the arrow keys between them', () => {
  const js = read('js/board.js');
  assert.match(js, /role="button" tabindex="-1" aria-label=/);
  assert.match(js, /setAttribute\('role', 'group'\)/);
  assert.match(js, /'Chessboard'/);
  assert.match(js, /ArrowLeft: \[-1, 0\], ArrowRight: \[1, 0\], ArrowUp: \[0, 1\], ArrowDown: \[0, -1\]/);
  assert.doesNotMatch(js, /gridcell|'grid'/);
});
test('American spelling on the new pages', () => {
  for (const f of ['you-view', 'settings-view', 'profile-view', 'board']) assert.doesNotMatch(read(`js/${f}.js`), /\b(colour|practise|favourite|centre|defence|analysed)\b/i, f);
});
test('the line under "White to move" says what to do, not the same thing again', () => assert.match(app, /p\.category !== 'basic'\) \? 'Find the best move\.'/));
