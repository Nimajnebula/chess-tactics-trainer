// Every update loads fresh files: index.html names each script and the style sheet by a version
// made from its contents (tools/versions.mjs). Run `node tools/versions.mjs` after changing js/ or css/.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stamp, moduleFiles, versioned, importMap } from '../tools/versions.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;

test('index.html is up to date: run `node tools/versions.mjs` after changing js/ or css/', () => {
  assert.equal(stamp(html), html);
});
test('every module has a versioned address in the import map', () => {
  for (const f of moduleFiles()) assert.equal(map[`./${f}`], `./${versioned(f)}`, f);
  assert.equal(Object.keys(map).length, moduleFiles().length);
});
test('the vendored chess library is versioned too', () => assert.ok(map['./js/vendor/chess.js']?.startsWith('./js/vendor/chess.js?v=')));
test('the app script and the style sheet are versioned', () => {
  assert.match(html, /<script type="module" src="js\/app\.js\?v=[0-9a-f]{8}"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="css\/app\.css\?v=[0-9a-f]{8}">/);
});
test('the import map comes before the app script, as browsers require', () => {
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('src="js/app.js'));
});
test('every relative import in js/ points at a module in the map', () => {
  for (const f of moduleFiles()) {
    const src = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    for (const [, spec] of src.matchAll(/(?:^|\n)\s*(?:import|export)[^'"\n]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const target = new URL(spec, `https://x/${f}`).pathname.slice(1);
      assert.ok(map[`./${target}`], `${f} imports ${spec}`);
    }
  }
});
test('a changed file gets a new version', () => {
  const v = versioned('js/app.js');
  assert.match(v, /^js\/app\.js\?v=[0-9a-f]{8}$/);
  assert.equal(versioned('js/app.js'), v, 'the same contents give the same version');
  assert.notEqual(versioned('js/store.js').split('=')[1], v.split('=')[1]);
});
test('stamp adds an import map to a page that has none', () => {
  const bare = '<link rel="stylesheet" href="css/app.css">\n<script type="module" src="js/app.js"></script>';
  const out = stamp(bare);
  assert.ok(out.includes(importMap()));
  assert.match(out, /src="js\/app\.js\?v=/);
  assert.match(out, /href="css\/app\.css\?v=/);
  assert.equal(stamp(out), out, 'stamping twice changes nothing');
});
test('app.js starts each page on its own, so one failure leaves the rest working', () => {
  const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  for (const name of ['initMasters', 'wireOpenings', 'wireYou', 'wireSettings', 'wireScorecard']) {
    assert.match(app, new RegExp(`safely\\('[\\w ]+', ${name}\\)`), name);
  }
  assert.match(app, /safely\('Endgames', \(\) => initEndgames\(/);
  assert.match(app, /safely\('Account', \(\) => initAccount\(/);
  assert.match(app, /safely\('Analysis', \(\) => initReview\(/);
});
