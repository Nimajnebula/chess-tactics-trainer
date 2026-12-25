// Browser test: "What masters play here" (Openings page, a game on Games) and practicing an opening
// against masters' replies, with a small set of master games made up here so the replies are known.
// Run: node test/e2e-lines.mjs   (needs playwright and Chrome; starts python's http.server on :8901)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';
import { packPositions } from '../js/master-moves.js';
import { fileOf, packGames } from '../js/master-games.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8901', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8901/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// Master games: the Ruy Lopez to 5. O-O, one reply at each of Black's turns.
const at = (line) => { const c = new Chess(); line.split(' ').filter(Boolean).forEach((s) => c.move(s)); return positionKey(c.fen()); };
const masters = {
  source: 'Lichess broadcasts, https://lichess.org/broadcast', license: 'CC BY-SA 4.0', games: 1234, from: 2020, to: 2026, rating: 2300,
  positions: packPositions(new Map([
    ['', { e2e4: [40, 40, 20], d2d4: [30, 30, 20] }], ['e4', { e7e5: [30, 30, 20] }], ['e4 e5', { g1f3: [30, 30, 20] }], ['e4 e5 Nf3', { b8c6: [30, 30, 20] }],
    ['e4 e5 Nf3 Nc6', { f1b5: [25, 25, 15], f1c4: [10, 10, 5] }], ['e4 e5 Nf3 Nc6 Bb5', { a7a6: [20, 25, 10] }], ['e4 e5 Nf3 Nc6 Bb5 a6', { b5a4: [20, 24, 9], b5c6: [3, 3, 3] }],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4', { g8f6: [18, 20, 8] }], ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', { e1g1: [15, 18, 7] }],
  ].map(([l, m]) => [at(l), new Map(Object.entries(m))]))).packed,
};
// The games named along the way. The second one leaves with Black's fourth move.
const named = (white, black, id) => ({ white, black, year: 2024, result: 1, event: 'Test Cup', round: 'round123', id });
const [first, second] = [named('Ana Alpha', 'Bo Beta', 'gameone1'), named('Cy Gamma', 'Di Delta', 'gametwo2')];
const examples = new Map([['e4 e5 Nf3 Nc6 Bb5', [first, second]], ['e4 e5 Nf3 Nc6 Bb5 a6', [first, second]], ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4', [first, second]], ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', [first]]].map(([l, g]) => [at(l), g]));
const gamesFile = (name) => packGames(new Map([...examples].filter(([key]) => fileOf(key) === name)));
const ruy = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bc4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7';
const game = (n, moves, result) => ({ url: `https://www.chess.com/game/live/${n}`, uuid: `u${n}`, rules: 'chess', time_class: 'blitz', end_time: 1765900000 + n,
  pgn: `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "TestUser"]\n[Black "Rival"]\n[Result "${result}"]\n[ECOUrl "https://www.chess.com/openings/Ruy-Lopez-Opening-Morphy-Defense"]\n\n${moves} ${result}`,
  white: { username: 'TestUser', result: result === '1-0' ? 'win' : 'resigned' }, black: { username: 'Rival', result: result === '1-0' ? 'resigned' : 'win' } });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(viewport, more = {}) {
  const ctx = await browser.newContext({ viewport, ...more });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('**/data/openings/masters.json', (r) => r.fulfill({ json: masters }));
  await page.route('**/data/openings/games/*.json', (r) => r.fulfill({ json: gamesFile(r.request().url().match(/(\w+)\.json/)[1]) }));
  await page.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '' }));
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    const body = url.endsWith('/archives') ? { archives: ['https://api.chess.com/pub/player/testuser/games/2026/12'] } : url.includes('/titled/') ? { players: [] } : { games: [game(1, ruy, '1-0'), game(2, ruy, '0-1')] };
    route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  return { page, errors };
}
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });

