// Today's set in a real browser: start it, find some and miss one, see how it went, and come back to
// it. Then what hangs on it: opening a game at the move that cost it, how you train (Settings) and
// the four squares of Practice.
// Run: node test/e2e-today.mjs   (needs playwright and Chrome; starts python's http.server on :8794)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8794', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8794/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const NOW = Date.now();
const P = (i) => ({ id: `chesscom:g${i}#13`, gameId: `chesscom:g${i}`, site: 'Chess.com', date: NOW - i * 3600000, user: 'TestUser', opponent: `Rival${i}`, userColor: 'w', ply: 12, moveNo: 7,
  fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kf2', lastMove: null, category: 'missed_win', themes: [], playedWin: 40, bestWin: 100, mate: 1,
  box: 0, due: 0, attempts: 0, solved: 0, added: NOW });
const nums = [1, 2, 3, 4, 5, 6, 7];
const curve = [[1, 50], [2, 52], [3, 55], [4, 60], [5, 72], [6, 90], [7, 100], [8, 38], [9, 20], [10, 8]];
const state = {
  puzzles: Object.fromEntries(nums.map((i) => [P(i).id, P(i)])),
  games: Object.fromEntries(nums.map((i) => [`chesscom:g${i}`, { id: `chesscom:g${i}`, site: 'Chess.com', user: 'TestUser', opponent: `Rival${i}`, result: i === 7 ? 'win' : 'loss', userColor: 'w', date: NOW - i * 3600000, timeClass: 'blitz', found: [], curve: i === 7 ? [...curve, [11, 70]] : curve }])),
  analysed: {}, lastImport: null, autoCheck: false,
};

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, JSON.stringify(state));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const text = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  const id = () => page.getAttribute('#puzzle-card .card', 'data-id');
  const tap = async (from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };

  /* ---------- Today ---------- */
  await page.goto(URL_);
  await page.waitForSelector('#t-acts .btn');
  check(await text('#t-title') === 'Six to solve today, TestUser', 'the site opens on today: ' + await text('#t-title'));
  check(/^From five games you played/.test(await text('#t-sub')), 'and says where they come from: ' + await text('#t-sub'));
  check(await page.locator('.side nav a').count() === 4 && (await text('.side nav')).replace(/ /g, '') === 'TodayPracticeYourgamesYou', 'four words in the menu');
  await page.click('#t-acts .btn');
  await page.waitForSelector('#puzzle-card .say');

  /* ---------- The set on Train ---------- */
  check(await text('#puzzle-card .say') === 'Beat Kf2', 'Start opens the first one: ' + await text('#puzzle-card .say'));
  check(/First of five/.test(await text('#view-train .set-line')), 'with its place in the set: ' + await text('#view-train .set-line'));
  const seen = [await id()];
  await tap('a1', 'a8');
  await page.waitForSelector('#p-next');
  check(await text('#puzzle-card .say') === 'Ra8 is checkmate', 'the big line names the move you found: ' + await text('#puzzle-card .say'));
  // Leave halfway: Today keeps the place.
  await page.goto(URL_ + '#home');
  check(await text('#t-title') === 'Five left today, TestUser' && await text('#t-acts .btn') === 'Carry on', 'halfway, Today says what is left: ' + await text('#t-title'));
  await page.reload();
  await page.click('#t-acts .btn');
  await page.waitForSelector('#p-hint');
  check(/Second of five/.test(await text('#view-train .set-line')) && !seen.includes(await id()), 'after a reload it goes on with the second');
  // Miss this one.
  await page.click('#p-show');
  await page.waitForSelector('#p-next');
  for (let k = 3; k <= 5; k++) {
    await page.click('#p-next');
    await page.waitForSelector('#p-hint');
    await tap('a1', 'a8');
    await page.waitForSelector('#p-next');
  }
  check(await text('#p-next') === 'Next: an endgame', 'after the fifth the button says what comes next');
  await page.click('#p-next');
  // The session goes on to an endgame; skip it.
  await page.click('[data-day-skip=endgame]');

  /* ---------- How it went ---------- */
  await page.waitForSelector('#view-done:not([hidden])');
  check(/^Four of five$/.test(await text('#done-body h1')), 'the end of the set: ' + await text('#done-body h1'));
  check(/That's today done\. One got away, against Rival\d\./.test(await text('#done-body')) && /^Retry the puzzle you missed$/.test(await text('#done-body .btn.primary')), 'it says which one got away, with a way to try it again');
  check(await page.locator('.done-list li').count() === 6 && await page.locator('.done-list .found').count() === 4, 'every move of the set is listed, four of them found, and the skipped endgame');
  await page.goto(URL_ + '#home');
  check(/^That's today done/.test(await text('#t-title')), 'Today is done: ' + await text('#t-title'));
  check(/^Retry the puzzle you missed$/.test(await text('#t-acts .btn.primary')), 'and names one thing to do next: ' + await text('#t-acts .btn.primary'));
  await page.reload();
  check(/^That's today done/.test(await text('#t-title')), 'and stays done after a reload');

  /* ---------- Settings: how you train ---------- */
  await page.goto(URL_ + '#settings/training');
  await page.click('#train-prefs [data-pref="moves"][data-value="3"]');
  await page.click('#train-prefs [data-pref="hint"][data-value="idea"]');
  await page.reload();
  check(await page.getAttribute('#train-prefs [data-pref="moves"][aria-pressed="true"]', 'data-value') === '3', 'moves a day is remembered');
  // The next day: the page gives nothing away.
  await page.evaluate(() => localStorage.removeItem('tactics-trainer.today'));
  await page.goto(URL_ + '#train'); await page.reload();
  await page.waitForSelector('#p-hint');
  check(!/\d/.test(await text('[data-win=train]')), 'the chances wait until the move is found');
  await page.click('#p-hint');
  check(await page.locator('#board .hint').count() === 0 && (await text('#puzzle-card .status')).length > 0, 'the hint gives the idea in words, not the piece: ' + await text('#puzzle-card .status'));
  await tap('a1', 'a8');
  await page.waitForSelector('#p-next');
  check(await page.isVisible('.wcs') && /Ra8 ?100% ?Kf2 ?40%/.test((await text('.wcs')).replace('#', '')), 'then the chances show, best move first: ' + await text('.wcs'));

  /* ---------- Games: one row a game, with where it turned ---------- */
  await page.goto(URL_ + '#analysis');
  await page.waitForSelector('.gl-row');
  check(await page.locator('.gl-row').count() === 7 && await page.locator('.gl-row svg').count() === 7, 'every game has a row with its graph');
  check(await text('.gl-row .gl-res') === 'Lost' && /^7\. Kf2 [a-z ]+$/.test(await text('.gl-row .gl-cost')), 'how it ended has its own marker, and the costly move is told in words: ' + await text('.gl-row .gl-cost'));
  const good = page.locator('.gl-row.win');
  check(await good.count() === 1 && /^Came back from a losing position on move \d+ But /.test((await good.locator('.gl-cost').textContent()).replace(/\s+/g, ' ').trim()), 'a won game says what worked first, then what to fix: ' + (await good.locator('.gl-cost').textContent()));
  check(!/Clean game/.test(await text('.gl')) && await page.$eval('.gl-row .gg', (e) => e.offsetHeight) <= 60, 'no lost game is called clean, and the graphs are slim');
  check(/^Lost against Rival1/.test(await text('.gl-row')) && /7\. Kf2/.test(await text('.gl-row .gl-cost')), 'the row names the move that cost it: ' + await text('.gl-row'));

  /* ---------- Practice: three choices, and Puzzles behind the first ---------- */
  await page.goto(URL_ + '#practice');
  await page.waitForSelector('[data-quad]');
  check(await page.$$eval('[data-quad]', (els) => els.map((e) => e.dataset.quad).join()) === 'puzzles,openings,endgames', 'Practice offers three things');
  check(await page.locator('#view-practice .btn.primary:visible').count() === 1, 'under one thing to work on');
  await page.goto(URL_ + '#puzzles');
  await page.waitForSelector('#pz-games .item');
  check(await page.$$eval('#view-puzzles .items .item-main b', (els) => els.map((e) => e.textContent).join()) === 'Spot the threat,Unfinished wins,Find a puzzle,At your level,Master games,Survival', 'Puzzles has the rest, in two short lists');
  for (const [from, sel, to] of [['practice', '#pr-three a[href="#puzzles"]', 'puzzles'], ['practice', '#pr-three a[href="#lines"]', 'lines'], ['practice', '#pr-three a[href="#endgames"]', 'endgames'], ['puzzles', '#pz-start', 'train'], ['puzzles', '.pz-threats', 'threats'], ['puzzles', '.pz-finish', 'finish'], ['puzzles', '.pz-library', 'library'], ['puzzles', '.pz-level', 'train'], ['puzzles', '.pz-masters', 'masters'], ['puzzles', '.pz-survival', 'survival']]) {
    await page.goto(URL_ + '#' + from);
    await page.click(`#view-${from} ${sel}`);
    await page.waitForSelector(`#view-${to}:not([hidden])`);
    await page.waitForSelector('nav a[data-view=practice].on', { state: 'attached', timeout: 3000 }).catch(() => {});
    check(await page.locator('nav a.on').count() === 1 && await page.locator('nav a[data-view=practice].on').count() === 1, `${from}: ${sel} opens ${to}, with Practice marked`);
  }
  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} catch (e) {
  console.error(e); ok = false;
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'E2E TODAY PASS' : 'E2E TODAY FAIL');
process.exit(ok ? 0 : 1);
