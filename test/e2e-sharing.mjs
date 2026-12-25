// Browser test for sharing by itself: puzzles from your own games go up on a visit to Today with no
// box to tick and both players' names, and one puzzle of Today's set comes from another player's game.
// The shared database is mocked. A picture of both widths goes to /tmp/e2e-sharing-*.png.
// Run: node test/e2e-sharing.mjs   (needs playwright and Chrome; starts python's http.server on :8740)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { AUTO_SINCE } from '../js/daily.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8740', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8740/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const NOW = Date.now(), OLD = Date.UTC(2026, 11, 20), BOX = Date.UTC(2026, 11, 24);
// Seven puzzles of your own, each a different position.
const FENS = ['6k1/5ppp/8/8/8/8/8/R5K1', '6k1/5ppp/8/8/8/8/6P1/R5K1', '6k1/5ppp/8/8/8/8/1P6/R5K1', '6k1/5ppp/8/8/8/8/2P5/R5K1', '6k1/5ppp/8/8/8/8/3P4/R5K1', '6k1/5ppp/8/8/8/8/4P3/R5K1', '6k1/5ppp/8/8/8/8/5P2/R5K1'];
const NEW = Math.max(NOW, AUTO_SINCE); // since sharing became automatic
const added = [NEW, NEW, NEW, NEW, NEW, BOX, OLD];
const P = (i) => ({ id: `chesscom:g${i}#13`, gameId: `chesscom:g${i}`, site: 'Chess.com', date: NOW - i * 3600000, user: 'TestUser', opponent: `Rival${i}`, myRating: 1234, oppRating: 1321, userColor: 'w', ply: 12, moveNo: 7,
  fen: `${FENS[i]} w - - 0 1`, solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kh1', lastMove: null, category: 'blunder', themes: [], playedWin: 40, bestWin: 100, mate: 1, box: 0, due: 0, attempts: 0, solved: 0, added: added[i] });
const state = { puzzles: Object.fromEntries(FENS.map((_, i) => [P(i).id, P(i)])), games: {}, analysed: {}, lastImport: null, autoCheck: false };
const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const theirs = { fen: FORK, solution: ['b5c7', 'e8d8', 'c7a8'], category: 'missed_win', themes: [], move_no: 20, side: 'w', last_move: null, mate: null, best_win: 95, played_win: 30, time_class: 'blitz', created_at: new Date(NOW - 3600000).toISOString(), white: 'Brother', black: 'Beaten', white_elo: 1400, black_elo: 1390, site: 'Lichess' };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open({ share = null, rows = [theirs], signedIn = true, width = 1280, height = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const posted = [];
  await ctx.addInitScript(([s, session, choice]) => {
    if (localStorage.getItem('tactics-trainer.v1')) return;
    localStorage.setItem('tactics-trainer.v1', s);
    if (session) localStorage.setItem('tactics-trainer.session', session);
    if (choice) localStorage.setItem('tactics-trainer.share', choice);
  }, [JSON.stringify(state), signedIn ? JSON.stringify({ access_token: 'mine', refresh_token: 'r', expires_at: NOW + 36e5, user: { id: 'u1', email: 'a@example.com' }, chess: [{ site: 'chesscom', user: 'TestUser' }], code: 'WS-1' }) : null, share]);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://*.supabase.co/**', (r) => {
    const req = r.request(), json = (v) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(v) });
    if (/rpc\/my_chess_accounts/.test(req.url())) return json({ connections: [{ site: 'chesscom', user: 'TestUser' }], code: 'WS-1' });
    if (!/shared_puzzles/.test(req.url())) return json([]);
    if (req.method() === 'POST') { posted.push(...JSON.parse(req.postData())); return r.fulfill({ status: 201, body: '' }); }
    return json(rows);
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + '#home');
  await page.waitForSelector('#t-acts .btn');
  return { ctx, page, posted };
}
const set = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.today')));
try {
  const { ctx, page, posted } = await open();
  await page.waitForFunction(() => /One is from another player/.test(document.querySelector('#t-sub').textContent));
  for (let i = 0; i < 40 && posted.length < 6; i++) await page.waitForTimeout(100);
  check(posted.length === 6, `everything goes up at once, but for the one from before the clear-out: ${posted.length}`);
  check(posted.every((r) => r.white === 'TestUser' && /^Rival\d$/.test(r.black) && r.white_elo === 1234) && !/chesscom:/.test(JSON.stringify(posted)), 'with both players named, and no game ids');
  const s = await set(page);
  check(s.ids.length === 5 && /^community:/.test(s.ids[2]), 'the third of today\'s five is another player\'s');
  await page.screenshot({ path: '/tmp/e2e-sharing-today.png' });

  // Play up to it, solve it, and on to the end.
  const tap = async (from, to) => { await page.click(`#board [data-sq="${from}"]`); await page.click(`#board [data-sq="${to}"]`); };
  await page.click('#t-acts .btn');
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction((id) => document.querySelector('#puzzle-card .card')?.dataset.id === id, s.ids[i]);
    if (i === 2) {
      check(/Brother missed something here/.test(await page.textContent('#p-about')), 'the card names the player');
      check(/From Brother's game\. Find the best move\./.test(await page.textContent('#puzzle-card')), 'and so does the line under the headline');
      await page.screenshot({ path: '/tmp/e2e-sharing-puzzle.png' });
      await page.reload(); // the set keeps it, before the shared list has been downloaded again
      await page.waitForFunction((id) => document.querySelector('#puzzle-card .card')?.dataset.id === id, s.ids[2]);
      check(true, 'and it is still there after a reload');
      await tap('b5', 'c7'); await page.waitForTimeout(800); await tap('c7', 'a8');
    } else await tap('a1', 'a8');
    await page.waitForSelector('#p-next');
    if (i < 4) await page.click('#p-next');
  }
  const end = await set(page);
  check(Object.keys(end.res).length === 5 && Object.values(end.res).every((v) => v === 1), 'all five count, the other player\'s too: ' + JSON.stringify(end.res));
  check(!(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles))).some((id) => /community/.test(id)), 'it does not join your collection');
  await page.goto(URL_ + '#home');
  await page.reload();
  await page.waitForSelector('#t-title');
  await page.waitForTimeout(800);
  check((await set(page)).ids.length === 5 && posted.length === 6, 'a finished set stays as it was, and nothing goes up twice');
  await ctx.close();

  const no = await open({ share: '0' });
  for (let i = 0; i < 40 && no.posted.length < 5; i++) await no.page.waitForTimeout(100);
  await no.page.waitForTimeout(500);
  check(no.posted.length === 5 && !no.posted.some((r) => r.fen.startsWith(FENS[5])), 'turned off when there was a box: what came in then stays out, new puzzles go up');
  await no.ctx.close();

  const out = await open({ signedIn: false, rows: [] });
  await out.page.waitForTimeout(800);
  check(out.posted.length === 0, 'signed out, nothing goes up');
  check((await set(out.page)).ids.length === 5 && !/another player/.test(await out.page.textContent('#t-sub')), 'with nobody else\'s puzzles, today is all your own');
  await out.ctx.close();

  const phone = await open({ width: 390, height: 844 });
  await phone.page.waitForFunction(() => /One is from another player/.test(document.querySelector('#t-sub').textContent));
  check(await phone.page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'it fits a phone');
  await phone.page.screenshot({ path: '/tmp/e2e-sharing-phone.png' });
  await phone.ctx.close();
  check(!errors.length, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
