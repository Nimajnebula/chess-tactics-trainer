// Browser test for the Profile page and the Winning side look: seeds 30 saved games, checks the
// player card (headline numbers, wedge chart, style matches), the Your play tabs, and the phone layout.
// Run: node test/e2e-profile.mjs   (needs playwright and Chrome; starts python's http.server on :8779)
// SHOTS=dir also saves desktop and phone screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8779', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8779/';
const SHOTS = process.env.SHOTS;

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const ENDGAME = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40';
const now = Date.now();
const games = {};
const puzzles = {};
const OPENINGS = ['Italian Game: Giuoco Piano', 'Sicilian Defense: Najdorf Variation', 'Queen\'s Gambit Declined'];
for (let i = 0; i < 30; i++) {
  // 9 draws in 30 (30%): a drawing style. Most games reach an endgame cleanly.
  const result = i % 10 < 3 ? 'draw' : i % 10 < 7 ? 'win' : 'loss';
  games[`g${i}`] = { id: `g${i}`, site: i % 3 ? 'Chess.com' : 'Lichess', user: i % 3 ? 'Nimajnebula' : 'nimaj_li', userColor: i % 2 ? 'b' : 'w', result, how: i === 9 ? 'timeout' : '', timeClass: i % 3 ? 'blitz' : 'rapid',
    date: now - (30 - i) * 86400000, at15: 55, endgameAt: 60, curve: [[5, 50], [20, i % 4 ? 80 : 20], [40, 60]], opponent: 'Rival', myRating: (i % 3 ? 1400 : 1580) + i,
    opening: { name: OPENINGS[i % 3] }, found: i % 2 ? [{ ply: 30, moveNo: 16, san: 'Nxc7+', motifs: ['knight fork'], win: 90 }] : [], chancesMissed: 0,
    // g0 was analyzed before the skill records: it only counts in part.
    ...(i ? { sk: { v: 1, nodes: 6000, op: 55, tac: [1.6, 2], safe: [2, 25], pos: [60, 18], end: [result === 'win' ? 1 : result === 'draw' ? 0.5 : 0, 0.5], clk: 0.05, ...(i % 4 ? { conv: result === 'win' ? 1 : result === 'draw' ? 0.5 : 0 } : { def: result === 'win' ? 1 : result === 'draw' ? 0.5 : 0 }) } } : {}) };
}
for (const g of ['g0', 'g1', 'g2']) {
  puzzles[`${g}#20`] = { id: `${g}#20`, gameId: g, category: 'missed_win', moveNo: 20, ply: 38, fen: FORK, lastMove: null, solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2',
    bestWin: 90, playedWin: 50, userColor: 'w', themes: ['check', 'fork'], opponent: 'Rival', site: 'chesscom', date: now, solved: g === 'g0' ? 1 : 0 };
}
puzzles['g3#40'] = { id: 'g3#40', gameId: 'g3', category: 'blunder', moveNo: 40, ply: 78, fen: ENDGAME, lastMove: null, solution: ['d1d8'], bestSan: 'Rd8#', playedSan: 'h3',
  bestWin: 99, playedWin: 40, userColor: 'w', themes: ['mate'], opponent: 'Rival', site: 'chesscom', date: now };
// Imported afterwards: 12 of your brother's games (all wins, with a solved puzzle). They make
// puzzles, but they are not your play: the card must not count them or take his name.
const analysed = Object.fromEntries(Object.keys(games).map((k) => [k, now]));
for (let i = 0; i < 12; i++) {
  games[`b${i}`] = { id: `b${i}`, site: 'Chess.com', user: 'LittleBrother', userColor: 'w', result: 'win', how: '', timeClass: 'bullet', date: now - i * 3600000,
    at15: 50, endgameAt: 0, curve: [], opponent: 'Someone', myRating: 900, opening: { name: 'Bongcloud Attack' }, found: [], chancesMissed: 0 };
  analysed[`b${i}`] = now + 60000;
}
puzzles['b0#10'] = { id: 'b0#10', gameId: 'b0', category: 'missed_win', moveNo: 10, ply: 18, fen: FORK, lastMove: null, solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2',
  bestWin: 90, playedWin: 50, userColor: 'w', themes: ['check', 'fork'], opponent: 'Someone', site: 'Chess.com', date: now, solved: 1 };
