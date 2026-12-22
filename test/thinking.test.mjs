import test from 'node:test';
import assert from 'node:assert/strict';
import { THINKING, lineOrder, startThinking, timeLeft } from '../js/thinking.js';

test('the import opens with Thinking and Calculating, and shows every line once before repeating', () => {
  const order = lineOrder(() => 0.3);
  assert.deepEqual(order.slice(0, 2), ['Thinking…', 'Calculating…']);
  assert.deepEqual([...order].sort(), [...THINKING].sort());
  assert.equal(new Set(THINKING).size, THINKING.length);
  assert.ok(THINKING.includes('Learning a new opening…'));
});

test('the lines take turns, and stopping clears them', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const el = { textContent: '' };
  const stop = startThinking(el, { ms: 1000 });
  assert.equal(el.textContent, 'Thinking…');
  t.mock.timers.tick(1000);
  assert.equal(el.textContent, 'Calculating…');
  t.mock.timers.tick(1000 * (THINKING.length - 1));
  assert.equal(el.textContent, 'Thinking…');
  stop();
  t.mock.timers.tick(5000);
  assert.equal(el.textContent, '');
});

test('the time left never runs past the time limit', () => {
  const min = 60000;
  assert.equal(timeLeft({ analysed: 4, left: 96, spent: 17500, elapsed: 18000, limit: 5 * min }), 5 * min - 18000);
  assert.equal(timeLeft({ analysed: 10, left: 10, spent: 20000, elapsed: 21000, limit: 5 * min }), 20000);
  assert.equal(timeLeft({ analysed: 2, left: 10, spent: 5000, elapsed: 6000, limit: 5 * min }), null);
  assert.equal(timeLeft({ analysed: 50, left: 2, spent: 5 * min, elapsed: 5 * min + 1, limit: 5 * min }), null);
});
