// Recovery keys, in a real browser against a pretend Supabase (test/fake-supabase.mjs): the key a new
// account gets, a new password with it, and a new key from Settings.
// Run: node test/e2e-password.mjs   (needs playwright and Chrome; starts python's http.server on :8843)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fakeSupabase } from './fake-supabase.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8843', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8843/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
const sb = fakeSupabase();

async function open(viewport = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'k';" }));
  await page.route('https://demo.supabase.co/**', (r) => sb.route(r));
  await page.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const go = async (hash) => { await page.goto('about:blank'); await page.goto(URL_ + hash); };
  const said = (re) => page.waitForFunction((s) => new RegExp(s).test(document.getElementById('c-msg')?.textContent || ''), re.source);
  const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  return { ctx, page, go, said, shot };
}

const KEY = /^([A-Z0-9]{4}-){4}[A-Z0-9]{4}$/;
const fill = async (p, email, key, password) => { await p.fill('#c-email-in', email); await p.fill('#c-key', key); await p.fill('#c-pass', password); await p.click('#c-reset'); };
const saved = (p) => p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));

try {
  /* ---------- A new account gets its key ---------- */
  const { ctx, page, go, shot } = await open();
  await go('#account/create');
  await page.fill('#c-email-in', 'ben@example.com');
  await page.fill('#c-pass', 'secret1');
  await page.click('#c-up');
  await page.waitForSelector('#key-text');
  const key = await page.textContent('#key-text');
  check(KEY.test(key), 'creating an account shows its recovery key');
  await shot('key');
  check(!(await saved(page)).includes(key), 'the key is not saved in the browser');
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('#key-copy');
  await page.waitForFunction(() => document.getElementById('key-said').textContent === 'Copied.');
  check(await page.evaluate(() => navigator.clipboard.readText()) === key, 'Copy copies it');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#key-save')]);
  check(readFileSync(await file.path(), 'utf8').includes(key), 'Download saves it in a file');
  await page.click('#key-done');
  await page.waitForSelector('.setup form[data-site="chesscom"]');
  check(true, 'then setting up goes on with a chess account');
  await page.goBack();
  await page.waitForSelector('#c-newkey');
  check(await page.locator('#key-text').count() === 0, 'the key is shown once: going back leads to Settings');

  /* ---------- Forgot your password? on another device ---------- */
  {
    const { ctx: c2, page: p, go: g, said: s, shot: pic } = await open({ width: 375, height: 700 });
    await g('#account/sign-in');
    await p.fill('#c-email-in', 'ben@example.com');
    await pic('sign-in');
    await p.click('#c-forgot');
    await p.waitForSelector('#c-reset');
    check(await p.inputValue('#c-email-in') === 'ben@example.com', 'Forgot your password? keeps the email already typed');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'and fits a phone');
    await pic('forgot');
    await fill(p, 'ben@example.com', '', 'better22');
    await s(/Type your recovery key/);
    await fill(p, 'ben@example.com', key, '123');
    await s(/at least 6 characters/);
    await fill(p, 'ben@example.com', 'AAAA-BBBB', 'better22');
    await s(/do not go together/);
    check(sb.users.get('ben@example.com').password === 'secret1' && await p.inputValue('#c-email-in') === 'ben@example.com', 'without the right key nothing changes, and the email stays typed');
    sb.noKeys = true;
    await fill(p, 'ben@example.com', key, 'better22');
    await s(/not turned on/);
    sb.noKeys = false;
    await fill(p, 'ben@example.com', key.toLowerCase(), 'better22');
    await p.waitForSelector('#key-text');
    const next = await p.textContent('#key-text');
    check(sb.users.get('ben@example.com').password === 'better22' && KEY.test(next) && next !== key, 'the right key sets the new password and shows the next key');
    check(await p.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.session')).user.email) === 'ben@example.com', 'and signs you in');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the key fits a phone');
    await pic('next-key');

    /* ---------- Settings: a new key, for accounts from before too ---------- */
    await g('#settings/account');
    await p.waitForSelector('#c-newkey');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Settings fits a phone');
    sb.noKeys = true;
    await p.click('#c-newkey');
    await p.waitForFunction(() => /not turned on/.test(document.getElementById('acct-msg')?.textContent || ''));
    await pic('settings');
    sb.noKeys = false;
    await p.click('#c-newkey');
    await p.waitForSelector('#key-text');
    check(await p.textContent('#key-text') !== next && !(await p.textContent('.setup')).includes('Step '), 'Settings makes a new key');
    await p.click('#key-done');
    await p.waitForSelector('#c-newkey');
    check(true, 'and goes back to Settings');
    await c2.close();
  }

  /* ---------- Signing in fails right after the change ---------- */
  {
    const { ctx: c3, page: p, go: g, said: s } = await open();
    const now = [...sb.keys.values()][0];
    let down = true;
    await p.route('**/auth/v1/token?grant_type=password', (r) => (down ? r.fulfill({ status: 500, body: '{}' }) : r.fallback()));
    await g('#account/forgot');
    await fill(p, 'ben@example.com', now, 'third333');
    await s(/Your password is changed/);
    down = false;
    await p.fill('#c-pass', 'third333');
    await p.click('#c-in');
    await p.waitForSelector('#key-text');
    check(await p.textContent('#key-text').then((k) => k.replace(/-/g, '')) === [...sb.keys.values()][0], 'if signing in fails after the change, the form asks again, and the next key is still shown');
    await c3.close();
  }

  /* ---------- Before supabase/recovery.sql is run ---------- */
  {
    const { ctx: c4, page: p, go: g } = await open();
    sb.noKeys = true;
    await g('#account/create');
    await p.fill('#c-email-in', 'early@example.com');
    await p.fill('#c-pass', 'secret1');
    await p.click('#c-up');
    await p.waitForSelector('.setup form[data-site="chesscom"]');
    check(true, 'without the script, creating an account still works');
    await c4.close();
  }
  await ctx.close();
  check(errors.length === 0, `no errors on any page ${errors.join(' | ')}`);
} catch (e) { check(false, e.stack); } finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
