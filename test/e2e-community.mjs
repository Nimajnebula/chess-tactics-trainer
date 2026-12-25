// The community numbers in a real browser, with a mocked database: the line at the bottom of Today,
// a solved puzzle that is counted, a database without them, and phones.
// Run: node test/e2e-community.mjs   (needs playwright and Chrome; starts python's http.server on :8899)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8899', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8899/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const NOW = Date.now(), FEN = 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1';
const STATE = JSON.stringify({ puzzles: { 'chesscom:a#1': { id: 'chesscom:a#1', gameId: 'chesscom:a', site: 'Chess.com', date: NOW, user: 'TestUser', opponent: 'Rival', userColor: 'w', ply: 12, moveNo: 18, fen: FEN, solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: null, category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: NOW } },
  games: { 'chesscom:a': { id: 'chesscom:a', site: 'Chess.com', user: 'TestUser', opponent: 'Rival', result: 'loss', userColor: 'w', date: NOW, timeClass: 'blitz', found: [], curve: [[1, 50]] } }, analysed: {}, lastImport: null, autoCheck: false });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, { counts = true, session = false, status = 200, answer = {}, state = STATE, dark = false } = {}) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  if (state) await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, state);
  if (counts) await ctx.addInitScript(() => localStorage.setItem('tactics-trainer.count-here', '1'));
  if (session) await ctx.addInitScript((s) => localStorage.setItem('tactics-trainer.session', s), JSON.stringify({ access_token: 'at-1', refresh_token: 'rt-1', expires_at: NOW + 3600000, user: { id: '00000000-0000-4000-8000-000000000001', email: 'a@example.com' }, chess: [] }));
  const got = [];
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://*.supabase.co/rest/v1/rpc/site_numbers', (r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() !== 'POST') return r.fulfill({ status: 204, headers: cors });
    got.push({ ...r.request().postDataJSON(), auth: r.request().headers().authorization });
    return r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify({ online: 4, solved: 1204, shared: 86, change: null, ...answer }) });
  });
  const left = [];
  await ctx.route('https://*.supabase.co/rest/v1/rpc/site_leave', (r) => {
    if (r.request().method() === 'POST') left.push(r.request().postDataJSON());
    return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
  });
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, got, left };
}
const line = (page) => page.$$eval('#t-community > span', (els) => els.map((e) => e.textContent).join(' | '));
// Whether the line is on the screen, clear of the board and of everything above it.
const clear = (page) => page.evaluate(() => {
  const box = (s) => document.querySelector(s).getBoundingClientRect(), c = box('#t-community');
  const over = (b) => b.width && c.left < b.right - 1 && b.left < c.right - 1 && c.top < b.bottom - 1 && b.top < c.bottom - 1;
  return { bottom: Math.round(c.bottom), scroll: document.documentElement.scrollHeight - innerHeight, wide: document.documentElement.scrollWidth - innerWidth,
    over: ['#home-train', '#t-title', '#t-sub', '#t-stats'].filter((s) => over(box(s))) };
});
const shots = process.env.SHOTS;
try {
  {
    const { ctx, page, got } = await open({ width: 1280, height: 860 });
    await page.goto(URL_);
    await page.waitForSelector('#t-community > span');
    check(await line(page) === '1,204 puzzles solved | 86 shared | 4 online', `one line at the bottom of Today: ${await line(page)}`);
    check(await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return document.querySelector('#t-community > b').textContent === 'Community stats' && r('#t-community > b').bottom <= r('#t-community > span').top + 1 && Math.abs(r('#t-community > span').top - r('#t-community > span:last-child').top) < 2; }), 'in one row, under the label Community stats');
    const at = await clear(page);
    check(!at.over.length && at.bottom <= 860 && at.wide <= 0, `it covers nothing and fits the screen: ${JSON.stringify(at)}`);
    if (shots) await page.screenshot({ path: `${shots}/computer.png` });
    check(got.length === 1 && got[0].just_solved === 0, 'one call for the page');
    await page.goto(`${URL_}#train`);
    await page.waitForSelector('#board [data-sq="d5"]');
    check(!await page.isVisible('#t-community'), 'it is on no other page');
    const move = async (a, b) => { for (const s of [a, b]) await page.click(`#board [data-sq="${s}"]`); };
    await move('d5', 'c7');
    await page.waitForTimeout(900);
    await move('c7', 'a8');
    await page.waitForFunction(() => localStorage.getItem('tactics-trainer.solves') === '1');
    check(true, 'a solved puzzle is noted');
    await page.goto(`${URL_}#home`);
    await page.reload();
    await page.waitForSelector('#t-community > span');
    check(got.at(-1).just_solved === 1 && got.every((x) => !x.browser && !x.auth), 'and goes up with the next call; signed out, nobody is counted as online');
    check(await page.evaluate(() => localStorage.getItem('tactics-trainer.solves')) === '0', 'once');
    await ctx.close();
  }
  { // A copy of the site on someone's own machine, like every other test here
    const { ctx, page, got } = await open({ width: 1280, height: 860 }, { counts: false });
    await page.goto(URL_);
    await page.waitForSelector('#t-acts .btn');
    await page.waitForTimeout(700);
    check(!got.length && !await page.isVisible('#t-community'), 'a copy on someone\'s own machine never reaches the real numbers');
    await ctx.close();
  }
  { // Signed in: online while the page is in view
    const { ctx, page, got, left } = await open({ width: 1280, height: 860 }, { session: true });
    await page.goto(URL_);
    await page.waitForSelector('#t-community > span');
    check(got.length === 1 && got[0].auth === 'Bearer at-1' && /^[0-9a-f-]{36}$/.test(got[0].browser), 'signed in, the account counts as online');
    const view = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
    await view(true);
    for (let i = 0; i < 40 && !left.length; i++) await page.waitForTimeout(50);
    check(left.length === 1 && left[0].browser === got[0].browser, 'and is taken off as soon as the page is left');
    await view(false);
    for (let i = 0; i < 40 && got.length < 2; i++) await page.waitForTimeout(50);
    check(got.length === 2 && got[1].browser === got[0].browser, 'and back on as soon as it is in view again');
    await ctx.close();
  }
  for (const [name, status] of [['not turned on', 404], ['failing', 500]]) {
    const { ctx, page, got } = await open({ width: 1280, height: 860 }, { status });
    await page.goto(URL_);
    await page.waitForSelector('#t-acts .btn');
    for (let i = 0; i < 40 && !got.length; i++) await page.waitForTimeout(100);
    await page.waitForTimeout(200);
    check(got.length === 1 && !await page.isVisible('#t-community') && await page.isVisible('#t-acts .btn'), `${name}: no line, and Today works as before`);
    await ctx.close();
  }
  for (const [w, h] of [[390, 844], [360, 740]]) { // Phones: one row over the way to go on
    const { ctx, page } = await open({ width: w, height: h }, { answer: { solved: 12040, change: 24 } });
    await page.goto(URL_);
    await page.waitForSelector('#t-community > span');
    const { high, shown, over, start } = await page.evaluate(() => {
      const c = document.querySelector('#t-community').getBoundingClientRect(), b = document.querySelector('#t-acts .btn').getBoundingClientRect();
      return { high: Math.round(c.height), over: c.bottom <= b.top, start: b.bottom <= innerHeight,
        shown: [...document.querySelectorAll('#t-community > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom <= c.bottom + 1 && r.right <= innerWidth; }).map((e) => e.innerText.trim()).join(' | ') };
    });
    check(high < 26 && shown === 'Community | 12,040 solved | 86 shared | 4 online', `${w} wide: one row with the label and all three counts: ${shown} (${high}px)`);
    check(over && start, 'over the Start button, which stays on the screen');
    if (shots) await page.screenshot({ path: `${shots}/phone-${w}.png` });
    await ctx.close();
  }
  for (const [w, h] of [[1280, 860], [390, 844]]) {
    const days = JSON.parse(STATE), d = new Date();
    days.days = [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`];
    days.rating = { r: 1512, rd: 90, vol: 0.06, n: 12, wins: 7, hist: [['start', 1500], [days.days[0], 1512]], mt: 1 };
    const { ctx, page } = await open({ width: w, height: h }, { state: JSON.stringify(days) });
    await page.goto(URL_);
    await page.waitForSelector('#t-community > span');
    const at = await clear(page);
    // On a phone your own numbers wait until today is done (css/app.css); this line still fits.
    check(await page.isVisible('#t-stats p') === w > 600 && !at.over.length && at.bottom <= h && at.wide <= 0, `${w}x${h}: your own numbers come first: ${JSON.stringify(at)}`);
    if (shots) await page.screenshot({ path: `${shots}/stats-${w}.png` });
    await ctx.close();
  }
  for (const [w, h] of [[390, 844], [360, 640], [844, 390], [900, 600], [1024, 700], [1440, 900], [1920, 1080]]) {
    const { ctx, page } = await open({ width: w, height: h }, { answer: { change: 24 }, dark: w === 1440 });
    await page.goto(URL_);
    await page.waitForSelector('#t-community > span');
    await page.waitForTimeout(150);
    const at = await clear(page);
    check(!at.over.length && at.wide <= 0, `${w}x${h}: with every number in it, it covers nothing: ${JSON.stringify(at)}`);
    if (shots) await page.screenshot({ path: `${shots}/${w}x${h}.png` });
    await ctx.close();
  }
  check(!errors.length, `no page errors ${errors.join('; ')}`);
} catch (e) { check(false, e.stack); } finally { await browser.close(); server.kill(); }
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
