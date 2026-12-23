// Browser test for the page as an evaluation bar: on Train and Today it matches the position on
// the board, drops for a moment on a wrong try, is White's share like Stockfish's score when you
// play Black too, and is gone on the other pages. On Analysis it follows the game move by move.
// Run: node test/e2e-winbar.mjs   (needs playwright and Chrome; starts python's http.server on :8791)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8791', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8791/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const now = Date.now();
const base = { gameId: 'g', site: 'Chess.com', date: now, user: 'TestUser', opponent: 'Rival', lastMove: null, themes: [], box: 0, due: 0, attempts: 0, solved: 0, added: now };
const puzzles = {
  // White wins the queen with a fork.
  fork: { ...base, id: 'fork', category: 'missed_win', userColor: 'w', ply: 38, moveNo: 20, fen: 'q3k2r/8/8/1N6/8/8/5PPP/4K3 w - - 0 20', solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 88, playedWin: 23 },
  // Black mates on the back rank.
  mate: { ...base, id: 'mate', category: 'blunder', userColor: 'b', ply: 79, moveNo: 40, fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 40', solution: ['d8d1'], bestSan: 'Rd1#', playedSan: 'h6', bestWin: 100, playedWin: 64, mate: 1 },
  // Black is a pawn down and holds on.
  hold: { ...base, id: 'hold', category: 'positional', userColor: 'b', ply: 59, moveNo: 30, fen: '6k1/5p1p/6p1/8/8/5N2/5PPP/6K1 b - - 0 30', solution: ['g8g7'], bestSan: 'Kg7', playedSan: 'h5', bestWin: 42, playedWin: 10 },
};
const PGN = '[White "TestUser"]\n[Black "Rival"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, JSON.stringify({ puzzles, analysed: {}, games: {}, autoCheck: false }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const bar = () => page.evaluate(() => {
    const r = document.querySelector('.winbar i').getBoundingClientRect();
    return { w: Math.round((100 * r.width) / innerWidth), h: Math.round((100 * r.height) / innerHeight), bottom: Math.round(r.bottom) };
  });
  const num = (p = 'train') => page.evaluate((k) => { const e = document.querySelector(`[data-win="${k}"]`); return e.hidden ? null : parseInt(e.textContent, 10); }, p);
  const score = () => page.$eval('#edge', (e) => e.innerText.replace(/\s+/g, ' ').trim());
  // The score is whole on the screen and touches the edge of the white side.
  const fits = () => page.evaluate(() => {
    const e = document.querySelector('#edge').getBoundingClientRect(), x = document.querySelector('.winbar i').getBoundingClientRect().right;
    return e.left >= 0 && e.right <= innerWidth + 1 && Math.min(Math.abs(e.left - x), Math.abs(e.right - x)) <= 1;
  });
  const near = (a, b) => Math.abs(a - b) <= 1;
  const pick = async (cat, title) => { await page.click('#f-pick summary'); await page.selectOption('#f-cat', cat); await page.waitForFunction((t) => document.querySelector('#puzzle-card .say')?.textContent === t, title); };
  const move = async (from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };

  await page.goto(URL_ + '#home');
  await page.waitForSelector('#home-train .btn');
  await page.waitForFunction(() => !document.querySelector('[data-win=home]').hidden);
  // The first puzzle is picked at random: the win (88% for White), the quiet move (42% for Black) or the mate (100% for Black).
  const label1 = await page.getAttribute('#home-train .ht-board', 'aria-label');
  const [chance, wide] = /and win/.test(label1) ? [88, 88] : /quiet/.test(label1) ? [42, 58] : [100, 0];
  check(await num('home') === chance && near((await bar()).w, wide), `Today shows the bar of its next puzzle: ${await num('home')}`);
  check(await page.$$eval('#view-home :is(p, a, button, h1)', (els) => els.filter((e) => e.offsetWidth > 1 && e.closest('#potw') === null).length) <= 9, 'Today is a greeting, one line, two buttons and two numbers');

  await page.goto(URL_ + '#train');
  await pick('missed_win', 'Find the win you missed');
  check(await num() === 88, 'before you play the bar matches the position on the board: ' + await num());
  check(near((await bar()).w, 88), 'and the white side is that wide: ' + (await bar()).w);
  check(await score() === 'White is winning +5.4' && await fits(), 'the score sits on the edge: ' + await score());
  check(await page.$eval('#board', (b) => b.getBoundingClientRect().top) - await page.$eval('#edge', (e) => e.getBoundingClientRect().bottom) < 24, 'right above the board');
  check(await page.$eval('#puzzle-card .say', (e) => getComputedStyle(e).mixBlendMode) === 'difference', 'words on the bar turn from black to white at the edge');

  await move('b5', 'a3');
  await page.waitForFunction(() => /Not that one/.test(document.querySelector('#puzzle-card .say').textContent), null, { timeout: 60000 });
  const low = await num();
  check(low < 60 && near((await bar()).w, low), `a wrong try drops the bar to what it was worth: ${low}`);

  await page.waitForFunction(() => document.querySelector('[data-win=train] b').textContent === '88%', null, { timeout: 5000 });
  check(near((await bar()).w, 88), 'then the piece goes back, and so does the bar');

  // The rest of the puzzle waits behind Details, and stays open once you open it.
  const about = () => page.evaluate(() => [document.querySelector('#p-about').offsetParent !== null, document.querySelector('#p-details').textContent, document.querySelector('#p-details').getAttribute('aria-expanded')].join());
  check(await about() === 'false,Details,false', 'the details of a puzzle start closed');
  await move('b5', 'c7');
  await page.waitForSelector('#p-next');
  check(await about() === 'false,Details,false' && (await page.$$('#p-more .rv-nav button:visible')).length === 2, 'solved, there are two arrows and Details');
  check(/In the game you played/.test(await page.textContent('#puzzle-card .status')), 'and one line says what you played in the game');
  await page.click('#p-details');
  check(await about() === 'true,Hide details,true' && await page.isVisible('#p-ex-tools .ex-line'), 'Details opens the explanation and the analysis');
  const ends = await page.evaluate(() => ['#board', '#puzzle-card'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().bottom)));
  check(Math.abs(ends[0] - ends[1]) <= 1, `the button and the board end on one line, also with Details open: ${ends}`);
  check(await num() > 60 && near((await bar()).w, await num()), `the right move keeps the win: ${await num()}`);
  check(await page.$eval('#p-pgn', (e) => getComputedStyle(e).color === getComputedStyle(e.parentElement).color), 'Copy PGN can be read on the bar');
  // Stepping through the line on the analysis board moves it too.
  await page.waitForFunction(() => /^[+-]/.test(document.querySelector('#p-ex-bar b').textContent), null, { timeout: 60000 });
  check(near((await bar()).w, await num()), 'the analysis board drives the same bar');

  check(await page.evaluate(() => { const col = document.querySelector('#p-more').getBoundingClientRect().right; return [...document.querySelectorAll('#p-more button, #p-more p')].filter((e) => e.getBoundingClientRect().right > col + 1).map((e) => e.textContent + Math.round(e.getBoundingClientRect().right - col)).join(); }) === '', 'and stay inside their column');
  await pick('blunder', 'Find a better move');
  check(await page.textContent('#f-name') === 'Blunders' && !(await page.$eval('#f-pick', (e) => e.open)), 'the picker says which puzzles these are, and closes');
  check(await page.isVisible('#p-about'), 'Details stay open for the next puzzle');
  check(await num() === 100 && (await bar()).w === 0, 'winning as Black, the page is black: ' + await num());
  await move('d8', 'd1');
  await page.waitForSelector('#p-next');
  check(await page.textContent('#puzzle-card .say') === 'Checkmate', 'mate is announced');
  await page.waitForTimeout(400);
  check(await num() === 100 && (await bar()).w === 0, 'mate as Black leaves no white: ' + await num());

  // Black to play, White better: the bar, the score under the board and the words agree.
  await pick('positional', 'Find the quiet move');
  check(await num() === 42 && near((await bar()).w, 58) && /^White is better \+0\.\d$/.test(await score()), `White is better, so most of the page is white: ${(await bar()).w}`);
  await move('g8', 'g7');
  await page.waitForSelector('#p-next');
  await page.waitForFunction(() => /^[+-]/.test(document.querySelector('#p-ex-bar b').textContent), null, { timeout: 60000 });
  const label = await page.getAttribute('#p-ex-bar', 'aria-label');
  const white = +label.match(/(\d+)%/)[1];
  check(/^\+/.test(await page.textContent('#p-ex-bar b')) && white > 50 && near((await bar()).w, white), `after the move the bar is what Stockfish shows: ${label}, page ${(await bar()).w}% white`);
  check((await score()).endsWith(' ' + await page.textContent('#p-ex-bar b')), 'the score on the edge is Stockfish\'s: ' + await score());
  await page.setViewportSize({ width: 390, height: 844 });
  check(await fits(), 'on a phone the score is on the screen, beside the edge');
  await page.setViewportSize({ width: 1440, height: 900 });

  const navTop = await page.$eval('nav a.on', (e) => e.getBoundingClientRect().top);
  await page.goto(URL_ + '#library');
  check(await page.$eval('nav a.on', (e) => e.getBoundingClientRect().top) === navTop, 'the menu stays put from page to page');
  check(await page.isHidden('.scale'), 'nor a scale on the Collection');
  check(await page.isHidden('.winbar'), 'the Collection has no bar behind it');
  await page.goto(URL_ + '#train');
  await page.waitForFunction(() => !document.querySelector('[data-win=train]').hidden);
  check(await page.isVisible('.winbar'), 'back on Train the bar is there again');

  // Phones: the same bar, from side to side.
  await page.setViewportSize({ width: 390, height: 844 });
  await pick('missed_win', 'Find the win you missed').catch(() => {});
  const ph = await bar();
  check(ph.h === 100 && near(ph.w, await num()), `on a phone it is the same bar: ${ph.w}% white`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on a phone');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Going through a game.
  await page.goto(URL_ + '#analysis');
  await page.waitForSelector('#rv-form, #rv-other');
  await page.evaluate(() => { document.getElementById('rv-other').open = true; });
  check(await page.isHidden('.winbar'), 'choosing a game has no bar behind it');
  await page.check('input[name=rv-src][value=pgn]');
  await page.fill('#rv-pgn', PGN);
  await page.fill('#rv-me', 'Rival'); // looking at it as Black
  await page.click('#rv-load');
  await page.waitForSelector('.rv-puzzles, .rv-none', { timeout: 90000 });
  const level = await num('analysis');
  check(level > 30 && level < 60 && near((await bar()).w, 100 - level), `the start of a game is about even: ${level}`);
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.querySelector('[data-win=analysis] b').textContent === '0%');
  check((await bar()).w === 100, 'mated as Black: the page is all white');
  await page.keyboard.press('Home');
  check(near(await num('analysis'), level), 'and back at the first move it is even again');
  await page.click('[data-act=pick]');
  check(await page.isHidden('.winbar'), 'back at the list the bar is gone');

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All winning bar checks passed.' : 'Some winning bar checks FAILED.');
process.exit(ok ? 0 : 1);
