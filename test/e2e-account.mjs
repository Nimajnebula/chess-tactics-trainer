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
  /* ---------- Signed out: everything to play, nothing to add ---------- */
  await page.click('#fp-acts a[href="#account/link"]');
  await page.waitForSelector('#c-form');
  check(await page.evaluate(() => document.activeElement?.tagName) === 'H1', 'a new step moves the focus to its heading');
  check(/Create your account/.test(await page.textContent('.setup h1')), 'adding your own games starts with an account');
  await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/e2e-account-create.png' });
  await page.click('.setup-skip a');
  await page.waitForSelector('#t-title');
  check(true, 'or go on playing without one');
  await page.goto(URL0 + '#masters');
  await page.waitForSelector('#m-games button, #m-games a');
  check(true, 'Masters is open to everyone');
  await page.goto(URL0 + '#import');
  check(await page.isVisible('#i-gate a[href="#account/link"]') && await page.isHidden('#i-user') && await page.isHidden('#i-go') && await page.isHidden('#i-switch'), 'Import has no username or PGN to fill in, only the way to an account');
  await page.screenshot({ path: '/tmp/e2e-account-gate.png' });
  await page.goto(URL0 + '#analysis');
  await page.waitForSelector('.rv-link a[href="#account/link"]');
  check(await page.locator('#rv-user, #rv-pgn, #rv-form').count() === 0, 'nor does Games');
  await page.goto(URL0 + '#settings/games');
  await page.waitForSelector('#acct-sites .acct-gate');
  check(await page.isHidden('#set-pgn'), 'signed out, Settings has no PGN to add');
  await page.goto(URL0 + '#settings');
  await page.waitForSelector('#acct-cloud a[href="#account/create"]');
  check(await page.isVisible('#acct-cloud a[href="#account/create"]') && await page.isHidden('#set-delete') && await page.isHidden('#set-pgn'), 'signed out, Settings offers an account, no PGN and no Delete account');
  check(await page.getAttribute('#view-settings .back', 'href') === '#profile' && await page.locator('nav a[data-view=you].on').count() === 1, 'Settings belongs to You');

  /* ---------- Create an account, then prove which chess account is yours ---------- */
  await page.click('#acct-cloud a[href="#account/create"]');
  await page.fill('#c-email-in', 'ben@example.com');
  await page.fill('#c-pass', '123');
  await page.click('#c-up');
  await page.waitForFunction(() => /6 characters/.test(document.getElementById('c-msg')?.textContent || ''));
  check(true, 'a short password is refused');
  await page.fill('#c-pass', 'secret1');
  check(await page.inputValue('#c-email-in') === 'ben@example.com', 'the email stays typed');
  await page.click('#c-up');
  await page.click('#key-done');
  await page.waitForSelector('.setup form[data-site="chesscom"]');
  check(await page.isDisabled('.setup-next button'), 'a new account connects a chess account next, and Continue waits for it');
  await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/e2e-account-connect.png' });
  const cc = '.setup form[data-site="chesscom"]';
  await page.fill(`${cc} input`, 'ab cd');
  await page.click(`${cc} button[type=submit]`);
  await page.waitForSelector(`${cc} .err`);
  check(/3 to 25/.test(await page.textContent(`${cc} .err`)), 'a username with a space is refused');
  await page.fill(`${cc} input`, 'nobody');
  await page.click(`${cc} button[type=submit]`);
  await page.click('#prove-go');
  await page.waitForFunction(() => /no Chess.com player/.test(document.querySelector('.setup form[data-site="chesscom"] .err')?.textContent || ''));
  check(true, 'an unknown player is refused');
  await page.click('[data-prove-stop]');
  let looks = 0; // at the profile, from this browser
  page.on('request', (r) => { if (/pub\/player\/testuser$/i.test(r.url())) looks++; });
  await page.fill(`${cc} input`, 'https://www.chess.com/member/TestUser');
  await page.click(`${cc} button[type=submit]`);
  await page.waitForSelector('#prove-code');
  const code = await page.textContent('#prove-code');
  check(looks === 0, 'the profile is not looked at before the code is in it (Chess.com would keep that copy)');
  check(/^WS-/.test(code) && await page.locator('.setup .linked').count() === 0, 'typing a name connects nothing: it asks for a code in that profile');
  await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/e2e-account-code.png' });
  sb.chesscom.testuser = 'Ohio';
  await page.click('#prove-go');
  await page.waitForFunction(() => /does not show your code yet/.test(document.querySelector('.setup .proving .err')?.textContent || ''));
  check(sb.connections.length === 0, 'without the code, the account is not connected');
  check(await page.isVisible('#prove-wait'), 'and the page says it keeps checking');
  await page.reload();
  await page.waitForSelector('#prove-code');
  check(await page.textContent('#prove-code') === code, 'the code is still there after a reload');
  sb.chesscom.testuser = `Ohio ${code}`;
  await page.click('#prove-go', { timeout: 3000 }).catch(() => {}); // the page keeps checking by itself, and may have connected it before the click
  await page.waitForSelector('.setup .linked[data-site="chesscom"]');
  check((await page.textContent('.setup .linked[data-site="chesscom"] b')).trim() === 'testuser' && sb.connections[0]?.user === 'testuser', 'with the code in the profile, it is connected');

  // Now its games can come in.
  await page.goto(URL0 + '#import');
  await page.waitForSelector('#i-mine .i-from');
  check(/testuser/.test(await page.textContent('#i-mine')) && await page.isVisible('#i-go') && await page.isHidden('#i-user') && await page.isHidden('#i-switch'), 'Import takes games from that account and offers no other player');
  await page.goto(URL0 + '#settings/games');
  // When the page connected the account by itself, it has gone on to check its games by itself too,
  // and another check would only say there is nothing new.
  await page.waitForFunction(() => !document.getElementById('acct-check').disabled, null, { timeout: 90000 });
  if (!/1 new game analyzed/.test(await page.textContent('#acct-status'))) await page.click('#acct-check');
  await page.waitForFunction(() => /1 new game analyzed/.test(document.getElementById('acct-status')?.textContent || ''), null, { timeout: 90000 });
  check(true, 'the new game was checked: ' + (await page.textContent('#acct-status')).trim());
  const n = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(n >= 1, `its puzzles were saved (${n})`);
  check(await page.isVisible('#sync-toast'), 'a note offers to train them');
  check(await page.locator('#acct-sites [data-unlink]').count() === 0, 'the only connected account can be changed but not removed');

  /* ---------- Lichess: sign in there and come back ---------- */
  let asked = null;
  const lichess = (answer) => page.route('https://lichess.org/oauth?**', (r) => {
    asked = new URL(r.request().url()).searchParams;
    return r.fulfill({ status: 302, headers: { location: `${asked.get('redirect_uri')}?${answer(asked)}` } });
  });
  await lichess((q) => `error=access_denied&state=${q.get('state')}`);
  await page.click('#acct-sites [data-lichess]');
  await page.waitForFunction(() => /canceled/.test(document.querySelector('.setup [data-site="lichess"] .err')?.textContent || ''));
  check(!page.url().includes('?') && sb.connections.length === 1, 'canceled on Lichess: it says so and connects nothing');
  await page.unroute('https://lichess.org/oauth?**');
  sb.lichess.liu_good = 'LichessMe';
  await lichess((q) => `code=liu_good&state=${q.get('state')}`);
  await page.click('.setup [data-lichess]');
  await page.waitForSelector('.setup .linked[data-site="lichess"]');
  check((await page.textContent('.setup .linked[data-site="lichess"] b')).trim() === 'LichessMe' && !page.url().includes('liu_good'), 'signed in on Lichess, it is connected, and the code is gone from the address');
  check(asked.get('redirect_uri') === URL0 && asked.get('code_challenge_method') === 'S256' && !asked.get('scope'), 'Lichess is asked who you are and for no permissions');
  sb.lichess.liu_theirs = 'Stranger';
  await page.goto(`${URL0}?code=liu_theirs&state=made-up`);
  await page.waitForFunction(() => /not started here/.test(document.querySelector('.setup [data-site="lichess"] .err')?.textContent || ''));
  check(!sb.connections.some((c) => c.user === 'Stranger'), 'an answer this browser never asked for is refused');
  await page.goto(URL0 + '#settings/games');
  await page.screenshot({ path: '/tmp/e2e-account-linked.png' });
  await page.click('#acct-sites [data-unlink="lichess"]');
  await page.waitForSelector('#acct-sites [data-lichess]');
  check(sb.connections.length === 1, 'with two connected, one can be disconnected');

  await page.goto(URL0 + '#account');
  await page.waitForFunction(() => location.hash === '#settings');
  check(true, 'from then on the account button opens Settings');
  await page.waitForSelector('#c-email');
  check((await page.textContent('#c-email')) === 'ben@example.com', 'signed in after creating the account');
  await page.click('#c-sync');
  await page.waitForFunction(() => { const d = JSON.parse(localStorage.getItem('tactics-trainer.v1')).dirty; return d && !Object.keys(d.p).length && !d.profile; });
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
  await two.page.goto(URL0 + '#settings/games');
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

  // A rated puzzle on each device before either has synced: both count, and open pages show it.
  await page.goto(URL0 + '#ratings');
  await two.page.goto(URL0 + '#ratings');
  const rate = (pg, solved) => pg.evaluate(async (ok) => {
    const url = JSON.parse(document.querySelector('script[type=importmap]').textContent).imports;
    const store = await import(Object.entries(url).find(([k]) => k.endsWith('/store.js'))?.[0] || './js/store.js');
    store.addRatedTry({ opp: 1500, solved: ok, day: '2026-12-24' });
  }, solved);
  await Promise.all([rate(page, true), rate(two.page, true)]);
  await page.waitForTimeout(6000);
  for (let i = 0; i < 2; i++) for (const pg of [page, two.page]) { await pg.evaluate(() => dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(600); }
  const shown = await Promise.all([page, two.page].map((pg) => pg.textContent('#pf-ratings')));
  check(shown[0] === shown[1] && /\d{3,4}\?*puzzles/.test(shown[0]), `the puzzle rating is the same on both devices, without a reload (${shown.map((t) => t.trim()).join(' and ')})`);
  await page.goto(URL0 + '#settings');
  await two.page.goto(URL0 + '#settings');

  /* ---------- Sign out ---------- */
  await two.page.click('#c-signout');
  await two.page.waitForSelector('#acct-cloud a[href="#account/sign-in"]');
  check(/Signed out/.test(await two.page.textContent('#acct-cloud')), 'signed out');
  const left = await two.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(left === 0, 'signing out leaves no puzzles in that browser');
  await two.page.goto(URL0 + '#settings/games');
  await two.page.waitForSelector('#acct-sites .acct-gate');
  check(await two.page.isVisible('#acct-sites .acct-gate') && await two.page.evaluate(() => !JSON.parse(localStorage.getItem('tactics-trainer.v1')).accounts), 'nor the linked account');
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
  await page.goto(URL0 + '#settings/look');
  await page.click('[data-theme-pick="dark"]');
  // A puzzle shared while signed in goes up under the account; one another player shared is not theirs.
  sb.shared.push({ id: 900, fen: 'another player', owner: null, created_at: new Date().toISOString() });
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    for (const p of Object.values(s.puzzles)) p.added = Date.now();
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
  });
  await page.goto(URL0 + '#home'); await page.reload();
  for (let i = 0; i < 50 && sb.shared.length < 2; i++) await page.waitForTimeout(100);
  check(sb.shared.length > 1 && sb.shared.filter((r) => r.id !== 900).every((r) => r.owner === [...sb.users.values()][0].id), 'puzzles shared while signed in are noted as this account\'s');
  await page.goto(URL0 + '#settings/account');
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
  check(await page.$$eval('nav a', (as) => as.length === 4 && as.every((a) => a.textContent.trim() && a.getClientRects().length)), 'the phone tab bar has its four words');
  await page.fill('#c-email-in', 'new@example.com');
  await page.fill('#c-pass', 'secret2');
  await page.click('#c-up');
  await page.click('#key-done');
  await page.waitForSelector('.setup form[data-site="chesscom"]');
  await page.fill('.setup form[data-site="chesscom"] input', 'TestUser');
  await page.click('.setup form[data-site="chesscom"] button');
  sb.chesscom.testuser = await page.textContent('#prove-code');
  check(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'the code step fits a phone');
  await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/e2e-account-code-phone.png' });
  await page.click('#prove-go');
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
  check(true, 'and the first one opens on Puzzles');

  /* ---------- People from before: puzzles from a typed username, with and without an account ---------- */
  const old = await newDevice(browser);
  await old.page.goto(URL0 + '#settings/games');
  const saved = { puzzles: { x: { id: 'x', gameId: 'g', category: 'blunder', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Rb1', userColor: 'w', moveNo: 20, bestWin: 100, playedWin: 50, site: 'Chess.com', user: 'TestUser', themes: [], box: 0, due: 0, attempts: 0, solved: 0, added: Date.now() } }, analysed: { g: 1 }, games: {}, accounts: { chesscom: { user: 'TestUser', linkedAt: 1 } } };
  await old.page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', JSON.stringify(s)), saved);
  let games = 0;
  old.page.on('request', (r) => { if (/\/games\//.test(r.url())) games++; });
  await old.page.reload();
  await old.page.waitForSelector('#acct-sites .acct-gate');
  check(/Your puzzles are still here/.test(await old.page.textContent('#acct-sites')), 'a browser with a typed username is told what changed');
  await old.page.goto(URL0 + '#train');
  await old.page.waitForSelector('#p-hint');
  await old.page.waitForTimeout(500);
  check(games === 0, 'its puzzles still play, and no new games are downloaded for a typed name');
  await old.page.goto(URL0 + '#account/create');
  await old.page.fill('#c-email-in', 'old@example.com');
  await old.page.fill('#c-pass', 'secret3');
  await old.page.click('#c-up');
  await old.page.click('#key-done');
  await old.page.waitForSelector('.setup form[data-site="chesscom"]');
  check(await old.page.inputValue('.setup form[data-site="chesscom"] input') === 'TestUser', 'making an account fills in the name used before');
  check(sb.tables.user_puzzles.some((r) => r.id === 'x'), 'and saves the puzzles, connected or not');
  await old.page.goto(URL0 + '#home'); await old.page.reload();
  await old.page.waitForSelector('#sync-toast a[href="#account/link"]');
  check(true, 'an account with nothing connected is reminded when the site opens');

  // Chess.com shows a saved code late: the page finds it by itself.
  const late = old.page;
  await late.click('#sync-toast a[href="#account/link"]');
  await late.waitForSelector('.setup form[data-site="chesscom"]');
  await late.clock.install();
  await late.click('.setup form[data-site="chesscom"] button[type=submit]');
  const lateCode = await late.textContent('#prove-code');
  sb.chesscom.testuser = 'Ohio';
  await late.click('#prove-go');
  await late.waitForSelector('#prove-wait');
  const before = sb.log.filter((x) => /connect_chesscom/.test(x.path)).length;
  await late.clock.runFor(61000);
  await late.waitForTimeout(300);
  check(sb.log.filter((x) => /connect_chesscom/.test(x.path)).length === before + 1 && await late.isVisible('#prove-code'), 'a minute later it looks again, and waits on');
  await late.goto(URL0 + '#train');
  sb.chesscom.testuser = lateCode;
  await late.clock.runFor(61000);
  await late.waitForFunction(() => JSON.parse(localStorage.getItem('tactics-trainer.session')).chess?.length === 1);
  check(await late.evaluate(() => !localStorage.getItem('tactics-trainer.proving')), 'when Chess.com shows the code, it connects by itself, whatever page is open');

  // Or on a later visit.
  const oldId = sb.users.get('old@example.com').id;
  sb.connections.splice(sb.connections.findIndex((c) => c.user_id === oldId), 1);
  await late.evaluate(() => { localStorage.setItem('tactics-trainer.proving', 'testuser'); localStorage.setItem('tactics-trainer.prove-wait', '1'); });
  await late.reload();
  await late.waitForFunction(() => !localStorage.getItem('tactics-trainer.proving'));
  check(sb.connections.some((c) => c.user_id === oldId), 'or the next time the site opens');
  sb.connections.splice(sb.connections.findIndex((c) => c.user_id === oldId), 1);
  await late.evaluate(() => localStorage.setItem('tactics-trainer.proving', 'testuser'));
  const n0 = sb.log.filter((x) => /connect_chesscom/.test(x.path)).length;
  await late.reload();
  await late.waitForSelector('#sync-toast a[href="#account/link"]');
  check(sb.log.filter((x) => /connect_chesscom/.test(x.path)).length === n0, 'but never before the player says the code is saved');
  await late.click('#sync-toast [data-closes="connect"]');
  await late.reload();
  await late.waitForSelector('html.ready');
  await late.waitForTimeout(2500);
  check(await late.locator('#sync-toast').count() === 0, 'the reminder to connect, once closed, does not come back');

  check(!old.errors.length, 'no page errors for them: ' + old.errors.join(' | '));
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
