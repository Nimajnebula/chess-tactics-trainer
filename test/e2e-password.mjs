// A forgotten password, in a real browser against a pretend Supabase (test/fake-supabase.mjs):
// asking for the email, the link in it, the new password, old links, and a browser where someone
// else is signed in.
// Run: node test/e2e-password.mjs   (needs playwright and Chrome; starts python's http.server on :8843)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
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
const signUp = async (email, password) => (await sb.fetch('https://demo.supabase.co/auth/v1/signup', { method: 'POST', headers: { apikey: 'k' }, body: JSON.stringify({ email, password }) })).json();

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

try {
  await signUp('ben@example.com', 'secret1');
  const other = await signUp('other@example.com', 'secret2');

  const { ctx, page, go, said, shot } = await open();
  await go('#account/sign-in');
  await page.fill('#c-email-in', 'ben@example.com');
  await shot('sign-in');
  await page.click('#c-forgot');
  await page.waitForSelector('#c-send');
  check(await page.inputValue('#c-email-in') === 'ben@example.com' && await page.locator('#c-pass').count() === 0, 'Forgot your password? asks only for the email, with the one already typed');
  await page.fill('#c-email-in', 'ben');
  await page.click('#c-send');
  await said(/Type your email address/);
  check(sb.mails.length === 0, 'something that is not an address sends nothing');
  sb.noMail = true;
  await page.fill('#c-email-in', 'ben@example.com');
  await page.click('#c-send');
  await said(/cannot send email yet/);
  check(true, 'before the email service is set up, it says so');
  sb.noMail = false;
  await page.click('#c-send');
  await said(/If ben@example\.com has an account/);
  check(sb.mails.length === 1, 'the email is sent');
  await shot('forgot');

  await go(sb.mails[0].link);
  await page.waitForSelector('#c-new');
  check(!page.url().includes('access_token') && /ben@example\.com/.test(await page.textContent('.setup .lede')), 'its link leads to choosing a new password, names the account, and leaves the address bar');
  check(!(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes('ben@example'), 'and the key in the link is not saved');
  await shot('new-password');
  await page.fill('#c-pass', '123');
  await page.click('#c-new');
  await said(/at least 6 characters/);
  check(sb.users.get('ben@example.com').password === 'secret1', 'too short a password is refused');
  await page.fill('#c-pass', 'better22');
  await page.click('#c-new');
  await page.waitForFunction(() => location.hash === '#account/link');
  check(sb.users.get('ben@example.com').password === 'better22' && await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.session')).user.email) === 'ben@example.com', 'the new password is saved, and you are signed in');
  await page.reload();
  await page.goto(`${URL_}#settings`);
  await page.waitForSelector('#c-email');
  check(await page.textContent('#c-email') === 'ben@example.com', 'and still are after a reload');
  await ctx.close();

  {
    const { ctx: c2, page: p, go: g, said: s } = await open({ width: 375, height: 700 });
    await g('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    await s(/too old or was already used/);
    check(await p.isVisible('#c-send') && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'an old link leads to sending a new one, also on a phone');
    await g(sb.mails[0].link);
    await p.fill('#c-pass', 'third333');
    await p.click('#c-new');
    await s(/too old or was already used/);
    check(await p.inputValue('#c-email-in') === 'ben@example.com' && sb.users.get('ben@example.com').password === 'better22', 'a link that was used already changes nothing');
    await g('#account/new-password');
    await p.waitForSelector('#c-send');
    check(true, 'without a link there is no new password to choose');
    await c2.close();
  }
  {
    // Someone else is signed in on this computer, with a puzzle of theirs.
    const { ctx: c3, page: p, go: g } = await open();
    const puzzle = { id: 'theirs', gameId: 'x', site: 'Chess.com', user: 'Other', opponent: 'R', userColor: 'w', ply: 12, moveNo: 18, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7'], bestSan: 'Nc7+', category: 'blunder', themes: [], playedWin: 30, bestWin: 98, box: 0, due: 0, attempts: 0, solved: 0, added: 1, mt: 1 };
    await p.addInitScript(([s, z]) => {
      if (!location.href.startsWith('http') || localStorage.getItem('tactics-trainer.v1')) return;
      localStorage.setItem('tactics-trainer.session', JSON.stringify(s));
      localStorage.setItem('tactics-trainer.v1', JSON.stringify({ puzzles: { theirs: z }, games: {}, analysed: {}, autoCheck: false, cloud: { user: s.user.id, cursor: {} }, dirty: { p: { theirs: 1 }, g: {}, profile: 0 } }));
    }, [{ ...other, expires_at: Date.now() + 3600000 }, puzzle]);
    await sb.fetch('https://demo.supabase.co/auth/v1/recover', { method: 'POST', headers: { apikey: 'k' }, body: JSON.stringify({ email: 'ben@example.com' }) });
    await g(sb.mails.at(-1).link);
    await p.waitForSelector('#c-new');
    await p.fill('#c-pass', 'fourth44');
    await p.click('#c-new');
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('tactics-trainer.session') || '{}').user?.email === 'ben@example.com');
    await p.waitForFunction(() => location.hash === '#account/link');
    const ben = sb.users.get('ben@example.com').id;
    const rows = sb.tables.user_puzzles;
    check(rows.some((r) => r.id === 'theirs' && r.user_id === other.user.id) && !rows.some((r) => r.id === 'theirs' && r.user_id === ben), "someone else signed in here: their puzzles are saved to their account and do not end up in yours");
    await c3.close();
  }
  check(errors.length === 0, `no errors on any page ${errors.join(' | ')}`);
} catch (e) { check(false, e.stack); } finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
