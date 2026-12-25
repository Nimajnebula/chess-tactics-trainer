// Browser test for a rating that isn't yours: a player whose old saves include a streamer's
// games with no names. The site looks the games up once, and the Profile shows only their own.
// Run: node test/e2e-own-rating.mjs   (needs playwright and Chrome; starts python's http.server on :8796)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8796', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8796/';
const T = Date.UTC(2026, 11, 15, 12);
const link = (n) => `https://www.chess.com/game/live/${n}`;
const G = (n, o) => [`chesscom:${n}`, { id: `chesscom:${n}`, site: 'Chess.com', url: link(n), date: T + n, timeClass: 'blitz', userColor: 'w', result: 'win', how: '', opponent: `Opp${n}`, curve: [], found: [], chancesMissed: 0, opening: {}, ...o }];
const mine = [1, 2, 3], theirs = [4, 5, 6];
const games = Object.fromEntries([...mine.map((n) => G(n, { myRating: 1400 + n })), ...theirs.map((n) => G(n, { myRating: 2950 + n - 2 }))]);
const analysed = Object.fromEntries(Object.keys(games).map((k, i) => [k, 1000 + i]));
const P = { id: 'chesscom:4#10', gameId: 'chesscom:4', category: 'missed_win', moveNo: 20, ply: 38, fen: 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20', lastMove: null, solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 90, playedWin: 50, userColor: 'w', themes: ['fork'], opponent: 'Opp4', site: 'Chess.com', gameUrl: link(4), date: T };
const state = (accounts) => JSON.stringify({ puzzles: { [P.id]: P }, analysed, games, accounts, autoCheck: false, lastImport: null });
const row = (n, w) => ({ url: link(n), white: { username: w }, black: { username: `Opp${n}` } });
const lists = { testuser: mine.map((n) => row(n, 'TestUser')), streamer: theirs.map((n) => row(n, 'Streamer')) };
for (const n of mine) lists[`opp${n}`] = [row(n, 'TestUser')];
for (const n of theirs) lists[`opp${n}`] = [row(n, 'Streamer')];

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(accounts) {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  let calls = 0;
  await page.route(/googleapis|supabase\.co|lichess\.org/, (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('https://api.chess.com/**', (r) => {
    const headers = { 'access-control-allow-origin': '*' }, u = r.request().url();
    if (u.includes('/titled/')) return r.fulfill({ json: { players: [] }, headers });
    calls++;
    const who = u.match(/player\/([^/]+)\/games/)?.[1];
    return lists[who] ? r.fulfill({ json: { games: lists[who] }, headers }) : r.fulfill({ status: 404, json: {}, headers });
  });
  await page.goto(URL_ + '#how');
  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), state(accounts));
  await page.goto(URL_ + '#ratings');
  await page.reload();
  await page.waitForFunction(() => /1403/.test(document.querySelector('#pf-ratings')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  return { page, calls: () => calls };
}
try {
  const a = await open({ chesscom: { user: 'TestUser', linkedAt: 1, checkedAt: Date.now() } });
  const card = await a.page.textContent('#pf-ratings');
  check(/1403blitz, Chess\.com/.test(card) && !/29\d\d/.test(card), 'linked: your own rating, not the streamer\'s: ' + card.replace(/\s+/g, ' ').trim());
  await a.page.goto(URL_ + '#weaknesses');
  await a.page.waitForSelector('#ha-body > *');
  check(/last 3 games/.test(await a.page.textContent('#ha-sub')), 'linked: only your 3 games count: ' + await a.page.textContent('#ha-sub'));
  await a.page.goto(URL_ + '#ratings');
  const saved = await a.page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.v1')));
  check(saved.games['chesscom:4'].user === 'Streamer' && saved.puzzles['chesscom:4#10'].user === 'Streamer', 'the streamer\'s game and its puzzle now carry their name');
  check(await a.page.locator('.pf-guess').count() === 0, 'linked: no note about whose games these are');
  const before = a.calls();
  await a.page.reload();
  await a.page.waitForSelector('#pf-ratings > *');
  await a.page.waitForTimeout(500);
  check(a.calls() === before, `the next visit asks Chess.com nothing (${before} requests the first time)`);

  const b = await open({});
  const card2 = await b.page.textContent('#pf-ratings');
  check(/1403blitz, Chess\.com/.test(card2) && !/29\d\d/.test(card2), 'not linked: the first import is yours, not the streamer\'s');
  await b.page.goto(URL_ + '#profile');
  check(/Counting TestUser's Chess\.com games as yours/.test(await b.page.textContent('.pf-guess')), 'not linked: the page says whose games it counts');
  check(!errors.length, 'no page errors: ' + errors.join(' | '));
} finally { await browser.close(); server.kill(); }
console.log(ok ? '\nAll own-rating checks passed.' : '\nSome own-rating checks FAILED.');
process.exit(ok ? 0 : 1);
