// The You page (js/you-view.js), the Settings groups (js/settings-view.js) and the names of the pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ??= { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {}, style: { setProperty() {} } } };
const { weeklyShares, youTabs } = await import('../js/you-view.js');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = read('index.html'), app = read('js/app.js');
const NOW = new Date(2026, 11, 24, 15).getTime(), DAY = 86400000;
const g = (days, result) => ({ id: `${days}${result}`, date: NOW - days * DAY, result });

test('six weeks of points, the oldest first and this week last', () => {
  const w = weeklyShares([g(0, 'win'), g(1, 'loss'), g(8, 'draw'), g(36, 'win')], NOW);
  assert.deepEqual(w.map((x) => x.back), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(w.map((x) => x.share), [100, null, null, null, 50, 50]);
  assert.deepEqual(w.map((x) => x.n), [1, 0, 0, 0, 1, 2]);
});
test('a week without games has no number, not a zero', () => assert.ok(weeklyShares([], NOW).every((w) => w.share === null && w.n === 0)));
test('games older than the six weeks are left out', () => assert.equal(weeklyShares([g(60, 'win')], NOW).reduce((s, w) => s + w.n, 0), 0));
test('the weeks follow on from each other', () => {
  const w = weeklyShares([], NOW);
  for (let i = 1; i < w.length; i++) assert.equal(w[i - 1].range.to, w[i].range.from);
});
test('the four tabs are links, and the page you are on is marked once', () => {
  const box = {}, was = document.querySelectorAll;
  document.querySelectorAll = () => [box];
  try {
    for (const v of ['profile', 'scorecard', 'openings', 'clock']) {
      youTabs(v);
      assert.deepEqual([...box.innerHTML.matchAll(/href="#(\w+)"/g)].map((m) => m[1]), ['profile', 'scorecard', 'openings', 'clock']);
      assert.deepEqual([...box.innerHTML.matchAll(/href="#(\w+)" class="on" aria-current="page"/g)].map((m) => m[1]), [v]);
    }
  } finally { document.querySelectorAll = was; }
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
