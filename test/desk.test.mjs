// One layout for every board you play on: Masters, Endgames, Unfinished wins, Spot the threat and Opening practice look like Train.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('css/app.css');

for (const [id, name] of [['m-study', 'masters'], ['eg-play', 'endgames'], ['fs-play', 'finish'], ['th-play', 'threats'], ['ol-play', 'lines'], ['gm-play', 'game']]) {
  test(`${id} uses the shared layout, with its own chance line and a way back`, () => {
    const at = html.indexOf(`id="${id}" class="desk"`);
    assert.ok(at > 0);
    const part = html.slice(at, html.indexOf('</section>', at));
    assert.match(part, new RegExp(`class="win-now" data-win="${name}"`));
    assert.match(part, new RegExp(`<a (?:id="gm-back" )?href="#${name === 'game' ? 'masters' : name}" class="[^"]*back[^"]*">`));
    assert.ok(part.indexOf('desk-a') < part.indexOf('desk-b'));
  });
}

test('on every page with a board the chance heads the column of the words and the buttons', () => {
  const cols = [...html.matchAll(/class="[^"]*\bsay-col\b[^"]*">\s*<p class="win-now" data-win="(\w+)" hidden>.*?<\/p>\s*<div id="([\w-]+)"/g)].map((m) => m.slice(1).join(' '));
  assert.deepEqual(cols.sort(), ['endgames eg-say', 'finish fs-card', 'game gm-say', 'lines ol-say', 'masters m-say', 'survival sv-panel', 'threats th-card', 'train puzzle-card']);
});

test('where the words and the buttons go is said once, for all of them', () => {
  assert.equal(css.match(/--rest: calc/g).length, 1);
  assert.equal(css.match(/--foot: max/g).length, 1);
  assert.doesNotMatch(css, /--label|#ol-play(:not\(\[hidden\]\))? \{/);
  assert.match(css, /#view-endgames:has\(#eg-play\[hidden\]\) \{ --bd:/, 'only the list of endgames has a larger board');
});

test('stars, found moves and the level of an endgame have no colors of their own', () => {
  assert.match(css, /\.eg-stars i\.on, \.found i\.clean \{ background: currentColor; opacity: 1; \}/);
  assert.match(css, /\.found i\.helped \{ background: currentColor;/);
  assert.doesNotMatch(read('js/endgames-view.js'), /chip lvl/);
  assert.doesNotMatch(html.slice(html.indexOf('id="view-import"'), html.indexOf('id="view-account"')), /<li class="(missed_win|blunder|positional)"/);
});

test('the words on a list of games are big enough to read', () => {
  const list = css.slice(css.indexOf('/* ---------- Lists of games and positions'));
  assert.match(list, /\.mcard \.meta \{ color: var\(--ink\); font-size: 16px;/);
});

test('the shared layout takes its colors from the theme', () => {
  const a = css.indexOf('/* ---------- A desk'); const b = css.indexOf('/* ---------- Colors, boards and pieces');
  assert.ok(a > 0 && b > a);
  assert.deepEqual(css.slice(a, b).match(/#[0-9a-f]{6}\b/gi) || [], []);
});
