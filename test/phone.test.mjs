// The phone polish, checked in the stylesheet itself (the browser run is test/e2e-phone.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const phone = css.slice(css.indexOf('Phone polish'));
const block = () => { const i = phone.indexOf('@media (max-width: 600px)'); assert.ok(i >= 0, 'the phone block exists'); return phone.slice(i); };

test('no leftover merge-conflict markers in the stylesheet, page or scripts', () => {
  for (const [name, text] of [['css/app.css', css], ['index.html', html]]) {
    assert.doesNotMatch(text, /^(<{7}|={7}|>{7})( |$)/m, `${name} has a conflict marker`);
  }
});

test('the endgames section rule is no longer swallowed by a stray marker', () => {
  assert.match(css, /(^|[}\/]\n)#view-endgames \.head \+ div \{/);
});

test('the phone polish comes last, so it wins over the earlier passes', () => {
  assert.ok(css.lastIndexOf('Phone polish') > css.lastIndexOf('Cleaner pass'));
});

test('phone fields use 16px text so tapping one does not zoom the page', () => {
  assert.match(block(), /input:not\(\[type=checkbox\]\):not\(\[type=radio\]\), select, textarea \{ font-size: var\(--t-m\) !important; \}/);
});

test('the search box has the same border as the other fields, not the sunken browser one', () => {
  assert.match(phone, /input\[type=search\] \{[^}]*appearance: none;/);
  assert.match(phone, /input\[type=password\], input\[type=search\], select, textarea \{ border: 2px solid var\(--field\); \}/);
});

test('the Analysis picker is one column on narrow screens', () => {
  assert.match(phone, /@media \(max-width: 960px\) \{ \.rv-pick \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
});

test('the More menu dims the page behind it on phones', () => {
  assert.match(phone, /\.side:has\(\.more-sheet:not\(\[hidden\]\)\)::before \{[^}]*position: fixed; inset: 0;/);
});

test('the way back and every row are at least 44px tall to tap', () => {
  assert.match(css, /\.head \.back, \.sv \.back, \.ll-hero \.back \{[^}]*min-height: 44px;/);
  assert.match(css, /\.item, button\.item[^{]*\{[^}]*min-height: 68px;/);
});

test('boards have no frame, so on a phone the squares get all the room', () => {
  assert.match(css, /\.walnut, \.setup-fig \.mini \{ margin: 0; padding: 0; border: 0;/);
  assert.doesNotMatch(css, /\.walnut \{[^}]*padding: [1-9]/);
});

test('Train hides its page title on phones but keeps it for screen readers', () => {
  assert.match(block(), /#view-train \.head h1 \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
});

test('reviewing a game on a phone drops the long intro and puts the current move first', () => {
  assert.match(block(), /#view-analysis:has\(#rv-main:not\(\[hidden\]\)\) \.head :is\(\.eyebrow, \.lede\) \{ display: none; \}/);
  assert.match(block(), /\.rv-card > :is\(\.rv-progress, \.rv-move, \.rv-solve\) \{ order: -2; \}/);
});

test('playing an endgame or a master game on a phone starts with the board', () => {
  assert.match(block(), /#view-endgames:has\(#eg-play:not\(\[hidden\]\)\) > \.head \{ position: absolute;/);
  assert.match(block(), /#view-masters:has\(#m-study:not\(\[hidden\]\)\) > \.head \{ position: absolute;/);
  // The title, the board, what to do, then the story and the extras, and the buttons last, above the menu.
  const o = (re) => Number(css.match(re)[1]);
  const order = [o(/\.say-col \.say, [^{]*\{ --o: (\d)/), o(/\.desk, \.sv\) > :is\(\.board-wrap, \.ex-col\) \{ --o: (\d)/), o(/\.card > \*, \.sv-top > \*, \.sv-low > \*\) \{ --o: (\d)/), o(/\.desk-a > div:not\(\.day-line\) \{ --o: (\d)/), o(/\.desk > \.more, #view-train #p-more \{ --o: (\d)/), o(/\.say-col \.acts\):is\(\*, #x\) \{ --o: (\d)/)];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(new Set(order).size, order.length);
});

test('the Openings filters give "Playing as" its own row on phones', () => {
  assert.match(block(), /\.op-filters label:first-child \{ grid-column: 1 \/ -1; \}/);
});

test('the analysis depth choice spans the full row on the Import form', () => {
  assert.match(block(), /\.form \.row label:has\(#i-depth\) \{ flex-basis: 100%; \}/);
  assert.match(html, /<select id="i-depth">/);
});
