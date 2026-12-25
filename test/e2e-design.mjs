// The twelve design improvements in the browser: what a new visitor reads, the answer after a
// puzzle, the hint, See the game, the words and the edge of the bar, dark mode, long names, the
// sample reports, and the finished day, which never names a move that got away.
// Run: node test/e2e-design.mjs   (needs playwright and Chrome; serves the app on :8867)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 8867, URL_ = `http://127.0.0.1:${PORT}/`;
const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const DESK = { viewport: { width: 1440, height: 900 } }, PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const NOW = Date.now(), NAME = 'TheExtremelyLongUsernameOfSomeone99';
// Legal's trap: 7. a3 misses Bxf7+ and mate.
const pgn = '[White "Me"]\n[Black "Rival"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5 0-1';
const FEN = 'r2qkbnr/ppp2ppp/2np4/4N3/2B1P3/2N4P/PPPP1PP1/R1BbK2R w KQkq - 0 7';
const puzzle = (i) => ({ id: `g${i}:12`, gameId: `g${i}`, ply: 12, moveNo: 7, fen: FEN, userColor: 'w', lastMove: 'h5d1', solution: ['c4f7', 'e8e7', 'c3d5'], bestSan: 'Bxf7+', bestWin: 100, playedWin: 9, mate: 2,
  playedUci: 'a2a3', playedSan: 'a3', refutation: ['c6e5'], category: 'missed_win', themes: ['mate'], opponent: i ? `rival${i}` : NAME, site: 'chess.com', timeClass: 'blitz', date: NOW - i * 3600e3, rating: 1500, box: 0, due: 0, attempts: 0, solved: 0 });
const game = (i, color = 'w') => ({ id: `g${i}`, site: 'chess.com', user: 'Me', opponent: i ? `rival${i}` : NAME, userColor: color, result: 'loss', timeClass: 'blitz', date: NOW - i * 3600e3, at: NOW,
  opening: { name: 'Philidor Defense', eco: 'C41' }, line: ['e4', 'e5', 'Nf3', 'd6'], at15: 30, puzzles: [], pgn, curve: Array.from({ length: 20 }, (_, k) => [k + 1, 50 - k]) });
const DATA = { puzzles: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [puzzle(i).id, puzzle(i)])), games: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`g${i}`, game(i, i === 3 ? 'b' : 'w')])),
  settings: { accounts: { chesscom: { user: 'Me' } } } };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(view, data = DATA, more = {}) {
  const ctx = await browser.newContext({ ...view, reducedMotion: 'reduce', ...more });
  await ctx.addInitScript((d) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); if (d) localStorage.setItem('tactics-trainer.v1', d); } }, data && JSON.stringify(data));
  await ctx.route('**/*', (r) => (r.request().url().startsWith(URL_) || /^(blob|data):/.test(r.request().url()) ? r.continue() : r.abort()));
  await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, text: async (s) => (await page.textContent(s)).replace(/\s+/g, ' ').trim() };
}
// Words with the edge of the bar running through them.
const cut = (page) => page.evaluate(() => {
  const edge = document.querySelector('.winbar i').getBoundingClientRect().top, out = [];
  const walk = document.createTreeWalker(document.querySelector('main > .view:not([hidden])'), NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || !e.checkVisibility() || e.closest('.board, .mini, .btn, .sr, .rv-bar')) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 2 && edge > r.top + r.height * 0.15 && edge < r.bottom - r.height * 0.15) out.push(n.data.trim().slice(0, 40));
  }
  return out;
});
const light = (rgb) => rgb.match(/[\d.]+/g).slice(0, 3).map(Number).reduce((a, b) => a + b) / 3;

