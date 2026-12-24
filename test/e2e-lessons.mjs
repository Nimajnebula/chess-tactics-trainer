// The lessons after a puzzle, in a real browser with the real Stockfish: Why not?, Play it out,
// Your week, the one menu on Masters and on phones, and adding the site to a phone's home screen.
// Run: node test/e2e-lessons.mjs   (needs playwright and Chrome; starts python's http.server on :8821)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8821', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8821/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// 24 games: 9 in the last week and 15 in the weeks before, each with one missed knight fork.
const NOW = Date.now(), DAY = 86400000;
const puzzles = {}, games = {};
for (let i = 0; i < 24; i++) {
  const recent = i < 9, date = NOW - (recent ? i * 0.7 * DAY + 60000 : (i + 1) * DAY), id = `chesscom:g${i}`;
  const result = recent ? ['win', 'loss', 'win', 'loss', 'win', 'draw', 'win', 'win', 'loss'][i] : ['loss', 'win', 'loss'][i % 3];
  games[id] = { id, site: 'Chess.com', user: 'TestUser', opponent: `Rival${i}`, result, userColor: 'w', date, timeClass: 'blitz', found: [], at15: recent ? 58 : 47, curve: [[1, 50]] };
  puzzles[`${id}#13`] = { id: `${id}#13`, gameId: id, site: 'Chess.com', date, user: 'TestUser', opponent: `Rival${i}`, userColor: 'w', ply: 12, moveNo: 18, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: null, category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: NOW };
}
const state = JSON.stringify({ puzzles, games, analysed: {}, lastImport: null, autoCheck: false });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, hash, saved = state) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => { if (s && !localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, saved);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  const tap = async (from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };
  const text = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  const says = (sel, re) => page.waitForFunction(([s, r]) => new RegExp(r).test(document.querySelector(s)?.textContent || ''), [sel, re], { timeout: 45000 });
  const go = async (h, sel) => { await page.goto(URL_ + h); await page.waitForSelector(sel); };
  const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  return { ctx, page, tap, text, says, go, shot };
}
const DESK = { width: 1280, height: 860 }, PHONE = { width: 375, height: 700 };
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const inView = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, sel);

