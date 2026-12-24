// The Friends page in a real browser: two players with accounts become friends, a brilliant move shows
// up as a puzzle and is solved, an older game is looked through, and the page on a phone.
// Run: node test/e2e-friends.mjs   (needs playwright and Chrome; starts python's http.server on :8849)
// SHOTS=dir also saves screenshots there.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fakeSupabase } from './fake-supabase.mjs';
import { CLASSICS } from '../js/masters.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8849', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8849/', SHOTS = process.env.SHOTS;
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const cors = { 'access-control-allow-origin': '*' };
const sb = fakeSupabase();
const post = async (path, body, token = 'k') => (await sb.fetch(`https://demo.supabase.co${path}`, { method: 'POST', headers: { apikey: 'k', authorization: `Bearer ${token}` }, body: JSON.stringify(body) })).json().catch(() => null);
const DATE = Date.UTC(2026, 11, 20);
const LEGAL = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
const NEZH = 'r5k1/ppp2r1p/3p3b/3Pn3/1n2PPp1/1P2K1P1/PBB1N2q/R2Q3R b - - 2 24';
const game = (n, user, o) => ({ id: `chesscom:g${n}`, url: `https://www.chess.com/game/live/${n}`, site: 'Chess.com', user, opponent: `Rival${n}`, result: 'win', userColor: 'w', myRating: 1510, oppRating: 1525, date: DATE - n * 86400000, timeClass: 'blitz', timeControl: '180+2', found: [], sk: { v: 1 }, curve: [[5, 60]], mt: 1, ...o });
async function account(name, games) {
  const s = await post('/auth/v1/signup', { email: `${name}@example.com`, password: 'secret1' });
  sb.connect(s.user.id, 'chesscom', name);
  await post('/rest/v1/user_games?on_conflict=user_id,id', games.map((g) => ({ user_id: s.user.id, id: g.id, data: g })), s.access_token);
  return { ...s, name };
}
const ann = await account('AnnPlays', [game(4, 'AnnPlays', { userColor: 'b' })]); // imported before brilliant moves were kept
const finn = await account('FinnChess', [
  game(1, 'FinnChess', { brilliant: [{ ply: 8, moveNo: 5, fen: LEGAL, lastMove: 'g7g6', san: 'Nxe5', solution: ['f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'], win: 88, mate: null }] }),
  game(2, 'FinnChess', { userColor: 'b', brilliant: [{ ply: 47, moveNo: 24, fen: NEZH, lastMove: 'd4e3', san: 'Rxf4', solution: ['f7f4'], win: 66, mate: null }] }),
  game(3, 'FinnChess', { brilliant: false }),
]);
const pgn4 = `[White "Rival4"]\n[Black "AnnPlays"]\n[Result "0-1"]\n\n${CLASSICS.find((g) => g.id === 'polugaevsky-nezhmetdinov').moves}`;

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(who, viewport = { width: 1280, height: 860 }, hash = '#friends') {
  const phone = viewport.width < 600;
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(SHOTS ? { deviceScaleFactor: 2 } : {}), ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  if (who) await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.session')) localStorage.setItem('tactics-trainer.session', s); },
    JSON.stringify({ access_token: who.access_token, refresh_token: who.refresh_token, expires_at: Date.now() + 36e5, user: who.user }));
  if (!SHOTS) await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'sb_publishable_test';" }));
  await ctx.route('https://demo.supabase.co/**', (r) => sb.route(r));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, json: {}, headers: cors }));
  let asked = 0;
  await ctx.route('https://api.chess.com/**', (r) => {
    const url = r.request().url();
    if (url.includes('/pub/titled/')) return r.fulfill({ json: { players: [] }, headers: cors });
    if (url.endsWith('/archives')) return r.fulfill({ json: { archives: [] }, headers: cors });
    if (!/annplays\/games\/2026\/12/.test(url)) return r.fulfill({ status: 404, json: {}, headers: cors });
    asked++;
    return r.fulfill({ headers: cors, json: { games: [{ url: 'https://www.chess.com/game/live/4', pgn: pgn4, rules: 'chess', time_class: 'blitz', end_time: DATE / 1000, white: { username: 'Rival4', result: 'resigned' }, black: { username: 'AnnPlays', result: 'win' } }] } });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  return { ctx, page, asked: () => asked,
    text: async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim(),
    says: (sel, re) => page.waitForFunction(([s, r]) => new RegExp(r).test(document.querySelector(s)?.textContent || ''), [sel, re], { timeout: 20000 }),
    tap: async (a, b) => { await page.click(`#board [data-sq="${a}"]`); await page.click(`#board [data-sq="${b}"]`); },
    yellow: () => page.evaluate(() => [...document.querySelectorAll('#view-friends .primary')].filter((e) => e.offsetParent).length),
    fits: () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    shot: async (n, full = false) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full }); } } };
}

