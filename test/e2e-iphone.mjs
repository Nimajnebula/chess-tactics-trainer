// Browser test for what Ben's recording of the site on an iPhone showed: a page opened after a game
// keeps its top, the edge of the bar never cuts through words while you step through a game,
// the arrows are drawn (not emoji), a long name ends in …, Details closes with the next puzzle.
// Then what the second one showed, with the site on the home screen: the clock, names, dots and frames.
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

  // The top line is the site's name alone, and the way back sits under it, inside the screen.
  await page.goto(URL_ + '#library');
  const head = await page.evaluate(() => { const b = document.querySelector('#view-library .back').getBoundingClientRect(); return { items: [...document.querySelectorAll('.side > *')].filter((e) => e.matches('nav') === false && e.offsetWidth).length, top: b.top >= document.querySelector('.side .brand').getBoundingClientRect().bottom, in: b.left >= 0 && b.right <= innerWidth, h: b.height, wide: document.documentElement.scrollWidth }; });
  check(head.items === 1 && head.top && head.in && head.h >= 44 && head.wide <= 393, `the way back is easy to tap under the site's name (${JSON.stringify(head)})`);

  // Tactics from the end of a puzzle: Details closes with the next one, and the words fade out above the buttons.
  await page.goto(URL_ + '#train');
  await page.waitForSelector('#p-show');
  await page.click('#p-show');
  await page.waitForSelector('#p-next');
  await page.click('#p-details');
  check(await page.textContent('#p-details') === 'Less', 'More is open');
  check(await page.evaluate(() => { const a = getComputedStyle(document.querySelector('#puzzle-card .acts'), '::before'); return a.maskImage.includes('gradient') && a.height === '16px'; }), 'the words fade out above the buttons');
  await page.click('#p-next');
  await page.waitForSelector('#p-show');
  check(await page.textContent('#p-details') === 'More', 'the next puzzle starts with More closed');

  // Nothing about a keyboard on a phone.
  await page.goto(URL_ + '#settings/training');
  check(!/M turns them/.test(await page.evaluate(() => document.getElementById('train-prefs').innerText)), 'Settings says nothing about the M key');

  // The second recording: the site on the home screen, so the page runs on behind the clock.
  const names = ['PawnForSlaughter', 'LeeClayton', 'EarnYourTurnsNow'], games = {}, lost = {};
  names.forEach((opponent, i) => {
    games[`m${i}`] = { id: `m${i}`, site: 'Chess.com', user: 'TestUser', userColor: 'w', opponent, result: 'loss', how: '', timeClass: 'blitz', date: now - 3600e3 * (i + 1), at15: 44, endgameAt: 0, myRating: 1500, opening: { name: 'Caro-Kann Defense' }, line: ['e4', 'c6'], found: [], chancesMissed: 1, curve: [[1, 50], [6, 60], [9, 52], [10, 55]] };
    lost[`m${i}#10`] = { ...base, id: `m${i}#10`, gameId: `m${i}`, opponent, date: now - 3600e3 * (i + 1), category: 'blunder', userColor: 'w', moveNo: 10, ply: 18, fen: puzzles.fork.fen, solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 55, playedWin: 20 };
  });
  const app = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await app.addInitScript((s) => {
    if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s);
    // The room an iPhone with a Dynamic Island keeps for the clock and the home indicator.
    const inset = () => { const r = document.documentElement; r?.style.setProperty('--notch', '59px'); r?.style.setProperty('--tabs', '86px'); };
    inset(); addEventListener('DOMContentLoaded', inset);
  }, JSON.stringify({ puzzles: lost, analysed: {}, games, autoCheck: false }));
  await app.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await app.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const p = await app.newPage();
  p.on('pageerror', (e) => errors.push(e.message));

  // Behind the clock: one color, whatever is scrolled there.
  const { inflateSync } = await import('node:zlib');
  const colors = async () => { // how many different colors the first 59 rows of the screen have
    const png = await p.screenshot({ clip: { x: 0, y: 0, width: 393, height: 58 } });
    const idat = []; let at = 8, w = 0, h = 0, n = 0;
    while (at < png.length) { const len = png.readUInt32BE(at), type = png.toString('latin1', at + 4, at + 8), d = png.subarray(at + 8, at + 8 + len); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); n = d[9] === 6 ? 4 : 3; } if (type === 'IDAT') idat.push(d); at += 12 + len; }
    const raw = inflateSync(Buffer.concat(idat)), row = w * n;
    // A single color is left out of every row but the first pixel by PNG's filters, or repeated as it is.
    const seen = new Set(), prev = Buffer.alloc(row); let cur = Buffer.alloc(row);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (row + 1)];
      for (let x = 0; x < row; x++) {
        const v = raw[y * (row + 1) + 1 + x], a = x >= n ? cur[x - n] : 0, b = prev[x], c = x >= n ? prev[x - n] : 0, q = a + b - c;
        const pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
        cur[x] = (v + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
      }
      for (let x = 0; x < row; x += n) seen.add(cur.readUIntBE(x, 3));
      cur.copy(prev);
    }
    return seen.size;
  };
  for (const v of ['profile', 'puzzles', 'scorecard', 'openings', 'lines', 'settings', 'analysis']) {
    await p.goto(URL_ + '#' + v);
    await p.waitForTimeout(1000); // js/to-top.js sends a short page back to its top until then
    const n = [];
    // Further down than js/to-top.js still corrects.
    for (const y of [120, 210, 333]) { await p.evaluate((to) => scrollTo(0, to), y); n.push(await colors()); }
    check(n.every((x) => x === 1), `#${v}: nothing shows behind the clock while you scroll (${n})`);
  }

  // The names under the three boards on You stay under their own board.
  await p.goto(URL_ + '#profile');
  await p.waitForSelector('#pf-boards .pc-board');
  const under3 = await p.$$eval('#pf-boards .pc-board', (bs) => bs.map((b) => { const s = b.querySelector('span'), r = s.getBoundingClientRect(), m = b.getBoundingClientRect(); return { in: r.right <= m.right, dots: getComputedStyle(s).textOverflow, long: s.scrollWidth > s.clientWidth }; }));
  check(under3.length === 3 && under3.every((x) => x.in && x.dots === 'ellipsis') && under3.some((x) => x.long), `long names under the boards end in … (${JSON.stringify(under3)})`);
  // A dot on the last move is a whole dot.
  await p.goto(URL_ + '#analysis');
  await p.waitForSelector('.gg-turn');
  const dots = await p.$$eval('.gl .gg', (gs) => gs.map((g) => { const d = g.querySelector('.gg-turn')?.getBoundingClientRect(), r = g.getBoundingClientRect(); return !d || (d.left >= r.left && d.right <= r.right); }));
  check(dots.length === 3 && dots.every(Boolean), 'the red dot on the last move is not cut in half');

  // An opening is a row now, not a card with two numbers: its result is one line, beside the name and inside the screen.
  await p.goto(URL_ + '#openings');
  await p.waitForSelector('#op-list .op-row em');
  const results = await p.$$eval('#op-list .op-row', (rows) => rows.map((r) => { const e = r.querySelector('em').getBoundingClientRect(), n = r.querySelector('b').getBoundingClientRect(), box = r.getBoundingClientRect(); return [e.height < 30, e.left >= n.right, e.right <= box.right && e.top >= box.top && e.bottom <= box.bottom]; }));
  check(results.length > 0 && results.every((r) => r.every(Boolean)), `each opening's result lines up beside its name (${JSON.stringify(results)})`);

  // Tapping a setup: the yellow frame says which one is picked, and there is no second one.
  await p.goto(URL_ + '#lines/learn/italian');
  await p.waitForTimeout(300);
  if (!await p.locator('.ll-setups').count()) { await p.goto(URL_ + '#lines'); await p.locator('#ol-gallery a:has-text("Italian Game")').first().tap(); }
  await p.waitForSelector('.ll-rest button');
  await p.locator('.ll-rest button').first().tap();
  const ring = () => p.$eval('.ll-setups [aria-pressed=true]', (b) => [document.activeElement === b, getComputedStyle(b).outlineStyle, getComputedStyle(b.querySelector('.ll-pic')).outlineStyle]);
  check((await ring()).join() === 'true,none,solid', `a tapped setup has one frame (${await ring()})`);
  await p.keyboard.press('Shift');
  await p.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); });
  await p.keyboard.press('Tab');
  check(await p.evaluate(() => document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'), 'with a keyboard the frame is back');

  // The end of today, with the words Ben saw: the last line is whole, above the fade, without scrolling.
  await p.goto(URL_ + '#home');
  await p.waitForSelector('#t-acts .btn');
  const last = await p.evaluate(() => { document.getElementById('t-path').innerHTML = ''; document.getElementById('t-sub').textContent = 'Four of five. e4 got away. It comes back tomorrow.'; document.getElementById('t-stats').innerHTML = '<p><b>4 days</b>in a row</p><p><a href="#profile"><b>1789?</b>puzzle rating</a></p>'; const a = document.getElementById('t-acts'); return [document.getElementById('t-stats').getBoundingClientRect().bottom, a.querySelector('.btn').getBoundingClientRect().top, getComputedStyle(document.getElementById('t-stats')).display]; });
  check(last[2] !== 'none' && last[1] - last[0] >= 12, `"puzzle rating" is clear of the buttons (${last})`);

  // The words on the bar never go through an animated layer: only top and margin move.
  check(await p.evaluate(() => { const c = getComputedStyle(document.querySelector('.winbar i')); return c.transform === 'none' && c.translate === 'none'; }), 'the edge of the bar moves without a layer of its own');
  await app.close();

  // The clock on a real iPhone: the notch is 0px there, and the phone fills the area above the page only when it finds,
  // 4px below the top, a fixed box of the page's whole width, more than 10px high, with a plain color.
  for (const colorScheme of ['light', 'dark']) {
    const real = await browser.newContext({ viewport: { width: 393, height: 793 }, isMobile: true, hasTouch: true, colorScheme, reducedMotion: 'reduce' });
    await real.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, JSON.stringify({ puzzles: { hold: puzzles.hold }, analysed: {}, games, autoCheck: false }));
    await real.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
    const q = await real.newPage();
    q.on('pageerror', (e) => errors.push(e.message));
    const top = () => q.evaluate(() => {
      const box = document.querySelector('.clock'); box.style.pointerEvents = 'auto'; // the phone looks past pointer-events
      const hit = document.elementFromPoint(innerWidth / 2, 4)?.closest('.clock, .top-bar'); box.style.pointerEvents = '';
      if (!hit) return null;
      const r = hit.getBoundingClientRect(), cs = getComputedStyle(hit);
      return { fixed: cs.position === 'fixed', wide: r.width >= innerWidth, high: r.height > 10, solid: /^rgb\(/.test(cs.backgroundColor), color: cs.backgroundColor };
    });
    // The page's own color under the box, and any words the box would cover before you scroll.
    const covered = () => q.evaluate(() => {
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange(), out = [];
      for (let n; (n = walk.nextNode());) { if (!n.data.trim() || !n.parentElement.checkVisibility() || n.parentElement.closest('.sr, .top-bar')) continue; range.selectNodeContents(n); for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1 && r.top + r.height * 0.2 < 12 && r.bottom > 0) out.push(n.data.trim().slice(0, 20)); }
      return out;
    });
    const say = [];
    const look = async (name) => {
      await q.evaluate(() => scrollTo(0, 0));
      const start = await top(), words = await covered();
      await q.evaluate(() => scrollTo(0, 400));
      await q.waitForTimeout(80);
      const later = await top();
      for (const t of [start, later]) if (!t || !t.fixed || !t.wide || !t.high || !t.solid) say.push(`${name}: ${JSON.stringify(t)}`);
      if (words.length) say.push(`${name} covers ${words}`);
      return start?.color;
    };
    for (const v of ['home', 'profile', 'scorecard', 'openings', 'lines', 'settings', 'analysis', 'endgames', 'library', 'practice']) { await q.goto(URL_ + '#' + v); await q.waitForTimeout(250); await look(v); }
    // A finished puzzle, played as Black, with everything about it open: Ben's screenshot.
    await q.goto(URL_ + '#train');
    await q.waitForSelector('#p-show');
    await q.click('#p-show');
    await q.waitForSelector('#p-next');
    await q.click('#p-details');
    const color = await look('train');
    const want = await q.evaluate(() => getComputedStyle(document.querySelector('.winbar')).backgroundColor);
    check(!say.length, `${colorScheme}: the phone finds a plain box along the top of all 11 pages, over no words${say.length ? ': ' + say.join('; ') : ''}`);
    check(color === want, `${colorScheme}: beside a board it has the color the page starts with (${color}, ${want})`);
    await real.close();
  }

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All iPhone checks passed.' : 'Some iPhone checks FAILED.');
process.exit(ok ? 0 : 1);