async function trainPage(viewport, name) {
  const { ctx, page, tap, text, says, shot } = await open(viewport, '#train');
  await page.waitForSelector('#p-hint');
  /* ---------- Why not? ---------- */
  check(await page.locator('#p-why').count() === 0, `${name}: nothing offers to explain before a move is tried`);
  await tap('d5', 'b4');
  await page.waitForSelector('#p-why', { timeout: 45000 });
  check(!/answers/.test(await text('#puzzle-card')), `${name}: after a wrong move the answer stays hidden until asked for`);
  await page.click('#p-why');
  await says('#puzzle-card', 'Black answers Qa1#, which is checkmate');
  check(true, `${name}: Why not? says what the answer is`);
  check(await page.locator('#board [data-sq="a1"] .bQ').count() === 1, `${name}: and plays it out on the board`);
  check(!/Nc7/.test(await text('#puzzle-card')), `${name}: the right move is not given away`);
  check(await inView(page, '#p-back'), `${name}: Try again is in view`);
  await shot(`${name}-why-not`);
  await page.keyboard.press('r');
  await page.waitForSelector('#board [data-sq="d5"] .wN');
  check(await page.locator('#p-back').count() === 0, `${name}: Try again brings the puzzle back`);
  await tap('d5', 'b4');
  await page.waitForSelector('#p-why', { timeout: 45000 });
  await tap('d5', 'c7');
  check(await page.locator('#p-why').count() === 0, `${name}: the right move takes the button away`);
  await page.waitForFunction(() => document.querySelector('#board [data-sq="d7"] .bK'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await tap('c7', 'a8');
  await page.waitForSelector('#p-out', { timeout: 45000 });
  check(true, `${name}: a wrong try and its lesson leave the puzzle solvable`);

  /* ---------- Play it out ---------- */
  await page.click('#p-out');
  await says('.po-turn', 'to move');
  check(/Now hold it/.test(await text('#puzzle-card')) && await page.locator('#po-stop').count() === 1, `${name}: Play it out sets a goal and can be stopped`);
  await shot(`${name}-play-it-out`);
  check(await page.locator('#po-undo').isDisabled().catch(() => true), `${name}: nothing to take back yet`);
  await tap('g1', 'f1');
  await says('.po-turn', 'move 2');
  check(await page.locator('#board [data-sq="f1"] .wK').count() === 1, `${name}: Stockfish answers and it is your move again`);
  await page.click('#po-undo');
  await says('.po-turn', 'move 1|to move');
  check(await page.locator('#board [data-sq="g1"] .wK').count() === 1, `${name}: a move can be taken back`);
  await page.click('#po-stop');
  await page.waitForSelector('#p-out');
  check(await page.locator('#p-next').count() === 1, `${name}: Stop goes back to the solved puzzle`);
  check(await fits(page), `${name}: nothing sticks out of the page`);
  await ctx.close();
}

async function wonOut() {
  // Mate in two, first move as the puzzle: the rest is won in Play it out by a real checkmate.
  const one = JSON.parse(state);
  const id = 'chesscom:g0#13';
  one.puzzles = { [id]: { ...puzzles[id], fen: '7k/8/5K2/8/8/8/8/Q7 w - - 0 1', solution: ['f6f7'], bestSan: 'Kf7', mate: 2, category: 'missed_mate' } };
  const { ctx, page, tap, says, text } = await open(DESK, '#train', JSON.stringify(one));
  await page.waitForSelector('#p-hint');
  await tap('f6', 'f7');
  await page.waitForSelector('#p-out', { timeout: 45000 });
  await page.click('#p-out');
  await says('.po-turn', 'to move');
  check(/Now win it/.test(await text('#puzzle-card')), 'a winning position has to be won');
  for (let i = 0; i < 8 && !/You finished it off/.test(await text('#puzzle-card')); i++) {
    // Queen mates next to the king or along the edge: find a mating move in the page's own rules.
    const mv = await page.evaluate(async () => {
      const { Chess } = await import('./js/vendor/chess.js');
      const at = {};
      document.querySelectorAll('#board [data-sq]').forEach((s) => { const c = [...s.querySelectorAll('*'), s].flatMap((e) => [...e.classList]).find((x) => /^[wb][KQRBNP]$/.test(x)); if (c) at[s.dataset.sq] = c; });
      const ch = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1'); ch.clear();
      for (const [sq, c] of Object.entries(at)) ch.put({ type: c[1].toLowerCase(), color: c[0] }, sq);
      const ms = ch.moves({ verbose: true });
      const m = ms.find((x) => x.san.endsWith('#')) || ms.find((x) => x.piece === 'q' && !x.san.includes('+'));
      return [m.from, m.to];
    });
    await tap(...mv);
    await page.waitForTimeout(1500);
  }
  await says('#puzzle-card', 'You finished it off in');
  check(await page.locator('#p-next').count() === 1, 'checkmate wins the played-out game');
  check(await page.evaluate((k) => JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles[k].wonOut > 0, id), 'and the puzzle remembers it');
  await ctx.close();
}

async function week() {
  const { ctx, page, text, go, shot } = await open(DESK, '#week');
  await page.waitForSelector('#wr-body [data-fix]');
  check(/% of the points/.test(await text('#wr-title')), `Your week leads with the points: ${await text('#wr-title')}`);
  check(/four weeks before/.test(await text('#wr-sub')), 'it compares with the four weeks before');
  check(/up from 47%/.test(await text('#wr-body')), 'it says what got better');
  check(/Missing knight forks/.test(await text('#wr-body')) && /3½ points/.test(await text('#wr-body')), 'it names the mistake that cost the most, and how much');
  check(await page.locator('#view-week .subnav [aria-current]').first().textContent() === 'Your week', 'its tab is the current one');
  await shot('desktop-week');
  await go('#week/1', '#wr-title');
  check(/0% to|%|No games/.test(await text('#wr-title')), 'the week before has its own page');
  for (const w of [1200, 1000, 870]) {
    await page.setViewportSize({ width: w, height: 860 });
    for (const v of ['profile', 'week', 'weaknesses', 'clock', 'scorecard', 'openings', 'friends']) {
      await go(`#${v}`, `#view-${v} .subnav a`);
      const box = await page.evaluate((id) => { const a = [...document.querySelectorAll(`#view-${id} .subnav a`)].map((e) => e.getBoundingClientRect()); return { rows: new Set(a.map((r) => Math.round(r.top))).size, right: Math.max(...a.map((r) => r.right)) }; }, v);
      check(box.rows === 1 && box.right <= w, `${v}: the seven tabs stay on one row at ${w}px`);
    }
  }
  await page.setViewportSize(DESK);
  await go('#week', '#wr-body [data-fix]');
  await page.locator('#wr-body [data-fix]').first().click();
  await page.waitForSelector('#p-hint');
  check(await page.locator('#board [data-sq="d5"] .wN').count() === 1, 'its puzzles open on the board');
  await ctx.close();
  const none = await open(DESK, '#week', JSON.stringify({ puzzles: {}, games: {}, analysed: {} }));
  await none.page.waitForSelector('#view-week:not([hidden])');
  check((await none.text('#view-week')).length > 20 && await none.page.locator('#wr-body [data-fix]').count() === 0, 'without games it says what to do instead');
  await none.ctx.close();
}

async function menus() {
  const d = await open(DESK, '#masters');
  await d.page.waitForSelector('#m-shelves option[value="by:Tal"]', { state: 'attached' });
  check(await d.page.locator('#view-masters button:visible').count() < 21 && await d.page.locator('#m-shelves').count() === 1, 'Masters has one menu instead of rows of buttons');
  await d.page.selectOption('#m-shelves', 'by:Tal');
  check(await d.page.inputValue('#m-shelves') === 'by:Tal', 'a pick stays picked');
  check(await d.page.locator('#view-masters .subnav').isVisible() && !await d.page.locator('#view-masters .submenu').isVisible(), 'a computer keeps the row of tabs');
  await d.ctx.close();

  const p = await open(PHONE, '#masters');
  await p.page.waitForSelector('#view-masters .submenu summary');
  check(!await p.page.locator('#view-masters .subnav').isVisible(), 'a phone has no row of tabs to cut off');
  check(/Masters$/.test(await p.text('#view-masters .submenu summary')), 'its menu names the page you are on');
  await p.page.click('#view-masters .submenu summary');
  await p.shot('phone-menu');
  await p.page.keyboard.press('Escape');
  check(!await p.page.locator('#view-masters .submenu').evaluate((e) => e.open), 'Escape closes the menu');
  await p.page.click('#view-masters .submenu summary');
  await p.page.locator('#view-masters .submenu a', { hasText: 'Unfinished wins' }).click();
  await p.page.waitForSelector('#view-finish:not([hidden])');
  check(!await p.page.locator('#view-finish .submenu').evaluate((e) => e.open), 'a pick opens its page with the menu closed');
  await p.go('#week', '#wr-title');
  check(await fits(p.page), 'Your week fits a phone');
  await p.shot('phone-week');
  // The speaker button has to stand out from the page behind it.
  await p.go('#practice', '.side .mute');
  const gap = await p.page.evaluate(() => {
    const rgb = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const a = rgb(getComputedStyle(document.querySelector('.side .mute')).color), b = rgb(getComputedStyle(document.body).backgroundColor);
    return Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  });
  check(gap > 120, `the speaker button is easy to see on a phone (${gap})`);
  await p.go('#settings', '#set-app');
  check(/opens full screen/i.test(await p.text('#set-app')), 'Settings says how to add the site to a phone');
  const m = await p.page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  check(m.display === 'standalone', 'the manifest opens it full screen');
  await p.ctx.close();
}

const parts = await Promise.allSettled([trainPage(DESK, 'desktop'), trainPage(PHONE, 'phone'), week().then(menus).then(wonOut)]);
for (const p of parts) if (p.status === 'rejected') check(false, p.reason.message);
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
await browser.close();
server.kill();
console.log(ok ? 'LESSONS: PASS' : 'LESSONS: FAIL');
process.exit(ok ? 0 : 1);
