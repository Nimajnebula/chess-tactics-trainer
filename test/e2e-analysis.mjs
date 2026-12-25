// Browser test for the Analysis page: list recent games (faked Chess.com API), analyze one,
// step through graded moves with the evaluation bar and arrows, then solve the puzzle it found
// and check that it counts as solved (so it leaves the Train queue).
// Run: node test/e2e-analysis.mjs   (needs playwright and Chrome; serves the app on :8768)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8768', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

// Legal's trap: White (TestUser) misses 7. Bxf7+ and the mate that follows.
const pgn = '[Event "Live Chess"]\n[Site "Chess.com"]\n[White "TestUser"]\n[Black "Rival"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5 0-1';
const archive = 'https://api.chess.com/pub/player/testuser/games/2026/12';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    // Chess.com's titled-player lists: the opponent, Rival, is a Grandmaster.
    if (url.includes('/pub/titled/')) return route.fulfill({ json: { players: url.endsWith('/GM') ? ['Rival'] : [] }, headers: { 'access-control-allow-origin': '*' } });
    const body = url.endsWith('/archives') ? { archives: [archive] }
      : { games: [{ url: 'https://www.chess.com/game/live/1', uuid: 'u1', pgn, rules: 'chess', time_class: 'blitz', end_time: 1765900000, accuracies: { white: 71.04, black: 64.38 },
          white: { username: 'TestUser', result: 'resigned', rating: 1500 }, black: { username: 'Rival', result: 'win', rating: 1620 } }] };
    route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));

  await page.goto('http://127.0.0.1:8768/#analysis');
  check(await page.isVisible('nav a[data-view="analysis"].on'), 'the menu has a Games page and it is highlighted');
  check(await page.isVisible('#rv-pick') && await page.isHidden('#rv-main'), 'the page starts with the game picker');
  // The titled-player lists arrive a moment later: the form you are using must stay as it is.
  const late = await browser.newPage();
  await late.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await late.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  let answered = 0;
  await late.route('https://api.chess.com/**', async (r) => { await new Promise((ok) => setTimeout(ok, 700)); answered++; await r.fulfill({ json: { players: ['Rival'] }, headers: { 'access-control-allow-origin': '*' } }); });
  await late.goto('http://127.0.0.1:8768/#analysis');
  await late.evaluate(() => { window.__btn = document.getElementById('rv-load'); });
  await late.waitForTimeout(1800);
  check(answered > 0 && await late.evaluate(() => window.__btn === document.getElementById('rv-load')), 'titles loading late leave the form alone, so no click is lost');
  await late.close();
  await page.fill('#rv-user', 'TestUser');
  await page.selectOption('#rv-depth', 'quick');
  await page.click('#rv-load');
  await page.waitForSelector('[data-recent="0"]');
  const row = (await page.textContent('.gl-row')).replace(/\s+/g, ' ').trim();
  check(/Lost against (GM )?Rival/.test(row), 'recent games are listed, with the result: ' + row);
  check(/Blitz, /.test(row), 'and the kind of game and the day');
  check(await page.getAttribute('.gl-row abbr.ttl-gm', 'title') === 'Grandmaster', 'the game list shows the opponent\'s GM title');
  await page.click('.gl-row');
  await page.waitForSelector('#rv-main:not([hidden])');
  check(await page.locator('#rv-board .sq').count() === 64, 'the analysis board is drawn');
  await page.waitForSelector('.rv-puzzles, .rv-none', { state: 'attached', timeout: 90000 });
  await page.waitForSelector('.rv-puzzles [data-solve]', { state: 'attached', timeout: 30000 }).catch(() => {});
  // It opens at the move that cost the most, with the puzzle one click away.
  check(/^7\. a3, a missed chance/.test((await page.textContent('.rv-grade')).trim()) && await page.isVisible('.rv-say [data-solve]'), 'the game opens at the move that cost the most: ' + (await page.textContent('.rv-grade')).trim());
  await page.waitForSelector('.rv-move .coach', { timeout: 30000 });
  const lost = await page.textContent('.rv-move .coach');
  check(/^Your a3 /.test(lost) && !/Bxf7/.test(lost), 'the coach says what 7. a3 cost, and keeps the unsolved puzzle\'s answer: ' + lost);
  check(true, 'analysis finished');
  check(await page.locator('.rv-mv').count() === 14, 'all 14 moves are in the move list');
  const accs = await page.locator('.rv-acc b').allTextContents();
  check(accs.length === 2 && accs.every((a) => /^\d+(\.\d)?$/.test(a)), 'both players get an accuracy: ' + accs.join(', '));
  const shown = await page.locator('.rv-acc').allTextContents();
  check(/71\.0/.test(shown[0]) && /Accuracy, from Chess\.com/.test(await page.textContent('.rv-accs')) && /Accuracy by Lichess's formula\s*\d/.test(await page.textContent('.rv-more')) && await page.locator('.rv-more[open]').count() === 0 && !/ACPL/.test(shown.join(' ')) && /64\.4/.test(shown[1]),
    'Chess.com\'s own accuracy is shown, labeled, with Lichess\'s formula folded away under More numbers: ' + shown.join(' | ').replace(/\s+/g, ' '));
  check(await page.locator('.rv-title abbr.ttl-gm').count() === 1 && /against GM\s*Rival/.test(await page.textContent('.rv-title')), 'the game title shows "GM Rival"');
  check(await page.locator('.rv-acc.b abbr.ttl-gm').count() === 1 && await page.locator('.rv-acc.w abbr').count() === 0, 'the accuracy tile shows the GM badge for Rival only');
  check(await page.locator('.rv-counts thead').first().locator('abbr.ttl-gm').count() === 1, 'the breakdown\'s player names show the title too');
  check(await page.locator('.rv-counts tbody tr').first().locator('.rv-mark').count() === 1, 'the breakdown starts with the moves');
  await page.click('.rv-more > summary');
  const firstRow = page.locator('.rv-more tbody tr').first();
  const cells = await firstRow.locator('th, td').allTextContents();
  check(cells[0] === 'Centipawn loss' && /^\d+$/.test(cells[1]) && /^\d+$/.test(cells[2]), 'More numbers starts with the centipawn loss: ' + cells.join(' | '));
  const perfCells = await page.locator('.rv-more tbody tr').nth(1).locator('th, td').allTextContents();
  check(perfCells.join(' | ') === 'Performance rating | 1120 | 2000', 'Performance rating comes next, Lichess\'s way (1620 - 500 for the loss, 1500 + 500 for the win): ' + perfCells.join(' | '));
  check(await page.locator('.rv-acc').count() === 2 && !/Centipawn/.test(await page.locator('.rv-accs').textContent()), 'the accuracy tiles no longer hold the centipawn loss');
  check(await page.locator('.rv-acc[data-source="chesscom"]').count() === 2, 'both tiles use Chess.com\'s numbers');
  check(await page.locator('#rv-graph .gg-w, #rv-graph .gg-b, #rv-graph .gg-line').count() === 3 && await page.locator('#rv-graph .gg-turn').count() === 1, 'the graph of the game is drawn, with a dot at the move that cost it');
  // Everything beside the board has room: long names stay on one line, nothing scrolls sideways.
  const room = await page.evaluate(() => {
    const span = document.querySelector('.rv-acc > span'), was = span.innerHTML;
    span.textContent = 'averylongplayername1234567890';
    const r = { line: span.offsetHeight < 32, side: [...document.querySelectorAll('.rv-card, .rv-card *, #rv-report, #rv-report *')].filter((e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).length };
    span.innerHTML = was;
    const t = document.querySelector('.rv-puzzles li p');
    return { ...r, text: t ? Math.round(t.getBoundingClientRect().width) : 999, page: document.documentElement.scrollWidth <= innerWidth };
  });
  check(room.line && room.side === 0 && room.text > 60 && room.page, 'the panel and the puzzles have room: ' + JSON.stringify(room));
  // The graph never leaves its place, and it is on the first screen.
  // Neither do the words beside the board, however far the bar moves behind them.
  const spots = [], still = [];
  const size = page.viewportSize();
  for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    const at = [];
    for (const k of ['Home', 'ArrowRight', 'End']) {
      await page.keyboard.press(k);
      await page.waitForTimeout(800);
      at.push(await page.$eval('#rv-graph', (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; }));
    }
    spots.push(at);
    const tops = [];
    for (const [k, mine] of [['Home', 4], ['ArrowRight', 50], ['End', 96]]) {
      await page.keyboard.press(k);
      await page.evaluate((m) => document.documentElement.style.setProperty('--mine', m), mine);
      await page.waitForTimeout(800);
      tops.push(await page.evaluate(() => ['.rv-title', '#rv-main .win-now', '#rv-say > :first-child'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY)).join()));
    }
    still.push(tops);
    // A note about new games leaves the board and its controls free.
    const note = await page.evaluate(() => {
      const e = document.createElement('div');
      e.className = 'toast';
      e.innerHTML = '<span>21 new games analyzed, 22 new puzzles.</span> <a href="#train">Train</a><button type="button">×</button>';
      document.body.append(e);
      const r = e.getBoundingClientRect();
      const covers = ['#rv-board', '#rv-nav button'].flatMap((s) => [...document.querySelectorAll(s)]).filter((x) => x.checkVisibility()).some((x) => { const b = x.getBoundingClientRect(); return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top; });
      const out = { covers, inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, link: getComputedStyle(e.querySelector('a')).color, back: getComputedStyle(e).backgroundColor };
      e.remove();
      return out;
    });
    check(!note.covers && note.inside && note.link === 'rgb(255, 255, 255)' && note.back === 'rgb(8, 8, 11)', `${width}x${height}: a note covers no controls and its link reads: ` + JSON.stringify(note));
  }
  check(spots.every((at) => at.every((s) => s[0] === at[0][0] && s[0] >= 0 && s[1] <= s[2])), 'the graph stays put while the bar moves, without scrolling: ' + JSON.stringify(spots));
  check(still.every((t) => t.every((x) => x === t[0])), 'the words on the left stay put while the bar moves: ' + JSON.stringify(still));
  await page.setViewportSize(size);
  await page.hover('#rv-graph', { position: { x: 6, y: 20 } });
  check(/^Start /.test(await page.textContent('#rv-graph .gg-tip')) && await page.isVisible('#rv-graph .gg-tip'), 'pointing at the graph names the move and its score: ' + await page.textContent('#rv-graph .gg-tip'));
  check(await page.locator('.rv-mv .rv-mark.g-blunder, .rv-mv .rv-mark.g-miss').count() >= 2, 'the big mistakes are marked in the move list');

  // Step to Black's 6...Bxd1 (ply 12): a blunder, and the arrow shows White's best reply.
  await page.click('.rv-mv[data-ply="12"]');
  check(/a blunder/.test(await page.textContent('.rv-grade')), '6...Bxd1 is graded a blunder: ' + (await page.textContent('.rv-grade')).trim());
  check(/Engine line from here: Bxf7\+/.test(await page.textContent('#rv-report')), 'the engine line from here starts with Bxf7+');
  check(await page.getAttribute('#rv-arrows line.best', 'data-uci') === 'c4f7', 'the best-move arrow points from c4 to f7');
  const fill = await page.evaluate(() => parseFloat(document.getElementById('rv-bar-fill').style.height));
  check(fill > 80, `the evaluation bar favors White (${fill}%)`);
  check(/^(\+|M)/.test(await page.textContent('#rv-bar-score')), 'the bar shows a plus score for White: ' + await page.textContent('#rv-bar-score'));

  // A finger does the same on the board: left for the next move, right for the one before.
  const cdp = await page.context().newCDPSession(page), here = await page.textContent('.rv-grade');
  const sq = await page.$eval('#rv-board', (b) => { const e = [...b.querySelectorAll('[data-sq]')].filter((x) => !x.querySelector('.pc')).map((x) => x.getBoundingClientRect())[0]; return [e.left + e.width / 2, e.top + e.height / 2]; });
  const swipe = async (dx) => {
    for (const [type, x] of [['touchStart', 0], ['touchMove', dx / 2], ['touchMove', dx], ['touchEnd']]) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x: sq[0] + x, y: sq[1] }] });
    await page.waitForTimeout(150);
  };
  await swipe(-90);
  check(/a missed chance/.test(await page.textContent('.rv-grade')), 'a swipe on the board goes to the next move of your game');
  await swipe(90);
  check(await page.textContent('.rv-grade') === here, 'and back');

  // Keyboard: the right arrow goes to 7. a3, the missed win.
  await page.keyboard.press('ArrowRight');
  check(/a missed chance/.test(await page.textContent('.rv-grade')) && /gave back/.test(await page.textContent('.rv-move')), '7. a3 is graded a miss: it gave back what 6...Bxd1 handed over');
  await page.screenshot({ path: '/tmp/e2e-analysis.png' });

  // Try your own move: the board leaves the game and Stockfish evaluates the new line.
  await page.keyboard.press('ArrowLeft');
  await page.click('[data-sq="h3"]'); await page.click('[data-sq="h4"]');
  await page.waitForFunction(() => /Evaluation/.test(document.querySelector('.rv-move')?.textContent || ''), null, { timeout: 30000 });
  check(/Your line:.*h4/.test(await page.textContent('.rv-move')), 'a move of your own starts a side line with an evaluation');
  await page.click('[data-act="back"]');

  // The puzzle: solve it on the board.
  // (It appears once Stockfish has double-checked it.)
  await page.waitForSelector('.rv-puzzles [data-solve]', { timeout: 30000 }).catch(() => {});
  check(await page.locator('.rv-puzzles [data-solve]').count() >= 1, 'the missed win became a puzzle');
  const id = await page.getAttribute('.rv-puzzles [data-solve]', 'data-solve');
  check(id === 'chesscom:u1#12', 'it has the same id the import uses: ' + id);
  await page.click('.rv-puzzles [data-solve]');
  check(!/%/.test(await page.textContent('[data-win=analysis]')) && await page.locator('#rv-graph').count() === 0, 'the bar and the graph give nothing away while you solve');
  check(/White to move/.test(await page.textContent('.rv-solve')), 'the puzzle opens on the analysis board');
  await page.click('[data-sq="c4"]'); await page.click('[data-sq="f7"]');
  await page.waitForTimeout(900);
  await page.click('[data-sq="c3"]'); await page.click('[data-sq="d5"]');
  await page.waitForFunction(() => /Solved/.test(document.querySelector('.rv-solve .status')?.textContent || ''));
  await page.waitForSelector('.rv-solve .coach', { timeout: 30000 });
  check(/^Bxf7\+ forces mate in 2/.test(await page.textContent('.rv-solve .coach')), 'solved, the coach explains the move: ' + await page.textContent('.rv-solve .coach'));
  if (process.env.SHOT_COACH) await page.screenshot({ path: process.env.SHOT_COACH });
  check(/It rests for a week now/.test(await page.textContent('.rv-solve .status')), 'solving it says when it comes back');
  const stored = await page.evaluate((pid) => JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles[pid], id);
  check(stored?.solved === 1, 'the puzzle is saved as solved');
  await page.waitForFunction(() => document.getElementById('rv-bar-score')?.textContent === '1-0', null, { timeout: 10000 });
  check(true, 'after solving, the evaluation bar shows the final position (1-0, mate)');
  check(await page.isVisible('.rv-play-on'), 'it says you can keep playing moves from here');
  await page.click('[data-act="unsolve"]');
  check(/, solved/.test(await page.textContent('.rv-puzzles')) && /Solve again/.test(await page.textContent('.rv-puzzles')), 'the list marks it solved');

  // Solved here means solved everywhere: it shows under Solved and leaves the Train queue.
  await page.goto('http://127.0.0.1:8768/#library');
  await page.click('#lib-summary [data-cat="solved"]');
  check(await page.locator('#lib-list .pcard').count() === 1, 'the puzzle is under Solved in Your puzzles');
  await page.goto('http://127.0.0.1:8768/#train');
  await page.waitForTimeout(300);
  const trainId = await page.getAttribute('#puzzle-card [data-id]', 'data-id').catch(() => null);
  check(trainId !== id, 'Train does not offer the solved puzzle (shows ' + trainId + ')');
  await page.goto('http://127.0.0.1:8768/#analysis');

  // Reopening the game is instant: the review was kept.
  await page.click('[data-act="pick"]');
  check(/7\. a3/.test(await page.textContent('.gl-row .gl-cost')) && await page.locator('.gl-row svg').count() === 1, 'the list shows the game\'s graph and the move that cost it: ' + (await page.textContent('.gl-row .gl-cost')).trim());
  await page.click('.gl-row');
  check(await page.locator('.rv-progress').count() === 0 && await page.locator('.rv-mv').count() === 14, 'a game analyzed before opens without waiting');

  // Paste a PGN with Black as the user.
  await page.click('[data-act="pick"]');
  await page.check('input[name=rv-src][value=pgn]');
  await page.fill('#rv-pgn', '[White "Someone"]\n[Black "Me"]\n[Result "*"]\n[ECOUrl "https://www.chess.com/openings/Kings-Pawn-Opening-1...e5-2.Qh5"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 *');
  await page.fill('#rv-me', 'Me');
  await page.click('#rv-load');
  await page.waitForSelector('.rv-puzzles, .rv-none', { state: 'attached', timeout: 60000 });
  check(await page.evaluate(() => document.querySelector('#rv-bar').classList.contains('flip')), 'playing Black, the board and bar are flipped');
  const pasted = await page.textContent('.rv-accs') + await page.textContent('.rv-more');
  check(await page.locator('.rv-acc[data-source="formula"]').count() === 2 && /Accuracy, by Lichess's formula/.test(pasted) && /Chess\.com-style accuracy estimate\s*\d/.test(pasted),
    'a pasted game shows Lichess\'s formula and the Chess.com-style estimate: ' + pasted.replace(/\s+/g, ' '));
  check(await page.locator('.rv-mv.g-book').count() === 5, 'the moves in Chess.com\'s opening link, and the ones in the opening book, are book moves');
  await page.click('.rv-mv[data-ply="2"]');
  check(/a book move/i.test(await page.textContent('.rv-grade')), 'a book move says so');
  await page.click('.rv-mv[data-ply="1"]');
  check(/^This is the King's Pawn Game\. White takes/.test(await page.textContent('.rv-move .opening')), 'and says which opening it makes, and its idea: ' + await page.textContent('.rv-move .opening'));
  await page.click('.rv-mv[data-ply="6"]');
  check(/^This leaves the named opening lines\./.test(await page.textContent('.rv-move .opening')), 'the move that leaves the book says so: ' + await page.textContent('.rv-move .opening'));
  const said = async () => (await page.locator('.rv-move .opening').allTextContents()).join(' ');
  check(/This is a well-known mistake\. It attacks the queen but leaves f7 alone, and Qxf7 is checkmate\. g6 is better\./.test(await said()), 'a well-known mistake is explained: ' + await said());
  if (process.env.SHOT_SLIP) await page.screenshot({ path: process.env.SHOT_SLIP });
  if (process.env.SHOT_OPENING) { await page.click('.rv-mv[data-ply="5"]'); await page.screenshot({ path: process.env.SHOT_OPENING }); }
  check(/Blunder|Miss/.test(await page.textContent('.rv-list')) || await page.locator('.rv-mv .g-blunder').count() >= 1, '3...Nf6 is marked as a bad move');

  // The mistake was the opponent's and you missed the answer: explaining it would give your puzzle away.
  await page.click('[data-act="pick"]');
  await page.check('input[name=rv-src][value=pgn]');
  await page.fill('#rv-pgn', '[White "Me"]\n[Black "Someone"]\n[Result "*"]\n\n1. e4 e6 2. d4 d5 3. Nd2 dxe4 4. Nxe4 Nf6 5. Nxf6+ Qxf6 6. Nf3 Nc6 7. Bd3 Bd6 8. a3 h6 9. O-O O-O *');
  await page.fill('#rv-me', 'Me');
  await page.click('#rv-load');
  await page.waitForSelector('.rv-puzzles, .rv-none', { state: 'attached', timeout: 60000 });
  await page.waitForFunction(() => !/Double-checking/.test(document.querySelector('#view-analysis').textContent), null, { timeout: 60000 });
  check(await page.locator('.rv-puzzles li').count() >= 1, 'missing 8. Bg5 is a puzzle');
  await page.click('.rv-mv[data-ply="14"]');
  check(!/well-known mistake|Bg5/.test(await page.textContent('.rv-move')), 'the move before it does not say why it was a known mistake: ' + (await page.textContent('.rv-move')).replace(/\s+/g, ' '));

  // A game you won opens on what worked, and each line goes to its move.
  await page.click('[data-act="pick"]');
  await page.check('input[name=rv-src][value=pgn]');
  await page.fill('#rv-pgn', '[White "Me"]\n[Black "Someone"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. Nc3 Qd7 7. Bg5 Ng4 8. h3 h5 9. hxg4 hxg4 10. Nh2 Qe6 11. Bxe6 1-0');
  await page.fill('#rv-me', 'Me');
  await page.click('#rv-load');
  await page.waitForSelector('.rv-say .rv-won .rv-worked li', { timeout: 60000 });
  const worked = (await page.textContent('.rv-say .rv-won')).replace(/\s+/g, ' ');
  check(/^What worked/.test(worked.trim()) && /11\. Bxe6 (won|punished)/.test(worked), 'a won game opens on what worked: ' + worked);
  // The plan waits until the game's puzzles are double-checked, because it could give one away.
  await page.waitForFunction(() => !/Double-checking/.test(document.querySelector('#view-analysis').textContent), null, { timeout: 60000 });
  await page.click('.rv-mv[data-ply="15"]');
  for (let i = 0; i < 14 && !await page.locator('.rv-move .opening.plan').count(); i++) await page.keyboard.press('ArrowLeft');
  const plan = await page.locator('.rv-move .opening.plan').allTextContents();
  check(plan.length === 1 && /^Your plan: Castle, then play for d4/.test(plan[0]), 'where the game leaves the book, the plan for your side: ' + plan);
  if (process.env.SHOT_PLAN) await page.screenshot({ path: process.env.SHOT_PLAN });
  await page.keyboard.press('Home');
  await page.click('.rv-say .rv-worked button:has-text("Bxe6")');
  check(/^11\. Bxe6/.test((await page.textContent('.rv-grade')).trim()) && await page.isVisible('#rv-report .rv-worked'), 'its line goes to the move, and the list stays in the report');

  // Phone size: the page still fits.
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, 'no sideways scrolling on a phone');
  await page.screenshot({ path: '/tmp/e2e-analysis-phone.png', fullPage: true });

  // Linked accounts: the page knows whose games to list.
  const fresh = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await fresh.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await fresh.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await fresh.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  let lichessDown = false;
  const li = [1, 2, 3].map((i) => JSON.stringify({ id: `li${i}`, variant: 'standard', speed: 'rapid', createdAt: 1765800000000 - i * 1e7, status: 'mate', winner: 'white',
    players: { white: { user: { name: 'LinkedLi' }, rating: 1500 }, black: { user: { name: `Foe${i}` }, rating: 1500 } }, pgn: `[White "LinkedLi"]\n[Black "Foe${i}"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 1-0` })).join('\n');
  await fresh.route('https://lichess.org/**', (r) => (lichessDown ? r.abort() : r.fulfill({ body: li, contentType: 'application/x-ndjson', headers: { 'access-control-allow-origin': '*' } })));
  await fresh.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    route.fulfill({ json: url.includes('/titled/') ? { players: [] } : url.endsWith('/archives') ? { archives: [archive] }
      : { games: [{ url: 'https://www.chess.com/game/live/1', uuid: 'u1', pgn, rules: 'chess', time_class: 'blitz', end_time: 1765900000, white: { username: 'TestUser', result: 'resigned' }, black: { username: 'Rival', result: 'win' } }] },
      headers: { 'access-control-allow-origin': '*' } });
  });
  await fresh.goto('http://127.0.0.1:8768/#train');
  await fresh.evaluate(() => localStorage.setItem('tactics-trainer.v1', JSON.stringify({ puzzles: {}, analysed: {}, games: {}, autoCheck: false, accounts: { lichess: { user: 'LinkedLi', linkedAt: 1 } } })));
  await fresh.goto('http://127.0.0.1:8768/#analysis');
  await fresh.reload();
  await fresh.waitForSelector('.gl-row');
  check(/against Foe1/.test(await fresh.textContent('.gl-row')) && await fresh.locator('.gl li').count() === 3, 'a linked Lichess account lists its games by itself: ' + (await fresh.textContent('.gl-row')).trim());
  check(await fresh.locator('#view-analysis .which').count() === 0 && await fresh.isHidden('#rv-user'), 'with one account every game counts, so nothing is said about it, and no username to type');
  await fresh.click('.rv-other summary');
  check(await fresh.isVisible('#rv-user'), 'another player can still be looked up');

  // Both linked: it opens on Chess.com and says so; the line leads to the one place to change it.
  await fresh.evaluate(() => { const s = JSON.parse(localStorage.getItem('tactics-trainer.v1')); s.accounts.chesscom = { user: 'TestUser', linkedAt: 1 }; localStorage.setItem('tactics-trainer.v1', JSON.stringify(s)); });
  await fresh.reload();
  await fresh.waitForSelector('.gl-row');
  const counted = async () => (await fresh.textContent('#view-analysis .which-at')).trim();
  const pick = async (site) => { await fresh.goto('http://127.0.0.1:8768/#which'); await fresh.click(`[data-which-site="${site}"]`); await fresh.goto('http://127.0.0.1:8768/#analysis'); };
  check(/^Chess\.com games only/.test(await counted()) && /against (GM )?Rival/.test(await fresh.textContent('.gl-row')), 'with both linked it opens on Chess.com');
  await fresh.click('#view-analysis .which');
  await fresh.waitForSelector('#view-which:not([hidden]) [data-which-site="all"]');
  await pick('all');
  await fresh.waitForFunction(() => document.querySelectorAll('.gl li').length === 4);
  check(true, 'picking both sites mixes both accounts');
  check(await counted() === '', 'and then nothing is said about it');
  await pick('lichess');
  await fresh.waitForFunction(() => /Foe1/.test(document.querySelector('.gl-row').textContent));
  await fresh.goto('http://127.0.0.1:8768/#home');
  await fresh.goto('http://127.0.0.1:8768/#analysis');
  check(/^Lichess games only/.test(await counted()), 'the pick is remembered');
  lichessDown = true;
  await fresh.reload();
  await fresh.waitForSelector('#rv-recent .err');
  check(/Lichess/.test(await fresh.textContent('#rv-recent .err')), 'a site that does not answer says so: ' + await fresh.textContent('#rv-recent .err'));
  await fresh.close();

  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'E2E ANALYSIS PASS' : 'E2E ANALYSIS FAIL');
process.exit(ok ? 0 : 1);
