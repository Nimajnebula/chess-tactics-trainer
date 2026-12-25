// Notes you closed stay closed (js/closed.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isClosed, setClosed } from '../js/closed.js';
const storage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('a closed note stays closed until it is opened again, each on its own', () => {
  const s = storage();
  assert.equal(isClosed('check', s), false);
  setClosed('check', true, s);
  assert.equal(isClosed('check', s), true);
  assert.equal(isClosed('connect', s), false);
  assert.deepEqual(JSON.parse(s.getItem('tactics-trainer.closed')), { check: true }); // the next visit knows it too
  setClosed('check', false, s);
  assert.equal(isClosed('check', s), false);
});
test('without storage it still stays closed on the open page', () => {
  const none = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  setClosed('connect', true, none);
  assert.equal(isClosed('connect', none), true);
  setClosed('connect', false, none);
});
test('every line of a check goes through the note that can be closed', () => {
  const src = readFileSync(new URL('../js/account-view.js', import.meta.url), 'utf8');
  const sync = src.slice(src.indexOf('export async function runSync'), src.indexOf('function setStatus'));
  assert.equal((sync.match(/\btoast\(/g) || []).length, 1);
});
