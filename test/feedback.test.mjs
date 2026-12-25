// The Feedback button (js/feedback.js): what is sent, and how.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { feedbackRow, sendFeedback, deviceText, feedbackDialog, MAX_MESSAGE } from '../js/feedback.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cfg = { url: 'https://db.test', key: 'sb_publishable_x' };
const answers = (...statuses) => { const calls = []; return { calls, fetchFn: async (url, init) => { calls.push({ url, ...init }); return { ok: statuses[0] < 300, status: statuses.length > 1 ? statuses.shift() : statuses[0] }; } }; };

test('a message is trimmed, and what is missing is left empty', () => {
  assert.deepEqual(feedbackRow({ message: '  Hi \n', name: ' ' }), { message: 'Hi', name: null, page: null, position: null, device: null });
});
test('nothing sent is longer than the database allows', () => {
  const long = 'x'.repeat(5000), row = feedbackRow({ message: long, name: long, page: long, position: long, device: long });
  const sql = read('supabase/feedback.sql');
  for (const [k, v] of Object.entries(row)) {
    const max = +sql.match(new RegExp(`^  ${k} .*?(?:<= |and )(\\d+)\\)`, 'm'))[1];
    assert.equal(v.length, max, k);
  }
  assert.equal(row.message.length, MAX_MESSAGE);
});
test('the device line has the window size and the browser', () => {
  assert.equal(deviceText({ userAgent: 'Firefox' }, { innerWidth: 390, innerHeight: 844 }), '390x844, Firefox');
});
test('signed out it goes with the public key alone, and asks for nothing back', async () => {
  const f = answers(201);
  await sendFeedback(cfg, { message: 'Hi' }, f);
  assert.equal(f.calls[0].url, 'https://db.test/rest/v1/feedback');
  assert.equal(f.calls[0].headers.Authorization, undefined);
  assert.equal(f.calls[0].headers.Prefer, 'return=minimal');
  assert.deepEqual(JSON.parse(f.calls[0].body), { message: 'Hi' });
});
test('signed in, the sign-in goes along', async () => {
  const f = answers(201);
  await sendFeedback(cfg, {}, { ...f, token: 'at' });
  assert.equal(f.calls[0].headers.Authorization, 'Bearer at');
});
test('a sign-in that ran out does not lose the message', async () => {
  const f = answers(401, 201);
  let n = 0;
  await sendFeedback(cfg, {}, { token: 'old', fetchFn: async (u, i) => { f.calls.push(i); return n++ ? { ok: true, status: 201 } : { ok: false, status: 401 }; } });
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].headers.Authorization, undefined);
});
test('a refused message is an error, never a silent loss', async () => {
  for (const status of [404, 429, 500]) await assert.rejects(sendFeedback(cfg, {}, answers(status)), new RegExp(String(status)));
  await assert.rejects(sendFeedback(null, {}));
});
test('the form says what goes with the message, and has one main button', () => {
  assert.match(feedbackDialog, /the page you were on, the position if that was Puzzles, your browser and, if you are signed in, your account/);
  assert.equal(feedbackDialog.match(/class="primary"/g).length, 1);
  assert.match(read('js/settings-view.js'), /<button type="button" class="set-fb" data-feedback><b>Send feedback<\/b>/);
});
test('Settings shows the row only where there is somewhere to send it, and no click elsewhere opens the form', () => {
  assert.match(read('js/settings-view.js'), /dataset\.canWrite \? '<button/);
  assert.match(read('js/feedback.js'), /if \(!cfg\) return;[^]*dataset\.canWrite = 'on'/);
  assert.doesNotMatch(read('js/feedback.js'), /dataset\.feedback/); // <html data-feedback> would make every click one on the button
});
