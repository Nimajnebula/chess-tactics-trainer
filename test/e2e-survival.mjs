// Browser test for other players' puzzles and Puzzle survival, with a pretend shared database
// (Supabase's REST API, mocked here): the Train switch to Other players, solving one (it stays
// out of your collection), then a survival run: solve, miss three, run over, best score kept.
// Run: node test/e2e-survival.mjs   (needs playwright and Chrome; starts python's http.server on :8775)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';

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
for (const p of [...lichess, own, ...rows.map((r) => ({ fen: r.fen, solution: r.solution }))]) known.set(p.fen.split(' ')[0], p);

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
  await page.waitForFunction(() => /You played .* in this game/.test(document.querySelector('#puzzle-card')?.textContent || ''));
  check(true, 'My games shows your own puzzle again');

  // 2. Survival.
  await page.click('nav a[data-view="practice"]'); await page.click('#pr-three a[href="#puzzles"]'); await page.click('#pz-others a[href="#survival"]');
  await page.waitForSelector('#sv-start');
  check(await page.locator('nav a[data-view=practice].on').count() === 1, 'Survival is one of the Puzzles, under Practice');
  await page.waitForFunction(() => /Lichess puzzles/.test(document.querySelector('#sv-pool')?.textContent || ''));
  const pool = await page.textContent('#sv-pool');
  check(/^\d+ Lichess puzzles, rated \d+ to \d+\.$/.test(pool), 'only Lichess puzzles, with their ratings: ' + pool);
  const yellow = () => page.$$eval('#view-survival button, #view-survival a', (els) => els.filter((e) => e.checkVisibility() && getComputedStyle(e).backgroundColor === 'rgb(255, 214, 68)').map((e) => e.id).join());
  const look = () => page.evaluate(() => { const d = document.documentElement; return { bar: d.dataset.winbar, rest: 'rest' in d.dataset, mine: +d.style.getPropertyValue('--mine'), words: document.querySelector('[data-win=survival]').textContent.replace(/\s+/g, ' ').trim() }; });
  const tops = () => page.evaluate(() => ['#sv-panel .say', '#sv-stats .solved', '#sv-stats .sv-lives', '#sv-board'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top)).join());
  // No words of the page run into each other, whatever the window. On a phone the buttons stay above
  // the menu while the words scroll under them, so they are left out there.
  const clear = async (when) => {
    const was = page.viewportSize(), hits = [];
    for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 650], [1190, 600], [1100, 800], [900, 640], [768, 1024], [390, 844], [360, 640], [1200, 800], [1200, 900], [1181, 1000], [1280, 1000], [1366, 1200]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(120);
      hits.push(...await page.evaluate((tag) => {
        const els = [...document.querySelectorAll('[data-win=survival], #view-survival h1, #sv-stats > *, #sv-panel .card > :not(.sv-top, .sv-low), .sv-top > *, .sv-low > *, #sv-board, .sv-miss')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1 && !(innerWidth <= 860 && e.matches('.acts')) && !(e.closest('.head')?.getBoundingClientRect().width <= 1));
        const out = document.documentElement.scrollWidth > innerWidth ? [`${tag}: too wide`] : [];
        els.forEach((a, i) => els.slice(i + 1).forEach((b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (p.left < q.right - 1 && p.right > q.left + 1 && p.top < q.bottom - 1 && p.bottom > q.top + 1) out.push(`${tag}: ${a.id || a.className} on ${b.id || b.className}`); }));
        return out;
      }, `${width}x${height}`));
    }
    await page.setViewportSize(was);
    await page.waitForTimeout(800);
    check(!hits.length, `${when}, nothing overlaps in 14 window sizes: ${hits.join('; ') || 'clear'}`);
  };
  check((await look()).bar === 'survival' && (await look()).mine === 50, 'the page is the evaluation bar, at rest before a run');
  check(await yellow() === 'sv-start', 'Start a run is the one yellow button');
  await clear('before a run');
  await page.click('#sv-start');
  await page.waitForSelector('#sv-panel .sv-rating');
  const still = await look();
  check(still.rest && still.mine === 50 && still.words === '', 'while you solve, the bar rests in the middle and says nothing: ' + still.words);
  check(!/mate|win/i.test(await page.textContent('#sv-panel')), 'and the words do not say how good the position is');
  check(await yellow() === '', 'no yellow while you solve');
  const at = await tops();
  await clear('during a run');
  const r1 = +(await page.textContent('#sv-panel .sv-rating')).match(/\d+/)[0];

  // The next puzzle comes on its own a moment after a solved one.
  // Solve three in a row; each should be at least as hard as the run's easiest.
  const ratings = [r1];
  for (let k = 0; k < 3; k++) {
    const fen = await placement('#sv-board');
    const p = known.get(fen);
    if (!lichess.some((x) => x.fen === p?.fen)) { check(false, 'not a Lichess puzzle position ' + fen); break; }
    for (let i = 0; i < p.solution.length; i += 2) { await move('#sv-board', p.solution[i]); await page.waitForTimeout(800); }
    await page.waitForFunction((n) => document.querySelector('#sv-stats .stat.solved b')?.textContent === String(n), k + 1);
    await page.waitForFunction(() => /^\d+% chance/.test(document.querySelector('[data-win=survival]').textContent), null, { timeout: 1400 }).catch(() => {});
    const up = await look();
    check(!up.rest && /^\d+% chance/.test(up.words) && await page.getAttribute('.sv-about a', 'href').then((h) => /lichess\.org\/training\/\w+$/.test(h)), 'solved, the bar comes on: ' + up.words);
    check(await tops() === at, 'and the words stay where they were');
    await page.waitForFunction((n) => document.querySelector('#sv-panel .sv-about')?.textContent.startsWith(`Puzzle ${n + 1},`), k + 1);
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
    await page.waitForFunction(() => /isn't it|Solved/.test(document.querySelector('#sv-panel').textContent), null, { timeout: 30000, polling: 50 });
    const status = (await page.textContent('#sv-panel')).replace(/\s+/g, ' ');
    if (/Solved/.test(status)) { check(false, 'the blunder was accepted: ' + status); break; }
    check(await page.$$eval('#sv-board .sq.tried', (q) => q.length) === 1, 'the wrong move stays on the board, marked');
    check(/Two lives left|One life left|last life/.test(status), 'a mistake costs a life: ' + status.slice(0, 80));
    await page.waitForFunction(() => /^ ?It was /.test(document.querySelector('#sv-panel .say').textContent));
    const right = await page.$eval('#sv-board .sq.good', (q) => q.dataset.sq);
    check(right === p.solution[0].slice(2, 4), 'then the right move is on the board: ' + right);
    check(await page.$$eval('#sv-stats .sv-lives i.on', (is) => is.length) === 2 - k, `${2 - k} hearts left`);
    check(await yellow() === 'sv-next' && await page.textContent('#sv-next') === (k < 2 ? 'Next puzzle' : 'See how you did'), 'one yellow button goes on: ' + await page.textContent('#sv-next'));
    if (!k) { check(await tops() === at, 'the words did not move'); await clear('after a mistake'); }
    await page.click('#sv-next');
    if (k < 2) await page.waitForFunction((n) => document.querySelector('#sv-panel .sv-about')?.textContent.startsWith(`Puzzle ${n},`), k + 5);
  }
  await page.waitForSelector('.sv-over', { timeout: 5000 });
  const over = (await page.textContent('.sv-over')).replace(/\s+/g, ' ');
  check(/run is over/.test(over) && /3 solved/.test(over), 'three mistakes end the run: ' + over.slice(0, 100));
  check(/new best/.test(over), 'the first run is a new best');
  // Six puzzles were played: the tactics in them count as practice (js/practice-log.js), found or not.
  const practiced = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('tactics-trainer.v1')).practice || {}).reduce((t, x) => t + x.n, 0));
  check(practiced >= 3, `a run counts as practice: ${practiced} tactics logged`);
  check(await page.$$eval('.sv-runlog i', (is) => is.length) === 6, 'the run log shows every puzzle');
  check(await page.$$eval('.sv-miss', (m) => m.filter((x) => x.querySelector('.mini') && /It was .*You played .*Rated \d+/s.test(x.textContent)).length) === 3, 'the three missed puzzles are there to look back at');
  await page.mouse.move(0, 0); await page.waitForTimeout(300); // the mouse was on it: the buttons stay in one place
  check(await yellow() === 'sv-again', 'Play again is the one yellow button: ' + await yellow());
  await clear('after a run');
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('tactics-trainer.survival-best')));
  check(best?.score === 3 && best.rating >= ratings[0], 'the best score is saved');
  check(await page.textContent('#sv-panel .stat.total b') === '3', 'Best shows on the page');
  const coll = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.v1')).puzzles).length);
  check(coll === 1, 'survival adds nothing to your collection');

  // A lower score is not a new best. Play again starts over with three lives.
  await page.click('#sv-again');
  await page.waitForSelector('#sv-panel .sv-rating');
  check(await page.$$eval('#sv-stats .sv-lives i.on', (is) => is.length) === 3, 'Play again starts with three lives');
  await page.click('#sv-end');
  await page.waitForSelector('.sv-over');
  check(await page.isVisible('#sv-board') && !await page.$('.sv-miss'), 'with nothing missed, the board stays');
  check(/0 solved/.test(await page.textContent('.sv-over')), 'End run stops the run');
  check(!/new best/.test(await page.textContent('.sv-over')), 'and no new best is claimed');

  // Leaving during a run and coming back goes on where you were.
  await page.click('#sv-again');
  await page.waitForSelector('#sv-panel .sv-rating');
  const mid = await placement('#sv-board');
  await page.goto(URL0 + '#train'); await page.waitForTimeout(200); await page.goto(URL0 + '#survival'); await page.waitForTimeout(200);
  check(await placement('#sv-board') === mid && (await look()).bar === 'survival', 'a run waits for you while you look at another page');
  await page.click('#sv-end');
  await page.waitForSelector('.sv-over');

  // 3. Phone width: board first, nothing wider than the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#sv-again');
  await page.waitForSelector('#sv-panel .sv-rating');
  const fit = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, board: document.querySelector('#sv-board').getBoundingClientRect(), panel: document.querySelector('#sv-panel .sv-about').getBoundingClientRect().top }));
  check(fit.w <= 390, `fits a phone (${fit.w}px)`);
  check(fit.board.top < fit.panel, 'the board comes before the words about the puzzle on a phone');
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
  await p2.waitForFunction(() => /Lichess puzzles/.test(document.querySelector('#sv-pool')?.textContent || ''));
  check(true, 'Survival needs no database');
  // The puzzle file does not load: it says so, and Start a run tries again.
  await p2.route('**/data/level-puzzles.json*', (r) => r.fulfill({ status: 404, body: '' }));
  await p2.reload();
  await p2.waitForFunction(() => /could not be loaded/.test(document.querySelector('#sv-pool')?.textContent || ''));
  await p2.click('#sv-start'); await p2.waitForTimeout(300);
  check(await p2.isVisible('#sv-start') && /could not be loaded/.test(await p2.textContent('#sv-pool')), 'without the puzzles it says so instead of starting');
  await p2.unroute('**/data/level-puzzles.json*');
  await p2.click('#sv-start');
  await p2.waitForSelector('#sv-panel .sv-rating');
  check(true, 'and Start a run works once they load');

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
