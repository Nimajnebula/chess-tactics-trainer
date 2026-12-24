// The site's own web address, in a real browser: what someone sees at the old address, their
// puzzles arriving at the new one, and creating an account when emails have to be confirmed.
// Two ports stand in for the two addresses.
// Run: node test/e2e-move.mjs   (needs playwright and Chrome; python's http.server on :8841 and :8842)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fakeSupabase } from './fake-supabase.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const servers = [8841, 8842].map((p) => spawn('python3', ['-m', 'http.server', String(p), '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' }));
await new Promise((r) => setTimeout(r, 900));
const OLD = 'http://127.0.0.1:8841/', NEW = 'http://127.0.0.1:8842/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
const NOW = Date.now(), id = 'chesscom:Me0#13';
const STATE = JSON.stringify({ analysed: {}, games: {}, lastImport: null, autoCheck: false, days: ['2026-12-20'],
  puzzles: { [id]: { id, gameId: 'chesscom:Me0', site: 'Chess.com', date: NOW, user: 'Me', opponent: 'Rival', userColor: 'w', ply: 12, moveNo: 18, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, box: 2, due: 0, attempts: 3, solved: 2, added: NOW } } });

async function open({ sb = null, home = NEW, noPopup = false, state = null, viewport = { width: 1280, height: 860 } } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(([old, s, np]) => {
    if (s && location.href.startsWith(old) && !localStorage.getItem('tactics-trainer.v1')) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    if (np) window.open = () => null;
  }, [OLD, state, noPopup]);
  await ctx.route('**/js/address.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: `export const HOME = '${home}'; export const OLD_HOMES = ['${OLD}'];` }));
  if (sb) await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'k';" }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => (sb ? sb.route(r) : r.fulfill({ contentType: 'application/json', body: '[]' })));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  const page = await ctx.newPage();
  const shot = async (p, name) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  return { ctx, page, shot };
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.v1') || '{}'));

try {
  /* ---------- No new address yet ---------- */
  {
    const { ctx, page } = await open({ home: '', state: { 'tactics-trainer.v1': STATE } });
    await page.goto(`${OLD}#home`);
    await page.waitForSelector('#t-title');
    check(page.url().startsWith(OLD) && await page.locator('#moving').count() === 0, 'until there is a new address, the site is as it was');
    await ctx.close();
  }
  /* ---------- Nothing saved ---------- */
  {
    const { ctx, page } = await open();
    await page.goto(`${OLD}#masters`);
    await page.waitForURL(`${NEW}#masters`);
    await page.waitForSelector('#m-games button, #m-games a');
    check(true, 'with nothing saved, an old link goes straight to the same page at the new address');
    await ctx.close();
  }
  /* ---------- Puzzles saved in this browser ---------- */
  {
    const { ctx, page, shot } = await open({ state: { 'tactics-trainer.v1': STATE, 'tactics-trainer.theme': 'dark', 'tactics-trainer.masters.v1': '{"g":1}' } });
    await page.goto(`${OLD}#library`);
    await page.waitForSelector('#mv-go');
    check(await page.locator('.side nav').count() === 0 && /127\.0\.0\.1:8842/.test(await page.textContent('#moving')), 'with puzzles saved, the old address says where the site is now');
    await shot(page, 'move-ask');
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('#mv-go')]);
    await page.waitForFunction(() => /Everything has moved/.test(document.querySelector('#moving h1')?.textContent || ''));
    await tab.waitForURL(`${NEW}#library`);
    await tab.waitForFunction(() => document.querySelector('#lib-list')?.children.length > 0, null, { timeout: 8000 });
    const s = await saved(tab);
    check(s.puzzles[id].solved === 2 && s.puzzles[id].box === 2 && s.days[0] === '2026-12-20', 'one click, and the puzzles, their progress and the streak are at the new address');
    check(await tab.evaluate(() => localStorage.getItem('tactics-trainer.theme') === 'dark' && localStorage.getItem('tactics-trainer.masters.v1') === '{"g":1}'), 'so are the settings and the progress on Masters');
    check(Object.keys((await saved(page)).puzzles).length === 1, 'the old copy is left where it was');
    await shot(page, 'move-done');
    await page.goto('about:blank');
    await page.goto(`${OLD}#train`);
    await page.waitForURL(`${NEW}#train`);
    check(true, 'from then on the old address goes straight to the new one');
    await ctx.close();
  }
  /* ---------- Signed in ---------- */
  {
    const sb = fakeSupabase();
    const session = await (await sb.fetch('https://demo.supabase.co/auth/v1/signup', { method: 'POST', headers: { apikey: 'k' }, body: JSON.stringify({ email: 'ben@example.com', password: 'secret1' }) })).json();
    const { ctx, page } = await open({ sb, state: { 'tactics-trainer.v1': STATE, 'tactics-trainer.session': JSON.stringify({ ...session, expires_at: NOW + 3600000 }) } });
    await page.goto(OLD);
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('#mv-go')]);
    await tab.waitForURL((u) => !u.search && u.href.startsWith(NEW));
    await tab.goto(`${NEW}#settings`);
    await tab.waitForSelector('#c-email');
    check(await tab.textContent('#c-email') === 'ben@example.com', 'someone signed in is still signed in at the new address');
    check(await page.evaluate(() => localStorage.getItem('tactics-trainer.session')) === null, 'and no longer at the old one');
    await ctx.close();
  }
  /* ---------- The browser blocks the new tab ---------- */
  {
    const { ctx, page, shot } = await open({ noPopup: true, state: { 'tactics-trainer.v1': STATE } });
    await page.goto(OLD);
    await page.click('#mv-go');
    await page.waitForSelector('#mv-copy');
    await page.click('#mv-copy');
    await page.waitForFunction(() => /Copied|below/.test(document.getElementById('mv-said').textContent));
    await shot(page, 'move-backup');
    const text = await page.inputValue('#mv-text');
    await page.goto(`${NEW}#settings`);
    await page.click('#b-box summary');
    await page.fill('#b-text', text);
    await page.click('#b-restore');
    check((await saved(page)).puzzles[id]?.solved === 2, 'when the new tab is blocked, a copied backup brings the puzzles over');
    await ctx.close();
  }
  /* ---------- Nobody else can hand things over ---------- */
  {
    const { ctx, page } = await open();
    await page.goto(`${NEW}?moving=1#home`);
    await page.waitForURL(`${NEW}#home`);
    await page.waitForSelector('#t-title');
    check(true, 'the hand-over address opened by itself is just the site');
    await ctx.close();
  }
  /* ---------- Phone ---------- */
  {
    const { ctx, page, shot } = await open({ state: { 'tactics-trainer.v1': STATE }, viewport: { width: 375, height: 700 } });
    await page.goto(OLD);
    await page.waitForSelector('#mv-go');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page fits a phone');
    await shot(page, 'move-phone');
    await ctx.close();
  }

  /* ---------- Confirming an email ---------- */
  {
    const sb = fakeSupabase({ confirmEmail: true });
    const { ctx, page, shot } = await open({ sb, home: '' });
    await page.goto(`${OLD}#account/create`);
    await page.fill('#c-email-in', 'new@example.com');
    await page.fill('#c-pass', 'secret1');
    await page.click('#c-up');
    await page.waitForSelector('#c-again');
    check(/new@example\.com/.test(await page.textContent('#c-msg')) && sb.mails.length === 1, 'a new account is told which address the confirmation email went to');
    await shot(page, 'confirm-email');
    await page.click('#c-again');
    await page.waitForFunction(() => /Sent again/.test(document.getElementById('c-msg')?.textContent || ''));
    check(sb.mails.length === 2, 'the email can be sent again');
    await page.fill('#c-pass', 'secret1');
    await page.click('#c-in');
    await page.waitForFunction(() => /has not been confirmed/.test(document.getElementById('c-msg')?.textContent || ''));
    check(await page.isVisible('#c-again'), 'signing in too early says why, with the email one click away');
    sb.users.get('new@example.com').confirmed = true;
    await page.goto('about:blank');
    await page.goto(`${OLD}#access_token=x&type=signup`);
    await page.waitForFunction(() => /Your email is confirmed/.test(document.getElementById('c-msg')?.textContent || ''));
    check(!page.url().includes('access_token') && await page.locator('#c-again').count() === 0, 'the link in the email leads to signing in');
    await page.fill('#c-email-in', 'new@example.com');
    await page.fill('#c-pass', 'secret1');
    await page.click('#c-in');
    await page.waitForSelector('.setup form[data-site="chesscom"]');
    check(true, 'and then the account works');
    await page.evaluate(() => localStorage.clear());
    await page.goto('about:blank');
    await page.goto(`${OLD}#account/create`);
    await page.fill('#c-email-in', 'new@example.com');
    await page.fill('#c-pass', 'secret1');
    await page.click('#c-up');
    await page.waitForFunction(() => /already an account/.test(document.getElementById('c-msg')?.textContent || ''));
    check(sb.mails.length === 2, 'signing up again with a confirmed address says to sign in, instead of promising an email');
    await ctx.close();
  }
  check(errors.length === 0, `no errors on any page ${errors.join(' | ')}`);
} catch (e) { check(false, e.stack); } finally {
  await browser.close();
  servers.forEach((s) => s.kill());
}
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
