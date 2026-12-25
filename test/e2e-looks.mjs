// Site colors, boards and pieces in a real browser: picking them in Settings, on the boards, after a reload, on phones.
// Run: node test/e2e-looks.mjs   (needs playwright and Chrome; starts python's http.server on :8831)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LOOKS } from '../js/theme.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8831', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8831/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const id = 'chesscom:look#13', date = Date.now() - 3600000;
const STATE = JSON.stringify({
  puzzles: { [id]: { id, gameId: 'chesscom:look', site: 'Chess.com', date, user: 'Ben', opponent: 'Rival', userColor: 'w', ply: 12, moveNo: 18, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: 'e7e8', category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: date } },
  games: { 'chesscom:look': { id: 'chesscom:look', site: 'Chess.com', user: 'Ben', opponent: 'Rival', result: 'loss', userColor: 'w', date, timeClass: 'blitz', found: [], curve: [[1, 50]] } },
  analysed: {}, lastImport: null, autoCheck: false,
});
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [], missing = [];
async function open(viewport, hash) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, colorScheme: 'light', reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, STATE);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (/\/img\/(pieces|boards)\//.test(r.url()) && !r.ok()) missing.push(r.url()); });
  await page.goto(URL_ + hash);
  return { ctx, page };
}
const pick = (page, key, v) => page.click(`[data-look="${key}"][data-value="${v}"]`);
const css = (page, sel, prop) => page.$eval(sel, (e, p) => getComputedStyle(e)[p], prop);
const go = async (page, hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); };

