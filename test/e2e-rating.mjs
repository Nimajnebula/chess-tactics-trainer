// Browser test for your puzzle rating: a clean solve on the first try raises it, a skip after a
// wrong move lowers it, a replay changes nothing; Home shows it and Profile charts it.
// Run: node test/e2e-rating.mjs   (needs playwright and Chrome; starts python's http.server on :8779)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8779', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8779/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const base = { site: 'Chess.com', date: 1765900000000, user: 'TestUser', opponent: 'Rival', userColor: 'w', ply: 1, moveNo: 1,
  lastMove: null, category: 'missed_win', themes: [], playedWin: 40, bestWin: 100, mate: 1, box: 0, due: 0, attempts: 0, solved: 0, added: 1765900000000 };
const A = { ...base, id: 'chesscom:a#1', gameId: 'chesscom:a', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kf2' };
const B = { ...base, id: 'chesscom:b#1', gameId: 'chesscom:b', fen: '5bnr/4Ppkp/5ppp/8/8/8/8/K7 w - - 0 1', solution: ['e7e8n'], bestSan: 'e8=N#', playedSan: 'Ka2' };
const state = { puzzles: { [A.id]: A, [B.id]: B }, analysed: {}, games: {}, lastImport: null };
const solve = { [A.id]: async (page) => { await page.click('#board [data-sq="a1"]'); await page.click('#board [data-sq="a8"]'); },
  [B.id]: async (page) => { await page.click('#board [data-sq="e7"]'); await page.click('#board [data-sq="e8"]'); await page.click('#board .promo [data-promo="n"]'); } };
const wrong = { [A.id]: ['g1', 'f1'], [B.id]: ['a1', 'a2'] };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tactics-trainer.v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(state));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.v1')).rating || null);
  const line = () => page.textContent('#puzzle-card .pr-line');

  await page.goto(URL_ + '#home');
  await page.waitForSelector('#t-stats .stat.rating');
  check((await page.textContent('#t-stats .stat.rating b')).trim() === '–', 'Home shows no puzzle rating before the first puzzle');

  // First puzzle: solve it cleanly.
  await page.goto(URL_ + '#train');
  await page.waitForSelector('#puzzle-card .card[data-id]');
  const first = await page.getAttribute('#puzzle-card .card', 'data-id');
  check(/first try counts/i.test(await line()), `before: "${(await line()).replace(/\s+/g, ' ').trim()}"`);
  check(/1500\?/.test(await line()), 'a new rating shows as 1500?');
  await solve[first](page);
  await page.waitForSelector('#p-next');
  const up = await page.textContent('#puzzle-card .pr-diff');
  check(/^\+\d+$/.test(up.trim()) && await page.$('#puzzle-card .pr-diff.up') != null, `a clean solve raises it (${up.trim()})`);
  check(/This puzzle is rated \d+/.test(await line()), 'and says how hard the puzzle was');
  let r = await saved();
  check(r?.n === 1 && r.wins === 1 && r.r > 1500, `saved: ${Math.round(r?.r)} after 1 puzzle`);
  const afterFirst = Math.round(r.r);

  // Second puzzle: a wrong move, then Skip.
  await page.click('#p-next');
  await page.waitForSelector('#p-hint');
  const second = await page.getAttribute('#puzzle-card .card', 'data-id');
  check(second !== first, 'the next puzzle is the other one');
  await page.click(`#board [data-sq="${wrong[second][0]}"]`);
  await page.click(`#board [data-sq="${wrong[second][1]}"]`);
  await page.waitForFunction(() => /isn't it/.test(document.querySelector('#puzzle-card .status')?.textContent || ''), null, { timeout: 30000 });
  await page.click('#p-skip');
  await page.waitForTimeout(300);
  r = await saved();
  check(r?.n === 2 && r.wins === 1 && Math.round(r.r) < afterFirst, `a skip after a wrong move counts as a miss (${afterFirst} to ${Math.round(r?.r)})`);
  const missed = await page.evaluate((id) => JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles[id].attempts, second);
  check(missed === 1, 'and as a try, so it can\'t be rated again');

  // Replay the first puzzle from the Collection: no change.
  await page.goto(URL_ + '#library');
  await page.click('[data-cat="solved"]');
  await page.click(`.pc-board[data-go="${first}"]`);
  await page.waitForSelector('#p-hint');
  check(/Not rated: you have played it before/.test(await line()), 'a replay says it is not rated');
  await solve[first](page);
  await page.waitForSelector('#p-next');
  check(!(await page.$('#puzzle-card .pr-diff')), 'and shows no change');
  check((await saved()).n === 2, 'the rating did not move');

  // Home and Profile.
  await page.goto(URL_ + '#home');
  await page.waitForSelector('#t-stats .stat.rating');
  check(/^\d{3,4}\?$/.test((await page.textContent('#t-stats .stat.rating b')).trim()), `Home shows the rating: ${(await page.textContent('#t-stats .stat.rating b')).trim()}`);
  await page.goto(URL_ + '#profile');
  await page.waitForSelector('.pf-rating svg');
  check(/Puzzles rated\s*2/.test(await page.textContent('.pf-rating')), 'Profile counts the rated puzzles');
  const box = await (await page.$('.pf-rating .rt-hit')).boundingBox();
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
  await page.waitForSelector('.pf-rating .rt-tip:not([hidden])');
  check(await page.$eval('.pf-rating .rt-cross', (el) => el.getBoundingClientRect().height > 20), 'and a crosshair on that day');
  check(/\d{3,4}/.test(await page.textContent('.pf-rating .rt-tip')), `hovering the chart shows a rating: "${await page.textContent('.pf-rating .rt-tip')}"`);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  await page.click('.rt-table summary');
  check(await page.locator('.rt-table tbody tr').count() >= 2, 'the chart can be read as a table');

  // Phone: the section fits.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForTimeout(200);
  check(await page.evaluate(() => document.documentElement.scrollWidth) <= 360, 'Profile fits a 360px screen with the chart');
  check(errors.length === 0, `no page errors (${errors.join(' | ') || 'none'})`);
} finally {
  await browser.close();
  server.kill();
}
if (!ok) process.exit(1);
console.log('all rating checks passed');
