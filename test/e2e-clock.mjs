// The Your clock page in a real browser: the headline, the chart, practicing rushed mistakes,
// looking up the clock times of older games, games without them, and the page on a phone.
// Run: node test/e2e-clock.mjs   (needs playwright and Chrome; starts python's http.server on :8903)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8903', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8903/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// 30 games of 10 minutes, the same every run.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DATE = Date.UTC(2026, 10, 20);
const NAMES = ['Marta_K', 'rookie77', 'BlitzOtter', 'Pawnstorm', 'j_alvarez', 'QuietKnight'];
const games = {}, puzzles = {};
const add = (g) => { games[g.id] = { site: 'Chess.com', user: 'TestUser', result: 'loss', how: 'resigned', date: DATE, timeClass: 'rapid', timeControl: '600', found: [], sk: { v: 1 }, curve: [[6, 50]], ...g }; };
for (let n = 0; n < 30; n++) {
  const color = n % 2 ? 'b' : 'w', len = 28 + Math.floor(rnd() * 22), id = `chesscom:g${n}`;
  const bad = [8 + Math.floor(rnd() * 14), len - 2];
  let left = 600;
  const e = [], l = [];
  for (let j = 0; j < len; j++) {
    const quick = j < 6 || (j === bad[0] && n % 3);
    left -= Math.min(left * 0.6, quick ? 1 + rnd() * 3 : left < 60 ? 2 + rnd() * 5 : 5 + rnd() * rnd() * 45);
    l.push(Math.round(left * 10) / 10);
    if (j === 9 && n % 4 === 0) { left -= 25 + n; l[j] = Math.round(left * 10) / 10; e.push([2 * j + (n % 2), n % 8 ? 'Rxd1' : 'Kf1', n % 8 ? 'back' : 'only']); }
  }
  add({ id, url: `https://www.chess.com/game/live/${n}`, opponent: NAMES[n % 6], userColor: color, date: DATE - n * 86400000, result: n % 3 === 1 ? 'win' : 'loss', how: n % 10 === 0 ? 'timeout' : 'resigned', tm: { b: 600, i: 0, l, e } });
  for (const j of n % 2 ? bad : bad.slice(0, 1)) {
    const ply = 2 * j + (n % 2);
    puzzles[`${id}#${ply}`] = { id: `${id}#${ply}`, gameId: id, site: 'Chess.com', date: DATE, user: 'TestUser', opponent: NAMES[n % 6], userColor: 'w', ply, moveNo: j + 1, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 30', solution: ['d5c7'], bestSan: 'Nc7+', playedSan: ['Kf1', 'h3', 'Nf4'][n % 3], bestWin: 90, playedWin: 40, category: 'missed_win', themes: ['fork'], box: 0, due: 0, attempts: 0, solved: 0, added: 1 };
  }
}
const stateOf = (gs, ps = {}) => JSON.stringify({ puzzles: ps, games: gs, analysed: {}, lastImport: null, autoCheck: false });
const state = stateOf(games, puzzles);
const pgn = '[White "TestUser"]\n[Black "Old"]\n[TimeControl "600"]\n\n1. e4 {[%clk 0:09:58]} d5 {[%clk 0:09:58]} 2. exd5 {[%clk 0:09:50]} Qxd5 {[%clk 0:09:55]} 3. Nc3 {[%clk 0:09:40]} 0-1';
const old = {};
{ const keep = { ...games }; for (const k of Object.keys(games)) delete games[k];
  add({ id: 'chesscom:o1', url: 'https://www.chess.com/game/live/901', userColor: 'w', opponent: 'Old' });
  add({ id: 'chesscom:o2', url: 'https://www.chess.com/game/live/902', userColor: 'w', opponent: 'Gone' });
  add({ id: 'lichess:abcdefgh', site: 'Lichess', url: 'https://lichess.org/abcdefgh', userColor: 'w', opponent: 'Li' });
  Object.assign(old, games); for (const k of Object.keys(games)) delete games[k]; Object.assign(games, keep); }

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, saved = state, extra = {}) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(process.env.SHOTS ? { deviceScaleFactor: 2 } : {}), ...(phone ? { isMobile: true, hasTouch: true } : {}), ...extra });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, saved);
  if (!process.env.SHOTS) await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const asked = [];
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => {
    const url = r.request().url(), headers = { 'access-control-allow-origin': '*' };
    asked.push(url);
    if (/export\/_ids/.test(url)) return r.fulfill({ headers, contentType: 'application/x-ndjson', body: JSON.stringify({ id: 'abcdefgh', pgn, clock: { initial: 600, increment: 0 } }) });
    if (/testuser\/games\/2026\/11/.test(url)) return r.fulfill({ headers, json: { games: [{ url: 'https://www.chess.com/game/live/901', pgn, time_control: '600', white: { username: 'TestUser' }, black: { username: 'Old' } }] } });
    return r.fulfill({ status: 404, headers, body: '' });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + '#clock');
  await page.waitForSelector('#clock:not([hidden])');
  return { ctx, page, asked,
    text: async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim(),
    fits: () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    shot: async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: true }); } } };
}