try {
  for (const [kind, view] of [['computer', DESK], ['phone', PHONE]]) {
    /* ---------- Someone new ---------- */
    {
      const { ctx, page, text } = await open(view, null);
      await page.goto(URL_ + '#home');
      await page.waitForSelector('#t-title');
      check(await text('#t-title') === 'Turn your own mistakes into puzzles' && /moves you missed in your Chess\.com and Lichess games/.test(await text('#t-sub')), `${kind}: Today tells a new visitor what the site does`);
      check(/Add my games/.test(await text('#t-acts')), `${kind}: and the way to it says what happens`);
      await page.goto(URL_ + '#profile');
      await page.waitForSelector('.sample');
      check(await page.locator('.sample .item').count() === 8 && /Example numbers, not yours/.test(await text('.sample')), `${kind}: You shows a finished report, marked as an example`);
      await page.goto(URL_ + '#analysis');
      await page.waitForSelector('.sample .gg');
      check(/An example/.test(await text('.sample')) && await page.locator('.sample .gg-turn').count() === 1 && await page.locator('.sample .mini').count() === 1, `${kind}: Your games shows a finished one, with its graph and its puzzle`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${kind}: and it fits the screen`);
      await ctx.close();
    }
    /* ---------- Today, a puzzle, its answer ---------- */
    const { ctx, page, text } = await open(view);
    await page.goto(URL_ + '#home');
    await page.waitForFunction(() => /to solve today/.test(document.getElementById('t-title').textContent));
    check(/^Six to solve today/.test(await text('#t-title')) && /Then an endgame\./.test(await text('#t-sub')), `${kind}: Today counts the endgame too: ${await text('#t-title')} / ${await text('#t-sub')}`);
    check(!(await cut(page)).length, `${kind}: the edge misses every word on Today`);
    await page.goto(URL_ + '#train');
    await page.waitForSelector('#p-hint');
    await page.click('#p-hint');
    const hint = await page.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(`#board .sq.${s}`), '::before').backgroundColor; return { hint: c('hint'), last: c('last:not(.hint)'), sig: getComputedStyle(document.querySelector('.btn.primary') || document.body).backgroundColor }; });
    check(light(hint.hint) > 100 && !/, 0\)$/.test(hint.hint) && /, 0\)$/.test(hint.last), `${kind}: the hint is a filled square, and the last move is only an outline while it shows (${hint.hint})`);
    await page.click('#p-show');
    await page.waitForSelector('#p-next');
    await page.waitForTimeout(900);
    const at = await page.evaluate(() => Object.fromEntries(['.coach', '.wcs', '.acts'].map((s) => [s, document.querySelector(`#puzzle-card ${s}`)?.getBoundingClientRect().top])));
    check(at['.coach'] < at['.wcs'] && at['.wcs'] < at['.acts'], `${kind}: the reason comes first, then the chances, then the buttons`);
    check(/a3/.test(await text('#puzzle-card .coach')), `${kind}: it says what was wrong with the move you played: ${await text('#puzzle-card .coach')}`);
    const ways = await page.$$eval('#puzzle-card .acts > *, #p-more button, #p-more a', (es) => es.filter((e) => e.checkVisibility()).map((e) => e.textContent.trim()));
    check(ways.join() === 'Next puzzle,See the game,More', `${kind}: two ways on, and the rest under More: ${ways}`);
    check(!(await cut(page)).length, `${kind}: the edge misses every word of the answer: ${await cut(page)}`);
    await page.click('#p-details');
    check(await page.isVisible('#p-retry') && await page.isVisible('[data-nav=prev]') && await text('#p-details') === 'Less', `${kind}: More has the moves and the tools`);
    const top = (s) => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, s);
    check(await top('#p-details') < await top('#p-ex-tools') && await top('#p-ex-tools') < await top('.p-game'), `${kind}: the buttons first, then the moves, then which game it was`);
    check(await page.isHidden('.p-rest .tags') && await page.isHidden('#p-pgn') && await page.isHidden('.pr-line') && !/in this list/.test(await text('#p-about')), `${kind}: themes, ratings and other sites wait under About this puzzle`);
    await page.click('.p-rest > summary');
    check(await page.isVisible('.p-rest .tags') && await page.isVisible('#p-pgn') && /Missed win/.test(await text('.p-kind')), `${kind}: where one tap shows them`);
    await page.click('#p-details');
    check(await page.isHidden('#p-retry'), `${kind}: and closes again`);

    /* ---------- See the game ---------- */
    await page.click('#puzzle-card .acts a[href^="#analysis/"]');
    await page.waitForSelector('.rv-mv.on', { timeout: 40000 });
    check(/a3/.test(await text('.rv-mv.on')), `${kind}: See the game opens on your move: ${await text('.rv-mv.on')}`);

    /* ---------- The list of games ---------- */
    await page.goto(URL_ + '#practice');
    await page.goto(URL_ + '#analysis');
    await page.evaluate(() => document.querySelector('[data-act="pick"]')?.click());
    await page.waitForSelector('.gl-row');
    const rows = await page.$$eval('.gl-row', (es) => es.map((e) => [e.querySelector('.gl-who').textContent, e.querySelector('.gg path')?.getAttribute('class')]));
    check(rows.some(([t, c]) => /As Black/.test(t) && c === 'gg-b') && rows.some(([t, c]) => /As White/.test(t) && c === 'gg-w'), `${kind}: each game says which color you had, and that color is on top`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${kind}: a long name fits the list`);
    await page.goto(URL_ + '#library');
    await page.waitForSelector('.pcard');
    check(await page.$$eval('.pcard .pc-move b', (es) => es.every((e) => e.getBoundingClientRect().right <= e.closest('.pcard').getBoundingClientRect().right + 1 && e.closest('.pc-move').scrollWidth <= e.closest('.pc-move').clientWidth + 1)), `${kind}: a puzzle's card shows the whole move you played`);

    /* ---------- One opening ---------- */
    await page.goto(URL_ + '#openings');
    await page.click('#op-list .op-row');
    await page.waitForSelector('.op-say');
    check(/\.$/.test(await text('.op-say')) && await page.evaluate(() => document.querySelector('.op-say').getBoundingClientRect().top < document.querySelector('.op-facts').getBoundingClientRect().top), `${kind}: an opening starts with one sentence: ${await text('.op-say')}`);
    check(await page.isHidden('.op-filters'), `${kind}: with no filters for the list above it`);
    check(await page.evaluate(() => getComputedStyle(document.querySelector('.op-body .line')).fontFamily === getComputedStyle(document.body).fontFamily), `${kind}: its moves are in the site's own type`);

    /* ---------- The finished day ---------- */
    await page.goto(URL_ + '#home');
    await page.waitForTimeout(300);
    await page.evaluate(async () => {
      const t = await import('./js/today.js'), s = await import('./js/session.js');
      const ids = t.loadToday().ids;
      ids.forEach((id, i) => t.markToday(id, i === 1));
      ids.forEach((id) => t.noteGain(id, -40));
    });
    await page.reload();
    await page.waitForTimeout(400);
    await page.evaluate(async () => { const s = await import('./js/session.js'); const d = s.loadSession(); for (const k of ['threat', 'endgame']) if (d[k]) s.markStep(k, d[k], 's'); });
    await page.goto(URL_ + '#done');
    await page.waitForSelector('#done-body .btn.primary');
    check(await text('#done-body .btn.primary') === 'Retry a puzzle you missed', `${kind}: the way back to a missed puzzle doesn't name its move`);
    check(/They come back tomorrow/.test(await text('#done-body')) && !/[−–-]\d/.test(await text('.done-nums')), `${kind}: it says what comes back, not what the day cost: ${await text('.done-nums')}`);
    await page.click('.done-more summary');
    const gone = await page.$$eval('.done-list .gone button', (es) => es.map((e) => e.textContent + e.getAttribute('aria-label')));
    check(gone.length >= 3 && gone.every((x) => !/Bxf7/.test(x) && /Move 7/.test(x)), `${kind}: nor does the list of the day: ${gone[0]}`);
    check(/Bxf7/.test(await text('.done-list .found')), `${kind}: one you found is there by its move`);
    // No page that leads to an unsolved puzzle says its answer.
    const told = [];
    for (const v of ['home', 'practice', 'puzzles', 'library', 'profile', 'weaknesses', 'openings', 'scorecard', 'threats', 'finish', 'analysis']) {
      await page.goto(URL_ + '#' + v);
      await page.waitForTimeout(250);
      if (await page.evaluate(() => [...document.querySelectorAll('main > .view:not([hidden]) :is(a, button, [aria-label], [title])')].some((e) => /Bxf7/.test(e.textContent + (e.getAttribute('aria-label') || '') + (e.title || ''))))) told.push(v);
    }
    check(!told.length, `${kind}: no link or button anywhere tells the answer of a puzzle that is still open ${told}`);
    await ctx.close();
  }

  /* ---------- Dark mode ---------- */
  for (const [kind, view] of [['computer', DESK], ['phone', PHONE]]) {
    const { ctx, page } = await open(view, DATA, { colorScheme: 'dark' });
    for (const v of ['home', 'train']) {
      await page.goto(URL_ + '#' + v);
      await page.waitForTimeout(500);
      const c = await page.evaluate(() => [getComputedStyle(document.querySelector('.winbar')).backgroundColor, getComputedStyle(document.querySelector('.winbar i')).backgroundColor, getComputedStyle(document.querySelector('.side nav')).backgroundColor]);
      check(c.filter((x) => !/, 0\)$/.test(x)).every((x) => light(x) < 100), `dark, ${kind}: both halves of ${v} are dark (${c.join(' ')})`);
    }
    await ctx.close();
  }
  check(!errors.length, 'no page errors ' + errors.join(' | '));
} catch (e) { console.log(e); ok = false; } finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'E2E DESIGN PASS' : 'E2E DESIGN FAIL');
process.exit(ok ? 0 : 1);
