// The design polish: the stylesheet parses cleanly, and the seven pages are wired up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"/g, '""');

test('every brace in the stylesheet is matched, so no rule is silently dropped', () => {
  let depth = 0;
  for (const [i, c] of [...bare].entries()) {
    if (c === '{') depth++;
    if (c === '}') { depth--; assert.ok(depth >= 0, `stray } near character ${i}`); }
  }
  assert.equal(depth, 0);
});

test('the Winning Side theme comes last: black, white, one yellow and wide headlines', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.ok(css.lastIndexOf('Winning Side (Ben') > css.lastIndexOf('Chess book theme'));
  assert.match(look, /--bg: light-dark\(#ffffff, #08080b\);/);
  assert.match(look, /--signal: #ffd644;/);
  assert.match(look, /--head-font: "Zalando Sans Expanded"/);
  assert.match(look, /--own-l: #e6e9f1; --own-d: #98a4bf;/);
  assert.match(css, /@font-face \{ font-family: 'Zalando Sans Expanded';/);
  assert.match(html, /<link rel="preload" href="fonts\/zalando-sans-expanded\.woff2/);
  assert.doesNotMatch(html + css, /fonts\.(googleapis|gstatic)/);
});

test('the numbers at the top of a page are one row, without boxes', () => {
  assert.match(css, /\.stats \{ display: flex; flex-wrap: wrap;[^}]*border: 0; background: none;/);
  assert.match(css, /\.stat, \.stat \+ \.stat \{[^}]*border: 0; background: none;/);
});

test('the board is bare squares: no frame, and no extra card around it', () => {
  assert.match(css, /\.board-wrap \{ padding: 0; background: none; border: 0;/);
  assert.match(css.slice(css.lastIndexOf('Winning Side (Ben')), /\.walnut, \.setup-fig \.mini \{ margin: 0; padding: 0; border: 0; outline: 0;/);
});

test('four words are the whole menu, the same on a phone', () => {
  const nav = html.slice(html.indexOf('<nav aria-label="Main">'), html.indexOf('</nav>'));
  assert.deepEqual([...nav.matchAll(/data-view="(\w+)"[^>]*>([\w ]+)</g)].map((m) => [m[1], m[2]]),
    [['home', 'Today'], ['practice', 'Practice'], ['analysis', 'Your games'], ['you', 'You']]);
  assert.doesNotMatch(html + app, /more-sheet|nav-more|me-link|data-menu/);
});

test('on a phone the four words are along the bottom', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /\.side nav \{ position: fixed; z-index: 20; inset: auto 0 0 0; display: flex; gap: 0;/);
  assert.match(look, /\.side nav \{ padding: 0 0 env\(safe-area-inset-bottom, 0px\); \}/);
});

test('the Analysis page explains what you get before you pick a game', () => {
  const js = readFileSync(new URL('../js/review-view.js', import.meta.url), 'utf8');
  assert.match(js, /<section class="how rv-intro"/);
  assert.match(js, /Every move graded/);
});

test('American spelling in the page text', () => {
  const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(text, /\b(colour|practise|analyse[sd]?|favourite|centre)\b/i);
});

test('Home is the first page and the default route', () => {
  assert.ok(html.indexOf('id="view-home"') < html.indexOf('id="view-train"'));
  assert.match(app, /const v = VIEWS\.includes\(name\) \? name : PARTS\[name\] \|\| 'home';/);
  assert.match(html, /<a href="#home" data-view="home">/);
  assert.match(html, /<a class="brand" href="#home">/);
});

test('the site is called Winning Side', () => {
  assert.match(html, /<title>Winning Side<\/title>/);
  assert.match(html, /<span>Winning Side<\/span><\/a>/);
  assert.doesNotMatch(html, /Tactics Trainer/);
});

const rowsOf = async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  return (await import('../js/practice-view.js')).practiceRows({});
};
test('Practice is three choices, and Puzzles has every other kind', async () => {
  const r = await rowsOf();
  assert.deepEqual(r.three.map((x) => x.title), ['Puzzles', 'Openings', 'Endgames']);
  assert.deepEqual(r.games.map((x) => x.title), ['Spot the threat', 'Unfinished wins', 'Find a puzzle']);
  assert.deepEqual(r.others.map((x) => x.title), ['At your level', 'Master games', 'Survival']);
});

test('no two ways in have the same name, and each says in a few words what it is', async () => {
  const r = await rowsOf(), all = [...r.three, ...r.games, ...r.others], names = [...all.map((x) => x.title), 'Today', 'Practice', 'Your games', 'You', 'Move of the day'];
  assert.equal(new Set(names).size, names.length);
  for (const x of all) assert.ok(x.text.length > 3 && x.text.length <= 48, x.text);
});

test('every page they lead to exists, belongs to Practice and has a way back', async () => {
  const views = app.match(/const VIEWS = \[(.*?)\]/)[1];
  const section = app.slice(app.indexOf('const SECTION'), app.indexOf('const VIEWS'));
  const r = await rowsOf();
  for (const { href } of [...r.three, ...r.games, ...r.others]) {
    const v = href.slice(1).split('/')[0];
    assert.ok(views.includes(`'${v}'`), v);
    assert.match(section, new RegExp(`\\b${v}: 'practice'`), v);
  }
  const back = { puzzles: 'practice', lines: 'practice', endgames: 'practice', masters: 'puzzles', threats: 'puzzles', finish: 'puzzles', library: 'puzzles', openings: 'lines', weaknesses: 'profile', scorecard: 'profile', clock: 'profile', ratings: 'profile', which: 'profile', friends: 'profile', settings: 'profile', how: 'settings', import: 'analysis' };
  for (const [v, to] of Object.entries(back)) {
    const at = html.indexOf(`id="view-${v}"`), head = html.slice(at, html.indexOf('<h1', at));
    assert.match(head, new RegExp(`<a class="back" href="#${to}">`), v);
  }
  assert.match(app, /daily: 'puzzles'/);
});

test('the pages have no rows of tabs any more: the menu is the one way around', () => {
  assert.doesNotMatch(html + app + css, /subnav|submenu/);
});

test('Move of the day lives on Puzzles, not beside the board', () => {
  const page = html.slice(html.indexOf('id="view-puzzles"'), html.indexOf('id="view-', html.indexOf('id="view-puzzles"') + 20));
  assert.match(page, /<h2>From other games<\/h2>[^]*id="potw"/);
  assert.equal(html.match(/id="potw"/g).length, 1);
});

test('You opens on how the week went, then one thing to work on, with one main button', () => {
  const js = readFileSync(new URL('../js/you-view.js', import.meta.url), 'utf8');
  assert.match(js, /pf-name'\)\.textContent = weekAnswer\(r\)/);
  assert.match(js, /\$\{esc\(top\.cost\.title\)\} cost you the most/);
  assert.equal(js.match(/id="pf-acts"/g).length, 1);
  assert.doesNotMatch(js, /<table/);
});

// Cleaner pass (v3), from the Figma mockup.
test('text over the bar is drawn as the difference, so it reads on both colors', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /\[data-winbar\] :is\(\.side \.brand :is\(\.mark, span\), \.side nav,[^{]*\) \{ color: #fff; mix-blend-mode: difference; \}/);
});

test('the page you are on is the bold word', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /nav a\.on \{ font-weight: 700; \}/);
});

test('Train is the puzzle, the board and the evaluation: no strip of other puzzles', () => {
  const panel = html.slice(html.indexOf('class="train"'), html.indexOf('</aside>', html.indexOf('class="train"')));
  assert.match(panel, /id="puzzle-card"/);
  assert.doesNotMatch(html + css, /\bup-?next/);
});

test('no label above a title', () => {
  assert.doesNotMatch(html, /class="eyebrow"/);
});

test('the first visit shows its steps, and Analysis its title, without a label repeating it', () => {
  const start = html.indexOf('id="view-analysis"');
  assert.doesNotMatch(html.slice(start, html.indexOf('<h1', start)), /class="eyebrow"/);
  assert.match(readFileSync(new URL('../js/account-view.js', import.meta.url), 'utf8'), /<ol class="setup-steps" aria-label="Setting up">/);
});

test('Today says how many moves are waiting, and where they come from underneath', () => {
  assert.match(html, /<h1 id="t-title">/);
  assert.match(html, /<p class="lede" id="t-sub">/);
  assert.match(app, /title = todayTitle\(set, me\(\)\);/);
  assert.match(app, /line = todayLine\(/);
});

test('Home stays hidden until the script fills it in, so nothing jumps, with a fallback reveal', () => {
  assert.match(app, /document\.documentElement\.classList\.add\('ready'\);/);
  assert.match(css, /:root:not\(\.ready\) #view-home > :not\(\.head\), :root:not\(\.ready\) #t-stats \{ visibility: hidden; animation: tt-reveal 0s 3s forwards; \}/);
  assert.match(css, /@keyframes tt-reveal \{ to \{ visibility: visible; \} \}/);
});

test('one card style: square corners', () => {
  assert.deepEqual([...css.matchAll(/--r: (\w+);/g)].map((m) => m[1]), ['0px']);
  assert.match(css, /border-radius: var\(--r\)/);
});

test('Today has no grid of links: every report is a row on You', () => {
  assert.doesNotMatch(html + css + app, /home-links|hl-piece/);
  const you = readFileSync(new URL('../js/you-view.js', import.meta.url), 'utf8');
  for (const v of ['weaknesses', 'scorecard', 'clock', 'ratings']) assert.match(you, new RegExp(`\\['${v}', '[\\w ]+'\\]`), v);
});

test('Train keeps its switches in one picker and the rest of the puzzle behind Details', () => {
  const train = html.slice(html.indexOf('id="view-train"'), html.indexOf('id="view-import"'));
  const pick = train.slice(train.indexOf('<details class="pick" id="f-pick">'), train.indexOf('</details>'));
  for (const id of ['f-name', 'f-src', 'f-cat']) assert.match(pick, new RegExp(`id="${id}"`));
  assert.match(pick, /href="#library"/);
  assert.match(train, /<button type="button" id="p-details" aria-expanded="false" aria-controls="p-about">Details<\/button>/);
  const card = app.slice(app.indexOf("$('puzzle-card').innerHTML = `<div class=\"card cat-"), app.indexOf("$('p-about').innerHTML"));
  assert.doesNotMatch(card, /siteLinks|playersHtml|ratingLine|class="count"/);
});

test('the board is as large as the window allows, and the buttons never go below it', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /--bd: round\(down, clamp\(320px, 100vh - 160px, 52vw\), 8 \* var\(--px, 1px\)\);/);
  assert.match(look, /--foot: min\([^;]*, var\(--bd\)\);/);
  assert.match(look, /\.say-col, \.today-on \{[^}]*min-height: calc\(var\(--foot\) - var\(--rest\)\);/);
});


test('the Masters gallery draws its first boards at once and the rest over the next frames', () => {
  const js = readFileSync(new URL('../js/masters-view.js', import.meta.url), 'utf8');
  assert.match(js, /const THUMBS_NOW = 4;/);
  assert.match(js, /'<div class="mini mwait"><\/div>'/);
  assert.match(js, /function fillThumbs\(games, current, sel\)/);
  // Both the famous games and the games from top events draw their boards this way.
  assert.match(js, /fillThumbs\(later, \(\) => gen === galleryGen, '#m-games'\)/);
  assert.match(js, /fillThumbs\(later, \(\) => gen === lib\.gen, '#m-lib-games'\)/);
  assert.match(css, /\.mini\.mwait \{ background: color-mix\(in srgb, var\(--light-sq\), var\(--dark-sq\)\)/);
});

// Two browser tests on one port share a server when they run at once, and the first to finish stops it for both.
test('every browser test has a port of its own', async () => {
  const { readdirSync } = await import('node:fs');
  const dir = new URL('./', import.meta.url);
  const ports = readdirSync(dir).filter((f) => /^e2e.*\.mjs$/.test(f)).map((f) => readFileSync(new URL(f, dir), 'utf8').match(/'http\.server', '(\d+)'/)?.[1]).filter(Boolean);
  assert.ok(ports.length > 30);
  assert.deepEqual(ports.filter((p, i) => ports.indexOf(p) !== i), []);
});