const state = { puzzles, analysed, games, autoCheck: false, lastImport: { user: 'LittleBrother', site: 'chesscom' } };
const accounts = { chesscom: { user: 'Nimajnebula', linkedAt: now, checkedAt: now }, lichess: { user: 'nimaj_li', linkedAt: now, checkedAt: now } };
const saved = JSON.stringify({ ...state, accounts });

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (!SHOTS) await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));

  // Empty: the page says where the profile comes from.
  await page.goto(URL_ + '#profile');
  await page.waitForSelector('#pf-body .empty-page');
  check(/Add my games/.test(await page.textContent("#pf-body")), 'with no games, Profile points to Import');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'you', 'the page is You in the menu');

  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), saved);
  const picked = () => page.$eval('#view-profile .site-seg button[aria-pressed="true"]', (b) => b.dataset.site);
  const offered = () => page.$$eval('#view-profile .site-seg button', (bs) => bs.map((b) => b.dataset.site).join());

  // The switch opens on Chess.com, and offers All games only with both accounts linked.
  for (const [who, acc, want, sites, n] of [
    ['no account linked', {}, 'chesscom', 'chesscom,lichess', 20],
    ['only Lichess linked', { lichess: accounts.lichess }, 'lichess', 'chesscom,lichess', 10],
    ['both accounts linked', accounts, 'chesscom', 'all,chesscom,lichess', 20],
  ]) {
    await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), JSON.stringify({ ...state, accounts: acc }));
    await page.reload();
    await page.waitForSelector('#yo-body .yo-two');
    check(await picked() === want && await offered() === sites && new RegExp(`Your last ${n} games`).test(await page.textContent('#pf-sub')), `${who}: opens on ${await picked()} from ${await offered()}, ${n} games`);
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/switch.png`, clip: { x: 0, y: 0, width: 1440, height: 620 } });
  await page.click('#view-profile .site-seg button[data-site="all"]');
  await page.waitForFunction(() => /last 30 games/.test(document.querySelector('#pf-sub')?.textContent || ''));
  await page.reload();
  await page.waitForSelector('#yo-body .yo-two');
  check(await picked() === 'all', 'a pick is kept on the next visit');
  check(await page.textContent('#me-link') === 'Nimajnebula', 'the header carries your username, not the last player imported: ' + await page.textContent('#me-link'));
  check(await page.textContent('#pf-name') === 'Missing knight forks cost you the most', 'the headline is what cost the most points: ' + await page.textContent('#pf-name'));
  check(await page.locator('#pf-acts .btn.primary').count() === 1 && await page.locator('#view-profile .btn.primary:visible').count() === 1, 'with the one main button of the page');
  check(await page.locator('#pf-boards .pc-board').count() > 0, 'and the positions it plays: ' + await page.textContent('#pf-acts'));
  check(await page.locator('.yo-weeks li').count() === 6, 'the last six weeks are drawn');
  check(/last 30 games, .* together/.test(await page.textContent('#pf-sub')), 'your 30 games, not your brother\'s 12: ' + await page.textContent('#pf-sub'));
  check(!/900|bullet/i.test(await page.textContent('#pf-ratings')), 'his rating and time control are not on your page');
  const rates = await page.textContent('#pf-ratings');
  check(/1\d{3}rapid, Lichess/.test(rates) && /1\d{3}blitz, Chess\.com/.test(rates), 'latest rating on each site: ' + rates);
  await page.goto(URL_ + '#weaknesses');
  await page.waitForSelector('#yo-areas');
  check(await page.locator('#yo-areas .split-bar').count() === 8, 'eight area bars on Habits');
  const areas = await page.$$eval('#yo-areas .split-bar', (els) => els.map((e) => [e.dataset.area, +e.querySelector('b').textContent]));
  check(areas.every(([, r]) => r >= 1 && r <= 99), 'every area is rated: ' + areas.map(([k, r]) => `${k} ${r}`).join(', '));
  check(areas.every(([, n], i, a) => !i || n <= a[i - 1][1]), 'and they run from best to worst');
  check(/50 is level\./.test(await page.textContent('#yo-areas')), 'the scale is explained');
  check(/1 game was analyzed before/.test(await page.textContent('.pf-older')) && await page.isVisible('.pf-older a[href="#import"]'), 'an older game asks to be imported again');
  check(!/play like|style like|learn from|Bluebaum/i.test(await page.textContent('#view-profile') + await page.textContent('#view-weaknesses')), 'no comparisons with named players');
  await page.goto(URL_ + '#profile');
  await page.waitForSelector('.yo-top');
  check(await page.$eval('.side .mute', (e) => { const c = getComputedStyle(e); return c.color === 'rgb(255, 255, 255)'; }), 'the sound button is white on the black top');
  const tabs = await page.$$eval('#view-profile .you-tabs a', (as) => as.map((a) => a.textContent + (a.classList.contains('on') ? '*' : '')));
  check(tabs.join() === 'Overview*,Habits,Tactics,Openings,Clock', 'the tabs of You: ' + tabs.join());

  // The Winning Side look.
  const look = await page.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    h1: getComputedStyle(document.getElementById('pf-name')).fontFamily,
    brand: document.querySelector('.brand').getBoundingClientRect(),
    nav: document.querySelector('nav a[data-view="home"]').getBoundingClientRect(),
  }));
  check(look.bg === 'rgb(255, 255, 255)', 'white background (' + look.bg + ')');
  check(/Zalando Sans Expanded/.test(look.h1), 'wide headline font');
  check(look.nav.left > look.brand.right && look.nav.top < look.brand.bottom, 'the name and the pages share one row');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/profile-desktop.png`, fullPage: true });

  // Chess.com or Lichess: the switch narrows the card to one account, and the choice holds on the other tabs.
  check(await page.isVisible('#view-profile .site-seg'), 'games from both sites show the account switch');
  // Every choice can be read without pointing at it, and the one you are on looks different.
  await page.mouse.move(0, 0);
  for (const v of ['profile', 'scorecard', 'openings']) {
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(URL_ + '#' + v);
      await page.waitForTimeout(250);
      const looks = await page.$$eval(`#view-${v} .site-seg button`, (bs) => bs.map((b) => {
        const rgb = (c) => c.match(/[\d.]+/g).map(Number), lum = (c) => { const [r, g, bl] = rgb(c).map((x) => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * bl; };
        const own = getComputedStyle(b).backgroundColor, bg = rgb(own)[3] === 0 ? getComputedStyle(b.parentElement).backgroundColor : own;
        const [x, y] = [lum(getComputedStyle(b).color), lum(bg)].sort((m, n) => n - m);
        return { on: b.getAttribute('aria-pressed') === 'true', bg, contrast: Math.round((x + .05) / (y + .05)) };
      }));
      const on = looks.filter((l) => l.on);
      check(looks.length === 3 && looks.every((l) => l.contrast >= 7) && on.length === 1 && looks.every((l) => l.on || l.bg !== on[0].bg), `${v}, ${scheme}: the account switch reads without the mouse on it: ${looks.map((l) => l.contrast)}`);
    }
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(URL_ + '#profile');
  await page.click('#view-profile .site-seg button[data-site="lichess"]');
  await page.waitForFunction(() => /last 10 games/.test(document.querySelector('#pf-sub')?.textContent || ''));
  const li = await page.textContent('#pf-ratings');
  check(/rapid, Lichess/.test(li) && !/Chess\.com/.test(li), 'Lichess only: its rating alone, from its 10 games');
  check(await page.$eval('#view-profile .site-seg button[aria-pressed="true"]', (b) => b.dataset.site) === 'lichess', 'the switch marks Lichess');
  await page.click('#view-profile .you-tabs a[href="#weaknesses"]');
  await page.waitForSelector('#view-weaknesses:not([hidden]) #yo-habits');
  check(/In your last 10 games/.test(await page.textContent('#ha-sub')), 'what keeps happening counts the same 10 Lichess games');
  await page.click('#view-weaknesses .site-seg button[data-site="all"]');
  await page.waitForFunction(() => /In your last 30 games/.test(document.querySelector('#ha-sub')?.textContent || ''));
  check(true, 'All games brings back all 30');

  // Old addresses still work.
  await page.goto(URL_ + '#weaknesses');
  await page.waitForSelector('#view-weaknesses:not([hidden]) #yo-habits');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'you' && await page.textContent('#view-weaknesses .you-tabs .on') === 'Habits', '#weaknesses is the Habits tab of You');
  await page.click('.pf-behind summary');
  check(await page.locator('.pf-behind dl > div:visible').count() === 8, 'the numbers behind the eight areas open under them');
  await page.goto(URL_ + '#week');
  await page.waitForFunction(() => location.hash === '#profile');
  check(true, 'and #week opens You');
  await page.click('#view-profile .you-tabs a[href="#openings"]');
  await page.waitForSelector('#view-openings:not([hidden])');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'you' && await page.isVisible('#view-openings'), 'Opening results is a tab of You');

  if (SHOTS) {
    for (const v of ['home', 'train']) {
      await page.goto(URL_ + '#' + v);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/${v}-desktop.png` });
    }
  }

  // The top of You is one black field with the menu.
  await page.goto(URL_ + '#profile');
  await page.waitForSelector('#yo-body .yo-two');
  for (const w of [1440, 1200, 900]) {
    await page.setViewportSize({ width: w, height: 800 });
    const m = await page.evaluate(() => {
      const head = document.querySelector('#view-profile > .head');
      const links = [...document.querySelectorAll('.side nav a')].map((a) => a.getBoundingClientRect());
      return { side: getComputedStyle(document.querySelector('.side')).backgroundImage, dark: getComputedStyle(document.querySelector('.side')).backgroundColor,
        band: head.getBoundingClientRect().top, bottom: Math.max(...links.map((r) => r.bottom)), rows: new Set(links.map((r) => r.top)).size,
        title: head.querySelector('h1').getBoundingClientRect().top, wide: document.documentElement.scrollWidth - innerWidth };
    });
    check(m.side === 'none' && m.dark === 'rgb(8, 8, 11)', `${w} wide: the menu on You is on plain black (${m.dark})`);
    check(m.rows === 1 && m.bottom <= m.band && m.title >= m.band, `${w} wide: the title is under the menu`);
    check(m.wide <= 0, `${w} wide: no sideways scroll on You`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // Phone: the page stacks and fits the screen.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true });
  const p2 = await phone.newPage();
  p2.on('pageerror', (e) => errors.push(e.message));
  if (!SHOTS) await p2.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await p2.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await p2.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await p2.goto(URL_ + '#profile');
  await p2.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), saved);
  await p2.reload();
  await p2.waitForSelector('#yo-body .yo-two');
  check(await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll on Profile');
  const order = await p2.evaluate(() => ['#pf-name', '#pf-acts', '#pf-boards', '#yo-week', '#pf-ratings', '#pf-chart'].map((s) => document.querySelector(s).getBoundingClientRect().top));
  check(order.every((y, i) => !i || y > order[i - 1]), 'phone: the headline, its button, the positions, the week, then your ratings');
  check(await p2.$eval('nav a.on', (a) => a.dataset.view) === 'you', 'phone: the bar marks You');
  if (SHOTS) {
    await p2.screenshot({ path: `${SHOTS}/profile-phone-1.png` });
    await p2.evaluate(() => scrollTo(0, document.querySelector('#yo-week').getBoundingClientRect().top + scrollY - 20));
    await p2.screenshot({ path: `${SHOTS}/profile-phone-2.png` });
    await p2.evaluate(() => scrollTo(0, document.querySelector('#yo-ratings').getBoundingClientRect().top + scrollY - 20));
    await p2.screenshot({ path: `${SHOTS}/profile-phone-3.png` });
    for (const v of ['home', 'train']) {
      await p2.goto(URL_ + '#' + v);
      await p2.waitForTimeout(1500);
      await p2.screenshot({ path: `${SHOTS}/${v}-phone.png` });
    }
  }
  check(!errors.length, 'no page errors: ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? '\nAll Profile checks passed.' : '\nSome Profile checks FAILED.');
process.exit(ok ? 0 : 1);
