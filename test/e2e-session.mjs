// The daily session in a real browser with the real Stockfish: today's moves, then a threat from your
// own games, then an endgame, one button leading to the next. Also Skip, a day without games of your
// own, Start whatever Train was set to, and phones.
// Run: node test/e2e-session.mjs   (needs playwright and Chrome; starts python's http.server on :8911)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8911', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8911/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const NOW = Date.now();
const base = (i) => ({ id: `chesscom:g${i}#1`, gameId: `chesscom:g${i}`, site: 'Chess.com', date: NOW - i * 3600000, user: 'TestUser', opponent: `Rival${i}`, lastMove: null, themes: [], timeClass: 'blitz', box: 0, due: 0, attempts: 0, solved: 0, added: NOW });
const pawn = (i) => { const file = 1 + (i - 1) % 7; return `${file}P${7 - file || ''}`; }; // every game its own position: one saved twice is asked once a day
const mate = (i) => ({ ...base(i), userColor: 'w', ply: 12, moveNo: 7, fen: `6k1/5ppp/8/8/8/${pawn(i)}/8/R5K1 w - - 0 1`, solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kf2', category: 'missed_win', playedWin: 40, bestWin: 100, mate: 1 });
const danger = (i, threat) => ({ ...base(i), userColor: 'b', ply: 27, moveNo: 14, fen: 'r1bqr1k1/pppn1ppp/8/3pB3/3P4/P1PB3Q/2P2PPP/R3K2R b KQ - 4 14', playedSan: 'Nxe5', refutationSan: 'Qxh7+', solution: ['d7f8'], bestSan: 'Nf8', bestWin: 77, playedWin: 57, category: 'positional', mate: null,
  ...(threat ? { threat: { uci: 'h3h7', pv: ['h3h7', 'g8f8', 'h7h8', 'f8e7', 'h8g7'], mate: null, left: 30, also: [] } } : {}) });
const stateOf = (list) => JSON.stringify({ puzzles: Object.fromEntries(list.map((p) => [p.id, p])), games: Object.fromEntries(list.map((p) => [p.gameId, { id: p.gameId, site: p.site, user: p.user, opponent: p.opponent, result: 'loss', userColor: p.userColor, date: p.date, found: [], sk: { v: 1 }, curve: [] }])), analysed: {}, lastImport: null, autoCheck: false });
const FULL = stateOf([1, 2, 3].map(mate).concat(danger(9, true)));

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open({ width = 1280, height = 860, hash = '#home', state = FULL, more = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...(width < 600 ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([s, m]) => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    if (s) localStorage.setItem('tactics-trainer.v1', s);
    for (const [k, v] of Object.entries(m)) localStorage.setItem(`tactics-trainer.${k}`, v);
  }, [state, more]);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route(/supabase\.co|api\.chess\.com|lichess\.org/, (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  const text = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  return { ctx, page, text,
    tap: async (board, a, b) => { await page.click(`${board} [data-sq="${a}"]`); await page.click(`${board} [data-sq="${b}"]`); },
    marks: () => page.$$eval('main > section:not([hidden]) .path i', (els) => els.map((e) => e.className || '-').join(' ')),
    title: (re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#t-title').textContent), re, { timeout: 20000 }),
    fits: () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) };
}
const THREE = { prefs: JSON.stringify({ moves: 3 }) };
const EASY = 'back-rank'; // mate in one, so the endgame is over in one move
const skipTo = (id) => ({ 'endgames.v1': JSON.stringify({ strength: 'strong', done: Object.fromEntries(['queen-mate', 'two-rooks'].filter((x) => x !== id).map((x) => [x, { stars: 3, best: 5, wins: 1 }])) }) });

async function wholeWay() {
  const { ctx, page, text, tap, marks, title } = await open({ more: { ...THREE, ...skipTo(EASY) } });
  await title('^Five to solve today, TestUser$');
  check(await text('#t-path') === 'MovesThreatEndgame', 'Today shows the three steps: ' + await text('#t-path'));
  check(await marks() === 'now - - - -', 'three moves, a threat and an endgame: ' + await marks());
  check(/Then a threat and an endgame\. About \w+ minutes\.$/.test(await text('#t-sub')), 'what comes after them, and how long it all takes: ' + await text('#t-sub'));
  check(await page.locator('#view-home .btn.primary').count() === 1, 'with one main button');
  await page.click('#t-acts .btn');
  for (let k = 0; k < 3; k++) {
    await page.waitForSelector('#p-hint');
    check(await page.getAttribute('#puzzle-card .card', 'data-id') !== 'chesscom:g9#1', `move ${k + 1} is not the day's threat`);
    await tap('#board', 'a1', 'a8');
    await page.waitForSelector('#p-next');
    if (k < 2) await page.click('#p-next');
  }
  check(await text('#p-next') === 'Next: a threat', 'after the last move the button leads to the threat: ' + await text('#p-next'));

  // Leave here: Today keeps the place.
  await page.goto(URL_ + '#home');
  await title('^One threat to spot, TestUser$');
  check(await marks() === 'on on on now -' && await text('#t-acts .btn') === 'Carry on', 'halfway, Today is at the threat: ' + await marks());
  const home = await text('#view-home');
  check(!/Qxh7|Nf8|Nxe5|\d+%/.test(home) && await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--mine').trim()) === '50', 'and gives nothing away about it');
  await page.click('#t-acts .btn');
  await page.waitForSelector('#th-hint');
  check(await marks() === 'on on on now -' && /Two of three/.test(await text('#th-day')), 'the threat page shows the same steps: ' + await text('#th-day'));
  check(!(await page.isVisible('#view-threats .back')), 'and the session, not the list of threats, is what you go back to');
  await tap('#th-board', 'h3', 'h7');
  await page.click('#th-on');
  await tap('#th-board', 'd7', 'f8');
  await page.waitForSelector('#th-next');
  check(await text('#th-next') === 'Next: an endgame' && !(await page.locator('[data-day-skip]:visible').count()), 'spotted, the button leads to the endgame: ' + await text('#th-next'));
  await page.click('#th-next');

  await page.waitForSelector('#eg-hint');
  check(page.url().endsWith(`#endgames/${EASY}`), 'the easiest endgame not done yet: ' + page.url());
  check(await marks() === 'on on on on now' && /Last one for today/.test(await text('#eg-day')), 'the last step: ' + await text('#eg-day'));
  await tap('#eg-board', 'd8', 'd1');
  await page.waitForSelector('#eg-say .eg-win');
  check(await text('#eg-say .btn') === 'See how you did', 'won, the button leads to the end: ' + await text('#eg-say .btn'));
  await page.click('#eg-say .btn');

  await page.waitForSelector('#view-done:not([hidden]) h1');
  check(/^All three$/.test(await text('#done-body h1')) && /^That's today done\./.test(await text('#done-body .lede')), 'the end: ' + await text('#done-body h1'));
  check(await page.locator('.done-list li.found').count() === 5 && /Threat ?Rival9 ?Spotted/.test(await text('.done-list')) && /Endgame ?Back-rank mate ?Won/.test(await text('.done-list')), 'with the threat and the endgame under the moves: ' + await text('.done-list'));
  check(/1 day/.test(await text('.done-nums')), 'it counts for your days in a row');
  await page.goto(URL_ + '#home');
  await page.reload();
  await title('^That\'s today done');
  check(!(await text('#t-path')), 'Today is done and stays done: ' + await text('#t-title'));
  // Played again on its own, a step is an ordinary page.
  await page.goto(URL_ + `#endgames/${EASY}`);
  await page.waitForSelector('#eg-hint, #eg-again');
  check(await page.isVisible('#view-endgames .desk .back') && !(await page.isVisible('#eg-day')), 'after that the endgame is an ordinary one');
  await ctx.close();
}

async function skipping() {
  // Train was left on puzzles at your level: Start still plays today's moves.
  const { ctx, page, text, tap, title } = await open({ state: stateOf([1, 2, 3, 4, 5, 6].map(mate).concat(danger(9, true))), more: { ...THREE, 'train-source': 'level' } });
  await title('^\\w+ to solve today');
  await page.click('#t-acts .btn');
  await page.waitForSelector('#p-hint');
  check(/First of three/.test(await text('#f-name')) && /^chesscom:/.test(await page.getAttribute('#puzzle-card .card', 'data-id')), 'Start plays today\'s moves even with Train on My level: ' + await text('#f-name'));
  for (let k = 0; k < 3; k++) { await page.waitForSelector('#p-hint'); await tap('#board', 'a1', 'a8'); await page.waitForSelector('#p-next'); await page.click('#p-next'); }
  await page.waitForSelector('#th-day [data-day-skip]');
  check(await page.evaluate(() => localStorage.getItem('tactics-trainer.train-source')) === 'level', 'and that choice is kept');
  await page.click('[data-day-skip=threat]');
  await page.waitForSelector('#eg-day [data-day-skip]');
  check(page.url().endsWith('#endgames/queen-mate'), 'Skip goes on to the endgame');
  await page.click('[data-day-skip=endgame]');
  await page.waitForSelector('#view-done:not([hidden]) h1');
  check(await page.locator('.done-list li.skipped').count() === 2 && /Skipped/.test(await text('.done-list')), 'and then to the end, which says what was skipped');
  // The next day: another endgame, and the threat is still there.
  await page.evaluate(() => { for (const k of ['today', 'daily-session']) { const s = JSON.parse(localStorage.getItem(`tactics-trainer.${k}`)); s.day = '2020-01-01'; localStorage.setItem(`tactics-trainer.${k}`, JSON.stringify(s)); } });
  await page.goto(URL_ + '#home'); await page.reload();
  const next = await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.daily-session')));
  check(next.endgame !== 'queen-mate' && next.threat === 'chesscom:g9#1', 'the next day has another endgame and the same threat: ' + next.endgame);
  await ctx.close();
}

async function olderPuzzles() {
  // Saved before threats were looked for: Today finds one itself.
  const { ctx, page, marks } = await open({ more: THREE, state: stateOf([1, 2, 3].map(mate).concat(danger(9, false))) });
  await page.waitForFunction(() => document.querySelectorAll('#t-path .path > span').length === 3, null, { timeout: 45000 });
  check(await marks() === 'now - - - -', 'a threat is found in older puzzles while Today is open');
  await ctx.close();
}

async function noGames() {
  const { ctx, page, text, marks, title, fits } = await open({ state: null, width: 390, height: 844 });
  await title('^Turn your own mistakes into puzzles$');
  check(/here are five from Lichess/.test(await text('#t-sub')), 'without games: ' + await text('#t-sub'));
  check(await text('#t-path') === 'MovesEndgame' && await marks() === 'now - - - - -', 'five moves, then an endgame');
  check(await page.isVisible('#t-acts a[href="#account/link"]') && await text('#t-acts .btn') === 'Start', 'playing comes first, with your own games one click away');
  const btn = await page.locator('#t-acts .btn').boundingBox();
  check(btn.y + btn.height <= 844 - 60 && await fits(), 'Start is on the first screen of a phone');
  const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.today')).ids);
  await page.click('#t-acts .btn');
  await page.waitForSelector('#p-hint');
  check(await page.getAttribute('#puzzle-card .card', 'data-id') === ids[0] && /First of five/.test(await text('#f-name')), 'the first one opens');
  await page.reload();
  await page.waitForSelector('#p-hint');
  check(await page.getAttribute('#puzzle-card .card', 'data-id') === ids[0], 'and is still there after a reload');
  for (let k = 0; k < 5; k++) {
    await page.waitForSelector('#p-show');
    await page.click('#p-show');
    await page.waitForSelector('#p-next', { timeout: 15000 });
    if (k === 4) check(await text('#p-next') === 'Next: an endgame', 'then the endgame: ' + await text('#p-next'));
    await page.click('#p-next');
  }
  await page.waitForSelector('#eg-day [data-day-skip]');
  check(await fits() && await page.evaluate(() => { const a = document.querySelector('#eg-day').getBoundingClientRect(), b = document.querySelector('#eg-board').getBoundingClientRect(); return a.top >= 0 && a.bottom <= b.top + 1; }), 'on a phone the steps sit above the board');
  await page.click('[data-day-skip]');
  await page.waitForSelector('#view-done:not([hidden]) h1');
  check(/^Five to learn$/.test(await text('#done-body h1')) && /Five got away/.test(await text('#done-body')) && await page.locator('.done-list li').count() === 6, 'and the end: ' + await text('#done-body .lede'));
  check(await fits(), 'which fits the phone');
  await ctx.close();
}

async function tenMoves() {
  const { ctx, page, fits } = await open({ width: 360, height: 700, state: stateOf(Array.from({ length: 12 }, (_, i) => mate(i + 1)).concat(danger(20, true))), more: { prefs: JSON.stringify({ moves: 10 }) } });
  await page.waitForSelector('#t-path .path');
  check(await fits() && await page.evaluate(() => document.querySelector('#t-path .path').getBoundingClientRect().right <= innerWidth), 'ten moves and two more steps fit a small phone');
  await page.click('#t-acts .btn');
  await page.waitForSelector('#p-hint');
  check(await fits() && await page.$eval('#p-ticks .path', (e) => e.getBoundingClientRect().right <= innerWidth && e.scrollWidth <= e.clientWidth + 1), 'also beside the picker on Train');
  await ctx.close();
}

try {
  await Promise.all([wholeWay(), skipping()]);
  await Promise.all([olderPuzzles(), noGames(), tenMoves()]);
  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} catch (e) {
  console.error(e); ok = false;
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'E2E SESSION PASS' : 'E2E SESSION FAIL');
process.exit(ok ? 0 : 1);
