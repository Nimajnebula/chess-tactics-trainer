import test from 'node:test';
import assert from 'node:assert/strict';
import { scorecard, rateText } from '../js/scorecard.js';

const P = (key, name, missed, allowed, extra = {}) => ({ key, name, missed, allowed, missedIds: Array.from({ length: missed }, (_, i) => `${key}m${i}`), allowedIds: Array.from({ length: allowed }, (_, i) => `${key}a${i}`), ...extra });
const patterns = [P('pin', 'Pins', 3, 0), P('fork', 'Forks', 0, 4), P('skewer', 'Skewers', 0, 0), P('mate', 'Checkmates', 1, 1)];
const tactics = [{ key: 'pin', found: 1 }, { key: 'fork', found: 4 }, { key: 'mate', found: 3 }];

test('rows leave out tactics that never came up', () => {
  const s = scorecard(patterns, tactics);
  assert.deepEqual(s.rows.map((r) => r.key).sort(), ['fork', 'mate', 'pin']);
});
test('rows are sorted by how often the tactic came up', () => {
  assert.deepEqual(scorecard(patterns, tactics).rows.map((r) => r.key), ['fork', 'mate', 'pin']);
});
test('spot rate is found out of found plus missed', () => {
  const s = scorecard(patterns, tactics);
  assert.equal(s.rows.find((r) => r.key === 'pin').rate, 0.25);
  assert.equal(s.rows.find((r) => r.key === 'fork').rate, 1);
  assert.equal(s.rows.find((r) => r.key === 'mate').rate, 0.75);
});
test('totals add up and give an overall spot rate', () => {
  const t = scorecard(patterns, tactics).totals;
  assert.deepEqual({ ...t, rate: Math.round(t.rate * 100) }, { found: 8, missed: 4, allowed: 5, rate: 67 });
});
test('focus lists what cost you most, at most three', () => {
  const f = scorecard(patterns, tactics).focus.map((r) => r.key);
  assert.deepEqual(f, ['fork', 'pin', 'mate']);
});
test('focus ties go to the weaker spot rate', () => {
  const s = scorecard([P('a', 'A', 2, 0), P('b', 'B', 2, 0)], [{ key: 'a', found: 5 }, { key: 'b', found: 0 }]);
  assert.equal(s.focus[0].key, 'b');
});
test('best tactic needs two finds and has the top spot rate', () => {
  assert.equal(scorecard(patterns, tactics).best.key, 'fork');
  assert.equal(scorecard([P('pin', 'Pins', 0, 0)], [{ key: 'pin', found: 1 }]).best, null);
});
test('practice ids come through for missed and allowed', () => {
  const pin = scorecard(patterns, tactics).rows.find((r) => r.key === 'pin');
  assert.deepEqual(pin.missedIds, ['pinm0', 'pinm1', 'pinm2']);
});
test('no data gives an empty card', () => {
  const s = scorecard([], []);
  assert.deepEqual([s.rows, s.focus, s.best, s.totals.rate], [[], [], null, null]);
});
test('rateText', () => {
  assert.equal(rateText({ rate: null }), '–');
  assert.equal(rateText({ rate: 2 / 3 }), '67%');
});

test('a tactic you mostly miss is not called your best', () => {
  const s = scorecard([P('hanging', 'Free pieces', 7, 4)], [{ key: 'hanging', found: 2 }]);
  assert.equal(s.focus[0].key, 'hanging');
  assert.equal(s.best, null);
});
