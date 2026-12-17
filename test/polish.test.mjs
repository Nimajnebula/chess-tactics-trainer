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

test('the header is felt green with a brass mark for the current page', () => {
  assert.match(css, /--felt: #0e2c21/);
  assert.match(css, /\.side \{ background: linear-gradient\(180deg, var\(--felt-hi\), var\(--felt\)\)/);
  assert.match(css, /nav a\.on \{[^}]*var\(--brass-hi\)/);
});

test('the stat cards are one strip with dividers', () => {
  assert.match(css, /\.stats \{ gap: 0;/);
  assert.match(css, /\.stat \+ \.stat \{ border-left: 1px solid var\(--line\); \}/);
});

test('the board sits in the walnut frame with no extra card around it', () => {
  assert.match(css, /\.board-wrap \{ padding: 0; background: none; border: 0;/);
});

test('phones get a More button and a sheet with the six other pages', () => {
  assert.match(html, /<button type="button" class="nav-more" id="nav-more" aria-expanded="false" aria-controls="more-sheet">/);
  const sheet = html.slice(html.indexOf('id="more-sheet"'), html.indexOf('</div>', html.indexOf('id="more-sheet"')));
  assert.deepEqual([...sheet.matchAll(/data-view="(\w+)"/g)].map((m) => m[1]), ['openings', 'masters', 'endgames', 'import', 'account', 'how']);
  for (const v of ['openings', 'masters', 'endgames', 'import', 'account', 'how']) assert.match(html, new RegExp(`href="#${v}" data-view="${v}" class="nav-extra"`));
  for (const v of ['train', 'library', 'analysis', 'weaknesses']) assert.doesNotMatch(html, new RegExp(`data-view="${v}" class="nav-extra"`));
});

test('the More sheet closes on a page change, a click outside and Escape', () => {
  assert.match(app, /function moreMenu\(open\)/);
  assert.match(app, /moreMenu\(false\);\n/);
  assert.match(app, /e\.key === 'Escape'\) moreMenu\(false\)/);
  assert.match(app, /closest\('#nav-more, #more-sheet'\)\) moreMenu\(false\)/);
});

test('the Analysis page explains what you get before you pick a game', () => {
  const js = readFileSync(new URL('../js/review-view.js', import.meta.url), 'utf8');
  assert.match(js, /<aside class="how rv-intro">/);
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
  assert.match(html, /<a class="brand" href="#home">/);
});

test('Train, Collection and Tactics scorecard share one Puzzles section', () => {
  assert.match(html, /<a href="#train" data-view="puzzles">/);
  assert.doesNotMatch(html, /data-view="train"|data-view="library"/);
  const subs = [...html.matchAll(/<div class="subnav"[^>]*>(.*?)<\/div>/g)];
  assert.equal(subs.length, 3);
  for (const [, inner] of subs) assert.deepEqual([...inner.matchAll(/data-sub="(\w+)"/g)].map((m) => m[1]), ['train', 'library', 'scorecard']);
  assert.match(app, /const PUZZLE_VIEWS = \['train', 'library', 'scorecard'\];/);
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
