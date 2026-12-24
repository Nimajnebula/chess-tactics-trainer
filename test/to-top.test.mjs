// To the top of the page, also on an iPhone that is just growing its toolbar back (js/to-top.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { toTop, stayHere, AGAIN_MS } from '../js/to-top.js';

function phone({ touch = true } = {}) {
  const w = { scrollY: 500, went: [], timers: new Map(), on: {}, n: 0,
    scrollTo(x, y) { w.went.push(y); w.scrollY = y; },
    matchMedia: () => ({ matches: touch }),
    setTimeout(f, ms) { w.timers.set(++w.n, { f, ms }); return w.n; }, clearTimeout(id) { w.timers.delete(id); },
    addEventListener(k, f) { w.on[k] = f; }, removeEventListener(k) { delete w.on[k]; },
    visualViewport: { addEventListener(k, f) { w.on[`vv-${k}`] = f; }, removeEventListener(k) { delete w.on[`vv-${k}`]; } },
    run() { for (const [id, t] of [...w.timers].sort((a, b) => a[1].ms - b[1].ms)) if (w.timers.delete(id)) t.f(); } };
  return w;
}

test('on a computer it is one plain scroll', () => {
  const w = phone({ touch: false });
  toTop(w);
  assert.deepEqual([w.went, w.timers.size, Object.keys(w.on)], [[0], 0, []]);
});
test('on a phone it goes there again, one pixel down and back, then leaves nothing behind', () => {
  const w = phone();
  toTop(w); w.run();
  assert.deepEqual(w.went, [0, ...AGAIN_MS.flatMap(() => [1, 0])]);
  assert.deepEqual([w.timers.size, Object.keys(w.on)], [0, []]);
});
test('and when the toolbar changes the size of the screen', () => {
  const w = phone();
  toTop(w); w.scrollY = 40; w.on['vv-resize']();
  assert.equal(w.scrollY, 0);
  assert.deepEqual(w.went, [0, 1, 0]);
  stayHere();
});
test('a finger on the page stops it', () => {
  const w = phone();
  toTop(w); w.on.touchstart(); w.scrollY = 30; w.run();
  assert.deepEqual([w.went, w.scrollY], [[0], 30]);
});
test('a page that opens further down stays there', () => {
  const w = phone();
  toTop(w); w.scrollY = 700; w.run();
  assert.equal(w.scrollY, 700);
  toTop(w); stayHere(); w.scrollY = 50; w.run();
  assert.equal(w.scrollY, 50);
});
test('a second call replaces the first', () => {
  const w = phone();
  toTop(w); const n = w.timers.size; toTop(w);
  assert.equal(w.timers.size, n);
  stayHere();
});
