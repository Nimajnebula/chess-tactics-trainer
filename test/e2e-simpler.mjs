// The simpler site in a real browser: Continue on Practice, the search on Opening practice, swipes through a
// game and the tabs of You, the bar with the page's name on a phone, and rows you can tap anywhere.
// Run: node test/e2e-simpler.mjs   (needs playwright and Chrome; starts python's http.server on :8931)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8931', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8931/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const now = Date.now(), games = {}, puzzles = {};
const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
for (let i = 0; i < 10; i++) {
  games[`g${i}`] = { id: `g${i}`, site: 'Chess.com', user: 'TestUser', userColor: i % 2 ? 'b' : 'w', result: i < 4 ? 'loss' : 'win', how: '', timeClass: 'blitz', date: now - (i + 1) * 86400000, at15: 50, curve: [[5, 50], [20, 55]], opponent: 'Rival', found: [], chancesMissed: 0, sk: { v: 1 } };
  if (i < 4) puzzles[`g${i}#38`] = { id: `g${i}#38`, gameId: `g${i}`, user: 'TestUser', site: 'Chess.com', category: 'missed_win', moveNo: 20, ply: 38, fen: FORK, lastMove: null, solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 90, playedWin: 50, userColor: 'w', themes: ['fork'], opponent: 'Rival', box: 0, due: now, attempts: 0, solved: 0 };
}
const saved = JSON.stringify({ puzzles, games, analysed: {}, lastImport: null, autoCheck: false });

