// Browser test for a new visitor: Train has a real puzzle on the board at once, the next ones follow,
// your own puzzles take over when they come in, a failed download can be tried again, and every
// empty page leads to something to play.
// Run: node test/e2e-starter.mjs   (needs playwright and Chrome; starts python's http.server on :8893)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8893', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8893/';
const OPENER = 'lichess:wxpaa';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open({ size = { width: 1280, height: 800 }, offline = false } = {}) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route(/supabase\.co|api\.chess\.com|lichess\.org/, (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  if (offline) await ctx.route('**/data/level-puzzles.json', (r) => r.fulfill({ status: 500, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.stack));
  return page;
}
const card = '#puzzle-card .card[data-id]';
const idOf = (page) => page.getAttribute(card, 'data-id');
const move = async (page, from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };
const solveOpener = async (page) => { await move(page, 'c3', 'd5'); await page.waitForTimeout(1000); await move(page, 'd5', 'b6'); await page.waitForSelector('#p-next'); };
const mine = { id: 'chesscom:a#1', gameId: 'chesscom:a', site: 'Chess.com', date: 1765900000000, user: 'TestUser', opponent: 'Rival', ply: 1, lastMove: null, themes: [], box: 0, due: 0, attempts: 0, solved: 0, added: 1765900000000,
  userColor: 'w', moveNo: 1, category: 'missed_win', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kf2', bestWin: 100, playedWin: 40, mate: 1 };
// Another tab saves a puzzle from your own games.
async function addMine(page) {
  const tab = await page.context().newPage();
  await tab.goto(`${URL_}manifest.webmanifest`).catch(() => {});
  await tab.evaluate((p) => localStorage.setItem('tactics-trainer.v1', JSON.stringify({ puzzles: { [p.id]: p }, analysed: {}, games: {}, lastImport: null })), mine);
  await tab.close();
}

try {
  // 1. Train on a first visit.
  const page = await open();
  await page.goto(`${URL_}#train`);
  await page.waitForSelector(card);
  check(await idOf(page) === OPENER, 'a new visitor gets a real puzzle');
  check(!/No puzzles/.test(await page.textContent('#view-train')), 'and is not told there are none');
  check(/Lichess puzzles/.test(await page.textContent('#f-name')), 'the list says where it is from');
  const before = (await page.textContent('#view-train .train')).replace(/\s+/g, ' ');
  check(!/Nxd5|fork|1012|rated \d/i.test(before), 'nothing tells the answer or how hard it is');
  check(!/\d/.test(await page.textContent('#view-train .win-now')), 'the bar does not say who is better');
  check(await page.isVisible('#puzzle-card .starter a[href="#account/link"]'), 'adding your own games is one click away');
  check(await page.locator('#puzzle-card .btn.primary').count() === 0, 'and is not a second main button');
  check(await page.isHidden('#f-cat'), 'kinds of mistake are not offered');
  await shot(page, 'train');
  await solveOpener(page);
  check(/Nxd5/.test(await page.textContent('#puzzle-card h2')) && /first try/.test(await page.textContent('#puzzle-card .status')), 'it can be solved');
  check(await page.locator('#puzzle-card .gain').count() === 1, 'it starts the puzzle rating');
  check(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1') || '{}').puzzles || {}).length) === 0, 'it does not join the collection');
  await shot(page, 'train-solved');
  await page.click('#p-next');
  await page.waitForFunction((id) => { const c = document.querySelector('#puzzle-card .card[data-id]'); return c && c.dataset.id !== id; }, OPENER);
  check(/^lichess:/.test(await idOf(page)), 'and another one follows');
  const second = await idOf(page);
  await page.click('#p-skip');
  await page.waitForFunction((id) => document.querySelector('#puzzle-card .card[data-id]')?.dataset.id !== id, second);
  check(true, 'which can be skipped');

  // 2. Back later: the built-in one is done, so a new one is on the board, on every page the same.
  await page.goto(`${URL_}#practice`); await page.reload();
  await page.waitForSelector('[data-quad="puzzles"] .mini');
  await page.goto(`${URL_}#train`); await page.reload();
  await page.waitForSelector(card);
  check(/^lichess:/.test(await idOf(page)) && await idOf(page) !== OPENER, 'on the next visit a new one is waiting');

  // 3. Your own puzzles take over an untouched one.
  await addMine(page);
  await page.waitForFunction((id) => document.querySelector('#puzzle-card .card[data-id]')?.dataset.id === id, mine.id);
  check(await page.locator('#puzzle-card .starter').count() === 0, 'your own puzzle takes over when it comes in');
  check(!/Lichess/.test(await page.textContent('#f-name')), 'and the list is yours again: ' + await page.textContent('#f-name'));

  // 4. One you have started on stays until it is over.
  const busy = await open();
  await busy.goto(`${URL_}#train`);
  await busy.waitForSelector(card);
  await busy.click('#p-hint');
  await addMine(busy);
  await busy.waitForTimeout(400);
  check(await idOf(busy) === OPENER, 'a puzzle you have started on stays on the board');
  await solveOpener(busy);
  await busy.click('#p-next');
  await busy.waitForFunction((id) => document.querySelector('#puzzle-card .card[data-id]')?.dataset.id === id, mine.id);
  check(true, 'and yours is next');

  // 5. No connection for the rest of the puzzles.
  const off = await open({ offline: true });
  await off.goto(`${URL_}#train`);
  await off.waitForSelector(card);
  check(await idOf(off) === OPENER, 'the first puzzle needs no download');
  await off.click('#p-skip');
  await off.waitForFunction(() => /Could not load the puzzles/.test(document.querySelector('#puzzle-card').textContent));
  check(await off.isVisible('#puzzle-card [data-basics]') && await off.isVisible('#puzzle-card a[href="#account/link"]'), 'then the basic ones and your own games are offered');
  await off.context().unroute('**/data/level-puzzles.json');
  await off.click('#puzzle-card [data-src-switch="mine"]');
  await off.waitForSelector(card);
  check(await off.getAttribute('#f-src [data-src="mine"]', 'aria-pressed') === 'true', 'and trying again works');

  // 6. The other pages.
  const tour = await open();
  await tour.goto(`${URL_}#practice`);
  const quad = tour.locator('[data-quad="puzzles"]');
  check(await quad.locator('.mini').count() === 1 && await tour.locator('#pr-top a.btn.primary[href="#account/link"]').count() === 1, 'Practice shows a puzzle and asks for your games');
  const shown = await quad.locator('.mini').innerHTML();
  await shot(tour, 'practice');
  await tour.goto(`${URL_}#library`);
  await tour.waitForSelector('.ep-board .mini');
  check(await tour.locator('.ep-board .mini').innerHTML() === shown, 'Your puzzles shows the same one');
  await shot(tour, 'library');
  await tour.click('.ep-board');
  await tour.waitForSelector(card);
  check(await idOf(tour) === OPENER, 'and it is the one on Train');
  for (const [view, to] of [['openings', 'lines'], ['finish', 'endgames'], ['threats', 'train'], ['scorecard', 'train']]) {
    await tour.goto(`${URL_}#${view}`);
    await tour.click(`#view-${view} .empty-page a[href="#${to}"]`);
    await tour.waitForSelector(`#view-${to}:not([hidden])`);
    check(true, `the empty ${view} page leads to ${to}`);
  }

  await tour.goto(`${URL_}#profile`);
  await tour.click('#view-profile .empty-page a[href="#account/link"]');
  await tour.waitForSelector('#view-account:not([hidden])');
  check(true, 'the empty You page leads to adding your games');

  // 7. A phone.
  const phone = await open({ size: { width: 360, height: 740 } });
  for (const v of ['train', 'practice', 'library', 'openings']) {
    await phone.goto(`${URL_}#${v}`);
    await phone.waitForTimeout(300);
    check(await phone.evaluate(() => document.documentElement.scrollWidth) <= 360, `${v} fits a phone`);
    await shot(phone, `phone-${v}`);
  }

  check(errors.length === 0, `no page errors (${errors.join(' | ') || 'none'})`);
} finally {
  await browser.close();
  server.kill();
}
if (!ok) process.exit(1);
console.log('all new visitor checks passed');
