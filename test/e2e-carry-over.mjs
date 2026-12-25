// Does practice carry over, in a real browser: the comparison on the Tactics scorecard, its
// filters, too few games, phones, and that solving a puzzle on Train adds to the practice log.
// Run: node test/e2e-carry-over.mjs   (needs playwright and Chrome; starts python's http.server on :8851)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8851', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8851/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const NOW = Date.now(), DAY = 86400000;
const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const games = {}, puzzles = {};
let k = 0;
function add(daysAgo, found, missed, motifs, timeClass = 'blitz') {
  for (let i = 0; i < found + missed; i++) {
    const id = `chesscom:c${k++}`, date = NOW - daysAgo * DAY;
    games[id] = { id, site: 'Chess.com', user: 'TestUser', opponent: `Rival${k}`, result: i % 2 ? 'win' : 'loss', userColor: 'w', date, timeClass, at15: 50, curve: [[5, 50]], sk: { v: 1, op: 50 },
      found: i < found ? [{ ply: 30, moveNo: 16, san: 'Nxc7+', motifs, win: 90 }] : [], chancesMissed: 0 };
    if (i >= found) puzzles[`${id}#20`] = { id: `${id}#20`, gameId: id, site: 'Chess.com', date, user: 'TestUser', opponent: `Rival${k}`, userColor: 'w', ply: 38, moveNo: 20, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', lastMove: null, solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: NOW };
  }
}
add(60, 3, 9, ['knight fork']); add(5, 10, 2, ['knight fork']);
add(61, 5, 0, ['pin']); add(62, 4, 0, ['pin']); add(6, 3, 0, ['pin'], 'rapid');
add(63, 9, 0, ['skewer']); add(7, 9, 0, ['skewer']);
const entry = (n) => ({ f: dayOf(NOW - 40 * DAY), r: n >= 5 ? dayOf(NOW - 30 * DAY) : null, n, l: dayOf(NOW - 20 * DAY) });
const practice = { 'knight-fork': entry(14), pin: entry(9), mate: entry(3) };
const state = (over = {}) => JSON.stringify({ puzzles, games, analysed: {}, lastImport: null, autoCheck: false, practice, ...over });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, hash, saved, opts = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...opts });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, saved);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  return { ctx, page };
}
const text = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
const shot = async (page, name) => { if (process.env.SHOTS) await page.locator('.co').screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const DESK = { width: 1280, height: 860 };

try {
  for (const [name, viewport, opts] of [['desktop', DESK, { deviceScaleFactor: 2 }], ['dark', DESK, { colorScheme: 'dark' }], ['phone', { width: 375, height: 700 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
    const { ctx, page } = await open(viewport, '#scorecard', state(), opts);
    await page.waitForSelector('.co-row');
    const fork = await text(page, '.co [data-co="knight-fork"]');
    check(/Found more often/.test(fork) && /3 of 12/.test(fork) && /10 of 12/.test(fork), `${name}: knight forks, before and since: ${fork}`);
    check(/haven't practiced stayed at 100%/.test(fork), `${name}: next to the tactics not practiced`);
    check(/3 of the 8 chances/.test(await text(page, '.co-wait [data-co="pin"]')), `${name}: pins are too early to tell`);
    check(/3 of 5 times/.test(await text(page, '.co-wait [data-co="mate"]')), `${name}: checkmates need more practice first`);
    check(await page.locator('.co [data-co="skewer"]').count() === 0, `${name}: a tactic never practiced has no row`);
    check(await page.locator('.co .primary').count() === 0, `${name}: no yellow button here`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing sticks out of the page`);
    const cut = await page.$$eval('.co .split-bar b, .co .split-bar > span', (els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
    check(cut === 0, `${name}: no label is cut off`);
    const inside = await page.$$eval('.co .split-bar b', (els) => els.every((e) => { const a = e.getBoundingClientRect(), b = e.parentElement.getBoundingClientRect(); return a.left >= b.left && a.right <= b.right; }));
    check(inside, `${name}: every number stays inside its bar`);
    await page.click('.co .how-calc summary');
    check(/can't prove that the practice did it/.test(await text(page, '.co .how-calc')), `${name}: it says what the numbers can't show`);
    await page.click('.co .how-calc summary');
    await shot(page, name);
    if (name === 'desktop') {
      await page.goto(`${URL_}#which`);
      await page.click('[data-which-time=rapid]');
      await page.goto(`${URL_}#scorecard`);
      await page.waitForFunction(() => /Too early to tell/.test(document.querySelector('.co-intro')?.textContent || ''));
      check(await page.locator('.co-row').count() === 0 && /Too early to tell/.test(await text(page, '.co-intro')), 'picking a time control narrows the games compared');
      await shot(page, 'early');
      await page.evaluate(() => localStorage.removeItem('tactics-trainer.time-pick'));
    }
    await page.goto(`${URL_}#weaknesses`);
    await page.waitForSelector('.co-line');
    check(/Since you practiced Knight forks, you found 10 of 12. Before, 3 of 12/.test(await text(page, '.co-line')), `${name}: You says it in one line`);
    await ctx.close();
  }

  // Solving a puzzle on Train is practice.
  const { ctx, page } = await open(DESK, '#train', state({ practice: undefined }));
  await page.waitForSelector('#p-hint');
  const tap = async (from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };
  await tap('d5', 'c7');
  await page.waitForFunction(() => document.querySelector('#board [data-sq="d7"] .bK'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await tap('c7', 'a8');
  await page.waitForSelector('#p-next');
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.v1')).practice);
  check(log?.['knight-fork']?.n === 1 && log['knight-fork'].f === dayOf(Date.now()), `solving a knight fork on Train is logged once: ${JSON.stringify(log)}`);
  await page.goto(`${URL_}#scorecard`);
  await page.waitForSelector('.co-wait');
  check(/Practiced 1 of 5 times/.test(await text(page, '.co [data-co="knight-fork"]')), 'and shows up on the scorecard');
  await ctx.close();

  const none = await open(DESK, '#scorecard', state({ practice: undefined }));
  await none.page.waitForSelector('.co');
  check(/Practice a tactic/.test(await text(none.page, '.co')), 'before any practice it says what will be here');
  await none.ctx.close();
  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} catch (e) { console.error(e); ok = false; } finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
