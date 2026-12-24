// Browser test for the first visit (account, link, import) and the account parts of Settings: linking a Chess.com account (its new game becomes a
// puzzle), creating an account and signing in on a second device against a pretend Supabase
// project (test/fake-supabase.mjs), and signing out.
// Run: node test/e2e-account.mjs   (needs playwright and Chrome; starts python's http.server on :8769)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fakeSupabase } from './fake-supabase.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8769', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL0 = 'http://127.0.0.1:8769/';

const pgn = '[Event "Live Chess"]\n[Site "Chess.com"]\n[White "TestUser"]\n[Black "Rival"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5 0-1';
const month = new Date();
const archive = `https://api.chess.com/pub/player/testuser/games/${month.getUTCFullYear()}/${String(month.getUTCMonth() + 1).padStart(2, '0')}`;
const sb = fakeSupabase();
const cors = { 'access-control-allow-origin': '*' };

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

async function newDevice(browser) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'sb_publishable_test';" }));
  await page.route('https://demo.supabase.co/**', (r) => sb.route(r));
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    if (url.includes('/pub/titled/')) return route.fulfill({ json: { players: [] }, headers: cors });
    if (url.endsWith('/pub/player/testuser')) return route.fulfill({ json: { username: 'testuser', name: 'Test User' }, headers: cors });
    if (url.endsWith('/archives')) return route.fulfill({ json: { archives: [archive] }, headers: cors });
    if (url === archive) return route.fulfill({ json: { games: [{ url: 'https://www.chess.com/game/live/1', uuid: 'u1', pgn, rules: 'chess', time_class: 'blitz', end_time: Math.floor(Date.now() / 1000) - 3600,
      white: { username: 'TestUser', result: 'resigned' }, black: { username: 'Rival', result: 'win' } }] }, headers: cors });
    return route.fulfill({ status: 404, json: { message: 'not found' }, headers: cors });
  });
  await page.route('https://lichess.org/**', (route) => route.fulfill({ status: 404, json: { error: 'Not found' }, headers: cors }));
  return { context, page, errors };
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  /* ---------- Device 1: link Chess.com ---------- */
  const one = await newDevice(browser);
  const page = one.page;
  await page.goto(URL0);
  await page.waitForSelector('#fp-board [data-sq="c4"]');
  check(page.url().endsWith('#account') && await page.locator('#c-form').count() === 0, 'a first visit opens on a position to play, not on a form');
  await page.click('#fp-acts a[href="#account/link"]');
  await page.waitForSelector('.setup .acct-sites form');
  check(await page.evaluate(() => document.activeElement?.tagName) === 'H1', 'a new step moves the focus to its heading');
  check(await page.isDisabled('.setup-next button'), 'Skip to my games goes to linking without an account, and Continue waits for a username');
  await page.goto(URL0 + '#settings');
  await page.waitForSelector('#acct-sites form[data-site="chesscom"]');
  check(await page.isVisible('#acct-cloud a[href="#account/create"]') && await page.isHidden('#set-delete'), 'signed out, Settings offers an account and no Delete account');
  check(await page.textContent('#me-link') === 'Settings' && await page.locator('#me-link.on').count() === 1, 'Settings is in the top corner');

  await page.fill('#acct-sites form[data-site="lichess"] input', 'ab cd');
  await page.click('#acct-sites form[data-site="lichess"] button');
  await page.waitForSelector('#acct-sites form[data-site="lichess"] .err');
  check(/2 to 30/.test(await page.textContent('#acct-sites form[data-site="lichess"] .err')), 'a username with a space is refused');
  await page.fill('#acct-sites form[data-site="lichess"] input', 'nobody');
  await page.click('#acct-sites form[data-site="lichess"] button');
  await page.waitForFunction(() => /No Lichess player/.test(document.querySelector('#acct-sites form[data-site="lichess"] .err')?.textContent || ''));
  check(true, 'an unknown Lichess player is refused');

  await page.fill('#acct-sites form[data-site="chesscom"] input', 'https://www.chess.com/member/TestUser');
  await page.click('#acct-sites form[data-site="chesscom"] button');
  await page.waitForSelector('#acct-sites .linked[data-site="chesscom"]');
  check((await page.textContent('#acct-sites .linked[data-site="chesscom"] b')).trim() === 'testuser', 'a profile link links the Chess.com account');
  await page.waitForFunction(() => /1 new game analyzed/.test(document.getElementById('acct-status')?.textContent || ''), null, { timeout: 90000 });
  check(true, 'the new game was checked: ' + (await page.textContent('#acct-status')).trim());
  const n = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(n >= 1, `its puzzles were saved (${n})`);
  check(await page.isVisible('#sync-toast'), 'a note offers to train them');
  await page.screenshot({ path: '/tmp/e2e-account-linked.png' });

  /* ---------- Create an account: the puzzles go up ---------- */
  await page.click('#acct-cloud a[href="#account/create"]');
  await page.fill('#c-email-in', 'ben@example.com');
  await page.fill('#c-pass', '123');
  await page.click('#c-up');
  await page.waitForFunction(() => /6 characters/.test(document.getElementById('c-msg')?.textContent || ''));
  check(true, 'a short password is refused');
  await page.fill('#c-pass', 'secret1');
  check(await page.inputValue('#c-email-in') === 'ben@example.com', 'the email stays typed');
  await page.click('#c-up');
  await page.waitForFunction(() => ['', '#home'].includes(location.hash));
  check(true, 'with an account already linked, creating one goes to the site');
  await page.goto(URL0 + '#account');
  await page.waitForFunction(() => location.hash === '#settings');
  check(true, 'from then on the account button opens Settings');
  await page.waitForSelector('#c-email');
  check((await page.textContent('#c-email')) === 'ben@example.com', 'signed in after creating the account');
  await page.waitForFunction(() => /Last saved (just now|1 minute ago)/.test(document.getElementById('acct-cloud').textContent));
  const uid = [...sb.users.values()][0].id;
  check(sb.tables.user_puzzles.filter((r) => r.user_id === uid).length === n, 'every puzzle is saved to the account');
  check(sb.tables.user_profiles[0]?.data.accounts?.chesscom?.user === 'testuser', 'the linked account is saved to the account');
  check(!JSON.stringify(sb.tables).includes('secret1'), 'the password is never stored with the data');
  await page.screenshot({ path: '/tmp/e2e-account-signed-in.png' });

  /* ---------- Device 2: sign in, everything comes along ---------- */
  const two = await newDevice(browser);
  await two.page.goto(URL0 + '#account/create');
  await two.page.waitForSelector('#c-form');
  await two.page.fill('#c-email-in', 'ben@example.com');
  await two.page.click('[data-mode="in"]');
  check(await two.page.inputValue('#c-email-in') === 'ben@example.com' && await two.page.getAttribute('#c-pass', 'autocomplete') === 'current-password', 'switching to Sign in keeps the email');
  await two.page.fill('#c-email-in', 'ben@example.com');
  await two.page.fill('#c-pass', 'wrong12');
  await two.page.click('#c-in');
  await two.page.waitForFunction(() => /do not match/.test(document.getElementById('c-msg')?.textContent || ''));
  check(true, 'a wrong password is refused');
  await two.page.fill('#c-pass', 'secret1');
  await two.page.click('#c-in');
  await two.page.waitForFunction(() => ['', '#home'].includes(location.hash));
  await two.page.goto(URL0 + '#settings');
  await two.page.waitForSelector('#acct-sites .linked[data-site="chesscom"]');
  check(true, 'the linked Chess.com account came along');
  const n2 = await two.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(n2 === n, `the puzzles came along (${n2})`);
  await two.page.goto(URL0 + '#library');
  check((await two.page.textContent('#l-stats')).includes(String(n)), 'Your puzzles counts them: ' + (await two.page.textContent('#l-stats')).replace(/\s+/g, ' ').trim());
  await two.page.goto(URL0 + '#settings');

  // Solve progress on device 2 reaches device 1.
  await two.page.evaluate(async () => {
    const store = await import('./js/store.js');
    store.record(store.all()[0].id, true);
  });
  await two.page.waitForFunction(() => !JSON.parse(localStorage.getItem('tactics-trainer.v1')).dirty?.p || !Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).dirty.p).length, null, { timeout: 15000 });
  check(sb.tables.user_puzzles.some((r) => r.data.solved === 1), 'a solved puzzle is saved a few seconds later');
  await page.click('#c-sync');
  await page.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).some((p) => p.solved === 1));
  check(true, 'Sync now brings it to the first device');

  /* ---------- Sign out ---------- */
  await two.page.click('#c-signout');
  await two.page.waitForSelector('#acct-cloud a[href="#account/sign-in"]');
  check(/Signed out/.test(await two.page.textContent('#acct-cloud')), 'signed out');
  const left = await two.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(left === 0, 'signing out leaves no puzzles in that browser');
  check(await two.page.isVisible('#acct-sites form[data-site="chesscom"]'), 'nor the linked account');
  check(sb.tables.user_puzzles.length === n, 'the account still has them');

  // Reopening device 1 later: still signed in, nothing new to check yet.
  await page.reload();
  await page.goto(URL0 + '#settings');
  await page.waitForSelector('#c-email');
  check(true, 'still signed in after reopening the site');

  // On a phone the page fits.
  await page.setViewportSize({ width: 390, height: 844 });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  check(wide <= 390, `no sideways scrolling on a phone (${wide}px)`);
  await page.screenshot({ path: '/tmp/e2e-account-phone.png', fullPage: true });

  /* ---------- Delete the account ---------- */
  await page.click('[data-theme-pick="dark"]');
  // A puzzle shared while signed in goes up under the account; one another player shared is not theirs.
  sb.shared.push({ id: 900, fen: 'another player', owner: null, created_at: new Date().toISOString() });
  await page.evaluate(() => {
    localStorage.setItem('tactics-trainer.share', '1');
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    for (const p of Object.values(s.puzzles)) p.added = Date.now();
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
  });
  await page.goto(URL0 + '#home'); await page.reload();
  for (let i = 0; i < 50 && sb.shared.length < 2; i++) await page.waitForTimeout(100);
  check(sb.shared.length > 1 && sb.shared.slice(1).every((r) => r.owner === [...sb.users.values()][0].id), 'puzzles shared while signed in are noted as this account\'s');
  await page.goto(URL0 + '#settings');
  await page.click('#del-open');
  check(/1 saved game/.test(await page.textContent('#del-what')), 'the dialog says what goes: ' + await page.textContent('#del-what'));
  await page.click('#del-go');
  check(/Type delete/.test(await page.textContent('#del-error')) && sb.users.size === 1, 'nothing is deleted without typing delete');
  await page.fill('#del-word', 'Delete');
  sb.noDelete = true;
  await page.click('#del-go');
  await page.waitForFunction(() => /not turned on/.test(document.getElementById('del-error').textContent));
  check(sb.users.size === 1 && await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length) === n, 'a database without the delete function: nothing is lost, here or there');
  sb.noDelete = false;
  await Promise.all([page.waitForEvent('load'), page.click('#del-go')]);
  await page.waitForSelector('#c-form');
  check(sb.users.size === 0 && Object.values(sb.tables).every((t) => !t.length), 'the account and every row in it are gone');
  check(sb.shared.length === 1 && sb.shared[0].id === 900, 'and the puzzles it shared, but nobody else\'s');
  check(await page.evaluate(() => Object.keys(localStorage).filter((k) => k !== 'tactics-trainer.theme' && (localStorage.getItem(k) || '').length > 200).length === 0 && !localStorage.getItem('tactics-trainer.session')), 'and gone from this browser');
  check(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'the dark theme stays, from the first paint');

  /* ---------- The whole first visit, on a phone ---------- */
  check(await page.$$eval('nav a', (as) => as.length === 5 && as.every((a) => a.textContent.trim() && a.getClientRects().length)), 'the phone tab bar has its five names');
  await page.fill('#c-email-in', 'new@example.com');
  await page.fill('#c-pass', 'secret2');
  await page.click('#c-up');
  await page.waitForSelector('.setup form[data-site="chesscom"]');
  await page.fill('.setup form[data-site="chesscom"] input', 'TestUser');
  await page.click('.setup form[data-site="chesscom"] button');
  await page.waitForSelector('.setup .linked');
  await page.click('.setup-next a.primary');
  await page.waitForSelector('#setup-go');
  await page.check('[name="first-games"][value="10"]', { force: true });
  check(/Import 10 games/.test(await page.textContent('#setup-go')), 'the import button says how many games');
  await page.click('#setup-go');
  await page.waitForFunction(() => /puzzles? from your own games/.test(document.querySelector('.setup h1')?.textContent || ''), null, { timeout: 90000 });
  check(await page.locator('.setup-found .mini').count() >= 1, 'the first import shows the puzzles it found');
  check(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'and fits a phone');
  await page.click('.setup-next a.primary');
  await page.waitForSelector('#p-hint');
  check(true, 'and the first one opens on Train');

  check(!one.errors.length && !two.errors.length, 'no page errors: ' + [...one.errors, ...two.errors].join(' | '));
} catch (err) {
  console.error(err);
  ok = false;
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'ALL PASSED' : 'SOME CHECKS FAILED');
process.exit(ok ? 0 : 1);
