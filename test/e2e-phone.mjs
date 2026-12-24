// Browser test at phone size: every page fits the screen, board pages put the board and the
// next step first, fields don't zoom when tapped, and the More menu dims the page.
// Run: node test/e2e-phone.mjs   (needs playwright and Chrome; starts python's http.server on :8774)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8774', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8774/';

const pgn = '[Event "Live Chess"]\n[Site "Chess.com"]\n[White "TestUser"]\n[Black "Rival"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5 0-1';
const archive = 'https://api.chess.com/pub/player/testuser/games/2026/12';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    if (url.includes('/pub/titled/')) return route.fulfill({ json: { players: [] }, headers: { 'access-control-allow-origin': '*' } });
    const body = url.endsWith('/archives') ? { archives: [archive] }
      : { games: [{ url: 'https://www.chess.com/game/live/1', uuid: 'u1', pgn, rules: 'chess', time_class: 'blitz', end_time: 1765900000,
          white: { username: 'TestUser', result: 'resigned' }, black: { username: 'Rival', result: 'win' } }] };
    route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '' }));

  // A game to work with: import one, as a player would.
  await page.goto(URL_ + '#import');
  const depth = await page.evaluate(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); return { d: r('i-depth').width, u: r('i-user').width }; });
  check(Math.abs(depth.d - depth.u) < 2, `the Analysis choice is as wide as the username field (${Math.round(depth.d)} vs ${Math.round(depth.u)})`);
  check(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('i-user')).fontSize)) >= 16, 'fields use 16px text, so tapping one does not zoom the page');
  await page.fill('#i-user', 'TestUser');
  await page.selectOption('#i-depth', 'quick');
  await page.click('#i-go');
  await page.waitForFunction(() => /Done\./.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 90000 });

  // The site as it is online: with accounts.
  await page.unroute('**/js/config.js*');
  await page.reload();

  // Nothing runs off the side of the screen on any page.
  for (const v of ['home', 'train', 'practice', 'profile', 'week', 'friends', 'library', 'scorecard', 'analysis', 'openings', 'weaknesses', 'clock', 'masters', 'endgames', 'finish', 'lines', 'lines/w/e4_e5_Nf3_Nc6_Bb5', 'lines/see-b/e4_c5', 'game/m/opera/9', 'threats', 'survival', 'import', 'account/create', 'account/link', 'account/import', 'settings', 'how']) {
    await page.goto(URL_ + '#' + v);
    await page.waitForTimeout(400);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    check(w <= 360, `#${v} fits a 360px screen (page is ${w}px wide)`);
  }

  // The menu's four words all fit along the bottom, clear of each other, down to the smallest phones.
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto(URL_ + '#endgames');
    await page.waitForTimeout(200);
    const words = await page.$$eval('.side nav a', (as) => as.map((el) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return [b.left, b.right]; }));
    check(words.length === 4 && words[0][0] >= 0 && words[3][1] <= width && words.every((b, i) => !i || b[0] - words[i - 1][1] >= 6), `the menu fits a ${width}px phone: ${words.map((b) => b.map(Math.round).join('-')).join(' ')}`);
  }
  await page.setViewportSize({ width: 360, height: 780 });

  // Train: the board starts near the top, and the puzzle's prompt is on the first screen.
  await page.goto(URL_ + '#train');
  await page.waitForSelector('#p-about .card-top', { state: 'attached' });
  const train = await page.evaluate(() => ({
    board: document.getElementById('board').getBoundingClientRect().top,
    title: document.querySelector('#puzzle-card .title, #puzzle-card h2')?.getBoundingClientRect().bottom,
    nav: document.querySelector('nav').getBoundingClientRect().top,
    h1: getComputedStyle(document.querySelector('#view-train h1')).clipPath,
    tab: document.querySelector('#f-pick summary').getBoundingClientRect().height }));
  check(train.board < 150, `the Train board starts near the top (${Math.round(train.board)}px)`);
  check(train.title && train.title < train.nav, `"White to move" shows above the tab bar without scrolling (${Math.round(train.title)} < ${Math.round(train.nav)})`);
  check(train.h1 === 'inset(50%)', 'the Train title is kept for screen readers only');
  check(train.tab >= 40, `the picker is at least 40px tall (${train.tab}px)`);
  await page.click('#f-pick summary');
  const tabs = await page.$$eval('.pick-box :is(button, select, a)', (els) => els.map((e) => e.getBoundingClientRect()).map((r) => r.height >= 40 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight));
  check(tabs.length === 5 && tabs.every(Boolean), 'it opens on the screen, with everything at least 40px tall');
  await page.keyboard.press('Escape');
  check(await page.isHidden('.pick-box'), 'Escape closes it');
  const boardW = await page.evaluate(() => document.getElementById('board').getBoundingClientRect().width);
  check(boardW >= 320, `the board is nearly as wide as the screen (${Math.round(boardW)}px of 360)`);

  // The end of the puzzle: Next puzzle is on the first screen, under the board.
  await page.click('#p-show');
  await page.waitForSelector('#p-next');
  check(await page.evaluate(() => document.getElementById('p-next').getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top), 'Next puzzle is on the first screen');
  await page.waitForFunction(() => (document.querySelector('#puzzle-card .coach')?.textContent || '').length > 20, null, { timeout: 30000 });
  await page.waitForTimeout(700); // the text slides into view
  await page.evaluate(async () => { scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 200)); });
  check(await page.evaluate(() => { const c = document.querySelector('#puzzle-card .coach').getBoundingClientRect(); return c.bottom <= document.getElementById('p-next').getBoundingClientRect().top && c.top >= 0 && c.right <= innerWidth; }), 'scrolled down, why the move is best is whole above it: ' + await page.textContent('#puzzle-card .coach'));
  if (process.env.SHOT_COACH) await page.screenshot({ path: process.env.SHOT_COACH, fullPage: true });
  check(await page.evaluate(() => [...document.querySelectorAll('#view-train .train button')].filter((b) => b.checkVisibility() && b.offsetWidth > 1 && !b.matches('.cm')).every((b) => b.getBoundingClientRect().height >= 44)), 'every button on Train is at least 44px tall (moves inside a sentence are text)');

  // Your puzzles: the search box has the plain one-pixel border, and fills the row.
  await page.goto(URL_ + '#library');
  const q = await page.evaluate(() => { const i = document.getElementById('l-q'); const cs = getComputedStyle(i);
    return { border: cs.borderTopWidth + ' ' + cs.borderTopStyle, w: i.getBoundingClientRect().width }; });
  check(q.border === '2px solid', `the search box has the same 2px border as the other fields, not the sunken one (${q.border})`);
  check(q.w >= 320, `the search box fills the row (${Math.round(q.w)}px)`);

  // Openings: "Playing as" has its own row, so "White and Black" is not cut off.
  await page.goto(URL_ + '#openings');
  const op = await page.evaluate(() => { const s = document.getElementById('o-color'); return { w: s.getBoundingClientRect().width, sw: s.scrollWidth }; });
  check(op.w > 300, `"Playing as" spans the row (${Math.round(op.w)}px)`);

  check(await page.$$eval('.op-filters .lb', (els) => els.length === 3 && els.every((e) => e.offsetWidth <= 1 && e.textContent.trim())), 'the labels of the three choices are there for screen readers only');

  // Page tops: short enough that the page itself starts in the top part of the screen (an iPhone with Safari's bars showing).
  const line = (sel) => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim());
  await page.setViewportSize({ width: 393, height: 659 });
  for (const [view, most] of [['library', 180], ['scorecard', 260], ['openings', 250], ['analysis', 190], ['friends', 176], ['masters', 170], ['finish', 190], ['lines', 160], ['threats', 215], ['import', 170], ['how', 170]]) {
    await page.goto(URL_ + '#' + view);
    await page.waitForSelector(`#view-${view} > .head`);
    await page.waitForTimeout(250);
    const top = await page.$eval(`#view-${view} > .head`, (e) => Math.round(e.getBoundingClientRect().bottom + scrollY));
    // Even after an opening was played out and left: the site's name comes back, and the title is below it.
    check(await page.evaluate((v) => { const s = document.querySelector('.side').getBoundingClientRect(); return s.height > 40 && document.querySelector(`#view-${v} > .head h1`).getBoundingClientRect().top >= s.bottom; }, view), `#${view} keeps the site's name, and its title is whole`);
    check(top > 60 && top <= most, `the top of #${view} is short (${top}px, at most ${most})`);
  }
  await page.goto(URL_ + '#library');
  check(await page.isHidden('#l-stats') && /To solve\s*\d/.test(await line('#lib-summary')), 'Browse puzzles: the counts are on the kinds, not twice');
  await page.goto(URL_ + '#lines');
  check(await line('#view-lines .lede') === 'Learn an opening, then play your side.', 'a phone gets the short line');
  await page.goto(URL_ + '#scorecard');
  check((await line('#sc-title')).length > 0 && (await line('#sc-sub')).length > 0, 'Tactics says what it found: ' + await line('#sc-title'));
  // Every choice can be read whole on a narrow phone, and the filters share a row.
  await page.setViewportSize({ width: 360, height: 780 });
  const cut = await page.$$eval('#sc-color, #sc-tc', (els) => els.map((e) => { const c = e.cloneNode(true); c.style.cssText = 'width:auto;position:absolute;visibility:hidden'; e.after(c); const need = c.offsetWidth; c.remove(); return Math.round(e.offsetWidth - need); }));
  check(cut.every((d) => d >= -1), `neither choice on Tactics score is cut off (${cut.join(', ')}px to spare)`);
  check(await page.evaluate(() => document.getElementById('sc-color').getBoundingClientRect().top === document.getElementById('sc-tc').getBoundingClientRect().top), 'the two choices share a row');
  // A computer keeps the whole line and the numbers.
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(URL_ + '#lines');
  check(/^Learn an opening move by move/.test(await line('#view-lines .lede')) && !/then play your side\.$/.test(await line('#view-lines .lede')), 'a computer gets the long line only');
  await page.goto(URL_ + '#library');
  check(await page.isVisible('#l-stats'), 'and the numbers on Browse puzzles');
  await page.setViewportSize({ width: 360, height: 780 });

  // Analysis: the picker is one column; reviewing, the board comes right under the title.
  await page.goto(URL_ + '#analysis');
  await page.waitForSelector('.rv-pick');
  const cols = await page.evaluate(() => new Set([...document.querySelectorAll('.rv-pick > *')].filter((e) => e.offsetWidth).map((e) => Math.round(e.getBoundingClientRect().left))).size);
  check(cols === 1, 'the Analysis picker is one column on a phone');
  // The import above already said who you are: your games are listed without typing a name.
  await page.waitForSelector('[data-recent="0"]');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.click('[data-recent="0"]');
  await page.waitForSelector('#rv-main:not([hidden])');
  await page.waitForSelector('.rv-puzzles, .rv-none', { state: 'attached', timeout: 90000 });
  const rv = await page.evaluate(() => ({
    lede: getComputedStyle(document.querySelector('#view-analysis .head')).display,
    board: document.getElementById('rv-board').getBoundingClientRect().top,
    move: document.querySelector('.rv-say .rv-move, .rv-say .rv-solve')?.getBoundingClientRect().top,
    accs: document.querySelector('.rv-card .rv-accs').getBoundingClientRect().top,
    nav: [...document.querySelectorAll('#rv-nav button')].map((b) => b.getBoundingClientRect().bottom) }));
  check(rv.lede === 'none', 'the long Analysis intro is hidden while reviewing on a phone');
  check(rv.board < 90, `the analysis board starts right under the title (${Math.round(rv.board)}px)`);
  check(rv.move < rv.accs, 'the note on the current move comes before the accuracy tiles');
  check(new Set(rv.nav.map(Math.round)).size === 1, 'the move buttons sit on one row');

  // Endgames: the next one fills the first screen, down to its button.
  await page.goto(URL_ + '#endgames');
  await page.waitForSelector('#eg-hero .btn');
  const eh = await page.evaluate(() => ({ board: document.querySelector('.eh-board .mini').getBoundingClientRect(),
    btn: document.querySelector('#eg-hero .btn').getBoundingClientRect().bottom, nav: document.querySelector('nav').getBoundingClientRect().top, w: innerWidth }));
  check(eh.board.width > 0.7 * eh.w && eh.btn < eh.nav, `the next endgame and its button are on the first screen (board ${Math.round(eh.board.width)}px, button ends at ${Math.round(eh.btn)}px)`);

  // Endgames: playing one starts with the board, and Hint shows before the intro story.
  await page.goto(URL_ + '#endgames/two-rooks'); // not the one today's session is at
  await page.waitForSelector('#eg-hint');
  const eg = await page.evaluate(() => ({
    board: document.getElementById('eg-board').getBoundingClientRect().top,
    hint: document.getElementById('eg-hint').getBoundingClientRect(),
    story: document.querySelector('#eg-more').getBoundingClientRect().top,
    win: document.querySelector('[data-win=endgames]').getBoundingClientRect().bottom,
    nav: document.querySelector('nav').getBoundingClientRect().top }));
  check(eg.board <= 110 && eg.win <= eg.board, `the endgame board is near the top of the screen, under your chances and the title (${Math.round(eg.board)}px)`);
  check(eg.hint.bottom < eg.nav, 'the Hint button is on the first screen');
  check(eg.hint.top < eg.story, 'the buttons come before the intro story');

  // Masters: the same for a famous game.
  await page.goto(URL_ + '#masters');
  await page.locator('#m-games .mcard-link').nth(12).scrollIntoViewIfNeeded();
  check(await page.evaluate(() => scrollY) > 500, 'scrolled down the Masters list');
  await page.locator('#m-games .mcard-link').nth(12).click();
  await page.waitForSelector('#m-hint');
  const ms = await page.evaluate(() => ({ board: document.getElementById('m-board').getBoundingClientRect().top,
    hint: document.getElementById('m-hint').getBoundingClientRect().bottom, nav: document.querySelector('nav').getBoundingClientRect().top }));
  check(ms.board <= 110 && ms.hint < ms.nav, `a master game starts with the board and the Hint button on screen (${Math.round(ms.board)}, ${Math.round(ms.hint)})`);

  // An iPhone in Safari with its toolbars showing, and the smallest one: what you need to go on is on the first screen.
  const shown = (sels) => page.evaluate((list) => {
    const nav = document.querySelector('nav').getBoundingClientRect().top;
    return list.map((s) => [s, document.querySelector(s)?.getBoundingClientRect()]).filter(([, r]) => !r || !r.width || r.top < 0 || r.bottom > nav + 1).map(([s, r]) => `${s} ${r ? Math.round(r.bottom) : 'missing'} (menu at ${Math.round(nav)})`);
  }, sels);
  for (const [width, height] of [[393, 659], [375, 553]]) {
    await page.setViewportSize({ width, height });
    const fits = async (what, sels) => { const off = await shown(sels); check(!off.length, `${width}x${height}: ${what}${off.length ? ': ' + off.join(', ') : ''}`); };
    await page.goto(URL_ + '#home'); await page.waitForSelector('#t-acts .btn');
    await fits('Today shows its board and Start', ['#home-train .mini', '#t-acts .btn']);
    await page.goto(URL_ + '#train'); await page.waitForSelector('#p-hint, #p-next');
    if (await page.locator('#p-next').count()) await page.click('#p-retry');
    await fits('Puzzles shows the board, whose move it is and the buttons', ['#board', '#puzzle-card h2', '#puzzle-card .status', '#p-hint', '#p-show']);
    const seen = await page.evaluate(() => { const b = document.querySelector('#view-train .set-line .fb'); return getComputedStyle(b).color; });
    check(seen === 'rgb(255, 255, 255)', `${width}x${height}: the feedback button beside the board can be seen (${seen})`);
    await page.goto(URL_ + '#endgames/queen-mate'); await page.waitForSelector('#eg-hint');
    await fits("today's endgame shows its place in the day, the board and its buttons", ['#eg-day', '#eg-board', '#eg-say .say', '#eg-hint', '#eg-again']);
    await page.goto(URL_ + '#endgames/two-rooks'); await page.waitForFunction(() => /rook/i.test(document.getElementById('eg-about').textContent));
    await fits('another endgame shows the board, its buttons and the way back', ['#eg-play .back', '#eg-board', '#eg-say .say', '#eg-hint', '#eg-again']);
    await page.goto(URL_ + '#endgames'); await page.waitForSelector('#eg-hero .btn');
    await fits('Endgames shows the next one and its button', ['.eh-board .mini', '#eg-hero .btn']);
    await page.goto(URL_ + '#survival'); await page.waitForSelector('#sv-start');
    await fits('Survival shows its board and Start a run', ['#sv-board', '#sv-start']);
    await page.goto(URL_ + '#masters'); await page.locator('#m-games .mcard-link').first().click(); await page.waitForSelector('#m-hint');
    await fits('a master game shows the board and its buttons', ['#m-board', '#m-say .say', '#m-hint']);
  }
  const words = await page.$$eval('.side nav a', (as) => as.map((a) => Math.round(a.getBoundingClientRect().width)));
  check(Math.max(...words) - Math.min(...words) <= 1, 'the four words of the menu have equal room: ' + words);

  // The strip around the clock has the color the page starts with.
  await page.setViewportSize({ width: 393, height: 659 });
  const strip = async (h) => { await page.goto(URL_ + '#' + h); await page.waitForTimeout(300); return page.evaluate(() => [getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name=theme-color]').content]); };
  check((await strip('openings')).every((c) => c === 'rgb(8, 8, 11)') && (await strip('library')).every((c) => c === 'rgb(8, 8, 11)') && (await strip('practice')).every((c) => c === 'rgb(8, 8, 11)'), 'the strip around the clock follows the page: black over a black header');

  // Browse puzzles: Delete is off the board, and big enough; the kinds are one row.
  await page.goto(URL_ + '#library'); await page.waitForSelector('.pc-del');
  const del = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { d: r('.pc-del'), b: r('.pc-board'), tabs: new Set([...document.querySelectorAll('#lib-summary .tab')].map((t) => t.getBoundingClientRect().top)).size }; });
  check(del.d.top >= del.b.bottom && del.d.height >= 44 && del.tabs === 1, `Delete is under the board (${Math.round(del.d.top)} > ${Math.round(del.b.bottom)}), and the kinds are one row`);
  for (const v of ['library', 'scorecard', 'openings', 'profile', 'settings', 'friends']) {
    await page.goto(URL_ + '#' + v); await page.waitForTimeout(400);
    const small = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && !e.closest('.mini, svg, .sr, .wk-badge, th, .rv-mark, .seg, .back, .sw-icon') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13.5).map((e) => e.className + ':' + e.textContent.trim().slice(0, 20)));
    check(!small.length, `#${v}: no small print on a phone${small.length ? ': ' + [...new Set(small)].slice(0, 5).join(' | ') : ''}`);
  }

  // On its side: the board on the left, the words and the buttons beside it.
  await page.setViewportSize({ width: 734, height: 340 });
  await page.goto(URL_ + '#endgames/queen-mate'); await page.waitForSelector('#eg-hint');
  const side = await page.evaluate(() => ({ b: document.getElementById('eg-board').getBoundingClientRect(), h: document.getElementById('eg-hint').getBoundingClientRect(), nav: document.querySelector('nav').getBoundingClientRect().top, w: document.documentElement.scrollWidth }));
  check(side.b.bottom <= side.nav && side.b.width > 250 && side.h.left > side.b.right && side.h.bottom <= side.nav && side.w <= 734, `a phone on its side: the whole board, and the buttons beside it (${Math.round(side.b.width)}px, ${Math.round(side.h.left)})`);

  // Desktop is untouched: the full board frame and the Train title are still there.
  const deskPage = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  await deskPage.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await deskPage.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await deskPage.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await deskPage.goto(URL_ + '#train');
  await deskPage.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), await page.evaluate(() => localStorage.getItem('tactics-trainer.v1')));
  await deskPage.reload();
  await deskPage.waitForSelector('#puzzle-card .card');
  const desk = await deskPage.evaluate(() => { const w = getComputedStyle(document.querySelector('#view-train .walnut'));
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { border: w.borderTopWidth, outline: w.outlineStyle, pick: r('#f-pick summary'), board: r('#board'), card: r('#puzzle-card'), say: r('#puzzle-card .say') }; });
  check(desk.border === '0px' && desk.outline === 'none', `desktop: the board has no frame (${desk.border}, ${desk.outline})`);
  check(desk.pick.right < desk.board.left && desk.pick.top - desk.board.top < 60, 'desktop: the picker is left of the board, at the top');
  check(desk.board.left - desk.card.right > 0 && desk.board.left - desk.card.right <= 90, `desktop: whose move it is stands right beside the board (${Math.round(desk.board.left - desk.card.right)}px)`);
  check(desk.say.top > desk.board.top + desk.board.height * .35 && desk.say.bottom < desk.board.top + desk.board.height * .85, 'desktop: near the middle and not at the bottom: ' + [desk.say.top, desk.say.bottom, desk.board.top, desk.board.height].map(Math.round));

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All phone checks passed.' : 'Some phone checks FAILED.');
process.exit(ok ? 0 : 1);
