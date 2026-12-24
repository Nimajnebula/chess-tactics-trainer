import test from 'node:test';
import assert from 'node:assert/strict';
import { scorecard, tacticsAnswer, rowText } from '../js/scorecard.js';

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
test('a row says what happened in words', () => {
  assert.equal(rowText({ found: 10, missed: 29, allowed: 2 }), 'You found 10 of 39. Played on you twice.');
  assert.equal(rowText({ found: 0, missed: 0, allowed: 1 }), 'Played on you once.');
  assert.equal(rowText({ found: 1, missed: 0, allowed: 0 }), 'You found 1 of 1.');
});
test('the page opens with the answer: what you miss, or what is played on you', () => {
  const at = (missed, allowed, found = 1) => tacticsAnswer(scorecard([P('hanging', 'Free (hanging) pieces', missed, allowed)], [{ key: 'hanging', found }]));
  assert.deepEqual(at(3, 1), { title: 'You miss free pieces more than anything else', text: 'You had 4 chances at a tactic and took 1.' });
  assert.equal(at(1, 3).title, 'Free pieces are played on you more than anything else');
  assert.equal(at(0, 0).title, 'You found every tactic');
  assert.equal(at(0, 0).text, 'You had 1 chance at a tactic and took 1.');
  assert.match(tacticsAnswer(scorecard([P('fork', 'Other forks (queen, bishop, rook, pawn)', 3, 0)], [])).title, /^You miss forks more/);
});

test('a tactic you mostly miss is not called your best', () => {
  const s = scorecard([P('hanging', 'Free pieces', 7, 4)], [{ key: 'hanging', found: 2 }]);
  assert.equal(s.focus[0].key, 'hanging');
  assert.equal(s.best, null);
});