try {
  const { page, errors } = await open({ width: 1440, height: 900 }, { deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  const panel = () => page.textContent('#ol-play').then((t) => t.replace(/\s+/g, ' '));
  const says = (re, ms = 8000) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#ol-play').textContent.replace(/\s+/g, ' ')), re.source, { timeout: ms });
  const move = async (a, b) => { await page.click(`#ol-board [data-sq="${a}"]`); await page.click(`#ol-board [data-sq="${b}"]`); };
  const piece = (sq) => page.$eval(`#ol-board [data-sq="${sq}"]`, (e) => e.querySelector('.pc')?.classList[1] || '');

  /* ---------- Picking ---------- */
  await page.goto(URL_ + '#practice');
  await page.click('#pr-three a[data-quad="openings"]');
  await page.waitForSelector('.ol-card');
  check(await page.locator('.ol-card').count() === 10, 'without games of your own there are ten common openings to pick from');
  check(await page.textContent('#view-lines .back') === 'Practice' && await page.getAttribute('#view-lines .back', 'href') === '#practice' && await page.locator('nav a[data-view=practice].on').count() === 1, 'Openings belongs to Practice');
  const credit = await page.textContent('#ol-gallery .mm-credit');
  check(/1,234 games \(2020 to 2026\)/.test(credit) && /rated 2300 or higher/.test(credit) && /CC BY-SA 4\.0/.test(credit), 'it says where the games come from, who counts as a master, and the license');
  await shot(page, 'pick');

  /* ---------- Practicing ---------- */
  await page.click('a.ol-card[aria-label*="Ruy Lopez"]');
  await page.click('.ll-plan a[href="#lines/w/e4_e5_Nf3_Nc6_Bb5"]');
  check(true, 'an opening leads to its lessons, and from there to practicing it');
  await says(/Your move/);
  check(await piece('a6') === 'bP', 'the opponent answers first, with the move masters play');
  check(/Ruy Lopez/.test(await panel()) && /3\. Bb5 a6/.test(await panel()), 'the opening is named, with the moves so far');
  check(!await page.locator('#ol-panel .mm').count() && !/Ba4|Bxc6/.test(await panel()), 'masters\' moves stay hidden while it is your turn to find one');
  await says(/You're following 62 master games.*Ana Alpha – Bo Beta.*½-½, Test Cup, 2024.*Cy Gamma – Di Delta/);
  check(true, 'it says how many master games you are following, and names some');
  check(await page.getAttribute('.ol-follow a', 'href') === '#game/round123/gameone1/6', 'each opens on this site at the position on the board');
  check(await page.evaluate(() => document.documentElement.dataset.winbar) === 'lines', 'the page behind the board is the evaluation bar');
  await page.waitForFunction(() => /^\d+%$/.test(document.querySelector('[data-win=lines] b').textContent), null, { timeout: 20000 });
  check(true, 'and it shows your winning chance: ' + await page.textContent('[data-win=lines]'));

  await move('h2', 'h4');
  await says(/Masters hardly ever play h4 here/);
  check(await page.locator('#ol-board .tried').count() === 1, 'a move out of the book is marked on the board');
  await says(/takes \d+% off your winning chances/, 30000);
  await says(/bishop on b5/, 30000);
  check(!/Ba4|Bxc6/.test(await panel()), 'the coach says what is wrong with it, without giving the move away: ' + (await panel()).match(/here\. ?(.*?)Try again/)?.[1]);
  await shot(page, 'left-the-book');
  check(await page.$$eval('#ol-panel button.primary', (b) => b.map((x) => x.textContent).join()) === 'Try again', 'one main button: Try again');
  await page.click('#ol-try');
  check(await piece('h2') === 'wP' && await piece('h4') === '', 'Try again takes the move back');

  await move('h2', 'h3');
  await says(/hardly ever play h3/);
  await page.click('#ol-show');
  await page.waitForSelector('#ol-panel .mm');
  check(await page.$$eval('#ol-panel .mm-san', (b) => b.map((x) => x.textContent).join()) === 'Ba4,Bxc6', 'Show moves lists what masters play');
  check(await piece('h2') === 'wP' && await page.locator('#ol-board .hint').count() === 2, 'on the position before your move, with the main one marked');
  await page.click('#ol-panel [data-master="b5a4"]');
  await says(/Ba4, like masters in \d+% of games\./);
  await says(/Your move/);
  check(await piece('f6') === 'bN', 'a move from the list is played, and the answer comes');
  await page.waitForFunction(() => /following 40 master games/.test(document.querySelector('.ol-follow')?.textContent) && document.querySelectorAll('.ol-follow li').length === 1);
  check(/Ana Alpha/.test(await panel()), 'the count goes down with each move, and a game that went another way is gone');
  await move('e1', 'g1');
  await says(/The end of the book/);
  check(/You found 1 of 2 moves at the first try/.test(await panel()), 'at the end it counts what you found yourself');
  check(/What to play for:/.test(await panel()), 'and says what to play for from here');
  check(/Best run: 1 of 2/.test(await panel()), 'the run is saved');
  check(/You followed 40 master games until 5\. O-O.*Ana Alpha/.test(await panel()), 'and which games you followed to the end');
  await shot(page, 'end-of-book');

  // A clean run beats it.
  await page.click('#ol-again');
  await says(/Your move/); await page.waitForTimeout(600);
  await move('b5', 'a4'); await says(/4\. Ba4 Nf6/); await page.waitForTimeout(300);
  await move('e1', 'g1'); await says(/2 master moves in a row/);
  check(/Best run: 2 of 2/.test(await panel()), 'a better run replaces it');

  /* ---------- Looking around ---------- */
  await page.click('#ol-look');
  await says(/Looking around/);
  check(/#lines\/see-w\//.test(page.url()), 'looking around has its own address');
  check(/Too few master games/.test(await panel()), 'past the games it says so');
  await page.click('#ol-back');
  check(await page.$$eval('#ol-panel .mm-san', (b) => b.map((x) => x.textContent).join()) === 'O-O', 'one move back, the table is there');
  await page.keyboard.press('ArrowLeft');
  await says(/Bb5 a6 4\. Ba4/);
  check(await page.$$eval('#ol-panel .mm-san', (b) => b.map((x) => x.textContent).join()) === 'Nf6', 'the arrow key goes back too, and both sides\' moves are shown');
  await page.goto(URL_ + '#lines/see-w/');
  await says(/What masters play here/);
  check(/e4\s*56%.*d4\s*44%/.test(await panel()), 'from the first move on: ' + (await panel()).match(/e4.*games from/)?.[0]);
  await page.click('#ol-panel [data-master="e2e4"]');
  await says(/1\. e4/);
  await page.click('#ol-from');
  await says(/Your move/);
  check(/#lines\/w\/e4$/.test(page.url()) && await piece('e5') === 'bP', 'Practice from here starts from the position on the board');

  // One move after another there, the headline and the buttons stay where they are, however long the table and the name.
  const size = page.viewportSize();
  for (const [width, height] of [[1502, 730], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto(URL_ + '#lines/see-w/');
    await page.reload();
    await says(/What masters play here/);
    const spots = [], rows = new Set();
    for (const san of ['', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O']) {
      if (san) { await page.locator('#ol-panel button.mm-san', { hasText: new RegExp(`^${san}$`) }).click(); await page.waitForFunction((m) => document.querySelector('.ol-moves').textContent.endsWith(m), san); }
      rows.add(await page.locator('#ol-panel .mm tbody tr').count());
      spots.push(await page.evaluate(() => ['#ol-from', '#ol-say .say'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top + scrollY)).join()));
    }
    check(new Set(spots).size === 1 && rows.size > 1, `${width}x${height}: looking around, the headline and the gold button stay in one place: ${[...new Set(spots)].join(' ')}`);
  }
  await page.setViewportSize(size);

  // Leaving in the middle of a reply does nothing to the next page.
  await page.goto(URL_ + '#lines/w/e4_e5_Nf3_Nc6_Bb5');
  await page.goto(URL_ + '#endgames');
  await page.waitForTimeout(700);
  check(await page.evaluate(() => document.documentElement.dataset.winbar === undefined), 'another page is left alone');

  /* ---------- Your own games ---------- */
  await page.goto(URL_ + '#import');
  await page.fill('#i-user', 'TestUser');
  await page.selectOption('#i-depth', 'quick');
  await page.click('#i-go');
  await page.waitForFunction(() => /Done\./.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 120000 });
  await page.goto(URL_ + '#openings');
  await page.click('#op-list .op-row');
  await page.waitForSelector('.op-masters .mm');
  const op = (await page.textContent('.op-masters')).replace(/\s+/g, ' ');
  check(/You usually play 4\. Bc4, hardly ever played by masters\. They choose Ba4 \(85%\) or Bxc6 \(15%\)\./.test(op), 'Openings says where your usual line parts from the masters: ' + op.slice(0, 170));
  check(await page.getAttribute('.op-masters .btn', 'href') === '#lines/w/e4_e5_Nf3_Nc6_Bb5', 'with a button to practice that opening');
  await page.locator('.op-masters').scrollIntoViewIfNeeded();
  await shot(page, 'openings-page');
  await page.goto(URL_ + '#lines');
  await page.waitForSelector('.ol-card');
  check(await page.locator('#ol-gallery .ol-lists section').first().getAttribute('aria-label') === 'Your openings' && /As White\. You won \d of 2/.test(await page.textContent('.ol-card')), 'your own openings come first');
  check(/Best run: 2 of 2/.test(await page.textContent('.ol-card')), 'with your best run');

  /* ---------- A game ---------- */
  await page.goto(URL_ + '#analysis');
  await page.click('.gl-row');
  await page.waitForSelector('.rv-puzzles, .rv-none', { state: 'attached', timeout: 90000 });
  await page.click('.rv-list [data-ply="7"]');
  await page.waitForSelector('#rv-say .opening.masters');
  check(/Masters hardly ever play this\. They choose Ba4 \(85%\) or Bxc6 \(15%\)\./.test(await page.textContent('#rv-say')), 'a game says what masters play instead of your move');
  await page.click('.rv-list [data-ply="6"]');
  await page.click('.mm-box summary');
  check(await page.$$eval('.mm-box .mm-san', (b) => b.map((x) => x.textContent).join()) === 'Ba4,Bxc6', 'and lists what they play from the position on the board');
  await shot(page, 'game');
  await page.click('.rv-list [data-ply="5"]');
  check(await page.locator('.mm-box[open]').count() === 1, 'the list stays open from move to move');
  await page.click('.rv-list [data-ply="6"]');
  await page.click('.mm-box [data-master="b5a4"]');
  await page.waitForFunction(() => /Your line:.*Ba4/.test(document.querySelector('#rv-say').textContent));
  check(await page.locator('.mm-box .mm-san').first().textContent() === 'Nf6', 'a move from the list is played on the board, and the list goes on from there');

  // A puzzle you haven't solved, in a position masters know: its moves stay away everywhere.
  await page.evaluate(async () => {
    const store = await import('./js/store.js');
    const { Chess } = await import('./js/vendor/chess.js');
    const c = new Chess(); 'e4 e5 Nf3 Nc6 Bb5 a6'.split(' ').forEach((s) => c.move(s));
    store.addPuzzle({ id: 'test:asked', gameId: 'x', site: 'Chess.com', category: 'blunder', fen: c.fen(), solution: ['b5a4'], bestSan: 'Ba4', playedSan: 'Bc4', userColor: 'w', bestWin: 55, playedWin: 30, moveNo: 4, themes: [] });
  });
  await page.evaluate(() => { location.hash = '#lines/see-w/e4_e5_Nf3_Nc6_Bb5_a6'; });
  await says(/You have an unsolved puzzle in this position/);
  check(!/Ba4|Bxc6/.test(await panel()), 'looking around does not give away a puzzle you have not solved');
  await page.evaluate(() => { location.hash = '#lines/w/e4_e5_Nf3_Nc6_Bb5'; });
  await says(/Your move/);
  check(/following 62 master games/.test(await panel()) && await page.locator('.ol-follow a').count() === 0, 'in such a position the games are counted, but not named: they would show the answer');
  await page.click('#ol-show');
  await says(/You have an unsolved puzzle/);
  check(!/Ba4|Bxc6/.test(await panel()) && await page.locator('#ol-board .hint').count() === 0, 'and neither does practicing');
  await page.evaluate(() => { location.hash = '#openings'; });
  await page.waitForSelector('#op-list .op-row');
  await page.click('#op-list .op-row');
  await page.waitForSelector('.op-masters .acts');
  check(!/Ba4|Bxc6/.test(await page.textContent('.op-masters')), 'nor the Openings page');
  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));

  /* ---------- The tabs still fit, and phones ---------- */
  const small = await open({ width: 870, height: 800 });
  await small.page.goto(URL_ + '#lines');
  await small.page.waitForSelector('.ol-card');
  check(await small.page.evaluate(() => document.documentElement.scrollWidth) <= 870, 'the page fits a small tablet');

  const phone = await open({ width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: process.env.SHOTS ? 3 : 1 });
  const p = phone.page;
  await p.goto(URL_ + '#lines/w/e4_e5_Nf3_Nc6_Bb5');
  await p.waitForFunction(() => /Your move/.test(document.querySelector('#ol-play').textContent));
  const box = await p.evaluate(() => ({ top: document.getElementById('ol-board').getBoundingClientRect().top, w: document.getElementById('ol-board').getBoundingClientRect().width, page: document.documentElement.scrollWidth }));
  check(box.top < 120 && box.w >= 380 && box.page <= 390, `on a phone the board comes first and fills the screen (${Math.round(box.top)}px down, ${Math.round(box.w)}px wide)`);
  await p.click('#ol-board [data-sq="h2"]'); await p.click('#ol-board [data-sq="h4"]');
  await p.waitForFunction(() => /bishop on b5/.test(document.querySelector('#ol-play').textContent), null, { timeout: 30000 });
  check(await p.evaluate(() => document.getElementById('ol-try').getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top), 'Try again is on the screen without scrolling');
  await shot(p, 'phone-left-the-book');
  await p.click('#ol-show');
  await p.waitForSelector('#ol-panel .mm');
  check(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'the table fits a phone');
  check(await p.$$eval('#ol-panel .acts button', (b) => b.every((x) => x.getBoundingClientRect().height >= 44)), 'buttons are big enough to tap');
  await p.locator('#ol-panel .mm').scrollIntoViewIfNeeded();
  await shot(p, 'phone-their-moves');
  check(!phone.errors.length, 'no page errors on a phone' + (phone.errors.length ? ': ' + phone.errors.join(' | ') : ''));

  // Without the file, the page says so and the rest of the site goes on.
  const off = await open({ width: 1200, height: 800 });
  await off.page.unroute('**/data/openings/masters.json');
  await off.page.route('**/data/openings/masters.json', (r) => r.fulfill({ status: 503, body: '' }));
  await off.page.goto(URL_ + '#lines');
  await off.page.waitForFunction(() => /did not load/.test(document.querySelector('#ol-gallery').textContent));
  check(true, 'when the master games do not load, the page says so');
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All checks passed' : 'SOME CHECKS FAILED');
process.exit(ok ? 0 : 1);
