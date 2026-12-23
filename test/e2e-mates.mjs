// Browser test for mate counts when a puzzle is solved with another good move: the evaluation
// bar is about the move on the board, the text about the puzzle's own move, and each says so.
// Run: node test/e2e-mates.mjs   (needs playwright and Chrome; starts python's http.server on :8785)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8785', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8785/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// 61. Be6 mates in 4. 61. Kd7 mates too, but takes longer.
const SOLUTION = ['d5e6', 'b8a8', 'c6c7', 'a8a7', 'd6c8', 'a7a8', 'e6d5'];
const row = {
  fen: '1k6/8/1pKN4/pPpB4/P1P5/8/8/8 w - - 0 61', solution: SOLUTION, category: 'missed_win', themes: [], move_no: 61, side: 'w',
  last_move: null, mate: 4, best_win: 100, played_win: 50, time_class: 'rapid', created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
  white: 'AliceW', black: 'BobB', white_elo: 1067, black_elo: 1090, white_title: null, black_title: null, time_control: '600', site: 'Chess.com',
};
const own = {
  id: 'chesscom:m#121', gameId: 'chesscom:m', site: 'Chess.com', date: 1765900000000, user: 'TestUser', opponent: 'Rival',
  userColor: 'w', ply: 121, moveNo: 61, fen: row.fen, lastMove: null, category: 'missed_win', themes: ['mate in 4', 'quiet move'],
  solution: SOLUTION, bestSan: 'Be6', playedSan: 'Nf5', bestWin: 100, playedWin: 50, mate: 4, box: 0, due: 0, attempts: 0, solved: 0, added: 1765900000000,
};
const state = { puzzles: { [own.id]: own }, analysed: {}, games: {}, lastImport: null };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tactics-trainer.v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(state));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'sb_publishable_test';" }));
  await ctx.route('https://demo.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(r.request().url().includes('category=neq.master') ? [row] : []) }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const text = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  const move = async (from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };
  const settled = () => page.waitForFunction(() => /mates in|checkmate/.test(document.querySelector('#p-ex-tools .ex-now')?.textContent || ''), null, { timeout: 60000 });
  // The caption and the bar must always give the same number.
  const agree = async () => {
    const bar = (await text('#p-ex-bar b')).match(/M(\d+)/)?.[1];
    const cap = (await text('#p-ex-tools .ex-now')).match(/mates in (\d+)/)?.[1];
    return !!bar && bar === cap;
  };

  // The Move of the day, solved with Kd7.
  await page.goto(URL_ + '#practice');
  await page.click('#potw [data-solve].primary');
  await page.waitForSelector('#puzzle-card .card');
  await move('c6', 'd7');
  await page.waitForSelector('#p-next', { timeout: 60000 });
  await settled();
  check(/^Kd7/.test(await text('#puzzle-card .say')) && /Be6 was the move we had, and yours is just as good/.test(await text('#puzzle-card .status')), `Kd7 is accepted: ${await text('#puzzle-card .say')}. ${await text('#puzzle-card .status')}`);
  let card = await text('#p-about .explain');
  check(/^Your move, 61\. Kd7, works too\. The puzzle's move is 61\. Be6\. Be6 forces mate in 4\. Full line: Be6/.test(card), 'the text ties mate in 4 to Be6: ' + card);
  check(/^After 61\. Kd7: White mates in \d+ more moves\.$/.test(await text('#p-ex-tools .ex-now')), 'the bar caption names Kd7: ' + await text('#p-ex-tools .ex-now'));
  check(await agree(), 'and has the same number as the bar: ' + await text('#p-ex-bar b'));
  check(/Themes of Be6/.test(await text('#p-about .tags')), 'the themes are for Be6: ' + await text('#p-about .tags'));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // Back at the start, the bar gives the puzzle's own number.
  await page.click('#p-details');
  await page.click('#p-ex-tools [data-nav="first"]');
  await settled();
  check(await text('#p-ex-tools .ex-now') === 'Start position: White mates in 4 moves.' && await agree(), 'the start position is mate in 4: ' + await text('#p-ex-tools .ex-now'));

  // Solved with the puzzle's own move: nothing about another move.
  await page.click('#p-retry');
  await page.waitForSelector('#p-hint');
  for (let i = 0; i < SOLUTION.length; i += 2) {
    await move(SOLUTION[i].slice(0, 2), SOLUTION[i].slice(2, 4));
    await page.waitForTimeout(800);
  }
  await page.waitForSelector('#p-next');
  card = await text('#p-about .explain');
  check(/^The puzzle's move is 61\. Be6\. Be6 forces mate in 4\./.test(card), 'solved with Be6, no other move is mentioned: ' + card);
  check(!/Themes of/.test(await text('#p-about .tags')), 'and the themes have their plain label');

  // One of your own puzzles, solved with Kd7.
  await page.click('#p-next');
  await page.waitForSelector(`#puzzle-card [data-id="${own.id}"] #p-hint`);
  await move('c6', 'd7');
  await page.waitForSelector('#p-next', { timeout: 60000 });
  await settled();
  card = await text('#p-about .explain');
  check(/^Your move, 61\. Kd7, works too\. In the game you played 61\. Nf5\. The best move was Be6\./.test(card), 'your own puzzle names both moves: ' + card);
  check(/^After 61\. Kd7: White mates/.test(await text('#p-ex-tools .ex-now')) && await agree(), 'with the same caption by the bar');

  check(errors.length === 0, `no page errors (${errors.join(' | ') || 'none'})`);
} finally {
  await browser.close();
  server.kill();
}
if (!ok) process.exit(1);
console.log('all mate count checks passed');
