// The four words and every page under them in a real browser: every page can be reached and left again, the
// right word is marked, nothing opens over the page, the keyboard, phones.
// Run: node test/e2e-menu.mjs   (needs playwright and Chrome; starts python's http.server on :8904)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8904', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8904/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const id = 'chesscom:look#13', date = Date.now() - 3600000;
const STATE = JSON.stringify({
  puzzles: { [id]: { id, gameId: 'chesscom:look', site: 'Chess.com', date, user: 'Ben', opponent: 'Rival', userColor: 'w', ply: 12, moveNo: 18, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: 'e7e8', category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: date } },
  games: { 'chesscom:look': { id: 'chesscom:look', site: 'Chess.com', user: 'Ben', opponent: 'Rival', result: 'loss', userColor: 'w', date, timeClass: 'blitz', found: [], opening: { name: 'Caro-Kann Defense' }, line: ['e4', 'c6', 'd4', 'd5'], at15: 50, curve: [[1, 50], [15, 50]] } },
  analysed: {}, lastImport: null, autoCheck: false,
});
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, hash, opts = {}) {
  const phone = viewport.width < 860;
  const ctx = await browser.newContext({ viewport, colorScheme: opts.dark ? 'dark' : 'light', reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, STATE);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  return { ctx, page };
}
// Every page: the word it belongs to, the page above it, and the link there that leads to it.
const PAGES = [
  ['puzzles', 'practice', 'practice', '#pr-three a[href="#puzzles"]'],
  ['lines', 'practice', 'practice', '#pr-three a[href="#lines"]'],
  ['endgames', 'practice', 'practice', '#pr-three a[href="#endgames"]'],
  ['threats', 'practice', 'puzzles', '.pz-threats'],
  ['finish', 'practice', 'puzzles', '.pz-finish'],
  ['library', 'practice', 'puzzles', '.pz-library'],
  ['masters', 'practice', 'puzzles', '.pz-masters'],
  ['survival', 'practice', 'puzzles', '.pz-survival'],
  ['openings', 'practice', 'lines', '.ol-every a'],
  ['import', 'analysis', 'analysis', '#rv-ways a[href="#import"]'],
  ['weaknesses', 'you', 'profile', '#yo-more a[href="#weaknesses"]'],
  ['scorecard', 'you', 'profile', '#yo-more a[href="#scorecard"]'],
  ['clock', 'you', 'profile', '#yo-more a[href="#clock"]'],
  ['ratings', 'you', 'profile', '#yo-more a[href="#ratings"]'],
  ['friends', 'you', 'profile', '#yo-more a[href="#friends"]'],
  ['which', 'you', 'profile', '#yo-more a[href="#which"]'],
  ['settings', 'you', 'profile', '#yo-more a[href="#settings"]'],
  ['how', 'you', 'settings', '#set-nav a[href="#how"]'],
];
const WORDS = [['home', 'Today', 'home'], ['practice', 'Practice', 'practice'], ['analysis', 'Your games', 'analysis'], ['you', 'You', 'profile']];
const shown = (page, v) => page.waitForSelector(`#view-${v}:not([hidden])`);
const on = (page) => page.$$eval('.side a.on', (as) => as.map((a) => a.dataset.view).join());
const SHOTS = process.env.SHOTS;

async function walk(size, name) {
  const { page, ctx } = await open(size, '#home');
  await page.waitForSelector('html.ready');
  const tap = (sel) => (size.width < 860 ? page.locator(sel).first().tap() : page.locator(sel).first().click());
  check(await page.$$eval('.side nav a', (as) => as.map((a) => a.textContent.trim()).join()) === WORDS.map((w) => w[1]).join(), `${name}: four words, and no more`);
  check(await page.$$eval('.side > *', (els) => els.filter((e) => e.offsetWidth).length) === 2, `${name}: beside them only the site's name`);
  for (const [word, , view] of WORDS) {
    await tap(`.side nav a[data-view=${word}]`);
    await shown(page, view);
    check(await on(page) === word && await page.locator(`#view-${view} .back:visible`).count() === 0, `${name}: ${word} opens its page, which has nothing above it`);
  }
  for (const [view, word, above, sel] of PAGES) {
    await page.goto(`${URL_}#${above}`);
    await shown(page, above);
    await tap(`#view-${above} ${sel}`);
    await shown(page, view);
    const back = page.locator(`#view-${view} .back:visible`).first();
    const box = await back.boundingBox();
    check(await on(page) === word && await back.getAttribute('href') === `#${above}` && box.height >= 44 && box.x >= 0, `${name}: ${above} leads to ${view}, with ${word} marked and a way back`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${view}.png` });
    await back[size.width < 860 ? 'tap' : 'click']();
    await shown(page, above);
  }
  check(true, `${name}: every way back works`);
  // The page an opening has of its own.
  await page.goto(`${URL_}#lines`);
  await page.waitForSelector('#view-lines .ol-lists section[aria-label="Your openings"] a.item');
  await tap('#view-lines .ol-lists section[aria-label="Your openings"] a.item');
  await page.waitForSelector('#op-one .op');
  check(await on(page) === 'practice' && await page.getAttribute('#view-openings .back', 'href') === '#lines', `${name}: an opening you play leads to its own page, and back to Openings`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: which fits the screen`);
  // At the end of a page about you, the next one.
  for (const [from, to] of [['weaknesses', 'scorecard'], ['scorecard', 'clock'], ['clock', 'ratings']]) {
    await page.goto(`${URL_}#${from}`);
    await shown(page, from);
    await tap(`#view-${from} .you-next a`);
    await shown(page, to);
    check(true, `${name}: ${from} ends with ${to}`);
  }
  await ctx.close();
}

try {
  await Promise.all([walk({ width: 1280, height: 800 }, 'computer'), walk({ width: 390, height: 844 }, 'phone')]);

  /* ---------- The keyboard ---------- */
  const { page, ctx } = await open({ width: 1280, height: 800 }, '#endgames');
  await page.waitForSelector('html.ready');
  await page.focus('.side nav a[data-view=home]');
  await page.keyboard.press('Tab');
  check(await page.evaluate(() => document.activeElement.dataset.view) === 'practice' && await page.evaluate(() => { const a = document.activeElement, s = [getComputedStyle(a), getComputedStyle(a, '::before')]; return s.some((c) => c.outlineStyle === 'solid'); }), 'Tab goes from word to word, with a frame around the one you are on');
  await page.keyboard.press('Enter');
  await shown(page, 'practice');
  check(await page.locator('.side nav a[aria-current=page]').count() === 1, 'Enter opens it, and a screen reader hears which one is open');
  await page.goto(`${URL_}#which`);
  await page.focus('[data-which-time=blitz]');
  await page.keyboard.press('Enter');
  check(await page.evaluate(() => document.activeElement.dataset.whichTime) === 'blitz' && await page.getAttribute('[data-which-time=blitz]', 'aria-pressed') === 'true', 'a pick made with the keyboard keeps its place');
  await page.goto(`${URL_}#week`);
  await shown(page, 'profile');
  check(true, 'the old address of Your week still works');
  await ctx.close();

  /* ---------- The smallest phones, light and dark ---------- */
  for (const [w, h, dark] of [[390, 844, false], [320, 568, true]]) {
    const p = await open({ width: w, height: h }, '#practice', { dark });
    await p.page.waitForSelector('html.ready');
    const words = await p.page.$$eval('.side nav a', (as) => as.map((a) => { const r = a.getBoundingClientRect(); return [r.left, r.right, r.height]; }));
    check(words.every(([l, r, tall]) => l >= 0 && r <= w && tall >= 44), `${w}px: every word is easy to tap`);
    check(await p.page.evaluate(() => { const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).reduce((a, b) => a + +b, 0), a = document.querySelector('nav a'); return Math.abs(lum(getComputedStyle(a).color) - lum(getComputedStyle(a.closest('nav')).backgroundColor)) > 350; }), `${w}px: and easy to read, ${dark ? 'dark' : 'light'}`);
    await p.ctx.close();
  }
  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} catch (e) {
  console.error(e); ok = false;
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
