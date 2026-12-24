// Browser test for My level on Train: Lichess puzzles near your puzzle rating. A new player with no
// games picks them, plays one, and the next one follows the rating; a strong player gets hard ones;
// nothing joins the collection, and a failed download can be tried again.
// Run: node test/e2e-level.mjs   (needs playwright and Chrome; starts python's http.server on :8841)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8841', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8841/';
const byId = new Map(JSON.parse(readFileSync(`${root}data/level-puzzles.json`, 'utf8')).puzzles.map(([id, fen, last, answer, rating]) => [`lichess:${id}`, { fen, answer: answer.split(' '), rating }]));

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(state = null, size = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  await ctx.addInitScript((s) => { if (s && !sessionStorage.getItem('seeded')) { localStorage.setItem('tactics-trainer.v1', s); sessionStorage.setItem('seeded', '1'); } }, state && JSON.stringify(state));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route(/supabase\.co|api\.chess\.com|lichess\.org/, (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return page;
}
const onBoard = async (page) => { await page.waitForSelector('#puzzle-card .card[data-id^="lichess:"]'); return page.getAttribute('#puzzle-card .card', 'data-id'); };
const about = async (page) => (await page.textContent('#p-about')).replace(/\s+/g, ' ');
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.v1') || '{}'));
const choose = async (page) => { await page.click('#f-pick summary'); await page.click('#f-src [data-src="level"]'); };
async function solve(page, id) {
  const { answer } = byId.get(id);
  for (let i = 0; i < answer.length; i += 2) {
    await page.click(`#board [data-sq="${answer[i].slice(0, 2)}"]`);
    await page.click(`#board [data-sq="${answer[i].slice(2, 4)}"]`);
    if (answer[i][4]) await page.click(`#board .promo [data-promo="${answer[i][4]}"]`);
    await page.waitForTimeout(700);
  }
  await page.waitForSelector('#p-next');
}

try {
  // 1. A new player without games.
  const page = await open();
  await page.goto(`${URL_}#train`);
  await page.waitForSelector('#puzzle-card .starter'); // what a new player gets without picking: e2e-starter.mjs
  await choose(page);
  await page.waitForFunction(() => /Puzzles at my level/.test(document.querySelector('#f-name').textContent));
  const first = await onBoard(page);
  check(Math.abs(byId.get(first).rating - 1400) < 100, `a new player starts a little under 1500: ${byId.get(first).rating}`);
  check(/Puzzles at my level/.test(await page.textContent('#f-name')), 'the list is named');
  check(/first try counts/.test(await about(page)), 'it is rated');
  check(!/rated \d|Rating \d/.test(await about(page)), 'its rating is not given away before it is over');
  await shot(page, 'puzzle');
  await solve(page, first);
  const text = await about(page);
  check(text.includes(`This puzzle is rated ${byId.get(first).rating}.`), 'afterwards it says the real rating');
  check(await page.getAttribute('#p-about .card-top a', 'href') === `https://lichess.org/training/${first.slice(8)}`, 'and links to the puzzle on Lichess');
  check(!/soon/.test(await page.textContent('#puzzle-card')), 'nothing promises it comes back');
  await page.click('#p-details').catch(() => {});
  await shot(page, 'solved');
  let s = await saved(page);
  check(s.rating?.n === 1 && s.rating.r > 1500, `the rating went up to ${Math.round(s.rating?.r)}`);
  check(Object.keys(s.puzzles || {}).length === 0, 'it did not join the collection');
  await page.click('#p-next');
  const second = await onBoard(page);
  check(second !== first && Math.abs(byId.get(second).rating - (s.rating.r - 100)) < 105, `the next one follows the rating: ${byId.get(second).rating}`);

  // Giving up counts as a miss, and easier ones follow.
  await page.click('#p-show');
  await page.waitForSelector('#p-next', { timeout: 15000 });
  const down = await saved(page);
  check(down.rating.r < s.rating.r && down.rating.n === 2, 'giving up lowers it');
  await page.click('#p-next');
  check(Math.abs(byId.get(await onBoard(page)).rating - (down.rating.r - 100)) < 105, 'and the next one is easier');
  check(!(await page.isVisible('#f-cat')), 'kinds of mistake are not offered here');

  // Remembered, also in Settings, and back.
  await page.reload();
  await onBoard(page);
  check(true, 'My level is remembered');
  await page.goto(`${URL_}#settings/training`);
  check(await page.getAttribute('[data-train-src="level"]', 'aria-pressed') === 'true', 'Settings shows it too');
  await page.click('[data-train-src="mine"]');
  await page.goto(`${URL_}#train`);
  await page.waitForSelector('#puzzle-card .starter a[href="#account/link"]');
  check(/Lichess puzzles/.test(await page.textContent('#f-name')), 'My games brings back your own list: Lichess puzzles while it is empty');

  // 2. A strong player gets hard ones; their saved rating is untouched by the visit.
  const rating = { r: 2150, rd: 60, vol: 0.06, n: 80, wins: 50, hist: [['2026-12-20', 2150]], mt: 5 };
  const strong = await open({ puzzles: {}, analysed: {}, games: {}, lastImport: null, rating });
  await strong.goto(`${URL_}#train`);
  await choose(strong);
  const hard = byId.get(await onBoard(strong)).rating;
  check(Math.abs(hard - 2050) < 100, `a 2150 player gets one rated ${hard}`);
  check((await saved(strong)).rating.r === 2150, 'the saved rating is unchanged until a puzzle is played');

  // 3. The download fails, then works.
  const off = await open();
  await off.route('**/data/level-puzzles.json', (r) => r.fulfill({ status: 500, body: '' }));
  await off.goto(`${URL_}#train`);
  await choose(off);
  await off.waitForFunction(() => /Could not load the puzzles/.test(document.querySelector('#puzzle-card').textContent));
  await off.unroute('**/data/level-puzzles.json');
  await off.click('#puzzle-card [data-src-switch="level"]');
  await onBoard(off);
  check(true, 'a failed download can be tried again');

  // 4. A phone.
  const phone = await open(null, { width: 360, height: 740 });
  await phone.goto(`${URL_}#train`);
  await phone.click('#f-pick summary');
  const fit = await phone.$$eval('#f-src button', (bs) => bs.map((b) => ({ r: b.getBoundingClientRect().right, over: b.scrollWidth > b.clientWidth, h: b.getBoundingClientRect().height })));
  check(fit.length === 3 && fit.every((b) => b.r <= 360 && !b.over && b.h >= 40), `the three choices fit a phone: ${JSON.stringify(fit)}`);
  await shot(phone, 'phone-list');
  await phone.click('#f-src [data-src="level"]');
  await onBoard(phone);
  check(await phone.evaluate(() => document.documentElement.scrollWidth) <= 360, 'and so does the puzzle');
  await shot(phone, 'phone-puzzle');
  await phone.goto(`${URL_}#settings/training`);
  check(await phone.evaluate(() => document.documentElement.scrollWidth) <= 360, 'and Settings');
  await phone.locator('#train-prefs').scrollIntoViewIfNeeded();
  await shot(phone, 'phone-settings');

  check(errors.length === 0, `no page errors (${errors.join(' | ') || 'none'})`);
} finally {
  await browser.close();
  server.kill();
}
if (!ok) process.exit(1);
console.log('all My level checks passed');
