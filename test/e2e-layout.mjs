// One layout for every practice page, in a real browser: through the daily session and on to openings,
// master games and survival, the board, your chance, the headline and the buttons stay in the same place.
// Run: node test/e2e-layout.mjs   (needs playwright and Chrome; starts python's http.server on :8917)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8917', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8917/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const NOW = Date.now();
const base = (i) => ({ id: `chesscom:g${i}#1`, gameId: `chesscom:g${i}`, site: 'Chess.com', date: NOW - i * 3600000, user: 'TestUser', opponent: `Rival${i}`, lastMove: null, themes: [], timeClass: 'blitz', box: 0, due: 0, attempts: 0, solved: 0, added: NOW });
const mate = (i) => ({ ...base(i), userColor: 'w', ply: 12, moveNo: 7, fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kf2', category: 'missed_win', playedWin: 40, bestWin: 100, mate: 1 });
const danger = { ...base(9), userColor: 'b', ply: 27, moveNo: 14, fen: 'r1bqr1k1/pppn1ppp/8/3pB3/3P4/P1PB3Q/2P2PPP/R3K2R b KQ - 4 14', playedSan: 'Nxe5', refutationSan: 'Qxh7+', solution: ['d7f8'], bestSan: 'Nf8', bestWin: 77, playedWin: 57, category: 'positional', mate: null,
  threat: { uci: 'h3h7', pv: ['h3h7', 'g8f8', 'h7h8', 'f8e7', 'h8g7'], mate: null, left: 30, also: [] } };
const list = [1, 2, 3].map(mate).concat(danger);
const state = JSON.stringify({ puzzles: Object.fromEntries(list.map((p) => [p.id, p])), games: Object.fromEntries(list.map((p) => [p.gameId, { id: p.gameId, site: p.site, user: p.user, opponent: p.opponent, result: 'loss', userColor: p.userColor, date: p.date, found: [], sk: { v: 1 }, curve: [] }])), analysed: {}, lastImport: null, autoCheck: false });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];

async function tour(width, height) {
  const phone = width < 861;
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    localStorage.setItem('tactics-trainer.v1', s);
    localStorage.setItem('tactics-trainer.prefs', '{"moves":3}');
  }, state);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route(/supabase\.co|api\.chess\.com|lichess\.org/, (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (board, a, b) => { await page.click(`${board} [data-sq="${a}"]`); await page.click(`${board} [data-sq="${b}"]`); };
  const seen = [];
  const look = async (name) => {
    await page.waitForTimeout(250);
    seen.push({ name, ...await page.evaluate(() => {
      const el = (q) => [...document.querySelectorAll(`main > section:not([hidden]) ${q}`)].find((e) => e.getClientRects().length);
      const at = (q) => { const r = el(q)?.getBoundingClientRect(); return r ? [r.left, r.top + scrollY, r.right, r.bottom + scrollY].map(Math.round) : null; };
      // Words on the bar are drawn as a difference. Inside a stacking context of their own they would be white on white.
      const lost = ['.win-now', '.say'].filter((q) => { for (let e = el(q)?.parentElement; e && e.tagName !== 'MAIN'; e = e.parentElement) { const s = getComputedStyle(e); if (s.display !== 'contents' && (s.position === 'sticky' || s.position === 'fixed' || (s.zIndex !== 'auto' && s.position !== 'static') || s.transform !== 'none' || +s.opacity < 1)) return true; } return false; });
      return { board: at('.walnut'), chance: at('.win-now'), say: at('.say'), button: at('.acts > *'), title: at('.desk-a h2') || at('#p-facts > *'), lost, wide: document.documentElement.scrollWidth > innerWidth };
    }) });
  };
  await page.goto(`${URL_}#home`);
  await page.click('#t-acts .btn');
  for (let k = 0; k < 3; k++) {
    await page.waitForSelector('#p-hint');
    if (!k) await look('a puzzle');
    await tap('#board', 'a1', 'a8');
    await page.waitForSelector('#p-next');
    if (!k) await look('a puzzle, solved');
    await page.click('#p-next');
  }
  await page.waitForSelector('#th-hint');
  await look('a threat');
  await tap('#th-board', 'h3', 'h7');
  await page.waitForSelector('#th-on');
  await look('a threat, found');
  await page.click('#th-on');
  await tap('#th-board', 'd7', 'f8');
  await page.waitForSelector('#th-next');
  await look('a threat, dealt with');
  await page.click('#th-next');
  await page.waitForSelector('#eg-hint');
  await look('an endgame');
  await page.goto(`${URL_}#endgames/back-rank`);
  await page.waitForFunction(() => /Back-rank/.test(document.querySelector('#eg-about').textContent));
  await look('an endgame of your own choice');
  await tap('#eg-board', 'd8', 'd1');
  await page.waitForSelector('#eg-say .eg-win');
  await look('an endgame, won');
  await page.goto(`${URL_}#lines/w/e4_e5_Nf3_Nc6_Bb5`);
  await page.waitForSelector('#ol-show:not([disabled])');
  await look('an opening');
  await tap('#ol-board', 'h2', 'h4');
  await page.waitForSelector('#ol-try');
  await look('an opening, out of the book');
  await page.click('#ol-show');
  await page.waitForSelector('#ol-say .mm');
  await look('an opening, the masters\' moves');
  const table = await page.evaluate(() => getComputedStyle(document.querySelector('#ol-say .mm-sheet')).mixBlendMode);
  check(table === 'normal', `${width}x${height}: the table of masters' moves keeps its own colors`);
  await page.goto(`${URL_}#masters`);
  await page.click('#m-games .mcard-link');
  await page.waitForSelector('#m-hint');
  await look('a master game');
  await page.goto(`${URL_}#survival`);
  await page.click('#sv-start');
  await page.waitForFunction(() => document.querySelector('[data-sv=play] .say'));
  await look('survival');
  await ctx.close();
  return seen;
}

const spread = (list) => Math.max(...list) - Math.min(...list);
const names = (list, f) => list.map((s) => `${s.name} ${f(s)}`).join(', ');

try {
  const sizes = [[1440, 900], [1280, 720], [1920, 1080], [1024, 768], [390, 844]];
  const tours = await Promise.all(sizes.map(([w, h]) => tour(w, h)));
  sizes.forEach(([w, h], i) => {
    const seen = tours[i], at = `${w}x${h}`;
    const one = (what, list, f, slack = 1) => { const v = list.map(f); check(spread(v) <= slack, `${at}: ${what} on all ${list.length}: ${spread(v) <= slack ? v[0] : names(list, f)}`); };
    check(seen.every((s) => !s.wide), `${at}: nothing runs off the side`);
    check(seen.every((s) => !s.lost.length), `${at}: the chance and the headline can be read on both colors: ${seen.filter((s) => s.lost.length).map((s) => s.name).join(', ') || 'all'}`);
    if (w < 861) {
      // The daily session has its marks above the board; a page of its own has the way back there.
      const day = seen.slice(0, 6), own = seen.slice(6, 12);
      for (const l of [day, own]) { one('the board starts at one height', l, (s) => s.board[1], 2); one('and the headline under it', l, (s) => s.say[1], 2); }
      check(seen.every((s) => s.chance[3] <= s.board[1] + 1), `${at}: the chance is above the board`);
      return;
    }
    one('the board starts at one place', seen, (s) => s.board[0]);
    one('and has one size', seen, (s) => s.board[2] - s.board[0]);
    one('the chance starts at one line', seen, (s) => s.chance[0]);
    check(seen.every((s) => s.say[0] === s.chance[0] && s.say[1] - s.chance[3] === 16), `${at}: the headline is right under the chance: ${names(seen, (s) => s.say[1] - s.chance[3])}`);
    // A list of moves may be longer than its column. Everywhere else the buttons never move.
    const plain = seen.filter((s) => !/masters' moves/.test(s.name));
    const buttons = plain.filter((s) => s.button);
    // Solved, a puzzle explains itself at length; in a narrow window that may push the buttons down a little.
    one('the buttons are in one place', w < 1181 ? buttons.filter((s) => s.name !== 'a puzzle, solved') : buttons, (s) => s.button[1]);
    one('the headline is while you play', plain.filter((s) => !/,/.test(s.name)), (s) => s.say[1]);
    if (w >= 1181) one('what it is starts at one height', plain.filter((s) => s.title), (s) => s.title[1]);
  });
  check(!errors.length, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
} catch (e) { console.error(e); ok = false; } finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All layout checks passed.' : 'Some layout checks FAILED.');
process.exit(ok ? 0 : 1);
