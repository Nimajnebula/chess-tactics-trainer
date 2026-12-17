// Browser test for the move of the day on the Home page: nothing with no games, your own best
// position with no database, then a pretend shared database (Supabase's REST API, mocked here)
// that picks from positions players shared from their own games (never master games) and
// receives a player's best puzzles.
// Run: node test/e2e-daily.mjs   (needs playwright and Chrome; starts python's http.server on :8768)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8768', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL0 = 'http://127.0.0.1:8768/';

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const now = Date.now();
const own = { id: 'g0#38', gameId: 'g0', category: 'missed_win', moveNo: 20, ply: 38, fen: FORK, lastMove: null, solution: ['b5c7', 'e8d8', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 95, playedWin: 30, userColor: 'w', themes: ['check', 'fork'], opponent: 'SecretRival', gameUrl: 'https://lichess.org/xyz', box: 0, due: now + 86400000, attempts: 0, solved: 0 };
const saved = JSON.stringify({ puzzles: { [own.id]: own }, analysed: { g0: now }, games: {}, lastImport: null });

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));

  // 1. No database and no games of your own: no card at all (it never shows master games).
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.goto(URL0);
  await page.waitForSelector('#home-train h2');
  await page.waitForTimeout(300);
  check(await page.$eval('#potw', (e) => e.hidden), 'with no imported games there is no move of the day');
  check(!/ vs .*(Morphy|Kasparov|Anderssen)/.test(await page.textContent('#potw')), 'no famous game stands in');

  // 2. No database, but games of your own: the best position from them.
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('tactics-trainer.v1', s); }, saved);
  await page.reload();
  await page.waitForSelector('#potw .potw-card');
  const text = (await page.textContent('#potw')).replace(/\s+/g, ' ');
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  check(text.includes(`Move of the day · ${today}`), 'home page shows the move of the day, dated today: ' + text.slice(0, 80));
  check(!/Puzzle of the week|Week of/.test(text), 'the old weekly name is gone');
  check(/From your own games, vs SecretRival, move 20/.test(text), 'without a database it is from your own games: ' + text.slice(0, 160));
  check(!(await page.$('#potw-share')), 'no share option without a database');
  await page.click('#potw [data-solve].primary');
  await page.waitForSelector('#puzzle-card .card');
  const n = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(n === 1, 'Solve it opens your own puzzle, no copy is saved');

  // 2. A shared database with one good puzzle from last week.
  const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
  const masterRow = { fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', solution: ['b3b8', 'd7b8', 'd1d8'], category: 'master', themes: [], move_no: 16, side: 'w', last_move: null, mate: 2, best_win: 100, played_win: 100, time_class: null, created_at: new Date(now - 3 * 86400000).toISOString() };
  const shared = { fen: FORK, solution: ['b5c7', 'e8d8', 'c7a8'], category: 'missed_win', themes: ['fork'], move_no: 20, side: 'w', last_move: null, mate: null, best_win: 95, played_win: 30, time_class: 'blitz', created_at: new Date(now - 7 * 86400000).toISOString() };
  const posted = [];
  let asked = '';
  let rows = [masterRow];
  await page.unroute('**/js/config.js*');
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'sb_publishable_test';" }));
  await page.route('https://demo.supabase.co/**', async (r) => {
    const req = r.request();
    if (req.method() === 'POST') { posted.push(...JSON.parse(req.postData())); return r.fulfill({ status: 201, body: '' }); }
    asked = req.url();
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
  });
  // Only a master game was shared: it is never used, so your own games stand in.
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('tactics-trainer.v1', s); }, saved);
  await page.goto(URL0 + '#home');
  await page.reload();
  await page.waitForSelector('#potw .potw-card');
  await page.waitForTimeout(600);
  const t1 = (await page.textContent('#potw')).replace(/\s+/g, ' ');
  check(/From your own games/.test(t1) && !/players shared/.test(t1), 'a shared master game is never the move of the day: ' + t1.slice(0, 120));
  check(/category=neq\.master/.test(asked), 'asks the database for players\' games only');

  // A position from a player's imported game was shared: everyone gets it.
  rows = [masterRow, shared, { ...shared, fen: 'broken' }, { ...shared, fen: MATE, solution: ['a1a8'], category: 'blunder', last_move: null, created_at: new Date(now + 86400000).toISOString() }];
  await page.evaluate(() => localStorage.removeItem('tactics-trainer.daily'));
  await page.reload();
  await page.waitForFunction(() => /players shared/.test(document.querySelector('#potw')?.textContent || ''));
  const t2 = (await page.textContent('#potw')).replace(/\s+/g, ' ');
  check(/From a player's blitz game · picked from 2 positions players shared in the last two weeks/.test(t2), 'picks from positions shared from players\' games: ' + t2.slice(0, 200));
  check(/Fork/.test(t2) && /2-move combination/.test(t2), 'says why it is interesting');
  check(/created_at=gte\./.test(asked) && /created_at=lt\./.test(asked), 'asks for a date range only');
  const savedPick = await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.daily')));
  const todayKey = new Date().toISOString().slice(0, 10);
  check(savedPick?.day === todayKey && savedPick.puzzle.id === `daily:${todayKey}`, 'the pick is saved for today only');
  check(posted.length === 0, 'shares nothing before opting in');

  await page.click('#potw [data-solve].primary');
  await page.waitForSelector('#puzzle-card .card');
  check(/Move of the day: find the strongest move/.test(await page.textContent('#puzzle-card')), 'shared pick plays as a puzzle');
  for (const [from, to] of [['b5', 'c7'], ['c7', 'a8']]) {
    await page.click(`[data-sq="${from}"]`); await page.click(`[data-sq="${to}"]`);
    await page.waitForTimeout(700);
  }
  check(/Solved/.test(await page.textContent('#puzzle-card')), 'solving it works: ' + (await page.textContent('#puzzle-card .status')));
  await page.goto(URL0 + '#home');
  await page.waitForSelector('#potw .potw-card');
  check(/Solved/.test(await page.textContent('#potw')), 'the home card says solved');

  // 3. Opting in shares the best puzzle, with no names or links.
  await page.check('#potw-share');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('tactics-trainer.shared-ids') || '[]').length === 1);
  check(posted.length === 1 && posted[0].fen === FORK, 'opting in shares the best puzzle');
  check(!JSON.stringify(posted).includes('SecretRival') && !JSON.stringify(posted).includes('lichess.org'), 'no opponent or game link is sent');
  await page.reload();
  await page.waitForSelector('#potw-share');
  await page.waitForTimeout(500);
  check(posted.length === 1, 'nothing is sent twice');
  check(await page.isChecked('#potw-share'), 'the choice is remembered');

  // 4. Phone width: the card fits.
  await page.setViewportSize({ width: 390, height: 844 });
  const w = await page.$eval('.potw-card', (e) => e.getBoundingClientRect().right);
  check(w <= 390, `card fits a phone (${Math.round(w)}px)`);

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
