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
