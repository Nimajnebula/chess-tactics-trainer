// Browser test: Train never goes back and forth between the same two puzzles. Skipping goes through
// all of them, a missed one comes back only after others, and so it stays after a reload.
// Run: node test/e2e-repeat.mjs   (needs playwright and Chrome; starts python's http.server on :8879)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8879', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8879/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// 14 rook mates, each from its own game, with the white king on another square.
const squares = ['a2', 'b2', 'c2', 'e2', 'f2', 'g2', 'h2', 'a3', 'b3', 'c3', 'e3', 'f3', 'g3', 'h3'];
const row = (sq) => { const i = 'abcdefgh'.indexOf(sq[0]); return `${i || ''}K${7 - i || ''}`; };
const fenOf = (sq) => `6k1/5ppp/8/8/8/${sq[1] === '3' ? row(sq) : '8'}/${sq[1] === '2' ? row(sq) : '8'}/3R4 w - - 0 1`;
const puzzles = Object.fromEntries(squares.map((sq, i) => [`chesscom:${sq}#1`, {
  id: `chesscom:${sq}#1`, gameId: `chesscom:${sq}`, site: 'Chess.com', date: 1765900000000 + i, user: 'TestUser', opponent: `Rival${i}`, userColor: 'w', ply: 1, moveNo: 1,
  lastMove: null, category: 'missed_win', themes: [], playedWin: 40, bestWin: 100, mate: 1, box: 0, due: 0, attempts: 0, solved: 0, added: 1765900000000,
  fen: fenOf(sq), solution: ['d1d8'], bestSan: 'Rd8#', playedSan: 'Rd4' }]));

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(size) {
  const ctx = await browser.newContext({ viewport: size });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tactics-trainer.v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify({ puzzles, analysed: {}, games: {}, lastImport: null }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route(/supabase\.co|api\.chess\.com|lichess\.org/, (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${URL_}#train`);
  await all(page);
  return page;
}
const idOf = (page) => page.getAttribute('#puzzle-card .card[data-id]', 'data-id');
async function all(page) {
  await page.waitForSelector('#puzzle-card .card[data-id]');
  await page.click('#f-pick summary');
  await page.selectOption('#f-cat', 'all');
}
async function on(page, button) {
  const id = await idOf(page);
  await page.click(button);
  await page.waitForFunction((old) => { const c = document.querySelector('#puzzle-card .card[data-id]'); return c && c.dataset.id !== old; }, id);
}
async function miss(page) {
  await page.click('#p-show');
  await page.waitForSelector('#p-next', { timeout: 15000 });
}

try {
  for (const [name, size] of [['computer', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    // Skipping.
    let page = await open(size);
    let seen = [];
    for (let i = 0; i < 12; i++) { seen.push(await idOf(page)); await on(page, '#p-skip'); }
    check(new Set(seen).size === 12, `${name}: 12 skips show 12 different puzzles (${new Set(seen).size})`);

    // Missing every one.
    page = await open(size);
    seen = [];
    for (let i = 0; i < 6; i++) { seen.push(await idOf(page)); await miss(page); await on(page, '#p-next'); }
    check(new Set(seen).size === 6, `${name}: 6 misses in a row are 6 different puzzles (${new Set(seen).size})`);
    // Closed and opened again: the ones just missed are not the first ones back.
    await page.reload();
    await all(page);
    const later = [];
    for (let i = 0; i < 4; i++) { later.push(await idOf(page)); await on(page, '#p-skip'); }
    check(!later.some((id) => seen.slice(-4).includes(id)), `${name}: after a reload, the last ones missed still wait`);
    // The first one missed does come back.
    let back = later.includes(seen[0]);
    for (let i = 0; i < 12 && !back; i++) { back = await idOf(page) === seen[0]; if (!back) await on(page, '#p-skip'); }
    check(back, `${name}: the first one missed comes back later`);
  }
  check(!errors.length, `no errors on the page ${errors.join(' | ')}`);
} catch (e) { console.error(e); ok = false; } finally { await browser.close(); server.kill(); }
console.log(ok ? 'All good' : 'Something failed');
process.exit(ok ? 0 : 1);
