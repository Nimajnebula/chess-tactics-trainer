// Browser test for the Weaknesses and How-it-works pages: seeds saved games and puzzles,
// checks the report, practises a weakness, and opens the explainer.
// Run: node test/e2e-weaknesses.mjs   (needs playwright and Chrome; starts python's http.server on :8767)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8767', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const FORK = 'q3kb1r/8/8/1N6/8/8/8/1RB1K2R w - - 0 20';
const now = Date.now();
const games = {};
const puzzles = {};
for (let i = 0; i < 10; i++) {
  games[`g${i}`] = { id: `g${i}`, userColor: i < 5 ? 'w' : 'b', result: i < 3 ? 'loss' : 'win', how: i < 2 ? 'timeout' : '', timeClass: 'blitz', at15: 50, curve: [[5, 50], [20, 55]], opponent: 'Rival',
    found: i >= 3 && i < 9 ? [{ ply: 30, moveNo: 16, san: 'Nxc7+', motifs: ['knight fork'], win: 90 }] : [], chancesMissed: 0 };
}
for (const g of ['g0', 'g1', 'g2', 'g3']) {
  puzzles[`${g}#20`] = { id: `${g}#20`, gameId: g, category: 'missed_win', moveNo: 20, ply: 38, fen: FORK, lastMove: null, solution: ['b5c7'], bestSan: 'Nc7+', playedSan: 'Kd2', bestWin: 90, playedWin: 50, userColor: 'w', themes: ['check', 'fork'], opponent: 'Rival', box: 0, due: now + 5 * 86400000, attempts: 0, solved: 0 };
}
const saved = JSON.stringify({ puzzles, analysed: Object.fromEntries(Object.keys(games).map((k) => [k, now])), games, lastImport: null });

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Never touch the live puzzle-of-the-week database from a test: it answers with no shared puzzles.
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));

  await page.goto('http://127.0.0.1:8767/#weaknesses');
  check(/Import your games/.test(await page.textContent('#wk-body')), 'empty state points to import');

  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), saved);
  await page.goto('http://127.0.0.1:8767/#weaknesses');
  await page.reload();
  await page.waitForSelector('.wk.core');
  const titles = await page.$$eval('.wk.core h3', (els) => els.map((e) => e.textContent.trim()));
  check(titles.some((t) => /Missing knight forks/.test(t)), 'core weaknesses: ' + titles.join(' | '));
  check(titles.some((t) => /Letting winning positions slip/.test(t)), 'converting shows up');
  const body = await page.textContent('#wk-body');
  check(/Games analyzed\s*10/.test(await page.textContent('.wk-tiles')), 'counts the games');
  check(/Losing on time/.test(body), 'clock finding listed');
  const good = await page.$$eval('.wk.good.core h3', (els) => els.map((e) => e.textContent.trim()));
  check(good.some((t) => /Punishing mistakes/.test(t)), 'core strengths: ' + good.join(' | '));
  check(await page.locator('.wk-tiles .stat').count() === 4, 'stat cards on top');
  check(/100%/.test(await page.textContent('.wk-tiles')), 'chances taken shown');
  check(/You found it/.test(await page.textContent('#wk-body table')), 'pattern table has a found column');
  check(!/analyzed before strengths were tracked/.test(body), 'no re-import note when data is there');
  check(await page.locator('.phase i.middlegame').count() === 1, 'phase bar drawn');
  check(/Knight forks/.test(await page.textContent('#wk-body table')), 'pattern table lists knight forks');
  // Lounge layout: hero with stats, two columns, badge cards with tips, phase bars, scorecard.
  check(/Strengths & weaknesses/.test(await page.textContent('#view-weaknesses h1')) && /Your game/i.test(await page.textContent('#view-weaknesses .eyebrow')), 'hero title and eyebrow');
  check(await page.locator('#view-weaknesses header #w-stats .stat').count() === 4, 'stat cards sit in the hero');
  check(/What's working/.test(await page.textContent('.sw-col.good h2')) && /What to fix/.test(await page.textContent('.sw-col.bad h2')), 'two columns: working and to fix');
  check(await page.locator('.sw-col.good .wk.core').count() >= 1 && await page.locator('.sw-col.bad .wk.core').count() >= 1, 'core cards in each column');
  const nwk = await page.locator('.wk').count();
  const badges = await page.$$eval('.wk-badge b', (els) => els.map((e) => e.textContent.trim()));
  check(badges.length === nwk && badges.every((b) => b && b !== '–'), 'every card leads with a big number: ' + badges.join(' '));
  check(badges.some((b) => /^\d+\/\d+$/.test(b)), 'counts read as X/Y');
  check(await page.locator('.wk .tip').count() === nwk, 'every card ends with a tip');
  check(await page.locator('.sw-col.bad .wk.core button.primary[data-set]').count() >= 1, 'weakness cards get a gold Practise button');
  check(await page.locator('.phase .ph').count() === 3 && await page.locator('.phase .ph.top').count() === 1, 'three phase bars, the biggest marked');
  check(/% of your big mistakes come in the/.test(await page.textContent('.phases .tip')), 'phase tip names the worst phase');
  const rows = await page.locator('table.score tbody tr').count();
  check(rows >= 1 && await page.locator('table.score .pill').count() === rows * 3, 'each scorecard row has found, missed and allowed pills');
  check(await page.locator('table.score button.pill[data-set]').count() >= 1, 'scorecard numbers are practise buttons');
  // Compact: one report card, slim rows, tips folded until you open a row.
  const wkH = await page.evaluate(() => document.documentElement.scrollHeight);
  check(wkH < 1150, `the page is short (${wkH}px at 1200x900)`);
  const rowHs = await page.$$eval('.wk.core > summary', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check(rowHs.length > 0 && rowHs.every((h) => h <= 80), 'each finding is a slim row: ' + rowHs.join(','));
  check(await page.locator('.wk[open]').count() === 0 && !(await page.isVisible('.wk.core .tip')), 'tips stay folded at first');
  await page.click('.sw-col.good .wk.core >> nth=0 >> summary');
  check(await page.isVisible('.sw-col.good .wk.core[open] .tip'), 'clicking a row shows its tip');
  check(await page.locator('.also').count() >= 1 && await page.locator('.also[open]').count() === 0, '"also" findings are folded away');
  check(!(await page.getAttribute('.how-calc', 'open')), 'how it is worked out starts folded');
  await page.click('.how-calc summary');
  check(await page.isVisible('.how-calc p'), 'and opens on click');
  await page.screenshot({ path: '/tmp/weaknesses.png', fullPage: true });

  await page.selectOption('#w-color', 'b');
  check(/Games analyzed\s*5/.test(await page.textContent('.wk-tiles')), 'colour filter');
  await page.selectOption('#w-color', 'all');

  // Practise a weakness: its puzzles open in Train as a set.
  await page.locator('.wk', { hasText: 'Missing knight forks' }).locator('[data-set]').click();
  await page.waitForFunction(() => location.hash === '#train');
  await page.waitForSelector('#puzzle-card .prompt');
  check(!(await page.isHidden('#f-set')) && /Missing knight forks/.test(await page.textContent('#f-set')), 'train shows the practice set');
  check(/4 puzzles in this list/.test(await page.textContent('#puzzle-card')), 'set holds the four puzzles');
  await page.click('#f-set-clear');
  check(await page.isHidden('#f-set'), 'leaving the set');
  check(await page.locator('#puzzle-card .prompt').count() === 1 && !/caught up|\bdue\b/i.test(await page.textContent('#view-train')), 'back to all puzzles, with something to play');

  await page.click('nav a[data-view="how"]');
  await page.waitForSelector('#how-body h2');
  const how = await page.textContent('#how-body');
  check(/1\. Missed win/.test(how) && /at least 75% winning chances/.test(how), 'how page states the rules');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'how', 'nav marks the page');
  await page.screenshot({ path: '/tmp/how.png', fullPage: true });

  await page.setViewportSize({ width: 390, height: 800 });
  for (const v of ['weaknesses', 'how']) {
    await page.goto(`http://127.0.0.1:8767/#${v}`);
    await page.waitForTimeout(200);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll on a phone (${v})`);
  }
  await page.goto('http://127.0.0.1:8767/#weaknesses');
  await page.screenshot({ path: '/tmp/weaknesses-phone.png', fullPage: true });
  const clipped = await page.$$eval('#w-stats .stat span', (els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  check(clipped === 0, `phone stat labels fit (${clipped} clipped)`);
  const cols = await page.$eval('.sw', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  check(cols === 1, 'phone stacks the two columns');

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
