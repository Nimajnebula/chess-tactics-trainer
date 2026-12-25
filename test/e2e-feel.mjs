// What a visitor feels, in a real browser: the first position played before anything is asked, pieces
// that slide, the speaker button, the coach's moves and arrows on the board, how today's set ends, and
// the same on a phone.
// Run: node test/e2e-feel.mjs   (needs playwright and Chrome; starts python's http.server on :8798)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8798', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8798/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const NOW = Date.now();
const POS = [
  ['q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', ['d5c7', 'e8d7', 'c7a8'], 'Nc7+', 'Nf4', null],
  ['6k1/5ppp/8/8/8/8/r4PPP/3R2K1 w - - 0 1', ['d1d8'], 'Rd8#', 'h3', 1],
  ['q3k3/5ppp/8/3N4/8/8/5PP1/6K1 w - - 0 1', ['d5c7', 'e8d7', 'c7a8'], 'Nc7+', 'Nf4', null],
  ['q3k3/6pp/8/3N4/8/8/5PPP/6K1 w - - 0 1', ['d5c7', 'e8d7', 'c7a8'], 'Nc7+', 'Nf4', null],
  ['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ['d1d8'], 'Rd8#', 'h3', 1],
];
const puzzles = {}, games = {};
POS.forEach(([fen, solution, bestSan, playedSan, mate], i) => {
  const gameId = `chesscom:g${i}`, date = NOW - (i + 1) * 3600000, id = `${gameId}#13`;
  puzzles[id] = { id, gameId, site: 'Chess.com', date, user: 'TestUser', opponent: `Rival${i}`, userColor: 'w', ply: 12, moveNo: 7, fen, solution, bestSan, playedSan, lastMove: null, category: 'missed_win',
    themes: [], playedWin: 40, bestWin: 98, mate, box: 0, due: 0, attempts: 0, solved: 0, added: NOW };
  games[gameId] = { id: gameId, site: 'Chess.com', user: 'TestUser', opponent: `Rival${i}`, result: 'loss', userColor: 'w', date, timeClass: 'blitz', found: [], curve: [[1, 50], [2, 52], [7, 90], [8, 38], [10, 8]] };
});
const day = (n) => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
const rating = { r: 1530, rd: 90, vol: 0.06, n: 12, wins: 8, hist: [['start', 1500], [day(3), 1512], [day(2), 1498], [day(1), 1530]], mt: NOW };
const state = { puzzles, games, analysed: {}, lastImport: null, autoCheck: false, rating };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, saved, hash = '', opts = {}) {
  const ctx = await browser.newContext({ viewport, ...(opts.phone ? { isMobile: true, hasTouch: true } : {}), ...(opts.still ? { reducedMotion: 'reduce' } : {}) });
  await ctx.addInitScript((s) => {
    if (s && !localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s);
    // Counts the sounds: each tone starts one oscillator.
    window.tones = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) { window.tones++; return start.apply(this, a); };
  }, saved ? JSON.stringify(saved) : '');
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  const tap = async (from, to, bd = '#board') => { await page.click(`${bd} [data-sq="${from}"]`); await page.click(`${bd} [data-sq="${to}"]`); };
  const text = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  return { ctx, page, tap, text, shot };
}
const DESK = { width: 1280, height: 860 }, PHONE = { width: 375, height: 700 };
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

