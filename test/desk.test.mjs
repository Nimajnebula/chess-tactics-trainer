// One layout for every board you play on: Masters, Endgames, Unfinished wins and Spot the threat look like Train.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('css/app.css');

for (const [id, name] of [['m-study', 'masters'], ['eg-play', 'endgames'], ['fs-play', 'finish'], ['th-play', 'threats']]) {
  test(`${id} uses the shared layout, with its own chance line and a way back`, () => {
    const at = html.indexOf(`id="${id}" class="desk"`);
    assert.ok(at > 0);
    const part = html.slice(at, html.indexOf('</section>', at));
    assert.match(part, new RegExp(`class="win-now" data-win="${name}"`));
    assert.match(part, new RegExp(`<a href="#${name}" class="[^"]*back[^"]*">`));
    assert.ok(part.indexOf('desk-a') < part.indexOf('desk-b'));
  });
}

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
