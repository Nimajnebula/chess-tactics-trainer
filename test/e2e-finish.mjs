// The Unfinished wins page in a real browser with the real Stockfish: which games are there,
// looking up an older one, playing one until it is won, and the page on a phone.
// Run: node test/e2e-finish.mjs   (needs playwright and Chrome; starts python's http.server on :8837)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8837', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8837/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const DATE = Date.UTC(2026, 10, 20);
const G = (n, o) => ({ id: `chesscom:g${n}`, url: `https://www.chess.com/game/live/${n}`, site: 'Chess.com', user: 'TestUser', opponent: `Rival${n}`, result: 'loss', userColor: 'w', date: DATE - n * 1000, timeClass: 'blitz', found: [], sk: { v: 1 }, curve: [[10, 50], [30, 95], [31, 40]], ...o });
const at = (fen, o) => ({ ply: 58, moveNo: 30, fen, lastMove: null, san: 'Qa3', win: 95, ...o });
const games = [
  G(1, { lead: at('7k/8/5K2/8/8/8/Q7/8 w - - 0 30', { win: 100 }), how: 'timeout' }),
  G(2, { userColor: 'b', result: 'draw', lead: at('6k1/5ppp/8/8/8/8/q4PPP/6K1 b - - 0 30', { win: 99, san: 'Qb2' }) }),
  G(3, {}), // its position comes from its puzzle
  G(4, { curve: [[5, 50], [6, 97]] }), // its moves have to be looked up
  G(5, { result: 'win' }),
];
const puzzles = { 'chesscom:g3#58': { id: 'chesscom:g3#58', gameId: 'chesscom:g3', site: 'Chess.com', date: DATE, user: 'TestUser', opponent: 'Rival3', userColor: 'w', ply: 58, moveNo: 30, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 30', solution: ['d5c7', 'e8e7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: null, category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: DATE } };
const state = JSON.stringify({ puzzles, games: Object.fromEntries(games.map((g) => [g.id, g])), analysed: {}, lastImport: null, autoCheck: false });
// White is a queen up on move 6.
const pgn4 = '[White "TestUser"]\n[Black "Rival4"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Qh4 3. Nxh4 Nf6 4. Nc3 Nc6 5. d3 a6 6. Nf5 Nxe4 7. a3 0-1';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, hash, saved = state) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(process.env.SHOTS ? { deviceScaleFactor: 2 } : {}), ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, saved);
  if (!process.env.SHOTS) await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  let asked = 0;
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => {
    if (!/testuser\/games\/2026\/11/.test(r.request().url())) return r.fulfill({ status: 404, body: '' });
    asked++;
    return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { games: [{ url: 'https://www.chess.com/game/live/4', pgn: pgn4, rules: 'chess', time_class: 'blitz', end_time: DATE / 1000, white: { username: 'TestUser', result: 'resigned' }, black: { username: 'Rival4', result: 'win' } }] } });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  return { ctx, page, asked: () => asked,
    text: async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim(),
    tap: async (a, b) => { await page.click(`#fs-board [data-sq="${a}"]`); await page.click(`#fs-board [data-sq="${b}"]`); },
    says: (re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#fs-play .panel').textContent), re, { timeout: 45000 }),
    fits: () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    shot: async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } } };
}
const saved = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem('tactics-trainer.v1')).games[k], id);
// The first legal checkmate, else a quiet queen move, read off the board.
const pick = (page, turn) => page.evaluate(async (t) => {
  const { Chess } = await import('./js/vendor/chess.js');
  const c = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1'); c.clear();
  document.querySelectorAll('#fs-board [data-sq]').forEach((s) => { const p = [...s.querySelectorAll('*')].flatMap((e) => [...e.classList]).find((x) => /^[wb][KQRBNP]$/.test(x)); if (p) c.put({ type: p[1].toLowerCase(), color: p[0] }, s.dataset.sq); });
  const at = new Chess(c.fen().replace(/ [wb] /, ` ${t} `));
  const m = at.moves({ verbose: true }).find((x) => x.san.endsWith('#'));
  return m ? [m.from, m.to] : null;
}, turn);

