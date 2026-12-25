// Browser test: serves the app, fakes the Chess.com API, imports, solves a puzzle.
// Run: node test/e2e.mjs   (needs playwright and Chrome; starts python's http.server on :8765)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const pgn = '[Event "Live Chess"]\n[Site "Chess.com"]\n[White "TestUser"]\n[Black "Rival"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5 0-1';
const archive = 'https://api.chess.com/pub/player/testuser/games/2026/12';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 850 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    // Chess.com's titled-player lists: the opponent, Rival, is a Grandmaster; TestUser an IM.
    if (url.includes('/pub/titled/')) return route.fulfill({ json: { players: url.endsWith('/GM') ? ['Rival'] : url.endsWith('/IM') ? ['TestUser'] : [] }, headers: { 'access-control-allow-origin': '*' } });
    const body = url.endsWith('/archives') ? { archives: [archive] }
      : { games: [{ url: 'https://www.chess.com/game/live/1', uuid: 'u1', pgn, rules: 'chess', time_class: 'blitz', time_control: '180+2', end_time: 1765900000,
          white: { username: 'TestUser', result: 'resigned', rating: 1432 }, black: { username: 'Rival', result: 'win', rating: 2611 } }] };
    route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Never touch the live puzzle-of-the-week database from a test: it answers with no shared puzzles.
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));

  await page.goto('http://127.0.0.1:8765/#import');
  await page.fill('#i-user', 'TestUser');
  await page.selectOption('#i-depth', 'quick');
  await page.click('#i-go');
  await page.waitForFunction(() => /Done\./.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 60000 });
  check(true, 'import finished: ' + await page.textContent('#st-head'));
  check(/vs GM Rival/.test(await page.textContent('#st-log')), 'the import log names the opponent with the title: ' + (await page.textContent('#st-log')).trim());

  await page.goto('http://127.0.0.1:8765/#train');
  await page.waitForSelector('#p-about .card-top', { state: 'attached' });
  check(await page.locator('#p-about .chip').count() === 0, 'the kind of puzzle waits until it is over');
  await page.screenshot({ path: '/tmp/e2e-puzzle.png' });
  const playersBefore = await page.textContent('#p-about .pz-players');
  check(/TestUser/.test(playersBefore) && /Rival/.test(playersBefore), 'the puzzle names both players: ' + playersBefore.trim());
  check(await page.locator('#p-about .pz-players .pl.you abbr.ttl-im').count() === 1, 'your own side shows your IM title');
  check(/Chess\.com/.test(await page.textContent('#p-about .card-top')) && !/Lichess/.test(await page.textContent('#p-about .card-top')), 'the card says the game is from Chess.com');
  await page.evaluate(() => { location.hash = '#home'; });
  await page.waitForSelector('#t-acts .btn');
  check(/TestUser/.test(await page.textContent('#t-title')), 'the greeting uses the imported player\'s name: ' + await page.textContent('#t-title'));
  check(!/1432|2611/.test(playersBefore) && await page.locator('#p-about .pz-players .elo').count() === 0, 'ratings stay hidden until the puzzle is over');

  await page.evaluate(() => { location.hash = '#train'; });
  await page.waitForSelector('#puzzle-card .card');
  // Wrong move first, then the right one (Bxf7+ starts the Legal's mate line).
  await page.click('[data-sq="a2"]'); await page.click('[data-sq="a3"]');
  await page.waitForFunction(() => /isn't it/.test(document.querySelector('#puzzle-card .say')?.textContent || ''), null, { timeout: 30000 });
  check(true, 'wrong move rejected');
  await page.click('[data-sq="c4"]'); await page.click('[data-sq="f7"]');
  await page.waitForFunction(() => /Keep going|One more/.test(document.querySelector('#puzzle-card .say')?.textContent || ''), null, { timeout: 30000 });
  check(true, 'first move accepted: ' + await page.textContent('#puzzle-card .say'));
  await page.waitForTimeout(900);
  await page.click('[data-sq="c3"]'); await page.click('[data-sq="d5"]');
  await page.waitForFunction(() => /is checkmate/.test(document.querySelector('#puzzle-card .say')?.textContent || ''));
  check(true, 'solution accepted: ' + await page.textContent('#puzzle-card .say'));
  check(/Bxf7\+/.test(await page.textContent('.explain')), 'explanation names the best move');
  const elos = await page.locator('#p-about .pz-players .elo').allTextContents();
  check(elos.join(' ') === '1432 2611', 'once solved, both ratings show, White first: ' + elos.join(' '));
  check(await page.textContent('#p-about .pz-players .tc') === 'Blitz · 3+2', 'once solved, the time control shows: ' + await page.textContent('#p-about .pz-players .tc'));

  // Once solved, the board becomes an analysis board: an evaluation bar, and the line to step through.
  check(await page.isVisible('#p-ex-bar') && await page.isHidden('#p-ex-tools'), 'after solving, the evaluation bar shows, and the analysis tools wait under More');
  await page.click('#p-details');
  check(await page.isVisible('#p-ex-tools'), 'More opens them');
  await page.waitForFunction(() => document.querySelector('#p-ex-bar b')?.textContent === '1-0', null, { timeout: 10000 });
  check(true, 'the bar reads 1-0 on the checkmate');
  const exMoves = await page.locator('#p-ex-tools .ex-line .ex-mv').allTextContents();
  check(exMoves.join(' ') === 'Start Bxf7+ Ke7 Nd5#', 'the line lists the moves played: ' + exMoves.join(' '));
  check(await page.textContent('#p-ex-tools .ex-mv.on') === 'Nd5#', 'it starts on the final move');
  await page.click('#p-ex-tools [data-nav="prev"]');
  check(await page.textContent('#p-ex-tools .ex-mv.on') === 'Ke7', 'back steps to the previous move');
  await page.waitForFunction(() => /^[+-]?(\d|M)/.test(document.querySelector('#p-ex-bar b')?.textContent || ''), null, { timeout: 30000 });
  check(true, 'Stockfish evaluates the position: ' + await page.textContent('#p-ex-bar b'));
  check(/White's best move here/.test(await page.textContent('#p-ex-tools .ex-best')) && await page.locator('#p-ex-tools .ex-lines li').count() === 1 && /^Nd5#\s*White mates in 1$/.test(await page.textContent('#p-ex-tools .ex-lines li')), 'it shows the best move, and what it leads to in words: ' + await page.textContent('#p-ex-tools .ex-best'));
  check((await page.locator('#p-ex-tools .ex-nlines button').allTextContents()).join() === 'Compare other moves', 'one move is the default, with one button to compare others');
  // Up to five engine lines.
  await page.click('#p-ex-tools [data-lines="3"]');
  await page.waitForFunction(() => document.querySelectorAll('#p-ex-tools .ex-lines li').length === 3, null, { timeout: 30000 });
  const three = await page.locator('#p-ex-tools .ex-lines li').allTextContents();
  check(/White's best moves, strongest first/.test(await page.textContent('#p-ex-tools .ex-best')) && /Nd5#/.test(three[0]), 'picking 3 shows the top three engine lines, best first: ' + three.map((t) => t.trim()).join(' / '));
  check(await page.evaluate(() => localStorage.getItem('tactics-trainer.engineLines')) === '3', 'the choice is remembered');
  await page.click('#p-ex-tools [data-lines="5"]');
  await page.waitForFunction(() => document.querySelectorAll('#p-ex-tools .ex-lines li').length === 5, null, { timeout: 30000 });
  check(true, 'picking 5 shows five lines');
  const second = (await page.locator('#p-ex-tools .ex-lines .ex-pv').nth(1).textContent()).trim();
  await page.locator('#p-ex-tools .ex-lines .ex-pv').nth(1).click();
  check(await page.textContent('#p-ex-tools .ex-mv.on') === second, 'clicking a line plays its first move: ' + second);
  await page.click('#p-ex-tools [data-nav="prev"]');
  await page.waitForFunction(() => document.querySelectorAll('#p-ex-tools .ex-lines li').length === 5, null, { timeout: 30000 });
  {
    const row = page.locator('#p-ex-tools .ex-lines li').nth(1), first = await row.locator('.ex-pv').textContent(), then = await row.locator('.ex-then .ex-mv').allTextContents();
    check(/^(White|Black) (is (a little better|much better|winning) \([+-]\d+\.\d\)|mates in \d+)$|^About equal/.test((await row.locator('.ex-say').textContent()).trim()), 'each move says who is better: ' + await row.locator('.ex-say').textContent());
    await row.locator('.ex-then .ex-mv').nth(1).click();
    const at = await page.locator('#p-ex-tools .ex-line .ex-mv').allTextContents();
    check(at.slice(-3).join() === [first, then[0], then[1]].join(), 'a tap on a later move plays everything up to it: ' + at.join(' '));
    await page.click('#p-ex-tools [data-nav="prev"]'); await page.click('#p-ex-tools [data-nav="prev"]');
  }
  await page.click('#p-ex-tools [data-nav="prev"]');
  await page.click('#p-ex-tools [data-lines="1"]');
  await page.click('#p-ex-tools [data-nav="first"]');
  check(await page.textContent('#p-ex-tools .ex-mv.on') === 'Start' && await page.isDisabled('#p-ex-tools [data-nav="prev"]'), 'first goes to the puzzle position and back is disabled there');
  await page.keyboard.press('ArrowRight');
  check(await page.textContent('#p-ex-tools .ex-mv.on') === 'Bxf7+', 'the right arrow key steps forward');
  await page.keyboard.press('ArrowRight');
  // Try another move instead of Nd5#: it starts a new line.
  await page.click('[data-sq="c3"]'); await page.click('[data-sq="b5"]');
  const branched = await page.locator('#p-ex-tools .ex-line .ex-mv').allTextContents();
  check(branched.join(' ') === 'Start Bxf7+ Ke7 Nb5', 'a different move replaces the rest of the line: ' + branched.join(' '));
  check(await page.locator('[data-sq="b5"] .pc.wN').count() === 1 && await page.locator('[data-sq="c3"] .pc').count() === 0, 'the board is unlocked and the knight moved');
  check(await page.isVisible('#p-next') && /checkmate/.test(await page.textContent('#puzzle-card .say')), 'the puzzle card still says it is solved');
  await page.click('#p-ex-tools .ex-mv[data-ply="3"]');
  check(await page.textContent('#p-ex-tools .ex-mv.on') === 'Nb5', 'clicking a move jumps to it');
  await page.screenshot({ path: '/tmp/e2e-solved.png' });

  const lich = await page.getAttribute('.analyse a[href*="lichess.org"]', 'href');
  check(/^https:\/\/lichess\.org\/analysis\/standard\/r2qkbnr\/ppp2ppp\/.*_w_KQkq_-_0_\d+\?color=white$/.test(lich), 'solved card links the position on Lichess: ' + lich);
  const ccom = await page.getAttribute('.analyse a[href*="chess.com"]', 'href');
  check(new URL(ccom).searchParams.get('fen')?.startsWith('r2qkbnr/ppp2ppp/'), 'solved card links the position on Chess.com');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  if (!await page.isVisible('#p-pgn')) await page.click('.p-rest > summary');
  await page.click('#p-pgn');
  await page.waitForFunction(() => /copied|failed/i.test(document.getElementById('p-pgn')?.textContent || ''));
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check(/\[FEN "r2qkbnr/.test(clip) && /Bxf7\+/.test(clip), 'Copy PGN puts the puzzle on the clipboard');

  await page.goto('http://127.0.0.1:8765/#library');
  check((await page.locator('#lib-list .pcard').count()) >= 1, 'library lists the puzzle');
  check(await page.locator('#lib-list .pcard abbr.ttl-gm').count() >= 1 && await page.getAttribute('#lib-list abbr.ttl-gm', 'title') === 'Grandmaster', 'a titled opponent shows a GM badge on the card');
  const stored = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles)[0]);
  check(stored.opponentTitle === 'GM', 'the puzzle keeps the opponent\'s title');
  check(!(await page.textContent('#lib-list')).includes(stored.bestSan), 'the card does not give away the answer (' + stored.bestSan + ')');
  check(/1 puzzle\b/.test(await page.textContent('#x-msg')), 'export counts my puzzles: ' + await page.textContent('#x-msg'));
  check(await page.isHidden('#x-part-box'), 'no part picker for a small set');
  check(!(await page.isVisible('#x-download')), 'export tools start folded away');
  await page.click('#x-panel summary');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#x-download')]);
  check(/^tactics-mine-\d{4}-\d\d-\d\d\.pgn$/.test(download.suggestedFilename()), 'PGN download is named ' + download.suggestedFilename());
  const file = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  check(/\[White "TestUser"\]/.test(file) && /\[SetUp "1"\]/.test(file) && /Bxf7\+/.test(file), 'downloaded PGN has the puzzle, the user name and the solution');
  await page.selectOption('#x-which', 'blunder');
  check(/No puzzles/.test(await page.textContent('#x-msg')) && await page.isDisabled('#x-download'), 'export is off when the selection is empty');
  await page.screenshot({ path: '/tmp/e2e-export.png', fullPage: true });
  await page.selectOption('#x-which', 'mine');

  // Condensed list: kind tabs, search and paging, checked on a seeded set of 45 puzzles.
  const saved = await page.evaluate(() => localStorage.getItem('tactics-trainer.v1'));
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    const kinds = ['missed_win', 'blunder', 'positional'];
    const base = Object.values(s.puzzles)[0];
    for (let i = 0; i < 44; i++) {
      const id = `seed#${i}`;
      s.puzzles[id] = { ...base, id, gameId: `seed${i}`, category: kinds[i % 3], opponent: i === 7 ? 'Zugzwanger' : 'Seed', date: i, due: Date.now() + (i % 2 ? 9e8 : -1) };
    }
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
  });
  await page.goto('http://127.0.0.1:8765/#import');
  await page.goto('http://127.0.0.1:8765/#library');
  await page.reload();
  await page.waitForSelector('#lib-list .pcard');
  check((await page.locator('#lib-list .pcard').count()) === 15, 'list shows 15 puzzles a page');
  check((await page.textContent('#l-range')) === '1–15 of 45', 'pager says 1–15 of 45: ' + await page.textContent('#l-range'));
  check(await page.isDisabled('#l-prev'), 'Previous is off on the first page');
  // Lounge-style rows: stat cards, a thumbnail per row, review label and learned dots.
  const lstats = await page.$$eval('#l-stats .stat', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  check(lstats.length === 4 && /45/.test(lstats[0]), 'puzzle stat cards: ' + lstats.join(' | '));
  check(/New/.test(lstats[1]) && /Learned/.test(lstats[2]) && /Solved/.test(lstats[3]), 'stat cards name new, learned and solved');
  const solvedOnce = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).filter((p) => p.solved > 0).length);
  check(lstats[3].replace(/\D/g, '') === String(solvedOnce) && !/%/.test(lstats[3]), `Solved counts puzzles solved at least once (${lstats[3]}, expected ${solvedOnce})`);
  check((await page.locator('#lib-list s').count()) === 0, 'no strike-through on the move you played');
  check((await page.locator('#lib-list .pcard .mini').count()) === 15, 'every row has a board thumbnail');
  check((await page.locator('#lib-list .pcard:first-child .mini .ms').count()) === 64, 'thumbnail has 64 squares');
  check((await page.locator('#lib-list .pcard .mastery').count()) === 15
    && (await page.locator('#lib-list .pcard:first-child .mastery i').count()) === 5, 'every row has 5 learned dots');
  const whens = await page.$$eval('#lib-list .when', (els) => els.map((e) => e.textContent.trim()));
  check(whens.length === 15 && whens.every((w) => /^(New|Solved \d+ of \d+)$/.test(w)), 'cards say New or how often solved: ' + [...new Set(whens)].join(', '));
  // The cards never give the answer away: what you played, never the best move.
  check((await page.locator('#lib-list .best').count()) === 0, 'no card shows the best move');
  const answers = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).map((p) => p.bestSan).filter(Boolean));
  const cardText = await page.textContent('#lib-list');
  const leaked = [...new Set(answers)].filter((a) => new RegExp(`(^|[^A-Za-z0-9])${a.replace(/[+#]/g, '\\$&')}([^A-Za-z0-9]|$)`).test(cardText.replace(/You played \S+/g, '')));
  check(leaked.length === 0, 'card text holds none of the answers: ' + leaked.join(', '));
  check((await page.locator('#lib-list .mvline').count()) === 15 && /You played/.test(cardText), 'cards say what you played');
  const cols = await page.$eval('#lib-list .pgrid', (g) => getComputedStyle(g).gridTemplateColumns.split(' ').length);
  check(cols >= 4, `puzzles sit in a board grid, ${cols} across on desktop`);
  const bw = await page.$eval('#lib-list .pcard .mini', (m) => m.getBoundingClientRect().width);
  check(bw >= 150, `grid boards are big enough to read (${Math.round(bw)}px)`);
  const firstWho = (await page.textContent('#lib-list .pcard:first-child .pz-game')).trim();
  await page.click('#lib-list .pcard:first-child .pc-board');
  await page.waitForFunction(() => location.hash === '#train');
  check(/to move/.test(await page.textContent('#puzzle-card')), 'clicking a grid board opens it in Train (' + firstWho + ')');
  await page.goto('http://127.0.0.1:8765/#library');
  await page.waitForSelector('#lib-list .pcard');
  await page.click('#l-next'); await page.click('#l-next');
  check((await page.locator('#lib-list .pcard').count()) === 15 && await page.isDisabled('#l-next'), 'last page holds the other 15');
  await page.click('[data-cat="blunder"]');
  const blunderTab = await page.textContent('[data-cat="blunder"] b');
  check((await page.locator('#lib-list .pcard').count()) === +blunderTab && (await page.locator('#lib-list .chip:not(.blunder)').count()) === 0,
    'Blunders tab shows only blunders: ' + blunderTab.trim());
  check(await page.getAttribute('[data-cat="blunder"]', 'aria-selected') === 'true', 'chosen tab is marked selected');
  await page.click('[data-cat="all"]');
  await page.fill('#l-q', 'zugzwang');
  check((await page.locator('#lib-list .pcard').count()) === 1 && await page.isHidden('#lib-pager'), 'search finds the one opponent and hides the pager');
  await page.fill('#l-q', 'nobody-at-all');
  check(/No puzzles match/.test(await page.textContent('#lib-list')), 'empty search says so');
  await page.fill('#l-q', '');
  // No due dates anywhere: no Due only filter, no due counts, no review dates.
  check(await page.locator('#l-due').count() === 0, 'Puzzles has no Due only filter');
  check(!/\bdue\b/i.test(await page.textContent('#view-library')), 'Puzzles page never says due');
  check(!/Tomorrow|In \d+ (days|weeks)/.test(await page.textContent('#lib-list')), 'cards show no review dates');
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  check(h < 1550, `45 puzzles fit in a short page (${h}px)`);
  await page.setViewportSize({ width: 390, height: 800 });
  const hp = await page.evaluate(() => document.documentElement.scrollHeight);
  check(hp < 3050, `and on a phone (${hp}px)`);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(ov <= 0, `puzzles page has no sideways scroll on a phone (${ov})`);
  const rowH = await page.$eval('#lib-list .pcard', (r) => r.getBoundingClientRect().height);
  check(rowH < 300, `phone puzzle cards are compact (${Math.round(rowH)}px)`);
  const pcols = await page.$eval('#lib-list .pgrid', (g) => getComputedStyle(g).gridTemplateColumns.split(' ').length);
  check(pcols === 2, `phone grid is 2 across (${pcols})`);
  await page.screenshot({ path: '/tmp/e2e-library-phone.png', fullPage: true });
  await page.setViewportSize({ width: 1200, height: 850 });
  await page.evaluate((v) => localStorage.setItem('tactics-trainer.v1', v), saved);
  await page.reload();
  await page.screenshot({ path: '/tmp/e2e-library.png', fullPage: true });

  // A puzzle saved before ratings and time controls were kept: once it is over, they are
  // looked up on Chess.com again, shown, and saved.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    for (const p of Object.values(s.puzzles)) { delete p.myRating; delete p.oppRating; delete p.timeControl; delete p.user; }
    for (const g of Object.values(s.games)) { delete g.myRating; delete g.oppRating; delete g.timeControl; }
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
  });
  await page.goto('http://127.0.0.1:8765/#train');
  await page.reload();
  await page.waitForSelector('#p-show');
  check(await page.locator('#p-about .pz-players .elo').count() === 0, 'an older puzzle starts with no ratings');
  await page.click('#p-show');
  await page.waitForFunction(() => document.querySelectorAll('#p-about .pz-players .elo').length === 2, null, { timeout: 15000 }).catch(() => {});
  const looked = await page.locator('#p-about .pz-players .elo').allTextContents();
  check(looked.join(' ') === '1432 2611', 'an older puzzle gets its ratings from Chess.com once shown: ' + looked.join(' '));
  check(await page.textContent('#p-about .pz-players .tc').catch(() => '') === 'Blitz · 3+2', 'and its time control');
  const kept = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles)[0]);
  check(kept.myRating === 1432 && kept.oppRating === 2611 && kept.timeControl === '180+2', 'the looked-up details are saved with the puzzle');
  await page.evaluate((v) => localStorage.setItem('tactics-trainer.v1', v), saved);
  await page.reload();

  // Masters: its own page with famous games, no schedule, and nothing added to Train.
  const puzzlesBefore = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  await page.goto('http://127.0.0.1:8765/#masters');
  await page.waitForSelector('.mcard');
  check((await page.locator('#m-games .mcard').count()) >= 19, 'the Masters page lists the famous games: ' + await page.locator('#m-games .mcard').count());
  await page.waitForFunction(() => !document.querySelector('#m-games .mwait'), null, { timeout: 5000 });
  check(await page.$$eval('#m-games .mboard', (bs) => bs.every((b) => b.querySelectorAll('.ms').length === 64)), 'every Masters card gets its board (drawn a few at a time)');
  for (const name of ['Tal', 'Nezhmetdinov', 'Karpov', 'Kasparov', 'Fischer']) {
    check((await page.locator(`#m-shelves option[value="by:${name}"]`).count()) === 1, `the menu has ${name}'s games`);
  }
  await page.selectOption('#m-shelves', 'by:Tal');
  check((await page.locator('#m-games .mcard').count()) === 2, 'picking Tal shows his two games');
  check(!/\bdue\b|review/i.test(await page.textContent('#view-masters')), 'no due dates or reviews on the Masters page');
  await page.screenshot({ path: '/tmp/e2e-masters.png', fullPage: true });
  await page.selectOption('#m-shelves', 'famous');
  await page.click('.mcard a[href="#masters/reti"]');
  await page.waitForSelector('#m-study:not([hidden]) .mstudy');
  check(/Find the move R\u00e9ti played/.test(await page.textContent('.mstudy .prompt')), 'study asks for Réti\'s move: ' + await page.textContent('.mstudy .prompt'));
  check(/It takes 3 moves/.test(await page.textContent('.mstudy .status')), 'it says how many moves to find');
  check(/sacrifice/.test(await page.textContent('.story-text')), 'the game\'s story is shown');
  await page.click('#m-board [data-sq="a2"]'); await page.click('#m-board [data-sq="a3"]');
  await page.waitForFunction(() => /isn't what R\u00e9ti played/.test(document.querySelector('.mstudy .status')?.textContent || ''));
  check(true, 'a wrong move is rejected');
  for (const [from, to] of [['d3', 'd8'], ['d2', 'g5'], ['g5', 'd8']]) {
    await page.waitForTimeout(800);
    await page.click(`#m-board [data-sq="${from}"]`); await page.click(`#m-board [data-sq="${to}"]`);
  }
  await page.waitForFunction(() => /That's it/.test(document.querySelector('.mstudy .status')?.textContent || ''), null, { timeout: 10000 });
  check(true, 'the queen sacrifice line is found: ' + await page.textContent('.mstudy .status'));
  check(/double check/.test(await page.textContent('.mstudy .explain')), 'the note explains the moment');
  check(await page.isVisible('#m-ex-bar') && await page.isVisible('#m-ex-tools'), 'a found moment opens the analysis board');
  const mLine = await page.locator('#m-ex-tools .ex-line .ex-mv').allTextContents();
  check(mLine.join(' ') === 'Start Qd8+ Kxd8 Bg5+ Kc7 Bd8#', 'its line is the moves just played: ' + mLine.join(' '));
  await page.click('#m-ex-tools [data-nav="first"]');
  check(await page.textContent('#m-ex-tools .ex-mv.on') === 'Start', 'it steps back to the moment\'s position');
  await page.screenshot({ path: '/tmp/e2e-master-solved.png' });
  await page.click('#m-end');
  check(await page.isHidden('#m-ex-tools'), 'the end of the game closes the analysis board');
  check(/R\u00e9ti won\.\s+You found 1 of 1 moments/.test(await page.textContent('.mstudy')), 'the end shows the result and what you found');
  await page.goto('http://127.0.0.1:8765/#masters');
  await page.waitForSelector('.mcard');
  check(/All found/.test(await page.textContent('.mcard:has(a[href="#masters/reti"])')), 'the gallery remembers the game is done');
  const puzzlesAfter = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(puzzlesAfter === puzzlesBefore, 'studying a master game adds nothing to your puzzles');
  // Hint and Show me on another game.
  await page.goto('http://127.0.0.1:8765/#masters/fischer-benko');
  await page.waitForSelector('.mstudy #m-hint');
  await page.click('#m-hint');
  check((await page.locator('#m-board .sq.hint').count()) === 1, 'hint highlights a piece');
  await page.click('#m-show');
  await page.waitForSelector('#m-next', { timeout: 10000 });
  check(/Fischer played 18\. Bxd4/.test(await page.textContent('.mstudy .prompt')), 'show me plays the game move');
  check(await page.isVisible('#m-ex-tools'), 'Show me opens the analysis board too');
  await page.click('#m-next');
  check(await page.isHidden('#m-ex-tools'), 'the next moment closes it');
  check(/Find the move Fischer played/.test(await page.textContent('.mstudy .prompt')), 'next moment: Rf6');
  await page.click('.mstudy .back');
  await page.waitForSelector('.mcard');
  check(/1 of 2 found/.test(await page.textContent('.mcard:has(a[href="#masters/fischer-benko"])')), 'a helped find still counts');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('http://127.0.0.1:8765/#masters/tal-larsen');
  await page.waitForSelector('.mstudy');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'study page fits a phone');
  await page.screenshot({ path: '/tmp/e2e-master-phone.png', fullPage: true });
  await page.setViewportSize({ width: 1200, height: 850 });

  // Every square is the same size, even on empty ranks, and the panel fits the window.
  for (const [w, h] of [[1400, 860], [1120, 700], [900, 1000], [390, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('http://127.0.0.1:8765/#train');
    await page.waitForSelector('#board .sq');
    // Windows' chess glyphs are taller and wider than Linux's; inflate them to mimic that.
    await page.addStyleTag({ content: '.pc { line-height: 1.9 !important; padding: 0 .5em; }' });
    const sizes = await page.$$eval('#board .sq', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    const fits = await page.evaluate(() => document.querySelector('.panel').getBoundingClientRect().right <= innerWidth + 1
      && document.documentElement.scrollWidth <= innerWidth);
    check(Math.max(...sizes) - Math.min(...sizes) <= 1, `${w}x${h}: all 64 squares equal height (${Math.min(...sizes)}-${Math.max(...sizes)}px)`);
    check(fits, `${w}x${h}: panel fits in the window`);
  }

  const mobile = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await mobile.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Never touch the live puzzle-of-the-week database from a test: it answers with no shared puzzles.
  await mobile.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await mobile.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await mobile.goto('http://127.0.0.1:8765/#import');
  await mobile.screenshot({ path: '/tmp/e2e-mobile.png', fullPage: true });
  check(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on a phone');

  // Layout: top menu on desktop, bottom tab bar on phones; every page has the same header.
  for (const [w, h] of [[1400, 860], [390, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const v of ['home', 'train', 'library', 'scorecard', 'analysis', 'openings', 'profile', 'how', 'import', 'masters', 'endgames', 'account']) {
      await page.goto(`http://127.0.0.1:8765/#${v}`);
      await page.waitForTimeout(150);
      const nav = await page.$$eval('.side nav a', (as) => as.filter((a) => a.offsetParent).map((a) => { const r = a.getBoundingClientRect();
        return { top: Math.round(r.top), left: r.left, right: r.right, bottom: r.bottom, w: r.width, on: a.classList.contains('on') }; }));
      const onScreen = nav.every((n) => n.left >= 0 && n.right <= w && n.bottom <= h && n.w > 24);
      // The same four words everywhere: in one row at the top, or along the bottom of a phone.
      const row = nav.length === 4 && onScreen && new Set(nav.map((n) => n.top)).size === 1;
      if (w > 860) check(row && nav.every((n) => n.top >= 0 && n.bottom <= 80), `${w}px ${v}: the header has its four words in one row`);
      else check(row && nav[0].bottom > h - 80, `${w}px ${v}: the four words are along the bottom`);
      check(nav.filter((n) => n.on).length === 1, `${w}px ${v}: exactly one of the four is marked as current`);
      check(await page.locator(`#view-${v} h1`).count() === 1, `${w}px ${v}: page header in place`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}px ${v}: no sideways scroll`);
    }
  }
  // Every other page is one click from one of the pages in the menu.
  await page.setViewportSize({ width: 1400, height: 860 });
  for (const [from, sel, to] of [['practice', 'a[href="#puzzles"]', 'puzzles'], ['puzzles', '#pz-start', 'train'], ['puzzles', 'a[href="#library"]', 'library'], ['puzzles', 'a[href="#survival"]', 'survival'], ['puzzles', 'a[href="#masters"]', 'masters'], ['profile', 'a[href="#scorecard"]', 'scorecard'], ['profile', 'a[href="#clock"]', 'clock'],
    ['analysis', '.head-r a', 'import'], ['lines', '.ol-every a', 'openings'], ['profile', 'a[href="#settings"]', 'settings'], ['settings', 'a[href="#how"]', 'how'], ['profile', 'a[href="#friends"]', 'friends']]) {
    await page.goto(`http://127.0.0.1:8765/#${from}`);
    await page.click(`#view-${from} ${sel}`);
    await page.waitForSelector(`#view-${to}:not([hidden])`);
    check(true, `${from} leads to ${to}`);
  }
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('http://127.0.0.1:8765/#practice');
  await page.click('nav a[data-view="you"]');
  await page.waitForSelector('#view-profile:not([hidden])');
  check((await page.evaluate(() => location.hash)) === '#profile' && await page.isVisible('#view-profile'), 'phone: the bar opens You');
  // The bottom bar must not cover the end of the page on a phone.
  await page.goto('http://127.0.0.1:8765/#import');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const covered = await page.evaluate(() => {
    const bar = document.querySelector('nav').getBoundingClientRect();
    const last = [...document.querySelectorAll('#view-import button, #view-import .how')].at(-1).getBoundingClientRect();
    return last.bottom > bar.top;
  });
  check(!covered, 'bottom bar leaves the end of the page visible');
  // Your puzzles shows the counts.
  await page.setViewportSize({ width: 1400, height: 860 });
  await page.goto('http://127.0.0.1:8765/#library');
  const total = await page.locator('#lib-list .pcard').count();
  check((await page.textContent('#l-stats')).includes(String(total)), 'the Collection says how many puzzles there are');
  if (total > 1) {
    const before = await page.evaluate(() => localStorage.getItem('tactics-trainer.v1'));
    await page.hover('#lib-list .pcard:first-child');
    await page.waitForTimeout(300);
    check(await page.$eval('#lib-list .pcard:first-child .pc-play', (e) => getComputedStyle(e).opacity) > 0.5, 'hovering a card shows Practice');
    await page.click('#lib-list .pcard:first-child .pc-del');
    check((await page.locator('#lib-list .pcard').count()) === total - 1 && (await page.textContent('#l-stats')).includes(String(total - 1)), 'the corner ✕ deletes a puzzle and the count follows');
    await page.evaluate((v) => localStorage.setItem('tactics-trainer.v1', v), before);
    await page.reload();
  }
  const kind = await (async () => {
    await page.setViewportSize({ width: 1400, height: 860 });
    await page.goto('http://127.0.0.1:8765/#train');
    await page.waitForSelector('#puzzle-card .card');
    return page.evaluate(() => ({ chip: document.querySelector('#p-about .chip')?.textContent || '', about: document.querySelector('#p-about').textContent, frame: getComputedStyle(document.querySelector('#puzzle-card .card')).borderTopWidth }));
  })();
  check(!kind.chip && !/missed win|blunder|\d+%/i.test(kind.about) && kind.frame === '0px', 'the puzzle does not say how the position stands, and has no card frame');

  // Today and Train.
  await page.setViewportSize({ width: 1400, height: 860 });
  // Skip needs a second puzzle. Master games used to add one; they now live on their own page.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    const base = Object.values(s.puzzles)[0];
    s.puzzles['extra#1'] = { ...base, id: 'extra#1', gameId: 'extra', opponent: 'Second', attempts: 0, solved: 0, box: 0, last: null };
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
    localStorage.removeItem('tactics-trainer.today'); // as on a new day
  });
  await page.goto('http://127.0.0.1:8765/');
  await page.reload();
  await page.waitForSelector('#home-train .ht-board');
  check(await page.isVisible('#view-home') && await page.$eval('nav a.on', (a) => a.dataset.view) === 'home', 'the site opens on Today');
  check(/^(One|Two|Three|Four|Five|Six|Seven) (moves? to find|left to find|to solve today|left today), TestUser$/.test(await page.textContent('#t-title')), 'Today says how many moves are waiting: ' + await page.textContent('#t-title'));
  check(/About .* minutes?\./.test(await page.textContent('#t-sub')), 'and where they come from: ' + await page.textContent('#t-sub'));
  check(/^(Start|Carry on)$/.test(await page.textContent('#t-acts .btn')) && await page.locator('#view-home .btn').count() === 1, 'there is one main button: ' + await page.textContent('#t-acts .btn'));
  check(/puzzle rating/.test(await page.textContent('#t-stats')) && await page.locator('#t-stats > p').count() <= 2, 'under it only the days in a row and the rating');
  check(await page.locator('#f-due').count() === 0 && await page.locator('#n-due').count() === 0, 'Train has no Due only filter and no due badge');
  const nextLabel = await page.getAttribute('#home-train .ht-board', 'aria-label');
  check(/to play/.test(nextLabel), 'Today shows the next puzzle: ' + nextLabel);
  check(!(await page.textContent('#view-home')).includes(Object.values(JSON.parse(await page.evaluate(() => localStorage.getItem('tactics-trainer.v1'))).puzzles)[0].bestSan), 'Today does not give away an answer');
  check(await page.$eval('#potw', (e) => !!e.closest('#view-puzzles')), 'Move of the day sits on Puzzles');
  const links = await page.$$eval('.side a', (as) => as.map((a) => a.getAttribute('href')));
  check(['#home', '#practice', '#analysis', '#profile'].every((h) => links.includes(h)) && await page.locator('.side nav a').count() === 4, 'the header is four words: ' + links.join());
  await page.setViewportSize({ width: 1440, height: 900 });
  const first = await page.evaluate(() => ['.ht-board', '#t-acts .btn', '#t-stats'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().bottom)));
  check(first.every((b) => b <= 900) && first[1] <= first[0], `Today fits one screen at 1440x900, with Start beside the board (${first.join(', ')}px)`);
  await page.click('#t-acts a.btn.primary');
  await page.waitForSelector('#puzzle-card .card');
  check(await page.evaluate(() => location.hash) === '#train' && await page.isVisible('#view-train'), 'Start opens the first puzzle');
  check(/ of (one|two|three|four|five)$/.test(await page.textContent('#f-name')) && await page.locator('#p-ticks .ticks i').count() >= 1, 'beside the board it says which of today\'s moves this is: ' + await page.textContent('#f-name'));
  check(!/\bdue\b|caught up/i.test(await page.textContent('#view-train')), 'Train page never says due or caught up');
  const boardBottom = await page.$eval('#board', (b) => b.getBoundingClientRect().bottom + scrollY);
  check(boardBottom <= 900, `the whole board is above the fold at 1440x900 (${Math.round(boardBottom)}px)`);
  await page.goto('http://127.0.0.1:8765/#how');
  await page.waitForSelector('#how-body h2');
  const howH = await page.evaluate(() => document.documentElement.scrollHeight);
  check(howH < 1970, `How it works fits in two columns (${howH}px)`);
  await page.goto('http://127.0.0.1:8765/#train');
  await page.waitForSelector('#puzzle-card .say');
  await page.setViewportSize({ width: 1400, height: 860 });
  check(/^Beat \S+$/.test(await page.textContent('#puzzle-card .say')) && /^(White|Black) to move\./.test(await page.textContent('#puzzle-card .status')), 'the big line names the move to beat, the next one who is to move: ' + await page.textContent('#puzzle-card .say'));
  check(await page.$$eval('#view-train .more *', (els) => els.filter((e) => e.offsetWidth > 1 && e.checkVisibility()).length) === 0, 'nothing waits under the buttons before it is solved');
  check(!/\d/.test(await page.textContent('[data-win=train]')) && await page.isHidden('[data-win=train]'), 'the chance stays hidden until the puzzle is over: ' + await page.textContent('[data-win=train]'));
  check(await page.locator('#p-skip').count() === 0, 'the only puzzle left has no Skip: there is nothing to skip to');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    s.puzzles['extra#2'] = { ...s.puzzles['extra#1'], id: 'extra#2', gameId: 'extra2' };
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForSelector('#p-skip');
  const before = await page.getAttribute('#puzzle-card .card', 'data-id');
  await page.click('#p-skip');
  check(await page.isHidden('#p-ex-tools') && await page.isHidden('#p-ex-bar'), 'a new puzzle closes the analysis board');
  await page.waitForTimeout(200);
  const after = await page.getAttribute('#puzzle-card .card', 'data-id');
  check(after !== before, 'Skip loads another puzzle');
  await page.goto('http://127.0.0.1:8765/#home');
  await page.waitForSelector('#t-acts .btn');
  const lounge = await page.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    h1: getComputedStyle(document.getElementById('t-title')).fontFamily,
    yellow: getComputedStyle(document.querySelector('#t-acts .btn')).backgroundColor,
    walnut: getComputedStyle(document.querySelector('.walnut')).backgroundImage,
  }));
  // The Winning Side look: black and white, wide headlines, yellow for the main action, bare boards.
  check(lounge.bg === 'rgb(255, 255, 255)', 'white page background (' + lounge.bg + ')');
  check(/Zalando Sans Expanded/.test(lounge.h1), 'headings use Zalando Sans Expanded');
  check(lounge.yellow === 'rgb(255, 214, 68)', 'the main button is yellow (' + lounge.yellow + ')');
  check(lounge.walnut === 'none', 'board is a flat diagram, no wood gradient');
  for (const w of [1000, 1120, 1240]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.goto('http://127.0.0.1:8765/#train');
    await page.waitForTimeout(150);
    const fit = await page.$$eval('nav a', (as) => as.every((a) => { const r = a.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
    check(fit, `${w}px: all menu items fit in the top bar`);
  }
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('http://127.0.0.1:8765/#home');
  await page.waitForTimeout(150);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: Home has no sideways scroll');
  const phoneHome = await page.evaluate(() => ({ btn: document.querySelector('#t-acts .btn').getBoundingClientRect(), board: document.querySelector('.ht-board').getBoundingClientRect(), stats: document.querySelector('#t-stats').getBoundingClientRect(), nav: document.querySelector('nav').getBoundingClientRect().top }));
  check(phoneHome.btn.bottom < phoneHome.nav && phoneHome.btn.top > phoneHome.board.bottom, 'phone: the board and Start are on the first screen');
  check(phoneHome.btn.width > 300 && phoneHome.stats.height === 0, 'phone: Start is as wide as the page, and the numbers wait until today is done');
  await page.goto('http://127.0.0.1:8765/#train');
  await page.waitForTimeout(150);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: Train does not scroll sideways');

  // Solved puzzles leave Train for the Solved tab; all of them come in a random order.
  await page.setViewportSize({ width: 1280, height: 900 });
  const stash = await page.evaluate(() => localStorage.getItem('tactics-trainer.v1'));
  const solvedIds = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    const base = Object.values(s.puzzles).find((p) => p.category !== 'master');
    const kinds = ['missed_win', 'blunder', 'positional'];
    s.puzzles = {};
    for (let i = 0; i < 30; i++) {
      const id = `mix#${i}`;
      s.puzzles[id] = { ...base, id, gameId: `mix${i}`, category: kinds[i % 3], opponent: `Mix${i}`, date: i, attempts: 0, solved: 0, box: 0 };
    }
    const ids = ['mix#0', 'mix#1', 'mix#2'];
    for (const id of ids) Object.assign(s.puzzles[id], { attempts: 1, solved: 1 });
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
    return ids;
  });
  const totalP = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  await page.goto('http://127.0.0.1:8765/#library');
  await page.reload();
  await page.waitForSelector('[data-cat="solved"]');
  const solvedSoFar = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).filter((p) => p.solved > 0).length);
  check(+(await page.textContent('[data-cat="solved"] b')) === solvedSoFar && +(await page.textContent('[data-cat="all"] b')) === totalP - solvedSoFar,
    `tabs: ${totalP - solvedSoFar} to solve, ${solvedSoFar} solved`);
  const toSolveIds = await page.$$eval('#lib-list [data-go]', (els) => els.map((e) => e.dataset.go));
  check(!toSolveIds.some((id) => solvedIds.includes(id)), 'solved puzzles leave the To solve tab');
  await page.click('[data-cat="solved"]');
  const solvedTabIds = await page.$$eval('#lib-list [data-go]', (els) => els.map((e) => e.dataset.go));
  check(solvedIds.every((id) => solvedTabIds.includes(id)) && solvedTabIds.length === solvedSoFar, 'and show on the Solved tab');
  await page.click(`#lib-list [data-go="${solvedIds[0]}"]`);
  await page.waitForFunction(() => location.hash === '#train');
  check(await page.getAttribute('#puzzle-card .card', 'data-id') === solvedIds[0], 'a solved puzzle can still be played from the Solved tab');
  // Today's moves come in one order; All puzzles in the picker is random.
  const firsts = new Set();
  let sawSolved = false;
  for (let i = 0; i < 6; i++) {
    await page.goto('http://127.0.0.1:8765/#train');
    await page.reload();
    await page.waitForSelector('#puzzle-card .card[data-id]');
    if (!i) check(await page.getAttribute('#puzzle-card .card', 'data-id') === await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.today')).ids[0]), 'Train starts with the first of today\'s moves');
    await page.click('#f-pick summary');
    await page.selectOption('#f-cat', 'all');
    firsts.add(await page.getAttribute('#puzzle-card .card', 'data-id'));
    if (solvedIds.includes(await page.getAttribute('#puzzle-card .card', 'data-id'))) sawSolved = true;
  }
  check(firsts.size >= 2, `All puzzles starts on a random one (${firsts.size} different in 6 visits)`);
  check(!sawSolved, 'Train never offers a solved puzzle');
  for (let i = 0; i < 8; i++) {
    const id = await page.getAttribute('#puzzle-card .card', 'data-id');
    check(!solvedIds.includes(id), `Skip ${i + 1}: still an unsolved puzzle`);
    await page.click('#p-skip');
    await page.waitForFunction((old) => document.querySelector('#puzzle-card .card')?.dataset.id !== old, id);
  }
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    for (const p of Object.values(s.puzzles)) Object.assign(p, { attempts: 1, solved: 1, box: 1, last: Date.now() });
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForSelector('#puzzle-card h2');
  check(/All solved/.test(await page.textContent('#puzzle-card h2')) && /under Solved/.test(await page.textContent('#puzzle-card')), 'when everything is solved, Train says so and points to the Solved tab');
  await page.goto('http://127.0.0.1:8765/#home');
  await page.waitForFunction(() => /You have found every move|One (threat|endgame) to|That's today done/.test(document.querySelector('#view-home').textContent));
  check(true, 'Today has no moves left either: ' + await page.textContent('#t-title'));
  await page.evaluate((v) => localStorage.setItem('tactics-trainer.v1', v), stash);

  // No button or link inside another one (Chrome: "interactive element with disallowed descendants").
  const nestedIn = () => page.evaluate(() => {
    const I = 'a[href],button,summary,input,select,textarea,[tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll(I)].filter((e) => e.querySelector(I)).map((e) => `${e.tagName}.${e.className}`);
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const v of ['home', 'train', 'library', 'scorecard', 'openings', 'weaknesses', 'masters', 'how', 'import', 'export']) {
    await page.goto(`http://127.0.0.1:8765/#${v}`);
    await page.waitForTimeout(250);
    const bad = await nestedIn();
    check(bad.length === 0, `${v}: no button or link nested in another (${bad.join(', ') || 'none'})`);
  }
  const keep = await page.evaluate(() => localStorage.getItem('tactics-trainer.v1'));
  await page.evaluate(() => localStorage.removeItem('tactics-trainer.v1'));
  await page.goto('http://127.0.0.1:8765/#train');
  await page.reload();
  await page.waitForTimeout(300);
  const emptyBad = await nestedIn();
  check(emptyBad.length === 0 && await page.locator('#puzzle-card .starter a[href="#account/link"]').count() === 1, `empty Train: link buttons are plain links (${emptyBad.join(', ') || 'none'})`);
  await page.evaluate((v) => v && localStorage.setItem('tactics-trainer.v1', v), keep);
  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
