// Browser test for the page as an evaluation bar: on Today and Train your color rises from the
// bottom as high as the chance of the position on the board. It drops for a moment on a wrong try,
// says whose chance it is, and is gone on the other pages. In a game it follows move by move.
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
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // How high your color stands, in percent of the window, and which color it is.
  const bar = () => page.evaluate(() => {
    const i = document.querySelector('.winbar i'), r = i.getBoundingClientRect();
    return { h: Math.round((100 * (innerHeight - (r.top + scrollY))) / innerHeight), w: Math.round((100 * r.width) / innerWidth), color: getComputedStyle(i).backgroundColor === 'rgb(255, 255, 255)' ? 'white' : 'black' };
  });
  const TOP = () => page.evaluate(() => Math.round(100 - (100 * (innerWidth > 860 ? 96 : 48)) / innerHeight)); // the edge stops under the header
  const num = (p = 'train') => page.evaluate((k) => { const e = document.querySelector(`[data-win="${k}"]`); return e.hidden ? null : parseInt(e.textContent, 10); }, p);
  const words = (p = 'train') => page.$eval(`[data-win="${p}"]`, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const near = (a, b) => Math.abs(a - b) <= 1;
  const pick = async (cat, title) => { await page.click('#f-pick summary'); await page.selectOption('#f-cat', cat); await page.waitForFunction((t) => document.querySelector('#f-name')?.textContent === t, title); };
  const move = async (from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };

  await page.goto(URL_ + '#home');
  await page.waitForSelector('#t-acts .btn');
  await page.waitForFunction(() => document.documentElement.dataset.winbar === 'home');
  // The bar moves behind the words, never the words with the bar.
  const tops = async (...sels) => {
    const out = [];
    // A rule of its own, so the page's own value (which may be moving) is left alone.
    await page.evaluate(() => { const e = document.createElement('style'); e.id = 'force-bar'; document.head.append(e); });
    for (const m of [4, 50, 96]) {
      await page.evaluate((v) => { document.querySelector('#force-bar').textContent = `:root { --mine: ${v} !important; }`; }, m);
      await page.waitForTimeout(800);
      out.push(await page.evaluate((l) => l.map((x) => Math.round(document.querySelector(x).getBoundingClientRect().top)).join(), sels));
    }
    await page.evaluate(() => document.querySelector('#force-bar').remove());
    await page.waitForTimeout(800);
    return out;
  };
  const same = (t) => t.every((x) => x === t[0]);
  // Wide and narrow, short and tall: the board's side follows whichever is smaller, so each mix lays out differently.
  const SIZES = [1181, 1200, 1280, 1366, 1440, 1600, 1920].flatMap((w) => [560, 650, 720, 800, 900, 1000, 1200].map((h) => [w, h])).concat([[861, 700], [900, 600], [1024, 768], [1024, 1366], [1100, 800], [1180, 1000], [768, 1024], [390, 844], [360, 640]]);
  // The chance never lands on other words, with Details closed or open, whatever the window.
  const clear = async (when) => {
    const was = page.viewportSize(), hits = [];
    for (const open of [false, true]) {
      if (open) await page.click('#p-details');
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => { document.getAnimations().forEach((a) => a.finish()); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
        await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
        hits.push(...await page.evaluate((tag) => {
          const seen = (q) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1);
          const l = seen('[data-win=train]')[0].getBoundingClientRect();
          return seen('#p-more, #puzzle-card .card > *, #p-facts > *, .set-line > *, #board').filter((e) => { const r = e.getBoundingClientRect(); return r.left < l.right - 1 && r.right > l.left + 1 && r.top < l.bottom - 1 && r.bottom > l.top + 1; }).map((e) => `${tag}: ${e.id || e.className}`);
        }, `${width}x${height} ${open ? 'open' : 'closed'}`));
      }
    }
    await page.click('#p-details');
    await page.setViewportSize(was);
    await page.waitForTimeout(800);
    check(!hits.length, `${when}, the chance covers no other words, Details closed or open, in ${SIZES.length} window sizes: ${hits.join('; ') || 'clear'}`);
  };
  const homeTops = await tops('#t-title', '#t-sub', '#t-acts');
  check(same(homeTops), 'the words of Today stay put while the bar moves: ' + homeTops.join(' | '));
  // Three moves from one game: the missed win goes first.
  check(await num('home') === null && near((await bar()).h, 50), 'Today keeps the bar in the middle, without a number: it would give the next move away');
  check(await page.$$eval('#view-home :is(p, a, button, h1)', (els) => els.filter((e) => e.offsetWidth > 1 && e.checkVisibility()).length) <= 9, 'Today is a headline, one line, two buttons and two numbers');
  const yellow = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && !e.matches('.primary') && ['', '::before', '::after'].some((x) => getComputedStyle(e, x || null).backgroundColor === 'rgb(255, 214, 68)')).length);
  check(await yellow() === 0, 'on Today only the main button is yellow');
  await page.goto(URL_ + '#train');
  await pick('missed_win', 'Missed wins');
  check(await yellow() === 0, 'and on Train nothing on the board is');
  check(near((await bar()).h, 50) && (await bar()).w === 100 && (await bar()).color === 'white', 'while you solve the bar rests in the middle: ' + (await bar()).h);
  for (const [width, height] of [[1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(800);
    const g = await page.evaluate(() => { const y = (s) => document.querySelector(s).getBoundingClientRect(); const label = y('[data-win=train]'), say = y('#puzzle-card .say'); return [label.top - y('.winbar i').top, Math.max(say.top - label.bottom, say.left - label.right)].map(Math.round); });
    check(g[0] >= 4 && g[1] >= 16, `${width}x${height}: the label sits under the edge, clear of the headline (${g})`);
  }
  // With two columns the chance heads the words, level with the top of the board.
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(800);
  const two = await page.evaluate(() => { const y = (s) => document.querySelector(s).getBoundingClientRect(); const label = y('[data-win=train]'); return [label.top - y('#board').top, y('#puzzle-card .say').top - label.bottom].map(Math.round); });
  check(two[0] === 0 && two[1] === 16, `1100x800: the label starts level with the board, the headline under it (${two})`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await clear('while you solve');
  check(await words() === '?% chance for White', 'and the edge gives nothing away: ' + await words());
  check(!/\d+%|missed a win|to play and win/i.test(await page.textContent('#view-train')), 'nor do the words, Details included');
  const gap = await page.evaluate(() => document.querySelector('[data-win=train]').getBoundingClientRect().top - document.querySelector('.winbar i').getBoundingClientRect().top);
  check(gap >= 4 && gap <= 24, `just inside your color, under the edge (${Math.round(gap)}px)`);
  check(await page.$eval('#puzzle-card .say', (e) => getComputedStyle(e).mixBlendMode) === 'difference', 'words on the bar turn from black to white at the edge');

  await move('b5', 'a3');
  await page.waitForFunction(() => /Na3 isn't it/.test(document.querySelector('#puzzle-card .say').textContent), null, { timeout: 60000 });
  await page.waitForFunction(() => { const n = parseInt(document.querySelector('[data-win=train] b').textContent, 10); return n < 60; });
  await page.waitForTimeout(800);
  const low = await num();
  check(low < 60 && near((await bar()).h, low), `a wrong try swings the bar down to what it left: ${low}`);
  check(/Your chances dropped/.test(await page.textContent('#puzzle-card .status')) && !/%/.test(await page.textContent('#puzzle-card')), 'and the line says so without giving the numbers away: ' + await page.textContent('#puzzle-card .status'));
  check(await page.locator('#board [data-sq="a3"] .pc').count() === 1, 'the piece stays where you put it meanwhile');
  check(await page.locator('#board .sq.tried[data-sq="a3"]').count() === 1, 'with a cross on the square');
  await page.waitForFunction(() => /^\?/.test(document.querySelector('[data-win=train] b').textContent), null, { timeout: 5000 });
  await page.waitForTimeout(800);
  check(near((await bar()).h, 50) && await page.locator('#board [data-sq="b5"] .pc').count() === 1, 'then the piece goes back, and the bar to the middle');

  // The rest of the puzzle waits behind Details, and stays open once you open it.
  const about = () => page.evaluate(() => [document.querySelector('#p-about').offsetParent !== null, document.querySelector('#p-details').textContent, document.querySelector('#p-details').getAttribute('aria-expanded')].join());
  check(await about() === 'false,Details,false', 'the details of a puzzle start closed');
  check(await page.locator('#puzzle-card .coach').count() === 0, 'nothing is explained before the puzzle is solved');
  await move('b5', 'c7');
  await page.waitForSelector('#p-next');
  check(await page.locator('#board .sq.good[data-sq="c7"]').count() === 1 && await page.$eval('#board .sq.good', (e) => getComputedStyle(e, '::after').backgroundImage.includes('svg')), 'solved: a check mark sits on the square');
  check(await page.$eval('.walnut:has(#board)', (e) => 'won' in e.dataset), 'and a ring opens around the board');
  check(await about() === 'false,Details,false' && (await page.$$('#p-more .rv-nav button:visible')).length === 2, 'solved, there are two arrows and Details');
  check(await page.textContent('#puzzle-card .say') === 'Nc7+ wins', 'the big line names the move: ' + await page.textContent('#puzzle-card .say'));
  check(/23%after Kd2, the move you played/.test(await page.textContent('#p-facts')) && /Rival/.test(await page.textContent('#p-facts')), 'beside the board: what your move was worth, and which game');
  check(/In the game you played/.test(await page.textContent('#puzzle-card .status')), 'and one line says what you played in the game');
  await page.waitForFunction(() => /Nc7\+/.test(document.querySelector('#puzzle-card .coach')?.textContent || ''), null, { timeout: 30000 });
  check(/^Nc7\+ forks the king on \w\d and the (rook|queen) on \w\d/.test(await page.textContent('#puzzle-card .coach')), 'solved, the coach says why it is the best move: ' + await page.textContent('#puzzle-card .coach'));
  if (process.env.SHOT_COACH) await page.screenshot({ path: process.env.SHOT_COACH });
  await page.click('#p-details');
  check(await about() === 'true,Hide details,true' && await page.isVisible('#p-ex-tools .ex-line'), 'Details opens the explanation and the analysis');
  const ends = await page.evaluate(() => ['#board', '#view-train .set-line'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().bottom)));
  check(Math.max(...ends) - Math.min(...ends) <= 2, `the board and Details end on one line: ${ends}`);
  check(await num() > 60 && near((await bar()).h, await num()), `the right move keeps the win: ${await num()}`);
  check(await page.$eval('#p-pgn', (e) => getComputedStyle(e).color === getComputedStyle(e.parentElement).color), 'Copy PGN can be read on the bar');
  // Stepping through the line on the analysis board moves it too.
  await page.waitForFunction(() => /^[+-]/.test(document.querySelector('#p-ex-bar b').textContent), null, { timeout: 60000 });
  check(near((await bar()).h, await num()), 'the analysis board drives the same bar');
  await page.click('#p-details');
  const solvedTops = await tops('[data-win=train]', '#p-facts', '#puzzle-card .say');
  check(same(solvedTops) && !/,0,/.test(solvedTops[0]), 'solved, the words on Train stay put while the bar moves: ' + solvedTops.join(' | '));
  await clear('solved');
  await page.click('#p-details');

  check(await page.evaluate(() => { const col = document.querySelector('#p-more').getBoundingClientRect().right; return [...document.querySelectorAll('#p-more button, #p-more p')].filter((e) => e.getBoundingClientRect().right > col + 1).map((e) => e.textContent + Math.round(e.getBoundingClientRect().right - col)).join(); }) === '', 'and stay inside their column');
  await pick('blunder', 'Blunders');
  check(await page.textContent('#f-name') === 'Blunders' && !(await page.$eval('#f-pick', (e) => e.open)), 'the picker says which puzzles these are, and closes');
  check(await page.isVisible('#p-about'), 'Details stay open for the next puzzle');
  check(await words() === '?% chance for Black' && (await bar()).color === 'black', 'the next one is hidden again: ' + await words());
  await move('d8', 'd1');
  await page.waitForSelector('#p-next');
  check(await page.textContent('#puzzle-card .say') === 'Rd1 is checkmate', 'mate is announced');
  await page.waitForTimeout(900);
  check(await num() === 100 && near((await bar()).h, await TOP()), 'mate as Black: black up to the header: ' + await num());

  // Black to play, White better: after the move a little less than half the page is black.
  await pick('positional', 'Critical positional moves');
  await move('g8', 'g7');
  await page.waitForSelector('#p-next');
  check(await page.textContent('#puzzle-card .say') === 'Kg7, the quiet one', 'a quiet move is called that: ' + await page.textContent('#puzzle-card .say'));
  await page.waitForFunction(() => /^[+-]/.test(document.querySelector('#p-ex-bar b').textContent) && /[+-]/.test(document.querySelector('[data-win=train] small').textContent), null, { timeout: 60000 });
  const label = await page.getAttribute('#p-ex-bar', 'aria-label');
  const white = +label.match(/(\d+)%/)[1];
  check(white > 50 && near((await bar()).h, 100 - white), `after the move the bar is what Stockfish shows: ${label}, page ${(await bar()).h}% black`);
  check((await words()).endsWith(' ' + await page.textContent('#p-ex-bar b')), 'the score on the edge is Stockfish\'s: ' + await words());

  const navTop = await page.$eval('nav a.on', (e) => e.getBoundingClientRect().top);
  await page.goto(URL_ + '#library');
  check(await page.$eval('nav a.on', (e) => e.getBoundingClientRect().top) === navTop, 'the menu stays put from page to page');
  check(await page.isHidden('.winbar'), 'Your puzzles has no bar behind it');
  await page.goto(URL_ + '#train');
  await page.waitForFunction(() => !document.querySelector('[data-win=train]').hidden);
  check(await page.isVisible('.winbar'), 'back on Train the bar is there again');

  // Phones: the same bar, from the bottom up.
  await page.setViewportSize({ width: 390, height: 844 });
  await pick('missed_win', 'Missed wins').catch(() => {});
  await page.waitForSelector('#p-show, #p-next');
  if (await page.locator('#p-show').count()) await page.click('#p-show');
  await page.waitForSelector('#p-next');
  await page.waitForTimeout(900);
  const ph = await bar();
  check(ph.w === 100 && near(ph.h, await num()), `on a phone it is the same bar: ${ph.h}% white`);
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
  await page.waitForSelector('.rv-puzzles, .rv-none', { state: 'attached', timeout: 90000 });
  const level = await num('analysis');
  check(level > 30 && level < 60 && near((await bar()).h, level) && (await bar()).color === 'black', `the start of a game is about even: ${level}`);
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.querySelector('[data-win=analysis] b').textContent === '0%');
  check((await bar()).h === 0, 'mated as Black: the page is all white');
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
