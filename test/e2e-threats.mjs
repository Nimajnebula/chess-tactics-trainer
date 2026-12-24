// The Spot the threat page in a real browser with the real Stockfish: finding threats in older
// puzzles, the opponent's move and then yours, a bar that gives nothing away, and phones.
// Run: node test/e2e-threats.mjs   (needs playwright and Chrome; starts python's http.server on :8841)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8841', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8841/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const DATE = Date.UTC(2026, 10, 20);
const P = (n, o) => ({ id: `chesscom:g${n}#27`, gameId: `chesscom:g${n}`, site: 'Chess.com', date: DATE - n * 1000, user: 'TestUser', opponent: `Rival${n}`, userColor: 'b', ply: 27, moveNo: 14, timeClass: 'blitz', lastMove: null, category: 'blunder', themes: [], mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: DATE, ...o });
const list = [
  P(1, { category: 'missed_win', fen: 'r1bqr1k1/pppn1ppp/8/3pB3/3P4/P1PB3Q/2P2PPP/R3K2R b KQ - 4 14', playedSan: 'Nxe5', refutationSan: 'Qxh7+', solution: ['d7f8'], bestSan: 'Nf8', bestWin: 77, playedWin: 57 }),
  P(2, { fen: '5k2/p1pb2bp/5np1/2r5/5B2/8/PP3PPP/2R2RK1 b - - 3 21', playedSan: 'Nd5', refutationSan: 'Rxc5', solution: ['c5c1'], bestSan: 'Rxc1', bestWin: 51, playedWin: 14 }),
  P(3, { userColor: 'w', fen: 'rn1qk2r/pp1b1pbp/2pppnp1/8/B2PP3/2N2N2/PPP2PPP/R1BQ1RK1 w kq - 4 8', playedSan: 'Bg5', refutationSan: 'h6', solution: ['e4e5'], bestSan: 'e5', bestWin: 76, playedWin: 61 }),
];
const games = list.map((p) => ({ id: p.gameId, site: p.site, user: p.user, opponent: p.opponent, result: 'loss', userColor: p.userColor, date: p.date, found: [], sk: { v: 1 }, curve: [] }));
const byId = (a) => Object.fromEntries(a.map((x) => [x.id, x]));
const state = JSON.stringify({ puzzles: byId(list), games: byId(games), analysed: {}, lastImport: null, autoCheck: false });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, hash, saved = state) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(process.env.SHOTS ? { deviceScaleFactor: 2 } : {}), ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, saved);
  if (!process.env.SHOTS) await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route(/supabase\.co|api\.chess\.com|lichess\.org/, (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  return { ctx, page,
    text: async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim(),
    tap: async (a, b) => { await page.click(`#th-board [data-sq="${a}"]`); await page.click(`#th-board [data-sq="${b}"]`); },
    says: (re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#th-play .panel').textContent), re, { timeout: 45000 }),
    back: () => page.waitForFunction(() => !document.querySelector('#th-board .tried')),
    resting: () => page.evaluate(() => 'rest' in document.documentElement.dataset && document.documentElement.dataset.winbar === 'threats' && getComputedStyle(document.documentElement).getPropertyValue('--mine').trim() === '50'),
    fits: () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    shot: async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } } };
}
const saved = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles[k], id);

