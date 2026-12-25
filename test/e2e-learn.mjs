// Browser test: the opening lessons in Opening practice. Picking a setup of the Sicilian, finding its
// moves, sidelines, the master games you follow, and playing a lesson from memory. It uses the site's own
// master moves; Lichess is mocked.
// Run: node test/e2e-learn.mjs   (needs playwright and Chrome; starts python's http.server on :8907)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { lessonAt, lessonsOf, openingAt, openings, loadLessons, yourMoves, learnHref } from '../js/opening-lessons.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8907', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8907/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

await loadLessons();
const sicilian = openingAt('sicilian'), keys = lessonsOf(sicilian);
const najdorf = lessonAt('sicilian.najdorf');
// Every game Lichess is asked for goes the way of the Najdorf lesson.
const PGN = (() => { const c = new Chess(); najdorf.moves.forEach((m) => c.move(m)); return `[White "Alpha, Ana"]\n[Black "Beta, Bo"]\n[Result "1-0"]\n[Date "2024.05.01"]\n[BroadcastName "Test Cup"]\n\n${c.pgn().replace(/^\[.*\]\s*/gm, '').replace(/\s\*$/, '')} 1-0`; })();

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(viewport, more = {}) {
  const ctx = await browser.newContext({ viewport, ...more });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('https://api.chess.com/**', (r) => r.fulfill({ json: { players: [] }, headers: { 'access-control-allow-origin': '*' } }));
  await page.route('https://lichess.org/**', (r) => r.fulfill({ status: 200, body: PGN, headers: { 'access-control-allow-origin': '*' } }));
  return { page, errors };
}
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const text = (page, sel) => page.textContent(sel).then((t) => t.replace(/\s+/g, ' ').trim());
const says = (page, re, ms = 8000) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#view-lines').textContent.replace(/\s+/g, ' ')), re.source, { timeout: ms });
const head = (page) => text(page, '#ol-say .say');
const hash = (page) => page.evaluate(() => location.hash);
const piece = (page, sq) => page.$eval(`#ol-board [data-sq="${sq}"]`, (e) => e.querySelector('.pc')?.classList[1] || '');
const go = (page, key, step) => page.evaluate((h) => { location.hash = h; }, learnHref(key, step));
const drag = async (page, uci) => { await page.click(`#ol-board [data-sq="${uci.slice(0, 2)}"]`); await page.click(`#ol-board [data-sq="${uci.slice(2, 4)}"]`); };
const yourTurn = (page) => page.waitForFunction(() => document.querySelector('#ol-say .say')?.textContent === 'Your move');
// The words beside the board that the edge between the halves cuts through, once it has come to rest.
const cut = async (page) => {
  await page.waitForTimeout(1200);
  return page.evaluate(() => {
    const edge = document.querySelector('.winbar i').getBoundingClientRect().top, out = [];
    const walk = document.createTreeWalker(document.querySelector('.view:not([hidden]) .say-col'), NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n; (n = walk.nextNode());) {
      if (!n.data.trim()) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1 && edge > r.top + r.height * .12 && edge < r.bottom - r.height * .12) out.push(n.data.trim());
    }
    return out;
  });
};
const atStep = async (page) => +((await hash(page)).split('~')[1] || 0);
const dark = (page, n, sel) => page.evaluate(([a, b]) => { const r = (q) => document.querySelector(`${b} [data-sq="${q}"]`).getBoundingClientRect().top; return r('a8') > r('a1'); }, [n, sel]);
// Plays the rest of a lesson from memory, without a mistake.
async function playOut(page, key, from = 0) {
  for (const m of yourMoves(lessonAt(key)).slice(from)) { await yourTurn(page); await drag(page, m.uci); }
  await page.waitForFunction(() => /by heart|from memory$/.test(document.querySelector('#ol-say .say').textContent));
}