// Lichess's copy of the master game on the board.
const PGN = '[White "Carlsen, Magnus"]\n[Black "Caruana, Fabiano"]\n[Result "1-0"]\n[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 1-0';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, touch) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, saved);
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route(/lichess\.org\/.*(pgn|broadcast|study)/, (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/x-chess-pgn', body: PGN }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return page;
}
const text = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
const hash = (page) => page.evaluate(() => location.hash);
const go = async (page, to) => { await page.goto(URL_ + to); await page.waitForTimeout(150); };
// A finger from one point to another, as the browser sends it.
async function swipe(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const at = ([x, y]) => [{ x, y }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
  for (const k of [0.4, 0.8, 1]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from.map((v, i) => v + (to[i] - v) * k)) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
}

try {
  const page = await open({ width: 1280, height: 860 });

  /* ---------- Pick up where you left off ---------- */
  await go(page, '#practice');
  check(await text(page, '#pr-top .btn') !== 'Continue', 'nothing begun: Practice says what to work on');
  await go(page, '#scorecard');
  await page.click('#sc-first .item');
  await page.waitForSelector('#p-hint');
  await go(page, '#practice');
  check(await text(page, '#pr-top h1') === 'Knight forks' && /4 still to find/.test(await text(page, '#pr-top')) && await text(page, '#pr-top .btn') === 'Continue', 'a set you began is on top: ' + await text(page, '#pr-top'));
  check(await page.locator('#pr-top .acts .txt').count() === 1, 'what costs you most is still beside it');
  await page.click('#pr-top .btn');
  await page.waitForSelector('#f-set:not([hidden])');
  check(await text(page, '#f-set-name') === 'Knight forks', 'Continue goes on with it');
  await go(page, '#lines/learn/sicilian.najdorf~2');
  await page.waitForSelector('#ol-say h2');
  await go(page, '#practice');
  check(await text(page, '#pr-top h1') === 'Sicilian Defense: Najdorf' && /at move 3 of \d+/.test(await text(page, '#pr-top')), 'a lesson too, at the move you left it: ' + await text(page, '#pr-top p'));
  await page.click('#pr-top .btn');
  await page.waitForSelector('#ol-say h2');
  check(await hash(page) === '#lines/learn/sicilian.najdorf~2', 'and it opens there');
  await go(page, '#endgames/back-rank');
  await page.waitForSelector('#eg-say');
  await go(page, '#practice');
  check(await text(page, '#pr-top .btn') === 'Continue' && await page.getAttribute('#pr-top .btn', 'href') === '#endgames/back-rank', 'an endgame as well');
  await page.reload();
  await page.waitForSelector('#pr-top .btn');
  check(await text(page, '#pr-top .btn') === 'Continue', 'it is still there after a reload');

  /* ---------- Finding an opening ---------- */
  await go(page, '#lines');
  await page.waitForSelector('#ol-q');
  await page.fill('#ol-q', 'najdorf');
  check(/Najdorf/.test(await text(page, '#ol-found .item')) && await page.getAttribute('#ol-found .item', 'href') === '#lines/learn/sicilian.najdorf', 'typing Najdorf finds its lesson');
  await page.fill('#ol-q', 'zzz');
  check(/No lesson or opening called “zzz”/.test(await text(page, '#ol-found')), 'a name nobody knows says so');
  await page.fill('#ol-q', '');
  check(await page.locator('#ol-found .item').count() === 10, 'an empty box shows them all again');

  /* ---------- A phone ---------- */
  const phone = await open({ width: 390, height: 700 }, true);
  await go(phone, '#weaknesses');
  await swipe(phone, [300, 500], [120, 505]);
  check(await hash(phone) === '#scorecard', 'a swipe to the left on Habits opens the next page about you, Tactics');
  await swipe(phone, [100, 500], [300, 505]);
  check(await hash(phone) === '#weaknesses', 'and to the right the last one');
  await swipe(phone, [100, 500], [300, 505]);
  check(await hash(phone) === '#weaknesses', 'before the first there is nothing');
  await swipe(phone, [200, 600], [190, 300]);
  check(await hash(phone) === '#weaknesses', 'scrolling is no swipe: ' + await hash(phone));

  await phone.evaluate(() => scrollTo(0, 0));
  for (const [view, name] of [['weaknesses', 'Habits'], ['how', 'How it works'], ['puzzles', 'Puzzles']]) {
    await go(phone, `#${view}`);
    await phone.waitForTimeout(1000); // the page goes to its top a few times on a phone
    check(await phone.isHidden('.top-bar'), `${name}: at the top the title is enough`);
    await phone.evaluate(() => scrollTo(0, 400));
    await phone.waitForTimeout(150);
    check(await phone.isVisible('.top-bar') && await text(phone, '.top-bar') === name && await phone.$eval('.top-bar', (b) => b.getBoundingClientRect().top === 0), `${name}: further down the bar says where you are`);
  }
  await go(phone, '#weaknesses');
  const row = await phone.locator('#yo-habits button.item').first().boundingBox();
  check(row.width >= 340 && row.height >= 60, `a row is one big target (${Math.round(row.width)} by ${Math.round(row.height)})`);
  await phone.touchscreen.tap(row.x + 20, row.y + row.height - 8);
  await phone.waitForSelector('#f-set:not([hidden])');
  check(await hash(phone) === '#train' && await phone.isHidden('.top-bar'), 'tapping its corner practices it, and a board has no bar over it');

  /* ---------- A master game, move by move ---------- */
  await go(phone, '#lines/w/e4_e5_Nf3_Nc6_Bb5');
  const link = await phone.waitForSelector('.ol-follow a', { state: 'attached' });
  await go(phone, await link.getAttribute('href'));
  await phone.waitForSelector('#gm-say [data-go=next]');
  await phone.waitForTimeout(300);
  const placed = () => phone.$$eval('#gm-board [data-sq]', (sq) => sq.map((s) => s.querySelector('.pc')?.className || '-').join());
  // The middle of the board has empty squares: start on one.
  const empty = async () => { const b = await phone.$eval('#gm-board', (el) => { const e = [...el.querySelectorAll('[data-sq]')].filter((s) => !s.querySelector('.pc')).map((s) => s.getBoundingClientRect()).find((r) => r.left > 200 && r.right < 340); return [e.left + e.width / 2, e.top + e.height / 2]; }); return b; };
  const before = await placed(), from = await empty();
  await swipe(phone, from, [from[0] - 120, from[1] + 3]);
  const after = await placed();
  check(after !== before, `a swipe on the board steps to the next move of a game (${from.map(Math.round)}, ${await hash(phone)})`);
  await swipe(phone, [60, from[1]], [220, from[1]]);
  check(await placed() === before, 'and back');
  check(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is wider than the phone');
} catch (e) { check(false, e.stack); }
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
await browser.close();
server.kill();
console.log(ok ? 'SIMPLER: PASS' : 'SIMPLER: FAIL');
process.exit(ok ? 0 : 1);
