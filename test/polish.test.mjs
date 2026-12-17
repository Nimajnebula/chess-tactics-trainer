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

test('phones get a More button and a sheet with the five other pages', () => {
  assert.match(html, /<button type="button" class="nav-more" id="nav-more" aria-expanded="false" aria-controls="more-sheet">/);
  const sheet = html.slice(html.indexOf('id="more-sheet"'), html.indexOf('</div>', html.indexOf('id="more-sheet"')));
  assert.deepEqual([...sheet.matchAll(/data-view="(\w+)"/g)].map((m) => m[1]), ['openings', 'masters', 'import', 'account', 'how']);
  for (const v of ['openings', 'masters', 'import', 'account', 'how']) assert.match(html, new RegExp(`href="#${v}" data-view="${v}" class="nav-extra"`));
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
