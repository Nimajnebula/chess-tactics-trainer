// Site colors, boards and pieces: what can be picked, how it is kept, and that every theme can be read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LOOKS, LOOK_KEY, looks, setLook, lookHtml } from '../js/theme.js';

const at = (p) => new URL(`../${p}`, import.meta.url);
const css = readFileSync(at('css/app.css'), 'utf8');
const part = css.slice(css.indexOf('/* ---------- Colors, boards and pieces'));
const names = (key) => LOOKS[key].options.map(([v]) => v);
const memory = (init = {}) => { const m = { ...init }; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; }, m }; };
// The variables a choice sets: { '--signal': '#ffd644', ... }
const vars = (key, v) => {
  const rule = part.match(new RegExp(`\\[data-${key}=${v}\\] \\{([^}]*)\\}`));
  assert.ok(rule, `no rule for ${key} ${v}`);
  return Object.fromEntries([...rule[1].matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const difference = (c) => c.map((x) => 255 - x); // how css/app.css draws white text on the bar
const apart = (a, b) => Math.hypot(...rgb(a).map((x, i) => x - rgb(b)[i]));

test('with nothing picked: black and white, a matching board, Staunton pieces', () => assert.deepEqual(looks(memory()), { colors: 'mono', board: 'match', pieces: 'staunton' }));
test('a pick is kept and set on the page; the others stay as they were', () => {
  const storage = memory(), root = { dataset: {} };
  setLook('colors', 'ocean', { storage, root });
  setLook('pieces', 'merida', { storage, root });
  assert.deepEqual(looks(storage), { colors: 'ocean', board: 'match', pieces: 'merida' });
  assert.deepEqual(root.dataset, { colors: 'ocean', pieces: 'merida' });
});
test('going back to the usual look leaves nothing behind', () => {
  const storage = memory(), root = { dataset: {} };
  setLook('board', 'walnut', { storage, root });
  setLook('board', 'match', { storage, root });
  assert.deepEqual(storage.m, {});
  assert.deepEqual(root.dataset, {});
});
test('a choice that is not offered changes nothing', () => {
  const storage = memory(), root = { dataset: {} };
  setLook('colors', 'plaid', { storage, root });
  setLook('constructor', 'ocean', { storage, root });
  assert.deepEqual([storage.m, root.dataset], [{}, {}]);
});
for (const bad of ['{', 'null', '7', '{"colors":7,"board":"lava"}', '[]']) test(`a damaged choice falls back to the usual look: ${bad}`, () => assert.deepEqual(looks(memory({ [LOOK_KEY]: bad })), looks(memory())));
test('blocked storage does not break the look', () => assert.equal(looks({ getItem() { throw new Error('blocked'); } }).colors, 'mono'));
test('the page applies the look before the stylesheet loads', () => {
  const html = readFileSync(at('index.html'), 'utf8');
  assert.ok(html.indexOf(LOOK_KEY) > 0 && html.indexOf(LOOK_KEY) < html.indexOf('rel="stylesheet" href="css/app.css'));
});
test('erasing the browser after deleting an account keeps the look, like light or dark', () => assert.ok(readFileSync(at('js/store.js'), 'utf8').includes(`'${LOOK_KEY}'`)));

for (const key of Object.keys(LOOKS)) test(`${key}: every choice is a button drawn in its own look, and the picked one says so`, () => {
  const html = lookHtml(key, names(key)[1]);
  for (const v of names(key)) assert.match(html, new RegExp(`data-value="${v}" aria-pressed="${v === names(key)[1]}"><i class="look-${key}" data-${key}="${v}">`));
});
test('boards come in kinds, plain ones first, and every board is shown once', () => {
  const html = lookHtml('board', 'match');
  assert.deepEqual([...html.matchAll(/class="look-kind">([^<]+)</g)].map((m) => m[1]), ['Plain', 'Wood and stone']);
  assert.deepEqual([...html.matchAll(/data-value="([\w-]+)"/g)].map((m) => m[1]), names('board'));
  assert.equal(new Set(names('board')).size, 18);
});
test('a board preview is eight real squares, light and dark in turn', () => {
  const one = lookHtml('board', 'match').match(/<i class="look-board" data-board="slate">(.*?)<\/i><\/i>|<i class="look-board" data-board="slate">(.*?)<\/button>/)[0];
  assert.equal([...one.matchAll(/class="ms( dark)?"/g)].map((m) => (m[1] ? 'd' : 'l')).join(''), 'ldlddldl');
});
test('no checkerboard is drawn as a gradient: its edges come out crooked at 125% and 150%', () => assert.doesNotMatch(css, /repeating-conic-gradient/));
test('the first boards kept their colors', () => {
  const was = { slate: '#e6e9f1 #98a4bf', walnut: '#f0d9b5 #b58863', green: '#eeeed2 #769656', blue: '#e4edf5 #6f9ac4', gray: '#e9e9e9 #929292', rosewood: '#f3e2d6 #b0705f', purple: '#ece7f5 #9b86c6' };
  for (const [b, c] of Object.entries(was)) { const v = vars('board', b); assert.equal(`${v['--light-sq']} ${v['--dark-sq']}`, c, b); assert.ok(!v['--tex-l'], b); }
});
for (const b of names('board').slice(LOOKS.board.kinds[1][1])) test(`${b} board: both pictures exist and are small`, () => {
  const v = vars('board', b);
  for (const k of ['--tex-l', '--tex-d']) {
    const file = v[k].match(/^url\(\.\.\/(img\/boards\/[\w-]+\.webp)\)$/)[1];
    assert.ok(readFileSync(at(file)).length < 80000, file);
  }
});

for (const c of names('colors')) {
  const v = vars('colors', c);
  const light = rgb(v['--paper']), dim = rgb(v['--dim']), dark = rgb(v['--side-b']);
  test(`${c}: text drawn over the bar reads on the light, dimmed and dark side`, () => {
    for (const side of [light, dim, dark]) assert.ok(contrast(difference(side), side) >= 7, `${side}`);
  });
  test(`${c}: gray text reads on the page, cards and soft fields, light and dark`, () => {
    for (const bg of ['--paper', '--l-soft']) for (const fg of ['--l-muted', '--l-ink2']) assert.ok(contrast(rgb(v[fg]), rgb(v[bg])) >= 4.5, `${fg} on ${bg}`);
    for (const bg of ['--side-b', '--n-card', '--n-soft']) for (const fg of ['--n-muted', '--n-ink2']) assert.ok(contrast(rgb(v[fg]), rgb(v[bg])) >= 4.5, `${fg} on ${bg}`);
  });
  test(`${c}: the main button reads, and stands out from the dark side`, () => assert.ok(contrast(rgb(v['--signal']), dark) >= 7));
  test(`${c}: its accent is used by nothing else in the theme`, () => {
    for (const [k, x] of Object.entries(v)) if (k !== '--signal') assert.ok(apart(x, v['--signal']) > 60, k);
  });
}
test('no two themes share an accent', () => {
  const all = names('colors').map((c) => vars('colors', c)['--signal']);
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(apart(a, b) > 60, `${a} ${b}`)));
});

for (const b of names('board').filter((x) => x !== 'match')) test(`${b} board: the squares, the last move and a picked piece can be told apart`, () => {
  const v = vars('board', b);
  assert.ok(contrast(rgb(v['--light-sq']), rgb(v['--dark-sq'])) >= 1.9);
  assert.ok(apart(v['--light-sq'], v['--last-l']) > 35 && apart(v['--dark-sq'], v['--last-d']) > 35);
  assert.ok(apart(v['--last-l'], v['--last-d']) > 60 && apart(v['--last-d'], v['--pick']) > 45);
});

for (const p of names('pieces')) test(`${p} pieces: twelve scalable drawings, with nothing in them that runs or loads`, () => {
  const v = vars('pieces', p);
  assert.equal(Object.keys(v).length, 12);
  for (const [name, url] of Object.entries(v)) {
    const file = url.match(/^url\(\.\.\/(img\/pieces\/[\w/]+\.svg)\)$/)[1];
    assert.ok(file.endsWith(`${name.slice(2)}.svg`) && existsSync(at(file)), file);
    const svg = readFileSync(at(file), 'utf8');
    assert.match(svg, /viewBox=/);
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|\son\w+=|href="(?!#)/);
  }
});
test('every piece set is credited with its license', () => {
  const credits = readFileSync(at('img/pieces/LICENSES.md'), 'utf8');
  for (const [, label] of LOOKS.pieces.options) assert.ok(credits.includes(`## ${label}\n`), label);
  assert.doesNotMatch(credits, /BY-NC/);
});
test('the pages take their colors from the theme: no fixed black left in the site\'s own look', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'), css.indexOf('/* ---------- Colors, boards and pieces'));
  assert.doesNotMatch(look.slice(look.indexOf('\n}\n')), /#(08080b|14151f|1f2130|3a3e52)\b/);
});