try {
  const d = await open({ width: 1280, height: 860 });
  const { page, text } = d;
  await page.waitForSelector('.ck-dot');
  check(/^\d+ of your 45 big mistakes were rushed$/.test(await text('#ck-title')), `the headline names the habit: ${await text('#ck-title')}`);
  check(/left on average/.test(await text('#ck-sub')) && /30 games/.test(await text('#ck-sub')), 'the line under it says how much time was left');
  check(await page.locator('.ck-dot').count() === 3 && await page.locator('#ck-worst .item').count() === 3, 'the chart marks the three worst moments, and a list says what they were');
  const counts = await page.$$eval('#ck-mistakes .ck-n', (x) => x.map((e) => parseInt(e.textContent, 10)));
  check(counts.length === 3 && counts.reduce((a, b) => a + b) === 45, `every mistake is in one group: ${counts}`);
  check(await page.locator('#ck-mistakes button.item').count() === 3 && await page.locator('#clock .primary').count() === 0, 'every group is one row to practice');
  check(await page.locator('.ck-easy li').count() === 5 && /Taking back, against/.test(await text('.ck-easy')), 'slow easy moves are listed');
  check(await page.getAttribute('#view-clock .back', 'href') === '#profile' && await page.locator('nav a[data-view=you].on').count() === 1, 'it belongs to You');
  await d.shot('desktop');
  check(/against .*spent, .* on the clock/.test(await text('#ck-worst .item')), `a marked moment says how long it took: ${await text('#ck-worst .item')}`);
  check((await page.$$eval('.ck-dot', (x) => x.map((e) => e.textContent))).join() === (await page.$$eval('.ck-no', (x) => x.map((e) => e.textContent))).join(), 'the numbers on the chart are the ones in the list');
  const only = async (time) => { await page.goto(URL_ + '#which'); await page.click(`[data-which-time=${time}]`); await page.goto(URL_ + '#clock'); await page.waitForSelector('#view-clock:not([hidden])'); };
  await only('bullet');
  check(/None of the games you picked/.test(await text('#ck-body')) && await page.locator('#ck-body a[href="#which"]').count() === 1, 'a time control you never play says so, with a way to pick others');
  await only('all');
  await page.click('[data-set=rushed]');
  await page.waitForSelector('#p-hint');
  check(/Rushed mistakes/.test(await text('#f-set-name')), 'Practice opens the rushed ones on Train');
  await d.ctx.close();

  const o = await open({ width: 1280, height: 860 }, JSON.stringify({ ...JSON.parse(stateOf(old)), accounts: { chesscom: { user: 'TestUser' }, lichess: { user: 'TestUser' } } }));
  await o.page.evaluate(() => localStorage.setItem('tactics-trainer.site-pick', 'all'));
  await o.page.reload();
  await o.page.waitForFunction(() => /2 games with clock times/.test(document.querySelector('#ck-sub').textContent));
  await o.page.waitForFunction(() => /1 game could not/.test(document.querySelector('#ck-status').textContent));
  check(true, 'older games are looked up, and the one that is gone is counted');
  const tm = await o.page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.v1')).games['chesscom:o1'].tm);
  check(tm?.l.join() === '598,590,580', 'their clock times are kept with the game');
  const before = o.asked.length;
  await o.page.reload();
  await o.page.waitForFunction(() => /1 game could not/.test(document.querySelector('#ck-status').textContent));
  check(!o.asked.slice(before).some((u) => /_ids/.test(u)), 'a game that has them is not asked for again');
  const seen = o.asked.length;
  await o.page.setViewportSize({ width: 1280, height: 400 });
  await o.page.goto(URL_ + '#profile'); await o.page.evaluate(() => scrollTo(0, 0)); await o.page.reload();
  await o.page.waitForSelector('#yo-more .item');
  await o.page.evaluate(() => scrollTo(0, 0));
  await o.page.waitForTimeout(500);
  check(o.asked.length === seen, `nothing is looked up until you open the clock (${o.asked.length - seen})`);
  await o.page.click('#yo-more a[href="#clock"]');
  await o.page.waitForFunction(() => /1 game could not/.test(document.querySelector('#ck-status').textContent));
  check(o.asked.length > seen, 'then it is');
  await o.ctx.close();

  const say = async (gs, re, msg) => { const n = await open({ width: 1280, height: 860 }, stateOf(gs)); await n.page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#view-clock').textContent), re); check(await n.page.locator('.ck-chart').count() === 0 && !n.asked.length, msg); await n.ctx.close(); };
  const base = Object.values(games)[0];
  await say({ x: { ...base, id: 'pgn:x', url: null, tm: false } }, 'None of these games came with clock times', 'games without clock times say why');
  await say({ x: { ...base, tm: undefined, timeClass: 'daily' } }, 'daily games', 'daily games have no clock to manage');

  const p = await open({ width: 360, height: 700 });
  await p.page.waitForSelector('.ck-dot');
  check(await p.fits(), 'the page fits a phone');
  check(await p.page.$eval('#view-clock .back', (a) => { const r = a.getBoundingClientRect(); return r.height >= 44 && r.left >= 0 && r.right <= innerWidth; }), 'the way back to You is easy to tap');
  await p.page.keyboard.press('Escape');
  await p.shot('phone');
  await p.page.locator('#ck-worst .item').last().tap();
  await p.page.waitForSelector('#p-hint');
  check(/Moments that cost you most/.test(await p.text('#f-set-name')), 'tapping a moment opens it on the board');
  await p.ctx.close();
  if (process.env.SHOTS) { const k = await open({ width: 1280, height: 860 }, state, { colorScheme: 'dark' }); await k.page.waitForSelector('.ck-dot'); await k.shot('dark'); await k.ctx.close(); }
} catch (e) { check(false, e.message); }
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
await browser.close();
server.kill();
console.log(ok ? 'CLOCK: PASS' : 'CLOCK: FAIL');
process.exit(ok ? 0 : 1);