try {
  const d = await open({ width: 1280, height: 860 }, '#finish');
  const { page, text, tap, says } = d;
  await page.waitForSelector('.fs-item');
  await page.waitForFunction(() => document.querySelectorAll('.fs-item').length === 4 && !document.querySelector('#fs-status').textContent, null, { timeout: 45000 });
  check(true, 'three games are there at once, and an older one is looked up');
  check(!/Rival5/.test(await text('#fs-body')), 'a game you won is not there');
  check((await saved(page, 'chesscom:g4')).lead?.fen.includes(' w '), 'the position found is kept with the game');
  check(/Finish what you started/.test(await text('#view-finish h1')) && /lost on time/.test(await text('#fs-body')), 'the page says how each one ended');
  check(await page.locator('#view-finish .subnav a.on').textContent() === 'Unfinished wins' && await page.locator('nav a[data-view=practice].on').count() === 1, 'it is a tab of Practice');
  for (const w of [1280, 1000, 870]) {
    await page.setViewportSize({ width: w, height: 860 });
    const r = await page.evaluate(() => { const a = [...document.querySelectorAll('#view-finish .subnav a')].map((e) => e.getBoundingClientRect()); return { rows: new Set(a.map((x) => Math.round(x.top))).size, right: Math.max(...a.map((x) => x.right)) }; });
    check(r.rows === 1 && r.right <= w, `the Practice tabs fit in one row at ${w}px (${Math.round(r.right)})`);
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  await d.shot('list-desktop');
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('.fs-item').length === 4);
  check(d.asked() === 1, 'the older game is only looked up once');

  // Black's game: the board is turned, and the bar behind the page is Black's.
  await page.click('.fs-item:has-text("Rival2") a');
  await page.waitForSelector('#fs-board [data-sq]');
  check(await page.$eval('#fs-board [data-sq]', (s) => s.dataset.sq) === 'h1', 'a game as Black has Black at the bottom');
  check(await page.evaluate(() => document.documentElement.dataset.winbar === 'finish' && document.documentElement.dataset.side === 'b' && getComputedStyle(document.documentElement).getPropertyValue('--mine').trim() === '99'), 'the page is the evaluation bar');
  check(!/Qb2/.test(await text('#fs-play')), 'the move you played is not given away');
  await tap('a2', 'b1');
  await says('You finished it off in 1 move');
  check(/In the game you played 30\.\.\. Qb2 here and drew/.test(await text('#fs-about')), 'after the win it says what you played');
  check((await saved(page, 'chesscom:g2')).wonOut > 0 && (await saved(page, 'chesscom:g2')).wonOutMoves === 1, 'the win is saved with the game');
  await d.shot('won-desktop');
  await page.click('#fs-next');
  await says('to move');
  check(/to move/.test(await text('#fs-card')), 'Next position opens one that is still to win');

  // A win that slips: Stockfish answers, a move can be taken back, and it is not won until it is won.
  await page.goto(URL_ + '#finish/' + encodeURIComponent('chesscom:g1'));
  await says('Rival1');
  await d.shot('play-desktop');
  await tap('a2', 'b1');
  await says('move 2');
  check(!(await saved(page, 'chesscom:g1')).wonOut, 'a move is not a win yet');
  await page.click('#po-undo');
  await says('White to move');
  check(await page.locator('#fs-board [data-sq="a2"] .wQ').count() === 1 && /100%/.test(await text('[data-win=finish]')), 'a move can be taken back, and the bar goes back too');
  await tap('a2', 'f7'); // stalemate
  await says('Stalemate');
  check(!(await saved(page, 'chesscom:g1')).wonOut, 'a stalemate does not count');
  await page.click('#po-again');
  await tap('a2', 'a7');
  await says('move 2');
  const mate = await pick(page, 'w');
  await tap(...mate);
  await says('You finished it off in 2 moves');
  await page.click('.fs-back');
  await page.waitForSelector('.fs-item.done');
  check(await page.locator('.fs-item.done').count() === 2 && /Won in 2 moves/.test(await text('#fs-body')), 'won ones move to their own list');

  await page.goto(URL_ + '#practice');
  await page.waitForSelector('[data-quad=mine]');
  check(await page.locator('[data-quad=mine] a[href="#finish"]').textContent() === '2 unfinished wins', 'Practice says how many are left');
  await d.shot('practice-desktop');
  await page.goto(URL_ + '#finish/nothing-here');
  check(await page.isVisible('#fs-list') && !await page.isVisible('#fs-play'), 'an unknown game opens the list');
  await d.ctx.close();

  const none = await open({ width: 1280, height: 860 }, '#finish', JSON.stringify({ puzzles: {}, games: {}, analysed: {} }));
  await none.page.waitForSelector('#view-finish .empty-page');
  check(/wins that got away/.test(await none.text('#fs-body')), 'without games it says what will be here');
  await none.ctx.close();
  const all = await open({ width: 1280, height: 860 }, '#finish', JSON.stringify({ puzzles: {}, games: { w: G(5, { id: 'w', result: 'win' }) }, analysed: {} }));
  await all.page.waitForSelector('.fs-none');
  check(await all.page.locator('.fs-none a[href="#endgames"]').count() === 1, 'with nothing to finish it leads to the endgames');
  await all.ctx.close();

  const p = await open({ width: 375, height: 700 }, '#finish');
  await p.page.waitForSelector('.fs-item');
  check(await p.fits(), 'the list fits a phone');
  check(await p.page.isVisible('#view-finish .submenu') && !await p.page.isVisible('#view-finish .subnav'), 'a phone has the one menu');
  await p.shot('list-phone');
  await p.page.goto(URL_ + '#finish/' + encodeURIComponent('chesscom:g3'));
  await p.says('Rival3');
  const box = await p.page.$eval('#fs-board', (b) => { const r = b.getBoundingClientRect(); return { w: r.width, bottom: r.bottom }; });
  const turn = await p.page.$eval('#fs-card .po-turn', (e) => e.getBoundingClientRect().bottom);
  check(await p.fits() && box.w > 300 && turn < 700 - 64, `on a phone the board and whose move it is share the first screen (${Math.round(turn)}px)`);
  await p.shot('play-phone');
  await p.tap('d5', 'c7');
  await p.says('move 2');
  check(true, 'Stockfish answers on a phone');
  await p.ctx.close();
} catch (e) { check(false, e.message); }
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
await browser.close();
server.kill();
console.log(ok ? 'FINISH: PASS' : 'FINISH: FAIL');
process.exit(ok ? 0 : 1);
