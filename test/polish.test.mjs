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
  assert.match(look, /--light-sq: #e6e9f1;\n  --dark-sq: #98a4bf;/);
  assert.match(html, /family=Zalando\+Sans\+Expanded/);
});

test('the stat cards are one strip with dividers', () => {
  assert.match(css, /\.stats \{ gap: 0;/);
  assert.match(css, /\.stat \+ \.stat \{ border-left: 1px solid var\(--line\); \}/);
});

test('the board is bare squares: no frame, and no extra card around it', () => {
  assert.match(css, /\.board-wrap \{ padding: 0; background: none; border: 0;/);
  assert.match(css.slice(css.lastIndexOf('Winning Side (Ben')), /\.walnut, \.setup-fig \.mini \{ margin: 0; padding: 0; border: 0; outline: 0;/);
});

test('seven pages and your own link are the whole menu, the same on a phone', () => {
  const nav = html.slice(html.indexOf('<nav aria-label="Main">'), html.indexOf('</nav>'));
  assert.deepEqual([...nav.matchAll(/data-view="(\w+)">(\w+)</g)].map((m) => [m[1], m[2]]),
    [['home', 'Today'], ['train', 'Train'], ['endgames', 'Endgames'], ['survival', 'Survival'], ['analysis', 'Games'], ['practice', 'Practice'], ['you', 'You']]);
  assert.match(html, /<a class="me" id="me-link" href="#settings" data-view="settings">/);
  assert.doesNotMatch(html + app, /more-sheet|nav-more/);
});

test('on a phone the seven pages are words along the bottom', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /\.side nav \{ position: fixed; z-index: 20; inset: auto 0 0 0; display: flex; gap: 0; padding: 0 2px env\(safe-area-inset-bottom\);/);
  assert.match(look, /env\(safe-area-inset-bottom\)/);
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

test('Your puzzles, Unfinished wins, Threats, Masters and Openings are the Practice pages', () => {
  const subs = [...html.matchAll(/<div class="subnav" role="navigation" aria-label="Practice">(.*?)<\/div>/g)];
  assert.equal(subs.length, 5);
  for (const [, inner] of subs) assert.deepEqual([...inner.matchAll(/data-sub="(\w+)"/g)].map((m) => m[1]), ['practice', 'library', 'finish', 'threats', 'masters', 'lines']);
  assert.match(app, /library: 'practice', scorecard: 'you', masters: 'practice', finish: 'practice', lines: 'practice', threats: 'practice'/);
});

test('Endgames and Survival are pages of their own: in the menu, with no tabs of another page', () => {
  for (const v of ['endgames', 'survival']) {
    const start = html.indexOf(`id="view-${v}"`);
    assert.doesNotMatch(html.slice(start, html.indexOf('</header>', start)), /subnav/, v);
    assert.doesNotMatch(app, new RegExp(`\\b${v}: '(practice|you)'`), v);
    assert.doesNotMatch(html, new RegExp(`data-sub="${v}"`), v);
  }
});

test('the Scorecard is one of the You pages, and every You page has the same tabs', () => {
  const subs = [...html.matchAll(/<div class="subnav" role="navigation" aria-label="You">(.*?)<\/div>/g)].map(([, inner]) => [...inner.matchAll(/data-sub="(\w+)"/g)].map((m) => m[1]));
  assert.ok(subs[0].includes('scorecard'));
  assert.equal(subs.length, subs[0].length);
  for (const s of subs) assert.deepEqual(s, subs[0]);
});

test('Move of the day lives on Practice, not beside the board', () => {
  const page = html.slice(html.indexOf('id="view-practice"'), html.indexOf('</section>', html.indexOf('id="view-practice"')));
  assert.match(page, /id="potw"/);
  assert.equal(html.match(/id="potw"/g).length, 1);
});

test('Strengths & weaknesses links to the scorecard instead of holding it', () => {
  const js = readFileSync(new URL('../js/weaknesses-view.js', import.meta.url), 'utf8');
  assert.match(js, /href="#scorecard"/);
  assert.doesNotMatch(js, /<table class="stack score">/);
});

// Cleaner pass (v3), from the Figma mockup.
test('text over the bar is drawn as the difference, so it reads on both colors', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /\[data-winbar\] :is\(\.side \.brand :is\(\.mark, span\), \.side nav,[^{]*\) \{ color: #fff; mix-blend-mode: difference; \}/);
});

test('the page you are on is the bold word, and section tabs are underlined in their text color', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /nav a\.on, \.side \.me\.on \{ font-weight: 700; \}/);
  assert.match(look, /\.subnav a\.on \{ color: var\(--ink\); font-weight: 700; box-shadow: inset 0 -3px 0 currentColor; \}/);
});

test('Train is the puzzle, the board and the evaluation: no strip of other puzzles', () => {
  const panel = html.slice(html.indexOf('<aside class="panel">'), html.indexOf('</aside>'));
  assert.match(panel, /id="puzzle-card"/);
  assert.doesNotMatch(html + css, /\bup-?next/);
});

test('no label above a title: only the tabs of the section', () => {
  assert.doesNotMatch(html, /class="eyebrow"/);
  for (const v of ['library', 'scorecard', 'masters', 'lines', 'profile', 'week', 'openings', 'friends']) {
    const start = html.indexOf(`id="view-${v}"`);
    assert.match(html.slice(start, html.indexOf('<h1', start)), /class="subnav"/, v);
  }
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
  assert.match(css, /:root:not\(\.ready\) #view-home > :not\(\.head\), :root:not\(\.ready\) #t-stats, :root:not\(\.ready\) #view-home:not\(\[hidden\]\) ~ \.foot \{ visibility: hidden; animation: tt-reveal 0s 3s forwards; \}/);
  assert.match(css, /@keyframes tt-reveal \{ to \{ visibility: visible; \} \}/);
});

test('one card style: 16px corners and the softer shadow', () => {
  const last = css.slice(css.lastIndexOf('Cleaner pass (v3'));
  assert.match(last, /--r: 16px;/);
  assert.match(last, /\.home-train, \.home \.potw-card, \.potw-card, \.sc-focus, \.how, \.form \{ border-radius: var\(--r\); \}/);
});

test('Today has no grid of links: every report is a word in the menu or a tab', () => {
  assert.doesNotMatch(html + css + app, /home-links|hl-piece/);
  for (const v of ['week', 'scorecard', 'openings']) assert.match(html, new RegExp(`<a href="#${v}" data-sub="${v}"`), v);
  assert.match(html, /<a href="#masters" data-sub="masters"/);
  for (const v of ['endgames', 'survival']) assert.match(html, new RegExp(`<a href="#${v}" data-view="${v}"`), v);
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

test('the board and both columns share one size, so they end on the same line', () => {
  const look = css.slice(css.lastIndexOf('Winning Side (Ben'));
  assert.match(look, /--bd: round\(down, min\(100vh - 160px, 100vw - 2 \* var\(--pad\) - 660px\), 8 \* var\(--px, 1px\)\);/);
  assert.match(look, /#view-train \.panel \{[^}]*min-height: var\(--bd\); \}/);
  assert.match(look, /#view-train \.more \{[^}]*min-height: var\(--bd\);/);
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
