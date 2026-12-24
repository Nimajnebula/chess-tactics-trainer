// Browser test for Start over: clearing every puzzle and game leaves the five basic ones, Undo
// brings everything back, the basics play and don't touch your rating, and Masters stays.
// Run: node test/e2e-start-over.mjs   (needs playwright and Chrome; starts python's http.server on :8783)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { basicPuzzles } from '../js/basics.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8783', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8783/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const P = (i) => ({ id: `chesscom:g${i}#1`, gameId: `chesscom:g${i}`, site: 'Chess.com', date: 1765900000000, user: 'TestUser', opponent: `Rival${i}`, userColor: 'w', ply: 1, moveNo: 1,
  fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], bestSan: 'Ra8#', playedSan: 'Kf2', lastMove: null, category: 'missed_win', themes: [], playedWin: 40, bestWin: 100, mate: 1,
  box: 0, due: 0, attempts: 1, solved: 0, added: 1765900000000 });
const puzzles = Object.fromEntries([1, 2, 3].map((i) => [P(i).id, P(i)]));
const games = Object.fromEntries([1, 2, 3].map((i) => [`chesscom:g${i}`, { id: `chesscom:g${i}`, site: 'Chess.com', user: 'TestUser', result: 'win', userColor: 'w', found: [] }]));
const state = { puzzles, games, analysed: {}, lastImport: null, days: ['2026-12-20'], rating: { r: 1620, rd: 80, vol: 0.06, n: 9, wins: 6, hist: [], mt: 5 } };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('tactics-trainer.v1', s); localStorage.setItem('seeded', '1'); } }, JSON.stringify(state));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const saved = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('tactics-trainer.v1')); return { p: Object.keys(s.puzzles).sort(), g: Object.keys(s.games).length, r: Math.round(s.rating?.r), n: s.rating?.n, days: s.days?.length }; });
  const basics = basicPuzzles().map((p) => p.id).sort().join();

  await page.goto(URL_ + '#library');
  await page.click('.lib-moved a');
  await page.click('#b-clear');
  check((await saved()).p.length === 3 && /again/.test(await page.textContent('#b-clear')), 'the first click only asks');
  await page.click('#b-clear');
  let s = await saved();
  check(s.p.join() === basics && s.g === 0, 'the second clears the puzzles and games and adds the five basic ones');
  check(s.n === 0 && s.days === 1, 'the puzzle rating starts again and the streak stays');
  await page.goto(URL_ + '#library');
  check(await page.locator('#lib-list .pcard').count() === 5, 'Your puzzles shows five boards');
  check(!/undefined|NaN|null/.test(await page.textContent('#view-library')), 'with nothing missing on their cards');
  await page.screenshot({ path: '/tmp/e2e-start-over.png', fullPage: true });
  await page.goto(URL_ + '#settings/data');
  await page.click('#b-undo');
  s = await saved();
  check(s.p.length === 3 && s.p[0].startsWith('chesscom:') && s.g === 3 && s.r === 1620, 'Undo brings the old puzzles, games and rating back, without the basics');
  check(await page.isHidden('#b-undo'), 'and goes away');
  await page.click('#b-clear'); await page.click('#b-clear');
  // The backup: a copy brings the cleared collection back in.
  await page.click('#b-box summary');
  await page.fill('#b-text', JSON.stringify(state));
  await page.click('#b-restore');
  check((await saved()).p.length === 3 && /restored/.test(await page.textContent('#b-msg')), 'a backup restores from Settings');
  await page.click('#b-clear'); await page.click('#b-clear');
  await page.reload();
  check((await saved()).p.join() === basics, 'still cleared after a reload');

  // Play all five.
  await page.goto(URL_ + '#train');
  const all = Object.fromEntries(basicPuzzles().map((p) => [p.id, p]));
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector('#p-hint');
    const p = all[await page.getAttribute('#puzzle-card .card', 'data-id')];
    for (let k = 0; k < p.solution.length; k += 2) {
      if (k) await page.waitForTimeout(700); // the reply is played
      await page.click(`#board [data-sq="${p.solution[k].slice(0, 2)}"]`);
      await page.click(`#board [data-sq="${p.solution[k].slice(2, 4)}"]`);
    }
    await page.waitForSelector('#p-next');
    const text = await page.textContent('#view-train .train');
    check(/ (wins|is checkmate)/.test(text) && text.includes(p.idea) && !/undefined|NaN|null/.test(text), `${p.name} plays through and explains itself`);
    if (!i) await page.screenshot({ path: '/tmp/e2e-basic.png' });
    await page.click('#p-next');
  }
  // The session goes on to an endgame; skip it.
  await page.click('[data-day-skip=endgame]');
  await page.waitForSelector('#view-done:not([hidden])');
  check(/^All five/.test(await page.textContent('#done-body h1')) && /That's today done\./.test(await page.textContent('#done-body .lede')) && await page.locator('.done-list .found').count() === 5, 'then today is done, with all five found: ' + await page.textContent('#done-body h1'));
  check((await saved()).n === 0, 'they did not change the puzzle rating');

  // Cleared by the first version, which left the rating counting the old puzzles.
  await page.evaluate(() => { const k = 'tactics-trainer.v1', s = JSON.parse(localStorage.getItem(k)); delete s.clearedAt; s.rating = { r: 1620, rd: 80, vol: 0.06, n: 15, wins: 8, hist: [['start', 1500], ['2026-12-21', 1620]], mt: 5 }; localStorage.setItem(k, JSON.stringify(s)); });
  await page.goto(URL_ + '#profile'); await page.reload();
  await page.waitForSelector('#pf-body .empty-page');
  check(!/Puzzles rated|1620/.test(await page.textContent('#view-profile')), 'Profile no longer counts puzzles cleared earlier');

  // A second tab left open from before a clear must not bring the puzzles and solves back.
  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), JSON.stringify({ ...state, puzzles: Object.fromEntries(Object.entries(puzzles).map(([id, p]) => [id, { ...p, solved: 1, box: 1, last: Date.now() }])) }));
  const old = await ctx.newPage();
  old.on('pageerror', (e) => errors.push(e.message));
  await old.goto(URL_ + '#home');
  await old.waitForFunction(() => /You have found every move from your games/.test(document.querySelector('#t-sub').textContent));
  check(true, 'an open tab has nothing left to find in its games: ' + await old.textContent('#t-sub'));
  await page.goto(URL_ + '#settings/data'); await page.reload();
  await page.click('#b-clear'); await page.click('#b-clear');
  await old.waitForFunction(() => /^Five moves to find/.test(document.querySelector('#t-title').textContent) && /Basic ones/.test(document.querySelector('#t-sub').textContent));
  check(true, 'clearing in another tab brings the five basics there too');
  await old.evaluate(async () => { (await import('./js/store.js')).setAutoCheck(true); });
  check((await saved()).p.join() === basics, 'and when it saves something, the cleared puzzles stay gone');
  await old.close();

  // A new visitor: nothing saved, and a button for the basics.
  await page.evaluate(() => localStorage.removeItem('tactics-trainer.v1'));
  await page.goto(URL_ + '#home'); await page.reload();
  await page.click('#t-acts [data-basics]');
  await page.waitForSelector('#puzzle-card .card[data-id^="basic:"]');
  check((await saved()).p.join() === basics, 'a new visitor can start with the five from Today');
  await page.goto(URL_ + '#masters');
  await page.waitForSelector('#view-masters .mcard');
  check(await page.locator('#view-masters .mcard').count() > 5, 'the Masters games are still there');
  check(!errors.length, `no errors in the page ${errors.join('; ')}`);
} catch (e) { check(false, e.stack); } finally { await browser.close(); server.kill(); }
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