async function desktop() {
  const d = await open({ width: 1280, height: 860 }, '#threats');
  const { page, text, tap, says, back } = d;
  await page.waitForFunction(() => document.querySelectorAll('#th-body .fs-item').length === 2 && !document.querySelector('#th-status').textContent, null, { timeout: 45000 });
  check(true, 'threats are found in puzzles saved before this page existed');
  check(!/Rival3/.test(await text('#th-body')), 'a mistake with no threat behind it is not there');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.no-threat')).join()) === 'chesscom:g3#27', 'and is not looked at again');
  check((await saved(page, 'chesscom:g1#27')).threat.uci === 'h3h7', 'the threat is kept with the puzzle');
  check(!/Blunder|Missed|%/i.test(await text('#th-body')), 'the list gives nothing away about a position');
  check(await text('#view-threats .subnav a.on') === 'Threats' && await page.locator('nav a[data-view=practice].on').count() === 1, 'it is a tab of Practice');
  for (const w of [1280, 1000, 870]) {
    await page.setViewportSize({ width: w, height: 860 });
    const r = await page.evaluate(() => { const a = [...document.querySelectorAll('#view-threats .subnav a')].map((e) => e.getBoundingClientRect()); return { rows: new Set(a.map((x) => Math.round(x.top))).size, right: Math.max(...a.map((x) => x.right)) }; });
    check(r.rows === 1 && r.right <= w, `the Practice tabs fit in one row at ${w}px (${Math.round(r.right)})`);
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  await d.shot('list-desktop');

  // First the opponent's move.
  await page.click('#th-start');
  await says('What is White threatening');
  check(await page.$eval('#th-board [data-sq]', (s) => s.dataset.sq) === 'h1', 'your side is at the bottom');
  check(await d.resting() && /^\?%/.test(await text('[data-win=threats]')), 'the bar rests while you look');
  check(!/Nxe5|Nf8|Qxh7/.test(await text('#th-play')), 'neither the threat nor your move in the game is given away');
  await d.shot('threat-desktop');
  await tap('a1', 'b1');
  await says("Rb1 isn't what to worry about");
  check(await d.resting(), 'a wrong try does not move the bar');
  await back();
  await page.keyboard.press('h');
  check(await page.locator('#th-board [data-sq=h3].hint').count() === 1, 'H points at the piece');
  await tap('h3', 'h7');
  await says("That's the threat");
  check(/Qxh7\+ wins the pawn on h7/.test(await text('#th-card')) && await page.locator('#th-board [data-arrow=h3h7]').count() === 1, 'the threat is explained, with an arrow');
  check(await d.resting(), 'the bar still rests after the first half');
  await d.shot('found-desktop');

  // Then yours.
  await page.keyboard.press('n');
  await says('Now your move, Black');
  check(await page.locator('#th-board [data-sq=h3] .wQ').count() === 1, 'the board goes back to your move');
  await tap('d7', 'e5');
  await says('That is what you played in the game, and Qxh7. was still there');
  check(await d.resting(), 'the move from the game does not move the bar either');
  await back();
  await tap('a7', 'a6');
  await says("a6 doesn't stop Qxh7");
  await back();
  await tap('d7', 'f8');
  await says('You saw it coming');
  check(await page.evaluate(() => !('rest' in document.documentElement.dataset)) && /77%/.test(await text('[data-win=threats]')), 'the bar comes on after your last move');
  check(/In the game you played 14\.\.\. Nxe5/.test(await text('#th-about')), 'then it says what you played');
  check((await saved(page, 'chesscom:g1#27')).spotted > 0, 'a threat you spotted is saved');
  await d.shot('solved-desktop');
  const ink = await page.$eval('#th-about a', (a) => getComputedStyle(a).color);
  check(ink === 'rgb(255, 255, 255)', `the link to the game can be read (${ink})`);
  const yellow = await page.evaluate(() => [...document.querySelectorAll('#th-play button, #th-play a')].filter((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 212, 67)' || e.classList.contains('primary')).length);
  check(yellow === 1, 'one main button');

  // Shown, it stays on the list.
  await page.click('#th-next');
  await says('What is White threatening');
  await page.click('#th-show');
  await says('This is the threat');
  await page.click('#th-on');
  await tap('c5', 'c1');
  await says('This one stays on your list');
  check(!(await saved(page, 'chesscom:g2#27')).spotted, 'a threat you were shown is still to spot');
  await page.click('.fs-back >> visible=true');
  await page.waitForSelector('#th-body .fs-item.done');
  check(await page.locator('#th-body .fs-item.done').count() === 1, 'the spotted one moves to its own list');

  await page.goto(URL_ + '#practice');
  await page.waitForSelector('[data-quad=threats]');
  check(/1 from your games/.test(await text('[data-quad=threats]')), 'Practice says how many are left');
  await page.locator('[data-quad=threats]').scrollIntoViewIfNeeded();
  await d.shot('practice-desktop');
  await page.click('[data-quad=threats] a.u');
  await says('What is White threatening');
  check(true, 'and opens the next one');
  await page.goto(URL_ + '#threats/nothing-here');
  check(await page.isVisible('#th-list') && !await page.isVisible('#th-play'), 'an unknown position opens the list');
  await d.ctx.close();
}
async function rest() {
  const none = await open({ width: 1280, height: 860 }, '#threats', JSON.stringify({ puzzles: {}, games: {}, analysed: {} }));
  await none.page.waitForSelector('#view-threats .empty-page');
  check(!await none.page.isVisible('#th-start'), 'without games it says what will be here, with nothing to start');
  await none.ctx.close();
  const p = await open({ width: 375, height: 700 }, '#threats');
  await p.page.waitForFunction(() => document.querySelectorAll('#th-body .fs-item').length === 2, null, { timeout: 45000 });
  check(await p.fits() && await p.page.isVisible('#view-threats .submenu'), 'the list fits a phone');
  await p.page.click('#th-body .fs-item:has-text("Rival2") a');
  await p.says('What is White threatening');
  const at = await p.page.evaluate(() => ({ w: document.querySelector('#th-board').getBoundingClientRect().width, ask: document.querySelector('#th-card .say').getBoundingClientRect().bottom }));
  check(await p.fits() && at.w > 300 && at.ask < 700 - 64, `on a phone the board and the question share the first screen (${Math.round(at.ask)}px)`);
  await p.shot('threat-phone');
  await p.tap('c1', 'c5');
  await p.says("That's the threat");
  await p.shot('found-phone');
  await p.page.click('#th-on');
  await p.tap('c5', 'c1');
  await p.says('You saw it coming');
  check(true, 'both halves can be played on a phone');
  await p.ctx.close();
}
try { await Promise.all([desktop(), rest()]); } catch (e) { check(false, e.message); }
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
await browser.close();
server.kill();
console.log(ok ? 'THREATS: PASS' : 'THREATS: FAIL');
process.exit(ok ? 0 : 1);
