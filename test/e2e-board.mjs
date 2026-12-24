// Browser test for the board: a pawn on the last rank asks which piece to make (an underpromotion
// puzzle is solved only with that piece), a dragged piece follows the pointer, Train's keyboard
// shortcuts (H, R, N), and the Collection's "Practice" label sits above the pieces.
// Run: node test/e2e-board.mjs   (needs playwright and Chrome; starts python's http.server on :8778)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8778', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8778/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// e8=N is mate (the king on g7 is walled in by its own pieces); e8=Q is not even check.
const puzzle = {
  id: 'chesscom:promo#1', gameId: 'chesscom:promo', site: 'Chess.com', date: 1765900000000, user: 'TestUser', opponent: 'Rival',
  userColor: 'w', ply: 1, moveNo: 1, fen: '5bnr/4Ppkp/5ppp/8/8/8/8/K7 w - - 0 1', lastMove: null, category: 'missed_win',
  themes: ['promotion'], solution: ['e7e8n'], bestSan: 'e8=N#', playedSan: 'Ka2', bestWin: 100, playedWin: 40, mate: 1,
  box: 0, due: 0, attempts: 0, solved: 0, added: 1765900000000,
};
const state = { puzzles: { [puzzle.id]: puzzle }, analysed: {}, games: {}, lastImport: null };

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

  await page.goto(URL_ + '#train');
  await page.waitForSelector('#board [data-sq="e7"] .pc');
  const status = () => page.textContent('#puzzle-card .status');

  // Click-click to the last rank: the choice opens, queen first, over the e-file.
  await page.click('#board [data-sq="e7"]');
  await page.click('#board [data-sq="e8"]');
  await page.waitForSelector('#board .promo');
  const choices = await page.$$eval('#board .promo [data-promo]', (bs) => bs.map((b) => b.dataset.promo));
  check(choices.join('') === 'qnrb', `four pieces to choose from, queen first (${choices.join(', ')})`);
  const where = await page.evaluate(() => {
    const col = document.querySelector('#board .promo-col').getBoundingClientRect();
    const e8 = document.querySelector('#board [data-sq="e8"]').getBoundingClientRect();
    return { dx: Math.abs(col.left - e8.left), dy: Math.abs(col.top - e8.top) };
  });
  check(where.dx < 2 && where.dy < 2, 'the choice opens over the promotion square');
  check(await page.evaluate(() => document.activeElement?.dataset.promo === 'q'), 'the queen has the keyboard focus');

  if (process.env.SHOT_PROMO) await page.screenshot({ path: process.env.SHOT_PROMO, clip: { x: 0, y: 120, width: 1280, height: 720 } });
  // Escape closes it without moving.
  await page.keyboard.press('Escape');
  check(!(await page.$('#board .promo')), 'Escape closes the choice');
  check(await page.$('#board [data-sq="e7"] .pc.wP') != null, 'and the pawn is still on e7');

  // H shows the hint.
  await page.keyboard.press('h');
  check(await page.$('#board [data-sq="e7"].hint') != null, 'H shows the hint on the pawn');

  // A queen is not the answer here.
  await page.click('#board [data-sq="e7"]');
  await page.click('#board [data-sq="e8"]');
  await page.click('#board .promo [data-promo="q"]');
  await page.waitForFunction(() => /isn't it/.test(document.querySelector('#puzzle-card .say')?.textContent || ''), null, { timeout: 30000 });
  check(true, `a queen is not accepted: "${await status()}"`);
  check(await page.$('#board [data-sq="e8"] .pc.wQ') != null, 'the queen stands there for a moment, with the bar at what it was worth');
  await page.waitForSelector('#board [data-sq="e7"] .pc.wP', { timeout: 5000 });
  check(true, 'then the pawn goes back to e7');

  // Drag: the piece lifts and follows the pointer, and dropping on e8 opens the choice.
  const box = async (sq) => (await page.$(`#board [data-sq="${sq}"]`)).boundingBox();
  const a = await box('e7');
  const b = await box('e8');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 - 20, { steps: 3 });
  const ghost = await page.evaluate(() => {
    const g = document.querySelector('.drag-ghost');
    return g && { piece: !!g.querySelector('.pc.wP'), lifted: !!document.querySelector('#board [data-sq="e7"].lifted') };
  });
  check(ghost?.piece, 'a dragged pawn follows the pointer');
  check(ghost?.lifted, 'and its square shows it lifted');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  check(await page.$('#board [data-sq="e8"].over') != null, 'the square under the pointer is outlined');
  await page.mouse.up();
  check(!(await page.$('.drag-ghost')), 'the dragged piece is gone after the drop');
  await page.waitForSelector('#board .promo');
  check(true, 'dropping on the last rank opens the choice');

  // The knight mates.
  await page.click('#board .promo [data-promo="n"]');
  await page.waitForFunction(() => /is checkmate/.test(document.querySelector('#puzzle-card .say')?.textContent || ''), null, { timeout: 15000 });
  check(await page.textContent('#puzzle-card .say') === 'e8=N is checkmate', `the knight solves it: "${await page.textContent('#puzzle-card .say')}"`);
  check(await page.$('#board [data-sq="e8"] .pc.wN') != null, 'a white knight stands on e8');

  // R tries it again; N goes to the next puzzle (there is none left).
  await page.locator('body').focus();
  await page.keyboard.press('r');
  await page.waitForSelector('#p-hint');
  check(await page.$('#board [data-sq="e7"] .pc.wP') != null, 'R starts the puzzle again');
  await page.click('#board [data-sq="e7"]');
  await page.click('#board [data-sq="e8"]');
  await page.click('#board .promo [data-promo="n"]');
  await page.waitForSelector('#p-next');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.locator('body').focus();
  await page.keyboard.press('n');
  // The session goes on to an endgame; skip it.
  await page.click('[data-day-skip=endgame]');
  await page.waitForSelector('#view-done:not([hidden])');
  check(/today done/.test(await page.textContent('#done-body h1')), `N moves on, to the end of today's set: "${await page.textContent('#done-body h1')}"`);

  // Collection: the Practice label shows over the pieces on hover.
  await page.goto(URL_ + '#library');
  await page.click('[data-cat="solved"]');
  await page.waitForSelector('.pcard');
  await page.hover('.pcard .pc-board');
  const label = await page.$eval('.pc-play', (el) => {
    const s = getComputedStyle(el);
    const pc = getComputedStyle(document.querySelector('.pcard .pc, .pcard .ms .pc') || el);
    return { z: +s.zIndex, pcz: +pc.zIndex || 0, opacity: +s.opacity, color: s.color, bg: s.backgroundColor };
  });
  check(label.z > label.pcz, `the Practice label sits above the pieces (z ${label.z} over ${label.pcz})`);
  check(label.color !== label.bg, `and its text color differs from its background (${label.color} on ${label.bg})`);

  check(errors.length === 0, `no page errors (${errors.join(' | ') || 'none'})`);
} finally {
  await browser.close();
  server.kill();
}
if (!ok) process.exit(1);
console.log('all board checks passed');