try {
  {
    const { ctx, page, text, says, yellow } = await open(null);
    await says('#fr-body', 'need an account');
    check(await page.isHidden('#fr-main') && await yellow() === 1 && await page.isVisible('#fr-body a[href="#account/create"]'), 'signed out, the page says why and offers an account');
    check(!sb.log.some((l) => /friends/.test(l.path)), 'and asks the database for nothing');
    await page.goto(URL_ + '#train');
    check(await page.locator('#puzzle-card h2').count() === 1 && !/account/i.test(await text('#puzzle-card h2')), 'the rest stays open');
    await ctx.close();
  }
  const a = await open(ann);
  await a.says('#fr-feed', 'No friends here yet');
  check(await a.yellow() === 1 && await a.page.locator('#fr-go.primary').count() === 1, 'with no friends yet, Send request is the one yellow button');
  check(await a.page.locator('#view-friends .subnav a.on').textContent() === 'Friends' && await a.page.locator('nav a[data-view=you].on').count() === 1, 'it is a tab of You');
  await a.says('#fr-own', '24\\.\\.\\. Rxf4');
  check(a.asked() === 1, 'a brilliant move is found in a game imported before they were kept');
  await a.shot('empty-desktop', true);
  await a.page.fill('#fr-name', 'nobody_here');
  await a.page.click('#fr-go');
  await a.says('#fr-msg', 'Nobody here has connected');
  check(true, 'an unknown name is said to be one');
  await a.page.fill('#fr-name', '!!');
  await a.page.keyboard.press('Enter');
  await a.says('#fr-msg', 'usernames are 3 to 25');
  await a.page.fill('#fr-name', 'https://www.chess.com/member/finnchess');
  await a.page.click('#fr-go');
  await a.says('#fr-msg', 'Request sent');
  check(/FinnChess/.test(await a.text('#fr-people')) && await a.page.locator('.fr-move').count() === 0, 'a request waits, and shows no moves yet');

  const f = await open(finn, undefined, '#home');
  await f.says('#t-stats', '1friend request');
  check(true, 'Today tells the other player');
  await f.page.click('#t-stats a[href="#friends"]');
  await f.says('#fr-asking', 'AnnPlays wants to be friends');
  await f.shot('request-desktop');
  await f.page.click('[data-yes]');
  await f.says('#fr-people', 'Your friends');
  check(await f.page.locator('#fr-asking section').count() === 0, 'Accept makes them friends');
  for (let i = 0; i < 60 && !sb.tables.user_games.some((g) => g.id === 'chesscom:g4' && g.data.brilliant); i++) await f.page.waitForTimeout(200); // Ann's browser saves it a few seconds later
  await f.page.reload();
  await f.says('#fr-feed', 'Rival4');
  check(/1 still to find/.test(await f.text('#fr-feed')), 'the move found in Ann\'s older game reached Finn');
  await f.ctx.close();

  await a.page.reload();
  await a.says('#fr-feed', '2 still to find');
  check(await a.page.locator('.fr-move').count() === 2 && await a.yellow() === 1, 'both of Finn\'s moves are there, with one yellow button');
  const feed = await a.page.evaluate(() => document.querySelector('#fr-feed').outerHTML);
  check(!/Nxe5|Rxf4|88|1510|1525/.test(feed), 'nothing on the page gives a move, a rating or a chance away');
  await a.shot('feed-desktop', true);
  await a.page.goto(URL_ + '#home');
  await a.says('#t-stats', '2brilliant moves by friends');
  await a.shot('today-desktop');
  await a.page.goto(URL_ + '#friends');
  await a.page.click('#fr-feed .acts .primary');
  await a.page.waitForSelector('#p-hint');
  check(/FinnChess found a brilliant move here\. Can you\?/.test(await a.text('#puzzle-card')), 'it opens on Train under Finn\'s name');
  check(!/Nxe5|88|1510/.test(await a.text('#view-train .train')) && await a.page.evaluate(() => 'rest' in document.documentElement.dataset), 'where the answer, the ratings and the bar stay hidden');
  const boxes = await a.page.evaluate(() => ['#view-train > .win-now', '#p-details'].map((q) => document.querySelector(q).getBoundingClientRect()).map((r) => [r.top, r.bottom, r.height]));
  check(!boxes[0][2] || !boxes[1][2] || boxes[0][1] <= boxes[1][0], `the chance and Details don't overlap (${JSON.stringify(boxes.map((b) => b.map(Math.round)))})`);
  await a.shot('solve-desktop');
  await a.tap('f3', 'e5');
  await a.page.waitForFunction(() => document.querySelector('#board [data-sq="d1"] .bB'), null, { timeout: 15000 });
  await a.page.waitForTimeout(300);
  await a.tap('c4', 'f7');
  await a.page.waitForFunction(() => document.querySelector('#board [data-sq="e7"] .bK'), null, { timeout: 15000 });
  await a.page.waitForTimeout(300);
  await a.tap('c3', 'd5');
  await a.says('#puzzle-card', 'FinnChess played Nxe5 in the game');
  check(!/Puzzle rating/.test(await a.text('#puzzle-card')), 'solving it leaves the puzzle rating as it was');
  check(/1510/.test(await a.text('#p-about .pz-players')), 'the ratings show once it is over');
  await a.shot('solved-desktop');
  check(await a.text('#p-next') === 'Next puzzle', 'the next one is one click away');
  await a.page.click('#p-next');
  await a.page.waitForSelector('#p-hint');
  check(await a.page.locator('#board [data-sq="h2"] .bQ').count() === 1, 'and it is the other brilliant move');
  await a.tap('f7', 'f4');
  await a.says('#puzzle-card', 'Rxf4 is brilliant');
  check(await a.text('#p-next') === 'Back to friends', 'after the last one the button leads back');
  await a.page.click('#p-next');
  await a.says('#fr-feed', 'You have found them all');
  check(/You found Nxe5/.test(await a.text('#fr-feed')) && await a.yellow() === 0, 'solved moves are named on the page');
  check(await a.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length) === 0, 'a friend\'s move does not join your own puzzles');
  await a.page.goto(URL_ + '#train');
  await a.page.waitForTimeout(300);
  check(!/FinnChess/.test(await a.text('#puzzle-card')), 'Train goes back to your own puzzles');

  const p = await open(ann, { width: 375, height: 760 });
  await p.says('#fr-feed', 'still to find');
  check(await p.fits(), 'on a phone nothing sticks out');
  const order = await p.page.evaluate(() => ['fr-feed', 'fr-form', 'fr-mine'].map((id) => document.getElementById(id).getBoundingClientRect().top));
  check(order[0] < order[1] && order[1] < order[2], 'the moves come first, then adding a friend, then your own');
  check(await p.page.evaluate(() => [...document.querySelectorAll('#fr-main :is(button, input, select)')].every((e) => e.getBoundingClientRect().height >= 40)), 'and everything is big enough to tap');
  await p.shot('feed-phone', true);
  await p.ctx.close();

  await a.page.goto(URL_ + '#friends');
  await a.page.click('[data-remove]');
  check(await a.text('[data-remove]') === 'Click again to remove' && await a.page.evaluate(() => 'remove' in document.activeElement.dataset), 'removing a friend asks once more');
  await a.page.click('[data-remove]');
  await a.says('#fr-feed', 'No friends here yet');
  check(await a.page.locator('.fr-move').count() === 0, 'and their moves go with them');

  sb.noFriends = true;
  const off = await open(finn);
  await off.says('#fr-body', 'not turned on');
  check(await off.page.isHidden('#fr-main'), 'before the database is set up the page says so');
  await off.page.goto(URL_ + '#home');
  check(!/friend/.test(await off.text('#t-stats')), 'and Today says nothing about it');
  check(!errors.length, `no page errors ${errors.join(' | ')}`);
} catch (e) { check(false, e.stack); } finally { await browser.close(); server.kill(); }
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
