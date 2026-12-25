// What Ben's second iPhone recording showed, as far as the files can tell (the rest is in e2e-iphone.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { graphHtml, fromRecord } from '../js/game-graph.js';

const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Every rule with the @media blocks it is in: [selector, [conditions]].
function rules(text) {
  const out = [], open = []; let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') { open.push(text.slice(from, i).trim()); from = i + 1; if (!open.at(-1).startsWith('@')) out.push([open.at(-1), open.slice(0, -1)]); }
    else if (text[i] === '}') { open.pop(); from = i + 1; } else if (text[i] === ';') from = i + 1;
  }
  return out;
}
function parts(selector) {
  const out = ['']; let deep = 0;
  for (const c of selector) { if (c === '(') deep++; if (c === ')') deep--; if (c === ',' && !deep) out.push(''); else out[out.length - 1] += c; }
  return out.map((s) => s.trim());
}

test('nothing lights up under a finger: a look for :hover alone needs a mouse', () => {
  const all = rules(css).filter(([s]) => s.includes(':hover'));
  assert.ok(all.length > 60, `${all.length} rules`);
  const bad = all.filter(([s, inside]) => {
    if (inside.some((m) => m.includes('hover: hover'))) return false;
    const list = parts(s);
    // Fine outside: the same look with and without the mouse ("a, a:hover").
    return list.some((x) => x.includes(':hover') && !/:is\(\*[^)]*:hover/.test(x) && !list.includes(x.replaceAll(':hover', '')));
  }).map(([s]) => s);
  assert.deepEqual(bad, []);
});

test('a press never fades a picture of a board', () => {
  const pressed = rules(css).filter(([s, inside]) => s.includes(':active') && inside.some((m) => m.includes('hover: none')));
  assert.equal(pressed.length, 1);
  assert.match(pressed[0][0], /:not\(:has\(\.mini, \.gg\)\):active/);
});

test('numbers are never set in the font\'s table figures: they have a slashed zero', () => {
  assert.doesNotMatch(css, /tabular-nums/);
});

test('an iPhone fills the clock area only for a real box along the top, more than 10px high, in a plain color', () => {
  assert.match(css, /\.clock \{ display: block; position: fixed; z-index: 14; inset: 0 0 auto; height: max\(12px, var\(--notch\)\); background-color: var\(--side-b\)/);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /<body>\n<div class="clock" aria-hidden="true"><\/div>/); // in the page itself: a ::before isn't seen
  assert.doesNotMatch(css, /\.clock[^{]*\{[^}]*(gradient|backdrop-filter|opacity)/);
});

test('the dot of the costly move keeps inside the graph', () => {
  const g = fromRecord({ userColor: 'w', curve: [[1, 50], [2, 60]] }, { moveNo: 2, playedWin: 10 });
  assert.match(graphHtml(g), /class="gg-turn" style="left:clamp\(9px,100%,calc\(100% - 9px\)\);top:90%"/);
});
