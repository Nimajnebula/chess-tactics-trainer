// Browser test: a saved puzzle whose answer still leaves you losing badly is not shown on
// Train, Home, the Collection or Survival, nor counted, and stays saved for the reports.
// Run: node test/e2e-losing.mjs   (needs playwright and Chrome; starts python's http.server on :8852)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8852', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8852/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const base = { site: 'Chess.com', date: 1765900000000, user: 'TestUser', opponent: 'Rival', ply: 1, lastMove: null, themes: [], mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: 1765900000000 };
const good = { ...base, id: 'chesscom:a#1', gameId: 'chesscom:a', userColor: 'w', moveNo: 1, category: 'missed_win', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kf2', bestWin: 100, playedWin: 40, mate: 1 };
const losing = { ...base, id: 'chesscom:b#1', gameId: 'chesscom:b', userColor: 'b', moveNo: 23, category: 'positional', fen: '3r1rk1/1p1q1p1p/p1n1pbpP/2Pp4/PP3B2/2PB1Q2/5PP1/2R1R1K1 b - - 0 23', solution: ['f6e7'], bestSan: 'Be7', playedSan: 'Bh8', bestWin: 31, playedWin: 15 };
const stateOf = (...ps) => JSON.stringify({ puzzles: Object.fromEntries(ps.map((p) => [p.id, p])), analysed: {}, games: {}, lastImport: null });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(state) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tactics-trainer.v1', s); sessionStorage.setItem('seeded', '1'); } }, state);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return page;
}
try {
  let page = await open(stateOf(good, losing));
  await page.goto(URL_ + '#train');
  await page.waitForSelector('#puzzle-card .card[data-id]');
  check(await page.getAttribute('#puzzle-card .card', 'data-id') === good.id, 'Train shows the good puzzle');
  check(await page.locator('#p-skip').count() === 0, 'and the losing one is not there to skip to');
  await page.reload();
  await page.waitForSelector('#puzzle-card .card[data-id]');
  check(await page.getAttribute('#puzzle-card .card', 'data-id') === good.id, 'nor does it come up after a reload');
  check(/of one$/.test(await page.textContent('#f-name')), 'today\'s set holds one move: ' + await page.textContent('#f-name'));
  await page.goto(URL_ + '#library');
  await page.waitForSelector('#lib-list .pcard');
  check(await page.locator('#lib-list .pcard').count() === 1, 'Your puzzles shows one card');
  check(/\b1\b/.test(await page.textContent('#lib-summary [data-cat="all"]')), 'and counts one to solve');
  check(await page.evaluate((id) => !!JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles[id], losing.id), 'the losing one is still saved');

  page = await open(stateOf(losing));
  await page.goto(URL_ + '#train');
  await page.waitForSelector('#puzzle-card h2');
  check(/^lichess:/.test(await page.getAttribute('#puzzle-card .card', 'data-id')), 'with only a losing puzzle, Train plays a Lichess puzzle instead');
  check(await page.isVisible('#puzzle-card .starter a[href="#account/link"]'), 'and asks for games');
  await page.goto(URL_ + '#home');
  await page.waitForSelector('#t-acts .btn');
  check(/finds the moves you missed in your Chess\.com and Lichess games\. Until yours are in/.test(await page.textContent('#t-sub')) && await page.isVisible('#t-acts a[href="#account/link"]'), 'and Today asks for games');
  check(errors.length === 0, `no page errors (${errors.join(' | ') || 'none'})`);
} finally {
  await browser.close();
  server.kill();
}
if (!ok) process.exit(1);
console.log('all losing-puzzle checks passed');
