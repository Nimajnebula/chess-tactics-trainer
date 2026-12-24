// Phones: sizes come from the screen you can see, and the notch and the home indicator have their room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const phones = css.slice(css.indexOf('/* ---------- Phones: fitted to the screen you can see'));

test('the page reaches the edges of the screen, so env() has the notch and the home indicator', () => {
  assert.match(html, /name="viewport" content="[^"]*viewport-fit=cover"/);
});
test('phone sizes use svh, never vh, which counts the room behind Safari\'s toolbars', () => {
  assert.ok(phones.length > 1000);
  assert.doesNotMatch(phones.replace(/\/\*[^]*?\*\//g, ''), /[\d.]vh\b/);
  assert.match(phones, /--scr: calc\(100svh/);
});
test('the menu, the pages and the toast keep clear of the home indicator', () => {
  assert.match(phones, /--tabs: calc\(52px \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(phones, /\.side nav \{ padding: 0 0 env\(safe-area-inset-bottom, 0px\)/);
  assert.match(phones, /\.toast \{ bottom: calc\(var\(--tabs\)/);
  assert.match(phones, /main \{ padding-bottom: calc\(var\(--tabs\)/);
});
test('the header and the board pages keep clear of the notch', () => {
  assert.match(phones, /min-height: calc\(52px \+ var\(--notch\)\); padding: var\(--notch\) 20px 0/);
  assert.match(phones, /main \{ padding-top: calc\(2px \+ var\(--notch\)\)/);
});
test('dragging a piece in Safari never selects text', () => {
  assert.match(phones, /\.board \{ -webkit-user-select: none; -webkit-touch-callout: none; \}/);
});

test('every page top with a short line for phones also has the long one, and only one of them shows', () => {
  const slims = [...html.matchAll(/(<\/span>)?<span class="slim">([^<]+)<\/span>/g)];
  assert.ok(slims.length >= 5);
  for (const m of slims) { assert.ok(m[1], `"${m[2]}" follows its long line`); assert.ok(m[2].length <= 80, m[2]); }
  assert.match(css, /^\.slim \{ display: none; \}$/m);
  assert.match(css, /^  \.wide \{ display: none; \} \.slim \{ display: inline; \}$/m);
});
test('a board left open on another page does not hide the site\'s name on this one', () => {
  for (const m of css.matchAll(/:root:has\(([^{]*?):not\(\[hidden\]\)\)[^{,]*(\.side| main)\b/g)) assert.match(m[1], /^(\.view:not\(\[hidden\]\) > |#view-)/, m[0]);
  assert.match(phones, /\.view:not\(\[hidden\]\) > :is\(#m-study, #eg-play, #fs-play, #th-play, #ol-play, #gm-play\):not\(\[hidden\]\)\) \.side/);
});
test('Your games: a game that is not analyzed yet is one row with its button on a phone', () => {
  const view = readFileSync(new URL('../js/review-view.js', import.meta.url), 'utf8');
  assert.match(view, /gl-new/);
  assert.match(phones, /\.gl-row:has\(\.gl-new\) \{ grid-template-columns: 58px minmax\(0, 1fr\) auto; \}/);
  assert.match(phones, /\.gl-row \.gl-new \{ display: none; \}/);
});
test('what was just tapped is not underlined on a phone, but a link that always is stays so', () => {
  const touch = phones.slice(phones.indexOf('@media (hover: none)'), phones.indexOf('@media (max-width: 860px)'));
  assert.match(touch, /\.txt:not\(\.u\)[^{]*:hover[^{]*\{ text-decoration: none; \}/);
});
