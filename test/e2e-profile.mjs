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
  // Which games count is one page. Every page about your games follows it, and says so when some are left out.
  const go = async (v, sel) => { await page.goto(URL_ + '#' + v); await page.waitForSelector(sel); };
  const picked = () => page.$eval('[data-which-site][aria-pressed="true"]', (b) => b.dataset.whichSite);
  const offered = () => page.$$eval('[data-which-site]', (bs) => bs.map((b) => b.dataset.whichSite).join());
  const pick = async (site) => { await go('which', '[data-which-site]'); await page.click(`[data-which-site="${site}"]`); };
  const counted = async () => { await go('weaknesses', '#yo-habits'); return +/last (\d+) games/.exec(await page.textContent('#ha-sub'))[1]; };

  // The switch opens on Chess.com, and offers All games only with both accounts linked.
  for (const [who, acc, want, sites, n] of [
    ['no account linked', {}, 'chesscom', 'chesscom,lichess', 20],
    ['only Lichess linked', { lichess: accounts.lichess }, 'lichess', 'chesscom,lichess', 10],
    ['both accounts linked', accounts, 'chesscom', 'all,chesscom,lichess', 20],
  ]) {
    await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), JSON.stringify({ ...state, accounts: acc }));
    await page.reload();
    const total = await counted();
    const said = (await page.textContent('#view-weaknesses .which-at')).trim();
    await go('which', '[data-which-site]');
    check(await picked() === want && await offered() === sites && total === n && said.startsWith(want === 'lichess' ? 'Lichess games only' : 'Chess.com games only'), `${who}: opens on ${await picked()} from ${await offered()}, ${total} games, and says so: ${said}`);
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/switch.png`, clip: { x: 0, y: 0, width: 1440, height: 620 } });
  await pick('all');
  await page.reload();
  await page.waitForSelector('[data-which-site]');
  check(await picked() === 'all', 'a pick is kept on the next visit');
  check(await counted() === 30 && (await page.textContent('#view-weaknesses .which-at')).trim() === '', 'your 30 games, not your brother\'s 12, and nothing to say while every game counts');
  await go('profile', '#yo-work');
  check(/^(You're (winning|holding)|You won|No games)/.test(await page.textContent('#pf-name')), 'the headline is how your week went: ' + await page.textContent('#pf-name') + '. ' + await page.textContent('#pf-lede'));
  check(await page.textContent('#yo-work') === 'Missing knight forks cost you the most', 'then what cost you the most games: ' + await page.textContent('#yo-work'));
  check(await page.locator('#pf-acts .btn.primary').count() === 1 && await page.locator('#view-profile .btn.primary:visible').count() === 1, 'with the one main button of the page');
  check(await page.locator('#pf-boards .pc-board').count() > 0, 'and the positions it plays: ' + await page.textContent('#pf-acts'));
  check(await page.locator('.yo-weeks li').count() === 6, 'the last six weeks are drawn');
  await go('ratings', '#pf-ratings > *');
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
  await page.waitForSelector('#yo-more .item');
  const more = await page.$$eval('#yo-more .item-main b', (as) => as.map((a) => a.textContent));
  check(more.join() === 'Habits,Tactics,Your clock,Ratings,Friends,Which games count,Settings', 'the rest of You is one row each: ' + more.join());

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

  // Chess.com or Lichess: one pick narrows every page.
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await go('which', '[data-which-time]');
    const on = await page.$$eval('#wh-body [aria-pressed=true]', (bs) => bs.map((b) => [getComputedStyle(b, '::after').content, getComputedStyle(b, '::after').display].join(' ')));
    const off = await page.$$eval('#wh-body [aria-pressed=false]', (bs) => bs.map((b) => getComputedStyle(b, '::after').display));
    check(on.length === 2 && on.every((x) => /\u2713/.test(x) && !/none/.test(x)) && off.every((x) => x === 'none'), `${scheme}: a check mark says what is picked, one for the site and one for the time control`);
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await pick('lichess');
  await go('ratings', '#pf-ratings > *');
  const li = await page.textContent('#pf-ratings');
  check(/rapid, Lichess/.test(li) && !/Chess\.com/.test(li), 'Lichess only: its rating alone, from its 10 games');
  check(await counted() === 10, 'what keeps happening counts the same 10 Lichess games');
  for (const v of ['profile', 'scorecard', 'openings', 'analysis']) {
    await go(v, `#view-${v} .which`);
    check(/^Lichess games only/.test((await page.textContent(`#view-${v} .which`)).trim()), `${v} says it counts Lichess games only`);
  }
  await go('which', '[data-which-time]');
  await page.click('[data-which-time=blitz]');
  await go('weaknesses', '#view-weaknesses .empty-page');
  check(/None of the games you picked/.test(await page.textContent('#ha-body')), 'with nothing left it says so');
  await page.click('#ha-body a[href="#which"]');
  await page.click('[data-which-time=all]'); await page.click('[data-which-site=all]');
  check(await counted() === 30, 'and picking every game brings back all 30');

  // Old addresses still work.
  await page.goto(URL_ + '#weaknesses');
  await page.waitForSelector('#view-weaknesses:not([hidden]) #yo-habits');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'you' && await page.getAttribute('#view-weaknesses .back', 'href') === '#profile', '#weaknesses is Habits, under You');
  await page.click('.pf-behind summary');
  check(await page.locator('.pf-behind dl > div:visible').count() === 8, 'the numbers behind the eight areas open under them');
  await page.goto(URL_ + '#week');
  await page.waitForFunction(() => location.hash === '#profile');
  check(true, 'and #week opens You');
  await go('openings', '#op-list .item');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'practice', 'your openings are under Practice, with the lessons');

  if (SHOTS) {
    for (const v of ['home', 'train']) {
      await page.goto(URL_ + '#' + v);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/${v}-desktop.png` });
    }
  }

  // The top of You is one black field with the menu.
  await page.goto(URL_ + '#profile');
  await page.waitForSelector('#yo-work');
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
  await p2.waitForSelector('#yo-work');
  check(await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll on Profile');
  const order = await p2.evaluate(() => ['#pf-name', '#pf-weeks', '#yo-work', '#pf-boards', '#pf-acts', '#yo-see', '#yo-yours'].map((s) => document.querySelector(s).getBoundingClientRect().top));
  check(order.every((y, i) => !i || y > order[i - 1]), 'phone: your week, its bars, what to work on with its positions and button, then the rest');
  check(await p2.$eval('nav a.on', (a) => a.dataset.view) === 'you', 'phone: the bar marks You');
  if (SHOTS) {
    await p2.screenshot({ path: `${SHOTS}/profile-phone-1.png` });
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