try {
  const { page, errors } = await open({ width: 1440, height: 900 }, { deviceScaleFactor: process.env.SHOTS ? 2 : 1 });

  /* ---------- The way in, and picking a setup ---------- */
  await page.goto(URL_ + '#lines');
  await page.waitForSelector('.ll-in');
  check(await page.$eval('#ol-gallery', (g) => !!(g.querySelector('.ll-in').compareDocumentPosition(g.querySelector('.ol-card')) & 4)), 'Opening practice starts with learning the Sicilian');
  check(await text(page, '.ll-in .btn') === 'Start learning' && await page.locator('.ll-in').count() === 1, 'with one button to start');
  check(await page.locator('a.ol-card[href*="/learn/"]').count() === openings.length, 'and every opening on the page leads to its own lessons');
  await shot(page, 'opening-practice');
  await page.click('.ll-in .btn');
  await page.waitForSelector('.ll-plan li');
  check(await hash(page) === '#lines/learn/sicilian', 'the page of the opening has an address');
  const setups = () => page.$$eval('.ll-setups .ll-name b', (b) => b.map((x) => x.textContent).join());
  const plan = () => page.$$eval('.ll-plan li .ll-what > b', (b) => b.map((x) => x.textContent));
  check(await setups() === 'Four Knights,Najdorf,Dragon,Sveshnikov,Taimanov,Classical,Kan' && await page.getAttribute('.ll-setups [aria-pressed=true]', 'data-setup') === 'four-knights', 'seven setups to pick from by their picture, the easiest one picked');
  const wide = await page.$$eval('.ll-setups .ll-pic', (b) => b.map((x) => x.getBoundingClientRect().width));
  check(await page.$$eval('.ll-setups em', (e) => e.map((x) => `${x.textContent} ${x.closest('button').dataset.setup}`).join()) === 'Start here four-knights' && wide.slice(1).every((w) => w < wide[0] / 2), 'it says Start here, and is at least twice as big as the others');
  check(await page.getAttribute('.ll-plan .txt', 'href') === '#lines/b/e4_c5', 'practicing against masters\' replies is one click away');
  await page.click('[data-setup=najdorf]');
  check((await plan()).join() === 'The first moves,Najdorf,Bb5+ against d6,2. Nc3,2. c3,Grand Prix Attack,2. d4', 'and the lessons that setup needs: ' + (await plan()).join(', '));
  const bars = await page.$$eval('.ll-bar', (b) => b.map((x) => x.textContent.trim()));
  check(bars[0] === '100%' && bars[1] === '62%' && bars.at(-1) === 'Under 1%', 'with how many master games go that way: ' + bars.join(', '));
  const inBars = await page.$$eval('.ll-bar', (b) => b.every((x) => { const t = x.querySelector('i').textContent ? x.querySelector('i') : x.querySelector('em'), r = document.createRange(); r.selectNodeContents(t); const a = r.getBoundingClientRect(), o = x.getBoundingClientRect(), w = x.querySelector('i').getBoundingClientRect(); return a.left > o.left && a.right < o.right && (t.tagName === 'I' ? a.right < w.right : a.left > w.right); }));
  check(inBars, 'each number stands on one side of its bar');
  await page.click('[data-setup=sveshnikov]');
  check((await plan())[2] === 'Bb5 against Nc6' && await page.evaluate(() => document.activeElement.dataset.setup) === 'sveshnikov', 'another setup brings another plan, and keeps the keyboard');
  await page.click('[data-setup=kan]');
  await page.reload();
  await page.waitForSelector('.ll-plan li');
  check(await page.locator('[data-setup=kan][aria-pressed=true]').count() === 1, 'the one you pick is kept');
  await page.click('[data-setup=najdorf]');
  await shot(page, 'pick-a-setup');

  /* ---------- Playing along ---------- */
  await page.click('.ll-plan .btn');
  await yourTurn(page);
  check(await hash(page) === '#lines/learn/sicilian.basics' && await text(page, '#ol-panel .back') === 'Sicilian Defense', 'the plan starts with the first moves, with the way back');
  check(await dark(page, 0, '#ol-board') && await piece(page, 'e4') === 'wP' && await piece(page, 'c7') === 'bP', 'White has moved, the board is seen from Black\'s side, and it is your turn');
  check(/Guard d4 from the side/.test(await text(page, '#ol-say p b')) && !/c5/.test(await text(page, '#ol-say')), 'the page says what to look for, not the move');
  check(await page.locator('.ll-moves li').count() === 1 && await page.locator('.ll-moves i').count() === 1, 'the list has an empty box for it');
  await drag(page, 'c7c5');
  await page.waitForSelector('#ll-next');
  check(await head(page) === 'Yes, 1... c5' && (await text(page, '#ol-say p')).length > 40, 'found: it says what your move did');
  await page.click('#ll-next');
  await yourTurn(page);
  check(await atStep(page) === 1 && await piece(page, 'f3') === 'wN', 'Next plays White\'s move, and the address follows');

  await go(page, 'sicilian.najdorf', 1);
  await yourTurn(page);
  await says(page, /You're following [\d,]+ master games/);
  await page.waitForSelector('.ol-follow li a');
  const named = await page.locator('.ol-follow li').count();
  check(named >= 1 && named <= 3, `it says how many master games you follow and names ${named}`);
  check(await page.locator('.ll-forks li').count() === 2 && /\d+%/.test(await text(page, '.ll-forks')), 'White\'s other moves are offered where they come up, with how often masters choose them');
  await page.waitForFunction(() => /\d%/.test(document.querySelector('.win-now[data-win=lines]').innerText));
  check(!(await cut(page)).length, 'the edge between the halves goes through none of the words');
  await shot(page, 'your-move');
  await page.click('#ll-hint');
  check(await page.$$eval('#ol-board .hint', (h) => h.map((x) => x.dataset.sq).join()) === 'e7', 'Hint marks the piece, not where it goes');

  await drag(page, 'b7b5');
  await says(page, /Not b5/);
  check(await page.locator('#ol-board .tried').count() === 1 && await piece(page, 'b5') === 'bP', 'a move that isn\'t it stays on the board, marked');
  await says(page, /takes \d+% off your winning chances.*White's best answer is \w+/, 30000);
  check(!/e5/.test(await text(page, '#ol-say')), 'it says what it costs and what White answers, without the solution: ' + await text(page, '#ol-say p'));
  check(/Take space in the center/.test(await text(page, '#ol-say')), 'and the idea is still there');
  check(!(await cut(page)).length, 'the edge stays out of these words too');
  await shot(page, 'a-miss');
  await page.click('#ll-try');
  await yourTurn(page);
  check(await piece(page, 'b7') === 'bP', 'Try again takes it back');
  await drag(page, 'e7e6');
  await says(page, /e6 is good too.*Masters play it in \d+% of games here\. This lesson goes another way\./);
  check(true, 'another good move is not called a mistake');
  await page.click('#ll-try');
  await drag(page, 'e7e5');
  await page.waitForSelector('#ll-next');
  check(await head(page) === 'Yes, 6... e5', 'and then the right one');
  await page.waitForTimeout(700);
  await shot(page, 'found');

  /* ---------- Back and forth ---------- */
  await page.keyboard.press('ArrowRight');
  await yourTurn(page);
  check(await atStep(page) === 2 && await piece(page, 'b3') === 'wN', 'the right arrow key goes on');
  await page.keyboard.press('ArrowRight');
  check(await atStep(page) === 2, 'but not past a move you have to find');
  await page.keyboard.press('ArrowLeft');
  check(await atStep(page) === 1 && await piece(page, 'e5') === 'bP', 'the left one goes back to your last move');
  await page.keyboard.press('ArrowLeft');
  await yourTurn(page);
  check(await piece(page, 'e5') === '' && await piece(page, 'e3') === 'wB', 'and then to before it');
  await page.click('#ll-show');
  await page.waitForSelector('#ll-next');
  check(await head(page) === '6... e5' && await piece(page, 'e5') === 'bP', 'Show me plays the move for you');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight');
  await yourTurn(page);
  await page.waitForTimeout(700);
  check(await atStep(page) === 2 && await piece(page, 'b3') === 'wN' && await piece(page, 'd4') === '', 'quick steps back and forth end on the right position');

  /* ---------- A sideline ---------- */
  await go(page, 'sicilian.najdorf', 1);
  await page.click('.ll-forks a[href*="bg5"]');
  await page.waitForFunction(() => document.querySelector('#ol-board [data-sq="g5"] .wB'));
  await yourTurn(page);
  check(/sicilian\.najdorf\.bg5$/.test(await hash(page)) && await piece(page, 'g5') === 'wB', 'a sideline is a short lesson of its own, from White\'s other move');
  while (!await page.locator('#ll-play').count()) { await yourTurn(page); await page.click('#ll-show'); await page.click('#ll-next'); await page.waitForSelector('#ll-play, #ll-hint:not([disabled])'); }
  await page.click('#ol-say a.txt');
  await yourTurn(page);
  check(/sicilian\.najdorf~1$/.test(await hash(page)) && await piece(page, 'e3') === 'wB', 'and leads back to where you left the main line');

  /* ---------- A master game, and back ---------- */
  await drag(page, 'e7e5');
  await page.waitForSelector('#ll-next');
  await page.waitForSelector('.ol-follow li a');
  const here = await page.evaluate(() => document.querySelector('#ol-say').innerText);
  await page.click('.ol-follow li a');
  await page.waitForSelector('#gm-list .rv-mv', { timeout: 15000 });
  check(await dark(page, 0, '#gm-board'), 'a game from a lesson opens on this site, from Black\'s side');
  await page.click('#gm-back');
  await page.waitForSelector('#view-lines:not([hidden]) #ll-next');
  check(/~1$/.test(await hash(page)) && await page.evaluate(() => document.querySelector('#ol-say').innerText) === here, 'Back returns to the move you left');

  /* ---------- From memory ---------- */
  while (!await page.locator('#ll-play').count()) { await page.click('#ll-next'); await page.waitForSelector('#ll-play, #ll-hint:not([disabled])'); if (await page.locator('#ll-hint').count()) await page.click('#ll-show'); }
  check(await head(page) === 'What to play for' && await text(page, '#ol-say .btn.primary') === 'Play it from memory', 'the lesson ends with what to play for, and playing it from memory');
  check(await page.locator('.ll-src a').count() > 0 && /Next: Bb5\+ against d6/.test(await text(page, '#ol-say')), 'credits where to learn more, and names the next lesson of your plan');
  await page.waitForTimeout(600);
  await shot(page, 'end-of-lesson');
  await page.click('#ll-play');
  await yourTurn(page);
  check(!await page.locator('.ll-src').count() && !await page.locator('.ll-forks').count() && !/a6|Keep White/.test(await text(page, '#ol-panel')), 'from memory, the page keeps the move and the idea to itself');
  await drag(page, 'h7h5');
  await says(page, /Not h5/);
  await page.click('#ll-try');
  await drag(page, 'g7g6'); // the Dragon
  await says(page, /g6 is good too/);
  await page.click('#ll-try');
  await page.click('#ll-show');
  await says(page, /The move is a6/);
  check(await page.isDisabled('#ll-show'), 'Show me says it, and you play it');
  await drag(page, 'a7a6');
  await says(page, /move 2 of 8/);
  await yourTurn(page);
  check(await piece(page, 'e3') === 'wB', 'the right move is played, and White answers with the lesson\'s move');
  await shot(page, 'from-memory');

  // Away to another page and back in the middle of it.
  await page.waitForSelector('.ol-follow li a');
  await page.click('.ol-follow li a');
  await page.waitForSelector('#gm-list .rv-mv', { timeout: 15000 });
  await page.click('#gm-back');
  await yourTurn(page);
  check(/move 2 of 8/.test(await text(page, '#ol-panel')) && await piece(page, 'e3') === 'wB', 'coming back from a game goes on in the middle of it');

  await playOut(page, najdorf.key, 1);
  check(await head(page) === '7 of 8 from memory' && await text(page, '#ol-say .btn.primary') === 'Play it once more', 'at the end it counts what you knew');
  await page.click('#ll-play');
  await playOut(page, najdorf.key);
  check(await head(page) === 'You know it by heart', 'a run without a mistake says so');
  { const c = await cut(page); check(!c.length, 'and the edge leaves the words alone at the end: ' + (c.join() || 'yes')); }
  await shot(page, 'by-heart');
  await page.click('#ol-panel .back');
  await page.waitForSelector('.ll-plan li');
  const row = '.ll-plan li:has(a[href$="sicilian.najdorf"]) .ll-did';
  check(await text(page, row) === 'Known by heart' && await text(page, '.ll-plan .btn') === 'Start with the first moves', 'and the plan remembers it');
  await page.goto(URL_ + '#lines');
  await page.reload();
  await page.waitForSelector('.ll-in');
  check(await text(page, '.ll-in .btn') === 'Go on learning' && /1 of 7 done/.test(await text(page, '.ll-in')), 'so does Opening practice, after a reload');

  /* ---------- Next to the practice that was there ---------- */
  await page.goto(URL_ + '#lines/b/e4_c5');
  await yourTurn(page).catch(() => {});
  await says(page, /Your move/);
  check(await text(page, '#ol-panel .back') === 'All openings', 'practicing against masters\' replies still leads back to all openings');
  await page.keyboard.press('ArrowRight');
  check(!/learn/.test(await hash(page)), 'and the lesson\'s keys leave it alone');
  await page.goto(URL_ + '#lines/learn/sicilian.nonsense');
  await page.waitForSelector('.ll-plan li');
  check(true, 'an address without a lesson shows the setups');

  // An unsolved puzzle in a position of the lesson: the games' names could give it away.
  await page.evaluate(async (fen) => {
    const store = await import('./js/store.js');
    store.addPuzzle({ id: 'test:asked', gameId: 'x', site: 'Chess.com', category: 'blunder', fen, solution: ['a7a6'], bestSan: 'a6', playedSan: 'h5', userColor: 'b', bestWin: 55, playedWin: 30, moveNo: 5, themes: [] });
  }, najdorf.steps[0].fen);
  await go(page, 'sicilian.najdorf', 0);
  await yourTurn(page);
  await page.waitForTimeout(500);
  check(await page.locator('.ol-follow').count() === 1 && await page.locator('.ol-follow a').count() === 0, 'in the position of a puzzle you have not solved, the games are counted but not named');

  // Every lesson and sideline goes through to its end.
  let wrong = [];
  for (const key of [...keys, ...keys.flatMap((k) => lessonAt(k).forks.map((f) => f.key))]) {
    const it = lessonAt(key);
    await go(page, key, it.steps.length - 1);
    await page.waitForFunction((n) => document.querySelector('#ol-about h2')?.textContent === n && document.querySelector('#ll-play'), it.name).catch(() => wrong.push(key));
    const last = new Chess(it.steps.at(-1).fen), placed = await page.$$eval('#ol-board .pc', (p) => p.length);
    if (placed !== last.board().flat().filter(Boolean).length) wrong.push(`${key} board`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) wrong.push(`${key} wide`);
  }
  check(!wrong.length, 'every lesson and sideline opens at its end: ' + (wrong.join(', ') || 'all'));
  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));

  /* ---------- An opening for White ---------- */
  await page.goto(URL_ + '#lines/learn/italian');
  await page.waitForSelector('.ll-plan li');
  check(await page.$$eval('.ll-setups em', (e) => e.length) === 1 && /^Your plan with the Quiet Italian$/.test(await text(page, '.ll-plan h2')), 'the Italian has its own setups, and one to start with');
  await page.click('.ll-plan .btn');
  await yourTurn(page);
  check(!await dark(page, 0, '#ol-board') && await piece(page, 'e4') === '' && await page.locator('.ll-moves i').count() === 1, 'you sit on White\'s side and move first');
  await drag(page, 'e2e4');
  await page.waitForSelector('#ll-next');
  check(await head(page) === 'Yes, 1. e4', 'your first move is found: 1. e4');
  await page.click('#ll-next');
  await yourTurn(page);
  check(await piece(page, 'e5') === 'bP' && /^1\. ?e4 ?e5 ?2\.$/.test(await text(page, '.ll-moves')) && await page.$eval('.ll-moves', (l) => Math.abs(l.querySelector('i').getBoundingClientRect().left - l.querySelector('i').closest('li').previousElementSibling.children[1].getBoundingClientRect().left) < 30), 'Black answers, and the empty box is in White\'s column');
  await go(page, 'italian.quiet', 3);
  await yourTurn(page);
  await page.waitForSelector('.ll-forks li');
  check(/Black also plays/.test(await text(page, '#view-lines')) && !/White('s move| also plays|'s best)/.test(await text(page, '#view-lines')), 'the other side is called Black here');

  /* ---------- Phones ---------- */
  const phone = await open({ width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: process.env.SHOTS ? 3 : 1 });
  const p = phone.page;
  await p.goto(URL_ + '#lines/learn/sicilian');
  await p.waitForSelector('.ll-plan li');
  check(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'on a phone the page of the opening fits the width');
  await shot(p, 'phone-lessons');
  await p.goto(URL_ + '#lines/learn/sicilian.najdorf~1');
  await p.waitForSelector('#ll-hint');
  let out = [];
  for (const key of [...keys, ...keys.flatMap((k) => lessonAt(k).forks.map((f) => f.key))]) {
    const n = lessonAt(key).steps.length - 1;
    for (let i = 0; i <= n; i++) {
      await go(p, key, i);
      await p.waitForFunction(([name, h]) => document.querySelector('#ol-about h2')?.textContent === name && location.hash === h && document.querySelector('#ll-hint:not([disabled]), #ll-next, #ll-play'), [lessonAt(key).name, learnHref(key, i)]);
      for (const said of await p.locator('#ll-show').count() ? [false, true] : [false]) {
        if (said) { await p.click('#ll-show'); await p.waitForSelector('#ll-next'); }
        const at = await p.evaluate(() => { scrollTo(0, 0); const r = (e) => e.getBoundingClientRect(); return { b: r(document.querySelector('#ol-say .acts button')).bottom, nav: r(document.querySelector('nav')).top, w: r(document.querySelector('#ol-board')).width, page: document.documentElement.scrollWidth }; });
        if (at.b > at.nav || at.w < 380 || at.page > 390) out.push(`${key}~${i} ${Math.round(at.b - at.nav)}`);
      }
    }
  }
  check(!out.length, 'at every move the board fills the width and the buttons are on the screen: ' + (out.join(', ') || 'all'));
  await go(p, 'sicilian.najdorf', 1);
  await yourTurn(p); await p.waitForTimeout(1500);
  await shot(p, 'phone-your-move');
  check(!phone.errors.length, 'no page errors on a phone');
} catch (e) { console.error(e); ok = false; }
finally { await browser.close(); server.kill(); }
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
