// Send a puzzle to a friend, in a real browser: Share on a finished puzzle, and the link opened by
// someone who has never been here, by a player with puzzles, and by the sender.
// Run: node test/e2e-share.mjs   (needs playwright and Chrome; starts python's http.server on :8823)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8823', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8823/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const NOW = Date.now();
const saved = (n, name, fens) => {
  const puzzles = {}, games = {};
  fens.forEach((fen, i) => {
    const gameId = `chesscom:${name}${i}`, id = `${gameId}#13`, date = NOW - (i + 1) * 3600000;
    puzzles[id] = { id, gameId, site: 'Chess.com', date, user: name, opponent: `Rival${i}`, userColor: 'w', ply: 12, moveNo: 18, fen, solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: null, category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: NOW };
    games[gameId] = { id: gameId, site: 'Chess.com', user: name, opponent: `Rival${i}`, result: 'loss', userColor: 'w', date, timeClass: 'blitz', found: [], curve: [[1, 50]] };
  });
  return JSON.stringify({ puzzles, games, analysed: {}, lastImport: null, autoCheck: false });
};
const MINE = saved(1, 'Sender', ['q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1']);
const OTHER = saved(2, 'Friend', ['q3k3/6pp/8/3N4/8/8/5PPP/6K1 w - - 0 1', 'q3k3/5ppp/8/3N4/8/8/5PP1/6K1 w - - 0 1']);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, hash, state = null, { sheet = false, noCopy = false } = {}) {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([s, sheet_, noCopy_]) => {
    if (s && !localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s);
    window.sent = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { if (noCopy_) throw new Error('no'); window.sent.push({ copied: t }); } } });
    Object.defineProperty(navigator, 'share', { configurable: true, value: sheet_ ? async (d) => { window.sent.push(d); } : undefined });
  }, [state, sheet, noCopy]);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(hash.startsWith('http') ? hash : URL_ + hash);
  const tap = async (a, b) => { await page.click(`#board [data-sq="${a}"]`); await page.click(`#board [data-sq="${b}"]`); };
  const solve = async () => {
    await page.waitForSelector('#p-hint');
    await tap('d5', 'c7');
    await page.waitForFunction(() => document.querySelector('#board [data-sq="d7"] .bK'), null, { timeout: 15000 });
    await page.waitForTimeout(500);
    await tap('c7', 'a8');
    await page.waitForSelector('.p-share', { state: 'attached' });
    await page.click('#p-details'); // Share and Again wait under More
  };
  const text = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  return { ctx, page, tap, solve, text, shot };
}
const DESK = { width: 1280, height: 860 }, PHONE = { width: 375, height: 700 };
const sentBy = (page) => page.evaluate(() => window.sent);
let link;