try {
  const { page, ctx } = await open({ width: 1280, height: 860 }, '#settings/look');
  await page.waitForSelector('[data-look]');
  check(await page.locator('[data-look=board]:visible').count() === 6, 'six boards to start with');
  await page.click('.look-more summary');
  check(await page.locator('[data-look=board]:visible').count() === LOOKS.board.options.length, 'and the rest behind More boards');
  for (const [key, { options }] of Object.entries(LOOKS)) {
    check(await page.locator(`[data-look="${key}"]`).count() === options.length, `Settings offers every choice of ${key}`);
    check(await page.getAttribute(`[data-look="${key}"][aria-pressed="true"]`, 'data-value') === options[0][0], `and ${options[0][1]} is the usual one`);
  }
  check(await page.$$eval('.look-pieces .wK', (l) => new Set(l.map((e) => getComputedStyle(e).backgroundImage)).size) === LOOKS.pieces.options.length, 'each piece choice shows its own king');
  check(await page.$$eval('.look-colors', (l) => new Set(l.map((e) => getComputedStyle(e).backgroundImage)).size) === LOOKS.colors.options.length, 'each color choice shows its own two sides');

  await pick(page, 'colors', 'ocean');
  check(await css(page, 'body', 'backgroundColor') === 'rgb(241, 247, 251)', 'picking Ocean changes the page at once');
  check(await css(page, '#view-settings > .head', 'backgroundColor') === 'rgb(11, 26, 45)', 'and the field behind the title');
  check(await page.$$eval('[data-look="colors"][aria-pressed="true"]', (l) => l.map((b) => b.dataset.value).join()) === 'ocean', 'one choice is marked, the new one');
  await go(page, '#train', '#board .wN');
  check(await css(page, '#board .sq.dark:not(.last)', 'backgroundColor') === 'rgb(83, 130, 176)', 'the board matches the site colors');
  check(/staunton\/wN\.svg/.test(await css(page, '#board .wN', 'backgroundImage')), 'Staunton pieces to start with');
  await go(page, '#settings/look', '[data-look]');
  await pick(page, 'board', 'walnut');
  for (const [v] of LOOKS.pieces.options) {
    await pick(page, 'pieces', v);
    const img = await page.evaluate(() => { const b = document.createElement('b'); b.className = 'pc bQ'; document.body.append(b); const i = getComputedStyle(b).backgroundImage; b.remove(); return i; });
    check(img.includes(v === 'classic' ? 'pieces/bQ.svg' : `pieces/${v}/bQ.svg`), `${v} pieces go on every board`);
  }
  if (!await page.isVisible('[data-look=board][data-value=pink]')) await page.click('.look-more summary');
  await pick(page, 'board', 'pink');
  check(await page.isVisible('[data-look=board][data-value=pink]'), 'a board picked from More stays where it is');
  await page.reload();
  await page.waitForSelector('[data-look]');
  check(await page.isVisible('[data-look=board][data-value=pink][aria-pressed=true]') && await page.locator('[data-look=board]:visible').count() === 6, 'and is one of the six in sight the next time');
  await pick(page, 'board', 'walnut');
  await pick(page, 'pieces', 'merida');
  await page.reload();
  await page.waitForSelector('[data-look]');
  check(await page.evaluate(() => [document.documentElement.dataset.colors, document.documentElement.dataset.board, document.documentElement.dataset.pieces].join()) === 'ocean,walnut,merida', 'the choices are still there after a reload');
  await go(page, '#train', '#board .wN');
  check(await css(page, '#board .sq.dark:not(.last)', 'backgroundColor') === 'rgb(181, 136, 99)', 'a board picked by hand wins over the site colors');
  check(/merida\/wN\.svg/.test(await css(page, '#board .wN', 'backgroundImage')), 'and the pieces are Merida');
  await page.click('#board [data-sq="d5"]'); await page.click('#board [data-sq="c7"]');
  await page.waitForFunction(() => document.querySelector('#board [data-sq="d7"] .bK'), null, { timeout: 15000 });
  check(true, 'a puzzle plays as before');
  await go(page, '#settings/look', '[data-look]');
  await page.click('[data-theme-pick="dark"]');
  check(await css(page, 'body', 'backgroundColor') === 'rgb(11, 26, 45)', 'dark works with the picked colors');
  await page.click('[data-theme-pick="light"]');
  await pick(page, 'colors', 'mono'); await pick(page, 'board', 'match'); await pick(page, 'pieces', 'staunton');
  check(await page.evaluate(() => localStorage.getItem('tactics-trainer.look')) === null && await css(page, 'body', 'backgroundColor') === 'rgb(255, 255, 255)', 'and back to black and white');
  await page.focus('[data-look="colors"][data-value="violet"]'); await page.keyboard.press('Enter');
  check(await page.evaluate(() => document.documentElement.dataset.colors === 'violet' && document.activeElement.dataset.value === 'violet'), 'the keyboard picks too, and stays on the choice');
  await ctx.close();

  const phone = await open({ width: 375, height: 700 }, '#settings/look');
  await phone.page.waitForSelector('[data-look]');
  check(await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'on a phone the choices fit the screen');
  check(await phone.page.$$eval('[data-look]', (l) => l.filter((b) => b.offsetWidth).every((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })), 'and are big enough to tap');
  check(await phone.page.$$eval('#theme-seg button', (l) => l.every((b) => b.scrollWidth <= b.clientWidth)), 'Match my device fits its button');
  await phone.page.tap('[data-look="colors"][data-value="forest"]');
  check(await phone.page.$eval('.side nav', (e) => getComputedStyle(e).backgroundColor) === 'rgb(247, 244, 233)', 'the menu at the bottom takes the colors too');
  await phone.ctx.close();
  // Windows display scaling. Only the browser's own switch lays the page out the way Windows does.
  for (const scale of [1.25, 1.5]) {
    const win = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: [`--force-device-scale-factor=${scale}`, `--window-size=${Math.round(1920 / scale)},${Math.round(1000 / scale)}`] });
    try {
      const c = await win.newContext({ viewport: null });
      await c.addInitScript((s) => { localStorage.setItem('tactics-trainer.v1', s); localStorage.setItem('tactics-trainer.look', '{"board":"wood-walnut"}'); }, STATE);
      await c.route(/supabase\.co|chess\.com|lichess\.org|googleapis/, (r) => r.fulfill({ status: 404, body: '' }));
      const w = await c.newPage();
      w.on('pageerror', (e) => errors.push(e.message));
      for (const [hash, sel] of [['#train', '#board'], ['#home', '#home-train .mini'], ['#practice', '#pr-three .mini'], ['#puzzles', '#pz-games .mini'], ['#masters', '#m-games .mini:not(.mwait)'], ['#settings/look', '.look-board']]) {
        await w.goto(URL_ + hash);
        await w.waitForSelector(`${sel} :is(.sq, .ms)`);
        await w.waitForTimeout(150);
        // Every square's edges, in screen pixels, after the browser rounds them.
        const sizes = await w.$$eval(sel, (l) => l.filter((e) => e.checkVisibility({ contentVisibilityAuto: true }) && !e.closest('details:not([open])')).slice(0, 6).map((e) => {
          const d = devicePixelRatio, of = (a, b) => [...new Set([...e.querySelectorAll('.sq, .ms')].map((q) => { const r = q.getBoundingClientRect(); return Math.round(r[b] * d) - Math.round(r[a] * d); }))];
          return [of('left', 'right'), of('top', 'bottom')];
        }));
        check(sizes.length > 0 && sizes.every(([x, y]) => x.length === 1 && y.length === 1), `at ${scale * 100}% every square on ${hash} is the same whole number of pixels: ${JSON.stringify(sizes[0])}`);
      }
      await w.goto(`${URL_}#train`);
      await w.waitForSelector('#board .sq');
      const wood = await w.$$eval('#board .sq', (l) => l.map((e) => { const s = getComputedStyle(e); return `${/dark/.test(s.backgroundImage)}${s.backgroundPosition}`; }));
      check(new Set(wood).size === 64, 'on a wooden board every square is its own piece of wood');
    } finally { await win.close(); }
  }
  check(missing.length === 0, `no piece picture is missing ${missing.join(' ')}`);
  check(errors.length === 0, `no errors on the page ${errors.join(' | ')}`);
} catch (e) { console.log('FAIL', e.message); ok = false; } finally { await browser.close(); server.kill(); }
console.log(ok ? 'All good' : 'Some checks failed');
process.exit(ok ? 0 : 1);