try {
  /* ---------- The first visit ---------- */
  {
    const { ctx, page, tap, text, shot } = await open(DESK, null);
    await page.waitForSelector('#fp-board [data-sq="c4"]');
    check(await text('#fp-title') === 'Turn your own mistakes into puzzles' && /Chess\.com and Lichess/.test(await text('#fp-sub')) && await page.locator('input').evaluateAll((els) => els.filter((e) => e.checkVisibility()).length) === 0, 'a first visit says what the site does and opens on a position, with nothing to fill in');
    check(!/\d/.test(await text('.win-now[data-win="first"]')), 'and does not say how good the position is: ' + await text('.win-now[data-win="first"]'));
    check(await page.locator('#fp-board .bd-arrows').count() === 0, 'nor point at anything');
    await shot('first');
    await tap('e5', 'c6', '#fp-board');
    await page.waitForFunction(() => /isn't it/.test(document.getElementById('fp-title').textContent));
    check(true, 'another move is not it: ' + await text('#fp-title'));
    await page.waitForFunction(() => document.querySelector('#fp-board [data-sq="e5"] .pc'), null, { timeout: 8000 });
    check(true, 'and goes back by itself');
    await tap('c4', 'f7', '#fp-board');
    await page.waitForFunction(() => /One more/.test(document.getElementById('fp-title').textContent));
    await page.waitForFunction(() => document.querySelector('#fp-board [data-sq="e7"] .pc') && !document.querySelector('#fp-board .locked'));
    await page.waitForTimeout(400);
    await tap('c3', 'd5', '#fp-board');
    await page.waitForFunction(() => document.getElementById('fp-title').textContent === 'Checkmate');
    await page.waitForFunction(() => /100%/.test(document.querySelector('.win-now[data-win="first"]').textContent), null, { timeout: 4000 }).catch(() => {});
    check(/100%/.test(await text('.win-now[data-win="first"]')), 'the mate fills the bar: ' + await text('.win-now[data-win="first"]'));
    check(await page.getAttribute('#fp-acts .btn.primary', 'href') === '#account/link', 'then it asks for your games');
    await page.waitForTimeout(900);
    await shot('first-done');
    await page.click('[data-fp="again"]');
    check(await text('#fp-title') === 'Turn your own mistakes into puzzles' && /mate in two/.test(await text('#fp-sub')), 'it can be played again');
    await page.click('[data-fp="show"]');
    await page.waitForFunction(() => document.getElementById('fp-title').textContent === 'That was the mate', null, { timeout: 5000 });
    check(true, 'and shown');
    await page.click('#fp-acts .btn.primary');
    await page.waitForSelector('#c-form'); // adding your own games starts with an account
    check(await page.isVisible('.setup-skip a[href="#home"]'), 'Find mine asks for an account, with a way to keep playing without one');
    await ctx.close();
  }

  /* ---------- Sliding, sounds, arrows and moves to click ---------- */
  {
    const { ctx, page, tap, text, shot } = await open(DESK, state, '#train');
    await page.waitForSelector('#board [data-sq="d5"] .pc');
    check(await page.locator('.bd-arrows, .cm').count() === 0, 'before it is solved nothing is pointed at and no move is named to click');
    await tap('d5', 'c7');
    check(await page.evaluate(() => document.getAnimations().some((a) => a.effect?.target?.closest?.('#board [data-sq="c7"]'))), 'the knight slides to its square');
    const first = await page.evaluate(() => window.tones);
    check(first > 0, `with a sound (${first} tones)`);
    await page.waitForFunction(() => document.querySelector('#board [data-sq="d7"] .pc'));
    await page.waitForTimeout(400);
    await tap('c7', 'a8');
    await page.waitForSelector('#p-next');
    await page.waitForSelector('#puzzle-card .cm.show', { timeout: 30000 });
    check(/Show the fork/.test(await text('#puzzle-card .coach')), 'the coach offers to show it: ' + await text('#puzzle-card .coach'));
    check((await text('#puzzle-card .coach')).length < 230, 'in a few short sentences');
    await page.click('#puzzle-card .cm.show');
    await page.waitForSelector('#board [data-arrow]');
    check((await page.$$eval('#board [data-arrow]', (gs) => gs.map((g) => g.dataset.arrow).sort().join())) === 'c7a8,c7e8', 'arrows go from the knight to the king and the queen');
    check(await page.isVisible('#board [data-sq="c7"] .pc'), 'with the position it happens in on the board');
    await page.waitForTimeout(400);
    await shot('fork');
    const color = await page.$eval('#board [data-arrow] path', (p) => getComputedStyle(p).stroke);
    check(!/255, 21\d/.test(color), `yellow stays with the main button (arrows are ${color})`);
    await page.click('#puzzle-card .cm:text-is("Kd7")');
    await page.waitForFunction(() => document.querySelector('#board [data-sq="d7"] .pc') && !document.querySelector('#board [data-arrow]'));
    check(true, 'a move in the text goes to its place on the board, and the arrows go');

    const muted = () => page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.prefs') || '{}').sound === 'off');
    check(await page.locator('[data-mute]').count() === 0, 'no speaker button in the way: sounds are in Settings');
    await page.keyboard.press('m');
    check(await muted(), 'M turns the sounds off');
    await page.waitForTimeout(100);
    const quiet = await page.evaluate(() => window.tones);
    await page.click('#p-next');
    await page.waitForFunction(() => document.querySelector('#board [data-sq="d1"] .pc'));
    await tap('d1', 'd8');
    await page.waitForSelector('#p-next');
    check(await page.evaluate(() => window.tones) === quiet, 'and then a solved puzzle makes none');
    await page.reload();
    await page.waitForSelector('#p-hint');
    check(await muted(), 'they stay off the next time');
    await page.keyboard.press('m');
    check(!await muted(), 'M turns them back on');
    await page.goto(`${URL_}#settings/training`);
    await page.waitForSelector('[data-pref="sound"]');
    check(await page.locator('[data-pref="sound"] button, button[data-pref="sound"]').count() >= 2, 'Settings has the same choice');

    /* ---------- The end of the set ---------- */
    await page.goto(`${URL_}#train`);
    for (let i = 0; i < 3; i++) {
      await page.waitForSelector('#p-show');
      await page.click('#p-show');
      await page.waitForSelector('#p-next');
      if (i === 2) check(await text('#p-next') === 'Next: an endgame', 'the last one leads to the endgame');
      await page.click('#p-next');
      await page.waitForTimeout(150);
    }
    await page.click('[data-day-skip=endgame]');
    await page.waitForSelector('.done-nums');
    const nums = await text('.done-nums');
    check(/^\d{3,4}\??( \+\d+)? ?puzzle rating/.test(nums), 'the end says your rating, and what the set added to it if it did: ' + nums);
    check(/1 day ?in a row/.test(nums) && await page.locator('.week i').count() === 7 && await page.locator('.week i:last-child.on').count() === 1, 'your days in a row, and the week with today filled in');
    check(/^Retry (a|the) puzzle you missed$/.test(await text('#done-body .btn.primary')) && await page.locator('.done-board .mini').count() === 1, 'and one of the moves that got away is on the board to try again');
    await page.waitForTimeout(1300);
    check(await page.locator('.done-more .done-list li').count() === 6 && !await page.locator('.done-more[open]').count(), 'every move is in a list that starts closed: ' + await page.locator('.done-more .done-list li').count());
    check(await page.locator('.done-l .btn.primary').count() === 1, 'with one main button');
    await shot('done');
    await page.click('#done-body .btn.primary');
    await page.waitForSelector('#p-hint');
    check(await page.evaluate(() => location.hash) === '#train', 'the button opens it on the board');
    await page.click('#p-show');
    await page.waitForSelector('#p-next');
    check(await text('#p-next') === 'Back to today', 'and the way on is back to today');

    /* ---------- You ---------- */
    await page.goto(`${URL_}#profile`);
    await page.waitForSelector('.yo-weeks');
    const box = await page.locator('.yo-weeks').boundingBox();
    check(box.y < 400 && box.x > 400, `the weeks are beside the words about this one (${Math.round(box.x)}, ${Math.round(box.y)})`);
    await page.waitForTimeout(700);
    await shot('you');
    await ctx.close();
  }

  /* ---------- Less motion ---------- */
  {
    const { ctx, page, tap } = await open(DESK, state, '#train', { still: true });
    await page.waitForSelector('#board [data-sq="d5"] .pc');
    await tap('d5', 'c7');
    check(await page.evaluate(() => !document.getAnimations().some((a) => a.effect?.target?.closest?.('#board [data-sq]') && a.playState === 'running')), 'with less motion asked for, pieces do not slide');
    await ctx.close();
  }

  /* ---------- Phones ---------- */
  {
    const { ctx, page, tap, shot } = await open(PHONE, null, '', { phone: true });
    await page.waitForSelector('#fp-board [data-sq="c4"]');
    check(await fits(page) && await page.evaluate(() => { const b = document.getElementById('fp-board').getBoundingClientRect(), n = document.querySelector('nav').getBoundingClientRect(); return b.bottom < n.top && b.width > 270; }), 'on a phone the first position is whole on the first screen');
    await shot('phone-first');
    await tap('c4', 'f7', '#fp-board');
    check(true, 'and can be played');
    await page.goto(`${URL_}#account/create`);
    await page.waitForSelector('.setup-mode button');
    const tabs = await page.$$eval('.setup-mode button', (bs) => bs.map((b) => ({ cut: b.scrollWidth > b.clientWidth, w: Math.round(b.getBoundingClientRect().width), right: b.getBoundingClientRect().right })));
    check(tabs.length === 2 && tabs.every((t) => !t.cut && t.right <= 375) && Math.abs(tabs[0].w - tabs[1].w) <= 1, 'Create account and Sign in are the same width, with nothing cut off: ' + tabs.map((t) => t.w).join(', '));
    await page.evaluate(() => localStorage.setItem('tactics-trainer.welcomed', '1'));
    await page.goto(`${URL_}#train`);
    await page.waitForSelector('#puzzle-card .starter a');
    const acts = await page.$$eval('#puzzle-card .acts > *', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.height), Math.round(r.width)]; }));
    const add = await page.$eval('#puzzle-card .starter a', (e) => e.getBoundingClientRect().height);
    check(acts.length === 3 && acts.every((a) => a[1] >= 44) && add >= 44, 'Train without games has a puzzle, with buttons and a link to add games that are easy to tap: ' + JSON.stringify(acts) + ', ' + Math.round(add));
    for (const v of ['library', 'openings', 'scorecard', 'profile']) {
      await page.goto(`${URL_}#${v}`);
      await page.waitForSelector(`#view-${v} .empty-page .btn.primary`);
      check(await fits(page) && await page.locator(`#view-${v} .btn.primary`).evaluateAll((bs) => bs.filter((b) => b.checkVisibility()).length) === 1, `${v} without games fits, says what will be there and has one button`);
    }
    await ctx.close();
  }
  {
    const { ctx, page, tap, shot } = await open(PHONE, state, '#train', { phone: true });
    await page.waitForSelector('#board [data-sq="d5"] .pc');
    check(await page.locator('#view-train [data-mute]').count() === 0, 'nor on a phone, where the row above the board is for the puzzle');
    await tap('d5', 'c7');
    await page.waitForFunction(() => document.querySelector('#board [data-sq="d7"] .pc'));
    await page.waitForTimeout(400);
    await tap('c7', 'a8');
    await page.waitForSelector('#puzzle-card .cm.show', { timeout: 30000 });
    await page.waitForTimeout(900);
    const at = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { coach: r('#puzzle-card .coach').bottom, next: r('#p-next'), nav: r('nav').top }; });
    check(at.next.bottom <= at.nav, `Next puzzle is on the screen, above the pages (${Math.round(at.next.bottom)}, ${Math.round(at.nav)})`);
    const end = await page.evaluate(async () => { scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 200)); const r = (s) => document.querySelector(s).getBoundingClientRect(); return [r('#puzzle-card .coach').bottom, r('#p-next').top].map(Math.round); });
    check(end[0] <= end[1], `and the whole explanation can be read above it (${end})`);
    await page.evaluate(() => scrollTo(0, 0));
    await shot('phone-solved');
    await page.click('#puzzle-card .cm.show');
    await page.waitForSelector('#board [data-arrow]');
    await page.waitForTimeout(600);
    check(await page.evaluate(() => { const b = document.getElementById('board').getBoundingClientRect(); return b.top >= -2 && b.bottom <= innerHeight; }), 'the arrows show on a board you can see whole');
    await page.click('#p-next');
    await page.waitForSelector('#p-hint');
    check(await page.evaluate(() => scrollY) === 0, 'the next puzzle starts at the top');
    await ctx.close();
  }
  check(!errors.length, 'no page errors: ' + errors.join(' | '));
} catch (err) {
  console.log('FAIL', err.message);
  console.error(err);
  ok = false;
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'ALL PASSED' : 'SOME CHECKS FAILED');
process.exit(ok ? 0 : 1);
