// Browser test for what Ben's recording of the site on an iPhone showed: a page opened after a game
// keeps its top, the edge of the bar never cuts through words while you step through a game,
// the arrows are drawn (not emoji), a long name ends in …, Details closes with the next puzzle.
// Run: node test/e2e-iphone.mjs   (needs playwright and Chrome; starts python's http.server on :8826)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8826', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8826/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const now = Date.now();
const base = { gameId: 'g', site: 'Chess.com', date: now, user: 'TestUser', opponent: 'Rival', lastMove: null, themes: [], box: 0, due: 0, attempts: 0, solved: 0, added: now };
const puzzles = {
  fork: { ...base, id: 'fork', category: 'missed_win', userColor: 'w', ply: 38, moveNo: 20, fen: 'q3k2r/8/8/1N6/8/8/5PPP/4K3 w - - 0 20', solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 88, playedWin: 23 },
  hold: { ...base, id: 'hold', category: 'positional', userColor: 'b', ply: 59, moveNo: 30, fen: '6k1/5p1p/6p1/8/8/5N2/5PPP/6K1 b - - 0 30', solution: ['g8g7'], bestSan: 'Kg7', playedSan: 'h5', bestWin: 42, playedWin: 10 },
};
// White loses a piece early and more later on, so the edge comes down through the words under the board.
const PGN = '[White "TestUser"]\n[Black "Rival"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 h6 5. Nxe5 Nxe5 6. Bb3 d5 7. exd5 Nxd5 8. O-O Bd6 9. Re1 O-O 10. c4 Nf6 11. d4 Nd3 12. Qxd3 Bxh2+ 13. Kxh2 Ng4+ 14. Kg1 Qh4 0-1';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 659 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, JSON.stringify({ puzzles, analysed: {}, games: {}, autoCheck: false }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // Words the edge of the bar goes through right now.
  const cut = () => page.evaluate(() => {
    const y = document.querySelector('.winbar i').getBoundingClientRect().top;
    const out = [], range = document.createRange();
    const walk = document.createTreeWalker(document.querySelector('main > .view:not([hidden])'), NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (!n.data.trim() || n.parentElement.closest('.board, .sr')) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1 && y > r.top + r.height * 0.15 && y < r.bottom - r.height * 0.15) out.push(n.data.trim().slice(0, 30));
    }
    return out;
  });

  // A game, step by step.
  await page.goto(URL_ + '#analysis');
  await page.waitForSelector('#rv-other');
  await page.evaluate(() => { document.getElementById('rv-other').open = true; });
  await page.check('input[name=rv-src][value=pgn]');
  await page.fill('#rv-pgn', PGN);
  await page.fill('#rv-me', 'TestUser');
  await page.click('#rv-load');
  await page.waitForSelector('#rv-main:not([hidden])');
  check(await page.$$eval('#rv-nav button', (bs) => bs.slice(0, 4).every((b) => b.querySelector('svg') && !b.textContent.trim() && b.getAttribute('aria-label'))), 'the arrows under the board are drawn and named, not emoji');
  const said = await page.locator('.rv-progress .meta').textContent({ timeout: 3000 }).catch(() => null);
  if (said) check(/^Stockfish is checking every move… \d+ of \d+$/.test(said), `the progress line is short: ${said}`);
  await page.waitForSelector('.rv-puzzles, .rv-none', { state: 'attached', timeout: 90000 });
  const bad = [], moved = [], under = [];
  for (let k = 0; k < 28; k++) {
    await page.click('#rv-nav [data-nav=next]');
    await page.waitForTimeout(300);
    const c = await cut();
    if (c.length) bad.push(`${k + 1}: ${c.join(' / ')}`);
    const s = await page.evaluate(() => [parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nudge')) || 0, document.querySelector('.winbar i').getBoundingClientRect().top + scrollY]);
    if (s[0]) moved.push(s[0]);
    if (s[1] > 480) under.push(Math.round(s[1]));
  }
  check(!bad.length, `28 moves, and the edge never cuts through a word${bad.length ? ': ' + bad.join('; ') : ''}`);
  check(under.length > 3 && moved.length > 0 && moved.every((m) => Math.abs(m) <= 26), `it came down into the words ${under.length} times and moved out of the way ${moved.length} times, by at most ${Math.max(0, ...moved.map(Math.abs))}px`);

  // A game left open doesn't take the top off the next page.
  for (const v of ['scorecard', 'settings', 'endgames', 'home', 'library']) {
    await page.goto(URL_ + '#' + v);
    await page.waitForTimeout(250);
    const t = await page.evaluate(() => { const s = document.querySelector('.side').getBoundingClientRect(); const h = [...document.querySelectorAll('main > .view:not([hidden]) h1')].find((e) => e.checkVisibility()).getBoundingClientRect(); return [Math.round(s.height), Math.round(h.top - s.bottom), scrollY]; });
    check(t[0] >= 50 && t[1] >= 0 && t[2] === 0, `#${v} after a game: the site's name is there and the title is whole (${t})`);
  }
  await page.goto(URL_ + '#analysis');
  await page.waitForTimeout(250);
  check(await page.evaluate(() => document.documentElement.hasAttribute('data-reviewing') && document.querySelector('.side .brand').getBoundingClientRect().height === 0), 'and the game is still open when you come back');

  // A long name ends in …, inside the screen.
  await page.goto(URL_ + '#library');
  const me = await page.evaluate(() => { const e = document.getElementById('me-link'); e.textContent = 'a_very_long_username_here'; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { right: r.right, clipped: e.scrollWidth > e.clientWidth, dots: cs.textOverflow, display: cs.display, h: r.height, wide: document.documentElement.scrollWidth }; });
  check(me.right <= 393 - 19 && me.clipped && me.dots === 'ellipsis' && me.display === 'block' && me.h >= 44 && me.wide <= 393, `a long name ends in … (${JSON.stringify(me)})`);

  // Tactics from the end of a puzzle: Details closes with the next one, and the words fade out above the buttons.
  await page.goto(URL_ + '#train');
  await page.waitForSelector('#p-show');
  await page.click('#p-show');
  await page.waitForSelector('#p-next');
  await page.click('#p-details');
  check(await page.textContent('#p-details') === 'Hide details', 'Details is open');
  check(await page.evaluate(() => { const a = getComputedStyle(document.querySelector('#puzzle-card .acts'), '::before'); return a.maskImage.includes('gradient') && a.height === '16px'; }), 'the words fade out above the buttons');
  await page.click('#p-next');
  await page.waitForSelector('#p-show');
  check(await page.textContent('#p-details') === 'Details', 'the next puzzle starts with Details closed');

  // Nothing about a keyboard on a phone.
  await page.goto(URL_ + '#settings/training');
  check(!/M turns them/.test(await page.evaluate(() => document.getElementById('train-prefs').innerText)), 'Settings says nothing about the M key');

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All iPhone checks passed.' : 'Some iPhone checks FAILED.');
process.exit(ok ? 0 : 1);
