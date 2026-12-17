// The Masters gallery draws each game's small board once and reuses it.
import test from 'node:test';
import assert from 'node:assert/strict';

// masters-view.js touches the page when it is used, not when it is imported, so a bare
// document stub is enough to load it here.
globalThis.document ??= { getElementById: () => null, addEventListener() {} };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { thumb } = await import('../js/masters-view.js');
const { CLASSICS } = await import('../js/masters.js');

test('a classic game gets a 64-square board at its first turning point', () => {
  const html = thumb(CLASSICS[0]);
  assert.equal((html.match(/class="ms/g) || []).length, 64);
});

test('the second call returns the same board without reading the game again', () => {
  const g = CLASSICS[1];
  const a = thumb(g);
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) thumb(g);
  assert.equal(thumb(g), a);
  assert.ok(performance.now() - t0 < 50, 'cached boards come back fast');
});

test('different games get different boards', () => {
  assert.notEqual(thumb(CLASSICS[0]), thumb(CLASSICS[2]));
});

test('an added game with the same id but a different PGN is drawn afresh', () => {
  const pgn1 = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6';
  const pgn2 = '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5';
  const a = thumb({ id: 'x', pgn: pgn1, keys: [] });
  const b = thumb({ id: 'x', pgn: pgn2, keys: [] });
  assert.notEqual(a, b);
});
