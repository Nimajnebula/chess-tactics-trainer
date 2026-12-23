// The design polish: the stylesheet parses cleanly, and the phone menu's More sheet is wired up.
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

test('the Winning side theme comes last: black, white, one yellow and wide headlines', () => {
  const look = css.slice(css.lastIndexOf('Winning side (Ben'));
  assert.ok(css.lastIndexOf('Winning side (Ben') > css.lastIndexOf('Chess book theme'));
  assert.match(look, /--bg: light-dark\(#ffffff, #0a0a12\);/);
  assert.match(look, /--signal: #ffd84a;/);
  assert.match(look, /--head-font: "Zalando Sans Expanded"/);
  assert.match(look, /--dark-sq: #9aa4bd;/);
  assert.match(html, /family=Zalando\+Sans\+Expanded/);
});

test('the stat cards are one strip with dividers', () => {
  assert.match(css, /\.stats \{ gap: 0;/);
  assert.match(css, /\.stat \+ \.stat \{ border-left: 1px solid var\(--line\); \}/);
});

test('the board is bare squares: no frame, and no extra card around it', () => {
  assert.match(css, /\.board-wrap \{ padding: 0; background: none; border: 0;/);
  assert.match(css.slice(css.lastIndexOf('Winning side (Ben')), /\.walnut, \.setup-fig \.mini \{ margin: 0; border: 0; outline: 0;/);
});

test('the Menu button opens a sheet with the five pages outside the phone bar', () => {
  assert.match(html, /<button type="button" class="nav-more" id="nav-more" aria-expanded="false" aria-controls="more-sheet">/);
  const sheet = html.slice(html.indexOf('id="more-sheet"'), html.indexOf('</div>', html.indexOf('id="more-sheet"')));
  assert.deepEqual([...sheet.matchAll(/data-view="(\w+)"/g)].map((m) => m[1]), ['masters', 'endgames', 'import', 'account', 'how']);
  for (const v of ['masters', 'endgames', 'import', 'account', 'how']) assert.match(html, new RegExp(`href="#${v}" data-view="${v}" class="nav-extra"`));
  for (const v of ['puzzles', 'you', 'analysis']) assert.doesNotMatch(html, new RegExp(`data-view="${v}" class="nav-extra"`));
});

test('the More sheet closes on a page change, a click outside and Escape', () => {
  assert.match(app, /function moreMenu\(open\)/);
  assert.match(app, /moreMenu\(false\);\n/);
  assert.match(app, /e\.key === 'Escape'\) moreMenu\(false\)/);
  assert.match(app, /closest\('#nav-more, #more-sheet'\)\) moreMenu\(false\)/);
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
  assert.match(app, /const v = VIEWS\.includes\(name\) \? name : 'home';/);
  assert.match(html, /<a href="#home" data-view="home">/);
  assert.match(html, /<a class="brand" href="#home" aria-label="The Tactics Trainer">/);
});

test('Train, Collection, Tactics scorecard and Survival share one Puzzles section', () => {
  assert.match(html, /<a href="#train" data-view="puzzles">/);
  assert.doesNotMatch(html, /data-view="train"|data-view="library"/);
  const subs = [...html.matchAll(/<div class="subnav" role="navigation" aria-label="Puzzles">(.*?)<\/div>/g)];
  assert.equal(subs.length, 4);
  for (const [, inner] of subs) assert.deepEqual([...inner.matchAll(/data-sub="(\w+)"/g)].map((m) => m[1]), ['train', 'library', 'scorecard', 'survival']);
  assert.match(app, /const PUZZLE_VIEWS = \['train', 'library', 'scorecard', 'survival'\];/);
});

test('the puzzle of the week lives on Home, not beside the board', () => {
  const home = html.slice(html.indexOf('id="view-home"'), html.indexOf('id="view-train"'));
  assert.match(home, /id="potw"/);
  assert.equal(html.match(/id="potw"/g).length, 1);
});

test('Strengths & weaknesses links to the scorecard instead of holding it', () => {
  const js = readFileSync(new URL('../js/weaknesses-view.js', import.meta.url), 'utf8');
  assert.match(js, /href="#scorecard"/);
  assert.doesNotMatch(js, /<table class="stack score">/);
});

// Cleaner pass (v3), from the Figma mockup.
test('the header is six words and a Menu', () => {
  const nav = html.slice(html.indexOf('<nav aria-label="Main">'), html.indexOf('</nav>'));
  assert.deepEqual([...nav.matchAll(/data-view="(\w+)"/g)].map((m) => m[1]),
    ['home', 'puzzles', 'you', 'analysis', 'masters', 'endgames', 'import', 'how', 'account']);
  // Desktop: six words, then Menu. Import, How it works and Account are in the menu.
  assert.match(html, /<span>Menu<\/span><\/button>/);
  const look = css.slice(css.lastIndexOf('Winning side (Ben'));
  assert.match(look, /nav a:is\(\[data-view=import\], \[data-view=how\], \[data-view=account\]\) \{ display: none; \}/);
  assert.match(look, /\.more-sheet a:is\(\[data-view=masters\], \[data-view=endgames\]\) \{ display: none; \}/);
  assert.match(look, /  nav \{ flex: 1;[^}]*mix-blend-mode: difference; \}/);
});

test('the page you are on is the bold word, and section tabs are underlined in their text color', () => {
  const look = css.slice(css.lastIndexOf('Winning side (Ben'));
  assert.match(look, /  nav a\.on \{ color: #fff; font-weight: 650; \}/); // white drawn as the difference: ink on a white page
  assert.match(look, /\.subnav a\.on \{ font-weight: 700; box-shadow: inset 0 -3px 0 currentColor; \}/);
});

test('Train is the puzzle, the board and the evaluation: no strip of other puzzles', () => {
  const panel = html.slice(html.indexOf('<aside class="panel">'), html.indexOf('</aside>'));
  assert.match(panel, /id="puzzle-card"/);
  assert.match(panel, /class="win-now sr" data-win="train"/);
  assert.doesNotMatch(html + css, /\bup-?next/);
});

test('every page header has an eyebrow or its section tabs above its title', () => {
  for (const v of ['home', 'import', 'masters', 'endgames', 'how']) {
    const start = html.indexOf(`id="view-${v}"`);
    const head = html.slice(start, html.indexOf('<h1', start));
    assert.match(head, /class="eyebrow"/, v);
  }
  for (const v of ['library', 'scorecard', 'survival', 'profile', 'weaknesses', 'openings', 'settings']) {
    const start = html.indexOf(`id="view-${v}"`);
    assert.match(html.slice(start, html.indexOf('<h1', start)), /class="subnav"/, v);
  }
});

test('the first visit shows its steps, and Analysis its title, without a label repeating it', () => {
  const start = html.indexOf('id="view-analysis"');
  assert.doesNotMatch(html.slice(start, html.indexOf('<h1', start)), /class="eyebrow"/);
  assert.match(readFileSync(new URL('../js/account-view.js', import.meta.url), 'utf8'), /<ol class="setup-steps" aria-label="Setting up">/);
});

test('Home greets you in the heading and says what is waiting underneath', () => {
  assert.match(html, /<p class="lede" id="t-sub">/);
  assert.match(app, /\$\('t-title'\)\.textContent = hi;/);
  assert.match(app, /\$\('t-sub'\)\.textContent = /);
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
  for (const v of ['weaknesses', 'scorecard', 'openings']) assert.match(html, new RegExp(`<a href="#${v}" data-sub="${v}"`), v);
  for (const v of ['analysis', 'masters', 'endgames']) assert.match(html, new RegExp(`<a href="#${v}" data-view="${v}"`), v);
});

test('Train keeps its switches in one picker and the rest of the puzzle behind Details', () => {
  const train = html.slice(html.indexOf('id="view-train"'), html.indexOf('id="view-import"'));
  const pick = train.slice(train.indexOf('<details class="pick" id="f-pick">'), train.indexOf('</details>'));
  for (const id of ['f-name', 'f-src', 'f-cat']) assert.match(pick, new RegExp(`id="${id}"`));
  assert.match(pick, /class="subnav"/);
  assert.match(train, /<button type="button" id="p-details" aria-expanded="false" aria-controls="p-about">Details<\/button>/);
  const card = app.slice(app.indexOf("$('puzzle-card').innerHTML = `<div class=\"card cat-"), app.indexOf("$('p-about').innerHTML"));
  assert.doesNotMatch(card, /siteLinks|playersHtml|ratingLine|class="count"/);
});

test('the board and both columns share one size, so they end on the same line', () => {
  assert.match(css, /:root \{ --bd: min\(100vh - 172px, 100vw - 712px\); \}/);
  assert.match(css, /#view-train \.panel \{ display: flex;[^}]*min-height: var\(--bd\); \}/);
});


test('the Masters gallery draws its first boards at once and the rest over the next frames', () => {
  const js = readFileSync(new URL('../js/masters-view.js', import.meta.url), 'utf8');
  assert.match(js, /const THUMBS_NOW = 4;/);
  assert.match(js, /'<div class="mini mwait"><\/div>'/);
  assert.match(js, /function fillThumbs\(games, current, sel\)/);
  // Both the famous games and the games from top events draw their boards this way.
  assert.match(js, /fillThumbs\(later, \(\) => gen === galleryGen, '#m-games'\)/);
  assert.match(js, /fillThumbs\(later, \(\) => gen === lib\.gen, '#m-lib-games'\)/);
  assert.match(css, /\.mini\.mwait \{ background: repeating-conic-gradient/);
});
