// The note about new games being analyzed: closed once, it stays closed until that check is done, on other
// pages and after opening the site again. The next new games get a note again. On a phone, as Ben saw it.
// Run: node test/e2e-note.mjs   (needs playwright and Chrome; starts python's http.server on :8937)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8937', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8937/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const now = Date.now(), cors = { 'access-control-allow-origin': '*' };
const LINE = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. Bb3 Ba7 9. h3 h6 10. Nbd2 Re8 11. Nf1 Be6 12. Bc2 d5 13. exd5 Bxd5 14. Ng3 Qd6 15. Be3 Rad8 16. Bxa7 Nxa7 17. Nf5 Qf8';
const game = (n) => ({ url: `https://www.chess.com/game/live/${n}`, uuid: `u${n}`, rules: 'chess', time_class: 'blitz', time_control: '180', end_time: Math.floor(now / 1000) - 4000 + n,
  pgn: `[White "Ann"]\n[Black "Rival${n}"]\n[Result "0-1"]\n\n${LINE} 0-1`, white: { username: 'Ann', rating: 1400, result: 'resigned' }, black: { username: `Rival${n}`, rating: 1410, result: 'win' } });
let list = Array.from({ length: 8 }, (_, i) => game(i + 1));
const month = new Date(now), archive = `https://api.chess.com/pub/player/ann/games/${month.getUTCFullYear()}/${String(month.getUTCMonth() + 1).padStart(2, '0')}`;

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s);
    window.notes = [];
    new MutationObserver(() => { const t = document.getElementById('sync-toast')?.textContent.trim(); if (t && t !== window.notes.at(-1)) window.notes.push(t); }).observe(document, { childList: true, subtree: true, characterData: true });
  }, JSON.stringify({ puzzles: {}, analysed: {}, games: {}, autoCheck: true, accounts: { chesscom: { user: 'Ann', linkedAt: now - 9e7, checkedAt: now - 8e7 } } }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '', headers: cors }));
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url();
    return r.fulfill({ json: u.includes('/titled/') ? { players: [] } : u.endsWith('/archives') ? { archives: [archive] } : u === archive ? { games: list } : {}, headers: cors });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const kept = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).games).length);
  const notes = () => page.evaluate(() => window.notes);
  const until = async (n) => { for (let i = 0; i < 600 && await kept() < n; i++) await page.waitForTimeout(100); return kept(); };

  await page.goto(URL_ + '#practice');
  await page.waitForSelector('#sync-toast [data-toast-close]');
  check(/^Analyzing your new games: \d of \d done/.test((await notes())[0]), 'a note says new games are being analyzed: ' + (await notes())[0]);
  await page.locator('#sync-toast button').tap();
  check(await page.locator('#sync-toast').count() === 0, 'the × closes it');
  await page.evaluate(() => { window.notes = []; });
  const had = await kept();
  const more = await until(had + 2);
  check(more >= had + 2 && more < 8 && !(await notes()).length, `it stays closed while the next games are done (${had}, then ${more} of 8)`);
  await page.evaluate(() => { location.hash = '#profile'; });
  await page.waitForTimeout(300);
  check(!(await notes()).length, 'and on another page');
  await page.reload();
  const all = await until(8);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('tactics-trainer.closed')).check === false, null, { timeout: 30000 });
  check(all === 8 && !(await notes()).length, `and when the site is opened again before the check is done (${all} of 8 done, ${(await notes()).length} notes)`);

  // New games on a later day: a note of their own.
  list = [...list, game(9)];
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('tactics-trainer.v1')); s.accounts.chesscom.checkedAt = Date.now() - 8e7; localStorage.setItem('tactics-trainer.v1', JSON.stringify(s)); });
  await page.reload();
  await until(9);
  check((await notes()).some((t) => /^Analyzing your new games: 0 of 1/.test(t)), 'the next new game gets a note again');
  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} catch (e) { console.error(e); ok = false; } finally { await browser.close(); server.kill(); }
console.log(ok ? 'NOTE: PASS' : 'NOTE: FAIL');
process.exit(ok ? 0 : 1);
