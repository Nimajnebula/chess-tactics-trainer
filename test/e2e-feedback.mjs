// Feedback, in Settings, in a real browser, with a mocked database: sending signed out and signed in,
// a send that fails, the page's shortcuts, and phones.
// Run: node test/e2e-feedback.mjs   (needs playwright and Chrome; starts python's http.server on :8867)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8867', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8867/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const NOW = Date.now(), FEN = 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1';
const STATE = JSON.stringify({ puzzles: { 'chesscom:a#1': { id: 'chesscom:a#1', gameId: 'chesscom:a', site: 'Chess.com', date: NOW, user: 'TestUser', opponent: 'Rival', userColor: 'w', ply: 12, moveNo: 18, fen: FEN, solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: null, category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: NOW } },
  games: { 'chesscom:a': { id: 'chesscom:a', site: 'Chess.com', user: 'TestUser', opponent: 'Rival', result: 'loss', userColor: 'w', date: NOW, timeClass: 'blitz', found: [], curve: [[1, 50]] } }, analysed: {}, lastImport: null, autoCheck: false });
const SESSION = JSON.stringify({ access_token: 'at-1', refresh_token: 'rt-1', expires_at: NOW + 3600000, user: { id: '00000000-0000-4000-8000-000000000001', email: 'a@example.com' }, chess: [] });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, { state = null, session = null } = {}) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([s, u]) => {
    if (s) localStorage.setItem('tactics-trainer.v1', s);
    if (u) localStorage.setItem('tactics-trainer.session', u);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } } });
  }, [state, session]);
  const api = { status: 201, got: [] };
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://*.supabase.co/rest/v1/feedback', (r) => {
    if (r.request().method() === 'POST') api.got.push({ row: r.request().postDataJSON(), auth: r.request().headers().authorization });
    return r.fulfill({ status: r.request().method() === 'POST' ? api.status : 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '' });
  });
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, api };
}
const DESK = { width: 1280, height: 860 };
try {
  { // Someone new, signed out
    const { ctx, page, api } = await open(DESK);
    await page.goto(URL_);
    await page.waitForSelector('#fp-board');
    await page.goto(URL_ + '#profile');
    await page.click('#yo-more a[href="#settings"]');
    await page.click('.set-fb');
    check(await page.evaluate(() => document.activeElement.id) === 'fb-text', 'a first visitor finds it under You, in Settings, ready to type');
    await page.click('#fb-send');
    check(/Write a message/.test(await page.textContent('#fb-msg')) && !api.got.length, 'an empty message is not sent');
    api.status = 404;
    await page.fill('#fb-text', 'The board is great');
    await page.fill('#fb-name', 'Ann');
    await page.click('#fb-send');
    await page.waitForSelector('#fb-copy:visible');
    check(await page.inputValue('#fb-text') === 'The board is great' && /did not go through/.test(await page.textContent('#fb-msg')), 'a failed send says so and keeps the message');
    await page.click('#fb-copy');
    check(await page.evaluate(() => window.copied) === 'The board is great', 'and it can be copied');
    await page.keyboard.press('Escape');
    check(!await page.isVisible('#fb-dialog'), 'Escape closes the form');
    await page.click('.set-fb');
    check(await page.inputValue('#fb-text') === 'The board is great' && await page.inputValue('#fb-name') === 'Ann', 'what was typed is still there');
    api.status = 201; api.got.length = 0;
    await page.click('#fb-send');
    await page.waitForSelector('#fb-done:visible');
    const { row, auth } = api.got[0];
    check(api.got.length === 1 && row.message === 'The board is great' && row.name === 'Ann' && row.page === '#account' && !row.position && /1280x860/.test(row.device) && !auth, 'sent once, with the page and browser, and no account: ' + JSON.stringify(row));
    await page.click('#fb-done [data-fb-close]');
    await page.click('.set-fb');
    check(await page.inputValue('#fb-text') === '' && await page.isVisible('#fb-form'), 'the next message starts empty');
    await ctx.close();
  }
  { // Signed in, on Train
    const { ctx, page, api } = await open(DESK, { state: STATE, session: SESSION });
    await page.goto(URL_ + '#train');
    await page.waitForSelector('#p-hint');
    const before = await page.textContent('#puzzle-card');
    await page.goto(URL_ + '#settings');
    await page.click('.set-fb');
    check(await page.inputValue('#fb-name') === 'TestUser', 'the name is filled in, and can be changed');
    check(!/win|chance|blunder/i.test(await page.textContent('#fb-form')), 'the form gives nothing away about the puzzle');
    const soundBefore = await page.getAttribute('[data-pref=sound][aria-pressed=true]', 'data-value');
    await page.focus('#fb-send');
    await page.keyboard.press('h'); await page.keyboard.press('m');
    check(await page.textContent('#puzzle-card') === before && await page.getAttribute('[data-pref=sound][aria-pressed=true]', 'data-value') === soundBefore, 'the shortcuts rest while the form is open');
    await page.fill('#fb-text', 'Wrong answer?');
    await page.click('#fb-send');
    await page.waitForSelector('#fb-done:visible');
    check(api.got[0].row.position === FEN && api.got[0].row.page === '#train' && api.got[0].auth === 'Bearer at-1', 'the position and the sign-in go along');
    await ctx.close();
  }
  { // Between phone and desktop, and phones
    for (const width of [870, 1181, 360]) {
      const { ctx, page } = await open({ width, height: 740 }, { state: STATE });
      await page.goto(URL_ + '#settings');
      const btn = page.locator('[data-feedback]:visible');
      await btn.waitFor();
      await btn.scrollIntoViewIfNeeded();
      const r = await btn.evaluate((b) => { const a = b.getBoundingClientRect(); const hit = document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2);
        return { on: b.contains(hit), tall: a.height >= 44 && a.width >= 44, fits: document.documentElement.scrollWidth <= innerWidth && a.right <= innerWidth }; });
      check(r.on && r.tall && r.fits, `${width}px: one row in Settings, in reach`);
      await page.locator('[data-feedback]:visible').click();
      const d = await page.locator('#fb-dialog').boundingBox();
      check(d.x >= 0 && d.x + d.width <= width && d.y >= 0 && d.y + d.height <= 740, `${width}px: the form fits the screen`);
      await ctx.close();
    }
  }
} catch (e) { check(false, e.message); }
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
await browser.close();
server.kill();
console.log(ok ? 'FEEDBACK: PASS' : 'FEEDBACK: FAIL');
process.exit(ok ? 0 : 1);