try {
  // The sender, on a computer.
  {
    const { ctx, page, solve } = await open(DESK, '#train', MINE);
    await page.waitForSelector('#p-hint');
    check(await page.locator('.p-share').count() === 0, 'Share waits until the puzzle is over');
    await solve();
    check(await page.locator('.p-share:visible').count() === 1, 'then there is one Share button');
    await page.click('.p-share:visible');
    await page.waitForFunction(() => /Link copied/.test(document.querySelector('.p-share').textContent));
    link = (await sentBy(page))[0].copied;
    check(link.startsWith(`${URL_}#p/`), 'a computer copies the link, and says so');
    await page.goto(link);
    await page.reload();
    await page.waitForSelector('#puzzle-card [data-id]');
    check(await page.getAttribute('#puzzle-card [data-id]', 'data-id') === 'chesscom:Sender0#13', 'the sender\'s own link opens their own puzzle');
    await ctx.close();
  }
  // Someone new, on a computer and on a phone.
  for (const [name, size] of [['desktop', DESK], ['phone', PHONE]]) {
    const { ctx, page, tap, solve, text, shot } = await open(size, link, null, { sheet: name === 'phone' });
    await page.waitForSelector('#p-hint');
    check(page.url() === link, `${name}: a new visitor goes straight to the puzzle, with no sign-in`);
    check(/Sender missed this one\. Can you find it\?/.test(await text('#puzzle-card')), `${name}: it says whose move it was`);
    check(!/Nf4|Nc7|98|wins/.test(await text('#puzzle-card')), `${name}: and gives nothing away`);
    check(await text('#f-name') === 'From a friend', `${name}: the list says From a friend`);
    await shot(`${name}-friend-before`);
    await tap('d5', 'b4');
    await page.waitForSelector('#p-why', { timeout: 45000 });
    check(await page.locator('#p-skip').count() === 0, `${name}: with nothing else to play there is no Skip`);
    await solve();
    check(/Sender played Nf4 in the game/.test(await text('#puzzle-card')), `${name}: the move they played comes after it`);
    check(await page.getAttribute('#puzzle-card .acts .btn.primary', 'href') === '#account/link', `${name}: next is finding your own moves`);
    check(!/Puzzle rating/.test(await text('#puzzle-card')), `${name}: the puzzle rating stays as it was`);
    const rows = await page.evaluate(() => new Set([...document.querySelectorAll('.card.over .acts > *')].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().top + e.offsetHeight / 2))).size);
    if (name === 'phone') check(rows === 1, 'phone: the buttons stay on one row');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing sticks out`);
    await shot(`${name}-friend-after`);
    await page.locator('.p-share:visible').click();
    await page.waitForFunction(() => window.sent.length);
    const s = (await sentBy(page))[0];
    check((s.copied || s.url) === link, `${name}: it can be passed on with the same link`);
    if (name === 'phone') check(/Can you find the best move\?/.test(s.text), 'phone: Share opens the phone\'s own share sheet');
    await page.click('#puzzle-card .acts .btn.primary');
    await page.waitForSelector('#view-account:not([hidden])');
    check(true, `${name}: Add my games leads to the first step`);
    await ctx.close();
  }
  // A player with puzzles of their own.
  {
    const { ctx, page, solve } = await open(DESK, link, OTHER);
    await solve();
    check(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length) === 2, 'the friend\'s puzzle is not added to your own');
    await page.click('#p-retry');
    await page.waitForSelector('#p-hint');
    check(page.url() === link, 'Again plays the friend\'s puzzle again');
    await solve();
    await page.click('#p-next');
    await page.waitForSelector('#p-hint');
    check(/^chesscom:Friend/.test(await page.getAttribute('#puzzle-card [data-id]', 'data-id')) && page.url().endsWith('#train'), 'Next puzzle goes on to your own');
    await ctx.close();
  }
  // One of the Lichess puzzles at your level can be sent too.
  {
    const { readFileSync } = await import('node:fs');
    const { levelPuzzle, withDetails } = await import('../js/level.js');
    const { puzzleLink } = await import('../js/share-link.js');
    const p = withDetails(levelPuzzle(JSON.parse(readFileSync(`${root}data/level-puzzles.json`, 'utf8')).puzzles[0]));
    const { ctx, page, text } = await open(DESK, puzzleLink(p, 'Sender', URL_));
    await page.waitForSelector('#p-show');
    check(/A friend sent you this one/.test(await text('#puzzle-card')), 'a puzzle from My level can be sent, and names nobody');
    await page.click('#p-show');
    await page.waitForSelector('.p-share', { state: 'attached', timeout: 20000 });
    await page.click('#p-details');
    check((await text('#puzzle-card')).includes(p.bestSan), 'and shows its answer');
    await ctx.close();
  }
  // A link with a piece missing, and a browser that won't copy.
  {
    const { ctx, page, text } = await open(DESK, link.slice(0, -25));
    await page.waitForFunction(() => /broken/.test(document.querySelector('#puzzle-card').textContent));
    check(/This link is broken/.test(await text('#puzzle-card')), 'a broken link says so');
    await page.evaluate((h) => { location.hash = h; }, link.split('#')[1]);
    await page.waitForSelector('#p-hint');
    check(true, 'and a good one opened after it works');
    await ctx.close();
    const n = await open(DESK, link, null, { noCopy: true });
    await n.solve();
    await n.page.locator('.p-share:visible').click();
    await n.page.waitForSelector('.share-url');
    check(await n.page.inputValue('.share-url') === link, 'when copying is not allowed the link is shown to copy by hand');
    await n.ctx.close();
  }
} catch (e) { check(false, e.message); }
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
await browser.close();
server.kill();
console.log(ok ? 'SHARE: PASS' : 'SHARE: FAIL');
process.exit(ok ? 0 : 1);
