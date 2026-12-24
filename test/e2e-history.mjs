// Browser test: imports the newest 500 games of a long Chess.com history (Auto analysis) with the API
// faked, and checks it finishes in time with several engines working at once.
// Run: node test/e2e-history.mjs            (24 games, about a minute)
//      GAMES=500 node test/e2e-history.mjs  (the full 500, to time the 5-minute goal)
//      GAMES=500 HISTORY=2000 node test/e2e-history.mjs  (a longer history: only the newest 500 run)
//      GAMES=500 MODE=quick node test/e2e-history.mjs     (time another setting against its limit)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8766', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const COUNT = +process.env.GAMES || 24; // games expected to be analyzed
const HISTORY = +process.env.HISTORY || COUNT; // games the fake account has
const MODE = process.env.MODE || 'auto'; // quick, auto, standard or deep
const LIMIT = { quick: 120, auto: 300, standard: 600, deep: 1200 }[MODE];
const PER_MONTH = 30;
const pgns = JSON.parse(readFileSync(new URL('./fixtures/sample-games.json', import.meta.url)));
const months = Array.from({ length: Math.ceil(HISTORY / PER_MONTH) }, (_, i) => `https://api.chess.com/pub/player/testuser/games/m${String(i).padStart(3, '0')}`);
const monthGames = (m) => {
  const out = [];
  for (let k = m * PER_MONTH; k < Math.min(HISTORY, (m + 1) * PER_MONTH); k++) {
    const white = k % 2 === 0;
    const pgn = `[Event "Live Chess"]\n[White "${white ? 'TestUser' : 'Rival'}"]\n[Black "${white ? 'Rival' : 'TestUser'}"]\n[Result "*"]\n\n${pgns[k % pgns.length].replace(/^\[.*\]\n/gm, '').trim()}`;
    out.push({ url: `https://www.chess.com/game/live/${k}`, uuid: `h${k}`, pgn, rules: 'chess', time_class: 'blitz', end_time: 1800000000 - k,
      white: { username: white ? 'TestUser' : 'Rival', result: 'win' }, black: { username: white ? 'Rival' : 'TestUser', result: 'resigned' } });
  }
  return out;
};

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 850 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Never touch the live puzzle-of-the-week database from a test: it answers with no shared puzzles.
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    // Chess.com's titled-player lists (asked for opponent titles): nobody here has a title.
    if (url.includes('/pub/titled/')) return route.fulfill({ json: { players: [] }, headers: { 'access-control-allow-origin': '*' } });
    const body = url.endsWith('/archives') ? { archives: months } : { games: monthGames(months.indexOf(url)) };
    route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  // Count the engines the page starts.
  await page.addInitScript(() => {
    const W = window.Worker;
    window.__workers = 0;
    window.Worker = class extends W { constructor(...a) { super(...a); window.__workers++; } };
  });

  await page.goto('http://127.0.0.1:8766/#import');
  check(await page.$eval('#i-depth', (s) => s.value) === 'auto', 'Auto analysis is the default');
  const choices = await page.$$eval('#i-max option', (os) => os.map((o) => o.value));
  check(choices.at(-1) === '500' && !choices.includes('all'), `most games offered is 500 (${choices.join(', ')})`);
  await page.fill('#i-user', 'TestUser');
  await page.selectOption('#i-depth', MODE);
  await page.selectOption('#i-max', COUNT > 250 ? '500' : COUNT > 100 ? '250' : COUNT > 50 ? '100' : COUNT > 25 ? '50' : '25');
  const t0 = Date.now();
  await page.click('#i-go');
  await page.waitForFunction(() => /\d+:\d\d so far/.test(document.getElementById('st-sub')?.textContent || ''), null, { timeout: 30000 });
  check(true, 'progress shows the time so far: ' + await page.textContent('#st-sub'));
  await page.waitForFunction(() => /Done\./.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: (LIMIT + 60) * 1000 });
  const secs = (Date.now() - t0) / 1000;
  const headText = await page.textContent('#st-head');
  check(new RegExp(`from ${COUNT} games`).test(headText), headText);
  check(secs < LIMIT, `${COUNT} games analyzed in ${secs.toFixed(0)} s on ${MODE} (limit ${LIMIT} s)`);
  const cores = await page.evaluate(() => navigator.hardwareConcurrency);
  const workers = await page.evaluate(() => window.__workers);
  check(workers === Math.max(1, Math.min(cores - 1, 8)), `${workers} engines on ${cores} cores`);
  const stored = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).games).length);
  check(stored === COUNT, `all ${COUNT} games saved for the openings report (${stored})`);
  await page.screenshot({ path: '/tmp/e2e-history.png' });

  // Running it again skips everything.
  await page.click('#i-go');
  await page.waitForFunction(() => /already analyzed/.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 30000 });
  check(true, 'second run: ' + await page.textContent('#st-head'));

  // Stop works part-way through.
  await page.uncheck('#i-skip');
  await page.click('#i-go');
  await page.waitForFunction(() => /games done|Analyzing game/.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.click('#i-cancel');
  await page.waitForFunction(() => /Stopped\./.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 60000 });
  check(true, 'stop: ' + await page.textContent('#st-head'));
  check(await page.isEnabled('#i-go'), 'the import button works again after stopping');

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
