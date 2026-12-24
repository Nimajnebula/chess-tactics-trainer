// Creating an account when emails have to be confirmed, in a real browser: the email, sending it
// again, signing in too early, the link in it, and an address that already has an account.
// Run: node test/e2e-confirm.mjs   (needs playwright and Chrome; starts python's http.server on :8841)
// SHOTS=dir also saves a screenshot there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fakeSupabase } from './fake-supabase.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8841', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8841/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
try {
  const sb = fakeSupabase({ confirmEmail: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'k';" }));
  await page.route('https://demo.supabase.co/**', (r) => sb.route(r));
  await page.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(`${URL_}#account/create`);
  await page.fill('#c-email-in', 'new@example.com');
  await page.fill('#c-pass', 'secret1');
  await page.click('#c-up');
  await page.waitForSelector('#c-again');
  check(/new@example\.com/.test(await page.textContent('#c-msg')) && sb.mails.length === 1, 'a new account is told which address the confirmation email went to');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/confirm-email.png` });
  await page.click('#c-again');
  await page.waitForFunction(() => /Sent again/.test(document.getElementById('c-msg')?.textContent || ''));
  check(sb.mails.length === 2, 'the email can be sent again');
  await page.fill('#c-pass', 'secret1');
  await page.click('#c-in');
  await page.waitForFunction(() => /has not been confirmed/.test(document.getElementById('c-msg')?.textContent || ''));
  check(await page.isVisible('#c-again'), 'signing in too early says why, with the email one click away');
  sb.users.get('new@example.com').confirmed = true;
  await page.goto('about:blank');
  await page.goto(`${URL_}#access_token=x&type=signup`);
  await page.waitForFunction(() => /Your email is confirmed/.test(document.getElementById('c-msg')?.textContent || ''));
  check(!page.url().includes('access_token') && await page.locator('#c-again').count() === 0, 'the link in the email leads to signing in');
  await page.fill('#c-email-in', 'new@example.com');
  await page.fill('#c-pass', 'secret1');
  await page.click('#c-in');
  await page.waitForSelector('.setup form[data-site="chesscom"]');
  check(true, 'and then the account works');
  await page.evaluate(() => localStorage.clear());
  await page.goto('about:blank');
  await page.goto(`${URL_}#account/create`);
  await page.fill('#c-email-in', 'new@example.com');
  await page.fill('#c-pass', 'secret1');
  await page.click('#c-up');
  await page.waitForFunction(() => /already an account/.test(document.getElementById('c-msg')?.textContent || ''));
  check(sb.mails.length === 2, 'signing up again with a confirmed address says to sign in, instead of promising an email');
  check(errors.length === 0, `no errors on any page ${errors.join(' | ')}`);
} catch (e) { check(false, e.stack); } finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
