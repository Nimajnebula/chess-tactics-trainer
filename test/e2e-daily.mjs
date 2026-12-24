// Browser test for the move of the day on the Home page: nothing without the shared database,
// nothing when only dull or master moves were shared, then a pretend shared database (Supabase's REST API, mocked here)
// that picks from positions players shared from their own games (never master games) and
// receives a player's best puzzles.
// Run: node test/e2e-daily.mjs   (needs playwright and Chrome; starts python's http.server on :8795)
import { chromium } from 'playwright';
import { dayKey, dayLabel } from '../js/daily.js';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8795', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL0 = 'http://127.0.0.1:8795/';

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const now = Date.now();
const own = { id: 'g0#38', gameId: 'g0', category: 'missed_win', moveNo: 20, ply: 38, fen: FORK, lastMove: null, solution: ['b5c7', 'e8d8', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 95, playedWin: 30, userColor: 'w', themes: ['check', 'fork'], opponent: 'SecretRival', gameUrl: 'https://lichess.org/xyz', site: 'Lichess', user: 'Me', box: 0, due: now + 86400000, added: now + 86400000, attempts: 0, solved: 0 };
// Just as good, but from before the shared puzzles were cleared: it must not be shared again.
const before = { ...own, id: 'g0#40', ply: 40, fen: 'q3kb1r/7p/8/1N6/8/8/8/1RB1K2R w - - 0 20', added: Date.UTC(2026, 11, 20) };
const saved = JSON.stringify({ puzzles: { [own.id]: own, [before.id]: before }, analysed: { g0: now }, games: {}, lastImport: null });

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));

  await page.route('https://lichess.org/**', (r) => r.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } })); // the made-up game is not there

  // 1. No database and no games of your own: no card at all (it never shows master games).
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.goto(URL0 + '#practice');
  await page.waitForSelector('.quad');
  await page.waitForTimeout(300);
  check(await page.$eval('#potw', (e) => e.hidden), 'with no imported games there is no move of the day');
  check(!/ vs .*(Morphy|Kasparov|Anderssen)/.test(await page.textContent('#potw')), 'no famous game stands in');

  // 2. No database, even with a standout move in your own games: only shared moves are featured.
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('tactics-trainer.v1', s); }, saved);
  await page.reload();
  await page.waitForSelector('.quad');
  await page.waitForTimeout(300);
  check(await page.$eval('#potw', (e) => e.hidden), 'without the shared database your own games are not featured');
  check(!/SecretRival/.test(await page.textContent('#potw')), 'none of your own game details appear');

  // 3. A shared database.
  const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
  const masterRow = { fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', solution: ['b3b8', 'd7b8', 'd1d8'], category: 'master', themes: [], move_no: 16, side: 'w', last_move: null, mate: 2, best_win: 100, played_win: 100, time_class: null, created_at: new Date(now - 3 * 86400000).toISOString() };
  const shared = { fen: FORK, solution: ['b5c7', 'e8d8', 'c7a8'], category: 'missed_win', themes: ['fork'], move_no: 20, side: 'w', last_move: null, mate: null, best_win: 95, played_win: 30, time_class: 'blitz', created_at: new Date(now - 7 * 86400000).toISOString(),
    white: 'AliceW', black: 'BobB', white_elo: 1812, black_elo: 1755, white_title: 'FM', black_title: null, time_control: '180+2', site: 'Lichess' };
  const posted = [], tokens = [];
  let asked = '';
  let rows = [masterRow];
  await page.unroute('**/js/config.js*');
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'sb_publishable_test';" }));
  await page.route('https://demo.supabase.co/**', async (r) => {
    const req = r.request();
    // Signed in with a connected Lichess account (js/connect.js); the rest of the account is empty.
    if (/rpc\/my_chess_accounts/.test(req.url())) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ connections: [{ site: 'lichess', user: 'Me' }], code: 'WS-1' }) });
    if (!/shared_puzzles/.test(req.url())) return r.fulfill({ contentType: 'application/json', body: '[]' });
    if (req.method() === 'POST') { tokens.push(req.headers().authorization); posted.push(...JSON.parse(req.postData())); return r.fulfill({ status: 201, body: '' }); }
    asked = req.url();
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
  });
  // Only a master game and dull moves were shared: nothing is featured, but you can put yours forward.
  const dull = { ...shared, fen: MATE, solution: ['a1a8'], category: 'blunder', themes: [], best_win: 100, played_win: 10, created_at: new Date(now - 2 * 86400000).toISOString() };
  const capture = { ...shared, fen: '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', solution: ['d1d5'], themes: [], best_win: 95, played_win: 20, created_at: new Date(now - 2 * 86400000).toISOString() };
  rows = [masterRow, dull, capture];
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('tactics-trainer.v1', s); }, saved);
  await page.goto(URL0 + '#practice');
  await page.reload();
  await page.waitForSelector('#potw .potw-card');
  await page.waitForTimeout(600);
  const t1 = (await page.textContent('#potw')).replace(/\s+/g, ' ');
  check(/No standout move today/.test(t1) && !(await page.$('#potw [data-solve]')), 'a master game, a mate in one and a plain capture are never featured: ' + t1.slice(0, 120));
  check(!(await page.$('#potw-share')) && !!(await page.$('#potw a[href="#account/link"]')), 'sharing asks for a connected chess account first');
  await page.evaluate(() => {
    localStorage.setItem('tactics-trainer.session', JSON.stringify({ access_token: 'mine', refresh_token: 'r', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'a@example.com' }, chess: [{ site: 'lichess', user: 'Me' }], code: 'WS-1' }));
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    // Another player's game, as good as your own: it is not yours to share.
    s.puzzles.theirs = { ...Object.values(s.puzzles)[0], id: 'theirs', fen: 'q3kb1r/p7/8/1N6/8/8/8/1RB1K2R w - - 0 20', user: 'Hikaru' };
    s.autoCheck = false;
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForSelector('#potw-share');
  check(true, 'with one connected, the share option is there');
  check(!/SecretRival/.test(t1), 'your own games are not featured');
  check(/category=neq\.master/.test(asked), 'asks the database for players\' games only');
  check(/created_at=gte\.2026-12-22T05/.test(asked) && /created_at=lt\./.test(asked), 'asks for everything shared since the clear-out and before today');

  // A standout move from a player's imported game was shared: everyone gets it.
  rows = [masterRow, dull, capture, shared, { ...shared, fen: 'broken' }];
  await page.evaluate(() => localStorage.removeItem('tactics-trainer.daily.v5'));
  await page.reload();
  await page.waitForFunction(() => /players have shared/.test(document.querySelector('#potw')?.textContent || ''));
  const t2 = (await page.textContent('#potw')).replace(/\s+/g, ' ');
  check(/From a player's blitz game · picked from 1 standout move players have shared/.test(t2), 'picks from standout moves players shared: ' + t2.slice(0, 200));
  check(/Fork/.test(t2) && /2-move combination/.test(t2), 'says why it stands out');
  const today = dayLabel();
  check(t2.includes(`Move of the day, ${today}`), 'dated today');
  check(!/Puzzle of the week|Week of/.test(t2), 'the old weekly name is gone');
  const savedPick = await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.daily.v5')));
  const todayKey = dayKey();
  check(savedPick?.day === todayKey && savedPick.puzzle.id === `daily:${todayKey}`, 'the pick is saved for today only');
  check(posted.length === 0, 'shares nothing before opting in');

  // It is in the Practice menu, and the link goes right to it.
  await page.goto(URL0 + '#home');
  await page.click('nav [data-menu=practice]');
  await page.click('#menu-daily');
  await page.waitForFunction(() => location.hash === '#daily' && document.querySelector('#potw')?.getBoundingClientRect().top < innerHeight - 100);
  // The address changes a moment before the page is drawn.
  await page.waitForFunction(() => document.querySelector('.menu a.on')?.id === 'menu-daily' && document.querySelector('#potw [data-solve].primary')?.offsetWidth, null, { timeout: 5000 }).catch(() => {});
  check(await page.isVisible('#potw [data-solve].primary') && await page.$eval('.menu a.on', (a) => a.id) === 'menu-daily', 'Move of the day is in the Practice menu while there is one');
  await page.click('#potw [data-solve].primary');
  await page.waitForSelector('#puzzle-card .card');
  check(/Move of the day: find the strongest move/.test(await page.textContent('#p-about')), 'shared pick plays as a puzzle');
  const chip = (await page.textContent('#p-about .card-top .chip')).trim();
  check(chip === 'Move of the day', 'the chip says Move of the day, not Master game: ' + chip);
  const playersLine = (await page.textContent('#p-about .pz-players')).replace(/\s+/g, ' ');
  check(/AliceW/.test(playersLine) && /BobB/.test(playersLine) && /FM/.test(playersLine), 'the players are named: ' + playersLine);
  check(!/1812|1755/.test(playersLine), 'their ratings stay hidden until it is solved');
  for (const [from, to] of [['b5', 'c7'], ['c7', 'a8']]) {
    await page.click(`[data-sq="${from}"]`); await page.click(`[data-sq="${to}"]`);
    await page.waitForTimeout(700);
  }
  check(await page.isVisible('#p-next') && /^Nc7\+ is the move$/.test(await page.textContent('#puzzle-card .say')), 'solving it works: ' + (await page.textContent('#puzzle-card .say')));
  const after = (await page.textContent('#p-about .pz-players')).replace(/\s+/g, ' ');
  check(/1812/.test(after) && /1755/.test(after) && /3\+2/.test(after), 'solved: the ratings and time control show: ' + after);
  await page.goto(URL0 + '#practice');
  await page.waitForSelector('#potw .potw-card');
  check(/Solved/.test(await page.textContent('#potw')), 'the card on Practice says solved');

  // 3. Opting in shares the best puzzle, with the players' names but no game link.
  await page.check('#potw-share');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('tactics-trainer.shared-ids') || '[]').length === 1);
  check(posted.length === 1 && posted[0].fen === FORK, 'opting in shares the best puzzle, none from before the clear-out and none from another player\'s game');
  check(tokens[0] === 'Bearer mine', 'under the account that connected it');
  check(JSON.stringify(posted).includes('SecretRival'), 'the players\' names are sent with it');
  check(!JSON.stringify(posted).includes('lichess.org'), 'no game link is sent');
  await page.reload();
  await page.waitForSelector('#potw-share');
  await page.waitForTimeout(500);
  check(posted.length === 1, 'nothing is sent twice');
  check(await page.isChecked('#potw-share'), 'the choice is remembered');

  // 3b. A move of the day shared before names were kept, solved before as well: your own copy
  // of the position names the players, and the saved puzzle picks the names up.
  rows = [{ ...shared, white: null, black: null, white_elo: null, black_elo: null, white_title: null, time_control: null, site: null }];
  await page.evaluate((k) => {
    localStorage.removeItem('tactics-trainer.session');
    const s = JSON.parse(localStorage.getItem('tactics-trainer.v1'));
    const d = s.puzzles[`daily:${k}`];
    for (const f of ['players', 'white', 'black', 'player']) delete d[f];
    localStorage.setItem('tactics-trainer.v1', JSON.stringify(s));
    localStorage.removeItem('tactics-trainer.daily.v5');
  }, todayKey);
  await page.reload();
  await page.waitForSelector('#potw [data-solve].primary');
  await page.click('#potw [data-solve].primary');
  await page.waitForSelector('#p-about .pz-players', { state: 'attached' });
  const ownNames = (await page.textContent('#p-about .pz-players')).replace(/\s+/g, ' ');
  check(/SecretRival/.test(ownNames), 'an unnamed share of your own position takes the names from your puzzle: ' + ownNames);
  const savedNames = await page.evaluate((k) => JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles[`daily:${k}`].players, todayKey);
  check(savedNames?.b?.name === 'SecretRival', 'the saved move of the day keeps the names');
  await page.goto(URL0 + '#practice');
  await page.waitForSelector('#potw .potw-card');

  // 4. Phone width: the card fits.
  await page.setViewportSize({ width: 390, height: 844 });
  const w = await page.$eval('.potw-card', (e) => e.getBoundingClientRect().right);
  check(w <= 390, `card fits a phone (${Math.round(w)}px)`);

  // 5. Same pick everywhere, new at 7:00 AM Eastern: a player in Tokyo and one in Los Angeles,
  // a minute before 7:00 AM in New York, then the page left open past it.
  const before = Date.UTC(2026, 11, 17, 11, 59); // 6:59 AM EST on Dec 17
  const seen = {};
  for (const timezoneId of ['Asia/Tokyo', 'America/Los_Angeles']) {
    const ctx = await browser.newContext({ timezoneId, viewport: { width: 1200, height: 900 } });
    const p2 = await ctx.newPage();
    p2.on('pageerror', (e) => errors.push(`${timezoneId}: ${e.message}`));
    await p2.clock.install({ time: before });
    await p2.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
    await p2.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
      body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'sb_publishable_test';" }));
    await p2.route('https://demo.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ ...shared, created_at: '2026-12-01T10:00:00Z' }]) }));
    await p2.goto(URL0 + '#practice');
    await p2.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), saved);
    await p2.reload();
    await p2.waitForFunction(() => /Move of the day, /.test(document.querySelector('#potw')?.textContent || ''));
    const a = (await p2.textContent('#potw .eyebrow')).trim();
    await p2.clock.runFor(2 * 60 * 1000 + 3000); // past 7:00 AM in New York, page still open
    await p2.waitForFunction(() => /Dec 17/.test(document.querySelector('#potw .eyebrow')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
    const b = (await p2.textContent('#potw .eyebrow')).trim();
    seen[timezoneId] = [a, b, await p2.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.daily.v5'))?.day)];
    await ctx.close();
  }
  const [tokyo, la] = [seen['Asia/Tokyo'], seen['America/Los_Angeles']];
  check(tokyo[0] === 'Move of the day, Dec 16' && la[0] === 'Move of the day, Dec 16', `6:59 AM Eastern is still Dec 16's move everywhere: ${tokyo[0]} / ${la[0]}`);
  check(tokyo[1] === 'Move of the day, Dec 17' && la[1] === 'Move of the day, Dec 17', `at 7:00 AM Eastern the open page moves to Dec 17: ${tokyo[1]} / ${la[1]}`);
  check(tokyo[2] === '2026-12-17' && la[2] === '2026-12-17', 'both save the same day');

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
