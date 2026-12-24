// Picking up an update: which versions a page names (js/fresh.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { versionOf, RESTING } from '../js/fresh.js';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
test('the real page names a version for every script and the style sheet', () => {
  const v = versionOf(html);
  assert.match(v, /js\/app\.js\?v=/); assert.match(v, /js\/fresh\.js\?v=/); assert.match(v, /css\/app\.css\?v=/);
});
test('the same page is the same version, a changed script is not', () => {
  assert.equal(versionOf(html), versionOf(`${html} `));
  assert.notEqual(versionOf(html), versionOf(html.replace(/js\/store\.js\?v=\w+/, 'js/store.js?v=00000000')));
});
test('a page that is not the site has no version', () => {
  for (const x of ['', '<h1>404</h1>', '<title>Hotel Wi-Fi</title>']) assert.equal(versionOf(x), '');
});
test('pages where something is played or typed never reload under you', () => {
  for (const v of ['train', 'endgames', 'survival', 'masters', 'threats', 'finish', 'lines', 'game', 'analysis', 'import', 'settings', 'account']) assert.ok(!RESTING.includes(v), v);
});
