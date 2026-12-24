// Browser test for other players' puzzles and Puzzle survival, with a pretend shared database
// (Supabase's REST API, mocked here): the Train switch to Other players, solving one (it stays
// out of your collection), then a survival run: solve, miss three, run over, best score kept.
// Run: node test/e2e-survival.mjs   (needs playwright and Chrome; starts python's http.server on :8775)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { classicPuzzles } from '../js/survival.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8775', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL0 = 'http://127.0.0.1:8775/';

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const MATE1 = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 30';
const MINE = '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 40';
const now = Date.now();
const own = { id: 'g0#78', gameId: 'g0', category: 'missed_win', moveNo: 40, ply: 78, fen: MINE, lastMove: null, solution: ['d2d5'], bestSan: 'Rxd5', playedSan: 'Kf2', bestWin: 99, playedWin: 10, userColor: 'w', themes: ['capture'], opponent: 'Rival', box: 0, due: now, attempts: 0, solved: 0 };
const saved = JSON.stringify({ puzzles: { [own.id]: own }, analysed: { g0: now }, games: {}, lastImport: null });
const shared = (o) => ({ solution: ['b5c7', 'e8d8', 'c7a8'], category: 'missed_win', themes: [], move_no: 20, side: 'w', last_move: null, mate: null, best_win: 95, played_win: 30, time_class: 'blitz', created_at: new Date(now - 86400000).toISOString(), ...o });
const rows = [
  shared({ fen: FORK }),
  shared({ fen: MATE1, solution: ['a1a8'], move_no: 30, mate: 1, best_win: 100, played_win: 50, time_class: 'rapid' }),
  shared({ fen: MINE, solution: ['d2d5'] }), // the player's own puzzle, shared: left out of Other players
];

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// Every position the survival page can show, by piece placement.
const known = new Map();
const lichess = JSON.parse(readFileSync(`${root}data/level-puzzles.json`, 'utf8')).puzzles.map(([, fen, , answer]) => ({ fen, solution: answer.split(' ') }));
for (const p of [...lichess, ...classicPuzzles(), own, ...rows.map((r) => ({ fen: r.fen, solution: r.solution }))]) known.set(p.fen.split(' ')[0], p);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export const SUPABASE_URL = 'https://demo.supabase.co'; export const SUPABASE_KEY = 'sb_publishable_test';" }));
  const asked = [];
  await page.route('https://demo.supabase.co/**', (r) => {
    asked.push(r.request().url());
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
  });
  await page.goto(URL0);
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('tactics-trainer.v1', s); }, saved);

  // The position on a board, as FEN piece placement.
  const placement = (sel) => page.$eval(sel, (b) => {
    const at = {};
    b.querySelectorAll('[data-sq]').forEach((d) => { const pc = d.querySelector('.pc'); if (pc) at[d.dataset.sq] = pc.className.split(' ')[1]; });
    const rowsOut = [];
    for (let r = 8; r >= 1; r--) {
      let s = '', gap = 0;
      for (const f of 'abcdefgh') {
        const pc = at[f + r];
        if (!pc) { gap++; continue; }
        if (gap) { s += gap; gap = 0; }
        s += pc[0] === 'w' ? pc[1] : pc[1].toLowerCase();
      }
      rowsOut.push(s + (gap || ''));
    }
    return rowsOut.join('/');
  });
  const move = async (board, uci) => { await page.click(`${board} [data-sq="${uci.slice(0, 2)}"]`); await page.click(`${board} [data-sq="${uci.slice(2, 4)}"]`); if (uci[4]) await page.click(`${board} .promo [data-promo="${uci[4]}"]`); };

  // 1. Train: My games by default, then Everyone.
  await page.goto(URL0 + '#train');
  await page.reload();
  await page.waitForSelector('#puzzle-card .card');
  check(await page.getAttribute('#f-src [data-src="mine"]', 'aria-pressed') === 'true', 'Train starts on My games');
  await page.click('#f-pick summary'); await page.click('#f-src [data-src="community"]');
  await page.waitForFunction(() => /Shared by a player/.test(document.querySelector('#view-train .train')?.textContent || ''));
  const card = (await page.textContent('#p-about')).replace(/\s+/g, ' ');
  check(/A player missed something here/.test(card), 'other players\' puzzles say "a player": ' + card.slice(0, 140));
  check(!/Rival|You vs|vs Opponent/.test(card), 'no names on other players\' puzzles');
  check(/rating \d+/.test(card), 'the card shows a difficulty rating');
  check(asked.some((u) => /order=created_at.desc/.test(u)), 'downloads every shared puzzle');
  const count = (await page.textContent('#p-about .count')).trim();
  check(/^2 puzzles in this list/.test(count), 'your own shared puzzle is left out of Other players: ' + count);

  // Solve whichever one is on the board.
  const fen1 = await placement('#board');
  const p1 = known.get(fen1);
  check(!!p1 && p1.fen !== MINE, 'the board shows a shared puzzle');
  for (let i = 0; i < p1.solution.length; i += 2) { await move('#board', p1.solution[i]); await page.waitForTimeout(650); }
  await page.waitForFunction(() => !!document.querySelector('#p-next'));
  check(/The best move is/.test(await page.textContent('#p-about')), 'after solving it explains the answer');
  const st = await page.evaluate(() => ({ coll: Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles), prog: JSON.parse(localStorage.getItem('tactics-trainer.community') || '{}') }));
  check(st.coll.length === 1 && st.coll[0] === own.id, 'it is not added to your collection');
  check(Object.values(st.prog).some((x) => x.solved === 1), 'it is marked solved in this browser');
  await page.click('#p-next');
  await page.waitForTimeout(300);
  check(/^1 puzzle in this list/.test((await page.textContent('#p-about .count')).trim()), 'a solved one leaves the list');

  // The choice is remembered; Your games brings your own back.
  await page.reload();
  await page.waitForFunction(() => /Shared by a player/.test(document.querySelector('#view-train .train')?.textContent || ''));
  check(await page.getAttribute('#f-src [data-src="community"]', 'aria-pressed') === 'true', 'Other players is remembered');
  await page.click('#f-pick summary'); await page.click('#f-src [data-src="mine"]');
  await page.waitForFunction(() => /You played .* here/.test(document.querySelector('#puzzle-card')?.textContent || ''));
  check(true, 'My games shows your own puzzle again');

  // 2. Survival.
  await page.click('nav a[data-view="practice"]'); await page.click('[data-quad=survival] a.u');
  await page.waitForSelector('#sv-start');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'practice', 'Survival is one of the Practice pages');
  await page.waitForFunction(() => /\d+ puzzles:/.test(document.querySelector('#sv-pool')?.textContent || ''));
  const pool = await page.textContent('#sv-pool');
  check(/2 from other players/.test(pool) && /1 from your games/.test(pool) && /famous combinations/.test(pool) && /from Lichess/.test(pool), 'the pool counts every source: ' + pool);
  await page.click('#sv-start');
  await page.waitForSelector('#sv-panel .sv-rating');
  const r1 = +(await page.textContent('#sv-panel .sv-rating')).match(/\d+/)[0];

  // Solve three in a row; each should be at least as hard as the run's easiest.
  const ratings = [r1];
  for (let k = 0; k < 3; k++) {
    const fen = await placement('#sv-board');
    const p = known.get(fen);
    if (!p) { check(false, 'unknown survival position ' + fen); break; }
    for (let i = 0; i < p.solution.length; i += 2) { await move('#sv-board', p.solution[i]); await page.waitForTimeout(800); }
    await page.waitForFunction((n) => document.querySelector('#sv-stats .stat.solved b')?.textContent === String(n), k + 1);
    await page.waitForFunction((prev) => document.querySelector('#sv-panel .sv-rating') && !/Solved/.test(document.querySelector('#sv-panel .status')?.textContent || '') && document.querySelector('#sv-panel .card-top .meta')?.textContent.includes(`Puzzle ${prev + 1}`), k + 1);
    ratings.push(+(await page.textContent('#sv-panel .sv-rating')).match(/\d+/)[0]);
  }
  check(true, 'three survival puzzles solved, ratings ' + ratings.join(' '));
  check(ratings[3] >= ratings[0], 'puzzles get harder as you go');
  check(await page.textContent('#sv-stats .stat.solved b') === '3', 'the score counts solved puzzles');

  // Three mistakes: hang the most valuable piece each time.
  const blunder = ({ fen, solution }) => {
    const c = new Chess(fen);
    let worst = null;
    for (const m of c.moves({ verbose: true })) {
      const after = new Chess(c.fen()); after.move(m);
      if (after.isCheckmate() || m.lan === solution[0]) continue; // hanging a piece is sometimes the answer
      const hung = after.attackers(m.to, after.turn()).length && !after.attackers(m.to, c.turn()).length ? { q: 9, r: 5, b: 3, n: 3, p: 1, k: 0 }[m.piece] : 0;
      if (!worst || hung > worst.hung) worst = { m, hung };
    }
    return worst.m.lan;
  };
  for (let k = 0; k < 3; k++) {
    const fen = await placement('#sv-board');
    const p = known.get(fen);
    await move('#sv-board', blunder(p));
    await page.waitForFunction(() => /isn't it|works too|checkmate/.test(document.querySelector('#sv-panel .status')?.textContent || '') || document.querySelector('.sv-over'), null, { timeout: 30000 });
    const status = await page.$eval('#sv-panel', (e) => e.textContent);
    if (/works too/.test(status)) { check(false, 'the blunder was accepted: ' + status); break; }
    if (k < 2) {
      check(/(life|lives) left/.test(status), 'a mistake costs a life: ' + status.replace(/\s+/g, ' ').slice(0, 120));
      await page.click('#sv-next');
      await page.waitForSelector('#sv-panel .sv-rating');
    }
  }
  await page.waitForSelector('.sv-over', { timeout: 5000 });
  const over = (await page.textContent('.sv-over')).replace(/\s+/g, ' ');
  check(/Run over/.test(over) && /3 solved/.test(over), 'three mistakes end the run: ' + over.slice(0, 100));
  check(/new best/.test(over), 'the first run is a new best');
  check(await page.$$eval('.sv-runlog i', (is) => is.length) === 6, 'the run log shows every puzzle');
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.survival-best')));
  check(best?.score === 3 && best.rating >= ratings[0], 'the best score is saved');
  check(await page.textContent('#sv-stats .stat.total b') === '3', 'Best shows on the page');
  const coll = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(coll === 1, 'survival adds nothing to your collection');

  // Play again starts over with three lives.
  await page.click('#sv-again');
  await page.waitForSelector('#sv-panel .sv-rating');
  check(await page.$$eval('#sv-stats .sv-lives i.on', (is) => is.length) === 3, 'Play again starts with three lives');
  await page.click('#sv-end');
  await page.waitForSelector('.sv-over');
  check(/0 solved/.test(await page.textContent('.sv-over')), 'End run stops the run');

  // 3. Phone width: board first, nothing wider than the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#sv-again');
  await page.waitForSelector('#sv-panel .sv-rating');
  const fit = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, board: document.querySelector('#sv-board').getBoundingClientRect(), panel: document.querySelector('#sv-panel').getBoundingClientRect().top }));
  check(fit.w <= 390, `fits a phone (${fit.w}px)`);
  check(fit.board.top < fit.panel, 'the board comes before the panel on a phone');
  await page.goto(URL0 + '#train');
  await page.click('#f-pick summary');
  const seg = await page.$eval('#f-src', (e) => e.getBoundingClientRect().right);
  check(seg <= 390, `the switch fits a phone (${Math.round(seg)}px)`);

  // 4. No database: Other players says so, and Survival still has the famous combinations.
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await p2.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await p2.goto(URL0 + '#train');
  await p2.waitForSelector('#f-pick');
  await p2.evaluate(() => localStorage.clear());
  await p2.click('#f-pick summary'); await p2.click('#f-src [data-src="community"]');
  await p2.waitForFunction(() => /No puzzles from other players yet/.test(document.querySelector('#view-train .train')?.textContent || ''));
  check(true, 'with no database, Other players says there are none yet');
  await p2.click('[data-src-switch="mine"]');
  check(await p2.getAttribute('#f-src [data-src="mine"]', 'aria-pressed') === 'true', 'Back to your puzzles switches back');
  await p2.goto(URL0 + '#survival');
  await p2.waitForFunction(() => /famous combinations/.test(document.querySelector('#sv-pool')?.textContent || ''));
  check(!/other players/.test(await p2.textContent('#sv-pool')), 'Survival works on the famous combinations alone');

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
