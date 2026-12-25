// Browser test for the Weaknesses and How-it-works pages: seeds saved games and puzzles,
// checks the report, practices a weakness, and opens the explainer.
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
  games[`g${i}`] = { id: `g${i}`, userColor: i < 5 ? 'w' : 'b', result: i < 3 ? 'loss' : 'win', how: i < 2 ? 'timeout' : '', timeClass: 'blitz', date: now - (10 - i) * 86400000, at15: 50, curve: [[5, 50], [20, 55]], opponent: 'Rival',
    found: i >= 3 && i < 9 ? [{ ply: 30, moveNo: 16, san: 'Nxc7+', motifs: ['knight fork'], win: 90 }] : [], chancesMissed: 0,
    sk: { v: 1, nodes: 6000, op: 50, tac: [1, 2], safe: [3, 25], pos: [60, 18] } };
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
  check(await page.getAttribute('#ha-body .empty-page .btn.primary', 'href') === '#account/link', 'without games, Habits says how to start');
  await page.goto('http://127.0.0.1:8767/#profile');
  check(await page.getAttribute('#pf-body .empty-page .btn.primary', 'href') === '#account/link' && (await page.textContent('#yo-body')).trim() === '', 'without games, You says how to start and has no empty sections');

  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), saved);
  await page.goto('http://127.0.0.1:8767/#weaknesses');
  await page.reload();
  await page.waitForSelector('#yo-habits');
  check(await page.isVisible('#view-weaknesses') && await page.$eval('nav a.on', (e) => e.dataset.view) === 'you', 'its old address opens You');
  const names = (k) => page.locator(`#yo-habits ul.items >> nth=${k - 1} >> .item b`).evaluateAll((els) => els.map((e) => e.textContent.trim()));
  const [bad, good] = [await names(1), await names(2)];
  check(bad.some((t) => /Missing knight forks/.test(t)), 'what keeps costing you: ' + bad.join(' | '));
  check(bad.some((t) => /Letting winning positions slip/.test(t)), 'converting shows up');
  check(good.some((t) => /Punishing mistakes/.test(t)), 'and what works: ' + good.join(' | '));
  check(/In your last 10 games/.test(await page.textContent('#ha-sub')), 'it says how many games it counts');
  check((await page.$$eval('#yo-habits .item small', (els) => els.map((e) => e.textContent.trim()))).every(Boolean), 'every one says how often');
  const knights = page.locator('#yo-habits li', { hasText: 'Missing knight forks' });
  check(/improving/.test(await knights.locator('small').textContent()), 'the knight forks were all in the oldest games: improving');
  const nested = await page.evaluate(() => {
    const I = 'a[href],button,summary,input,select,textarea,[tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll(I)].filter((e) => e.querySelector(I)).map((e) => e.tagName + ' ' + e.className);
  });
  check(nested.length === 0, `no button or link inside another (${nested.join(', ') || 'none'})`);
  check((await page.textContent('#ha-title')).trim() !== 'Habits', 'the page starts with the answer: ' + await page.textContent('#ha-title'));
  check(!await page.isVisible('#ha-advice dd'), 'the advice stays folded at first');
  await page.click('#ha-advice summary');
  check((await page.locator('#ha-advice dd').first().textContent()).length > 20, 'one fold says what to do about them');
  check(await knights.locator('button').evaluate((e) => e.getBoundingClientRect().height >= 60 && e.getBoundingClientRect().width >= e.closest('li').clientWidth - 1), 'the whole row is the button that practices it');
  check(!/learn from|model:|Mikhail Tal/i.test(await page.textContent('#view-weaknesses')), 'no comparisons with named players');
  // The eight areas, once on the page; what is behind each opens under them.
  check(await page.locator('#yo-areas .split-bar').count() === 8, 'eight skill areas, shown once');
  const ratings = await page.$$eval('#yo-areas .split-bar b', (els) => els.map((e) => +e.textContent));
  check(ratings.length >= 4 && ratings.every((r) => r >= 0 && r <= 100), 'rated areas out of 100: ' + ratings.join(','));
  check(/Too few/.test(await page.textContent('#yo-areas .bars')), 'areas without enough games say so');
  check(!await page.isVisible('.pf-behind dl'), 'how each is measured stays folded');
  await page.click('.pf-behind summary');
  check(await page.isVisible('.pf-behind [data-area="tactics"] dd') && /typical: \d+%/.test(await page.textContent('.pf-behind [data-area="tactics"] dd')), 'an area says what is typical for your rating');
  await page.screenshot({ path: '/tmp/weaknesses.png', fullPage: true });

  // Practice a weakness: its puzzles open in Train as a set.
  await knights.locator('button').click();
  await page.waitForFunction(() => location.hash === '#train');
  await page.waitForSelector('#p-about .prompt', { state: 'attached' });
  await page.waitForSelector('#f-set:not([hidden])');
  check(!(await page.isHidden('#f-set')) && /Missing knight forks/.test(await page.textContent('#f-set')), 'train shows the practice set');
  check(/4 puzzles in this list/.test(await page.textContent('#p-about')), 'set holds the four puzzles');
  check(/There is a knight fork here\./.test(await page.textContent('#p-about .story')), 'the card says which tactic to look for');
  check(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tactics-trainer.motifs') || '{}')).length) === 4, 'tactics found in each puzzle are saved for next time');
  await page.click('#f-set-clear');
  check(await page.isHidden('#f-set'), 'leaving the set');
  check(await page.locator('#p-about .prompt').count() === 1 && !/caught up|\bdue\b/i.test(await page.textContent('#view-train')), 'back to all puzzles, with something to play');

  // The Tactics scorecard page, under You.
  await page.goto('http://127.0.0.1:8767/#profile'); await page.click('#yo-more a[href="#scorecard"]');
  await page.waitForSelector('#sc-first .item');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'you' && await page.getAttribute('#view-scorecard .back', 'href') === '#profile', 'Tactics belongs to You');
  check(/Knight forks/.test(await page.textContent('#sc-body table')), 'pattern table lists knight forks');
  check(/You found.*You missed.*Played on you/s.test(await page.textContent('#sc-body table')), 'the table says found, missed and played on you');
  check(await page.textContent('#sc-title') === 'You miss knight forks more than anything else' && /You had 10 chances at a tactic and took 6/.test(await page.textContent('#sc-sub')), 'Tactics starts with the answer');
  check(!await page.isVisible('#sc-numbers table'), 'and keeps the table folded');
  const rows = await page.locator('#sc-body table.score tbody tr').count();
  check(rows >= 1 && await page.locator('#sc-body table.score td').count() === rows * 4, 'each row has what you found, missed, and had played on you');
  check(await page.locator('#sc-body table.score button.sc-n[data-set]').count() >= 1, 'its numbers are practice buttons');
  check(await page.locator('#sc-body .item').count() === rows, 'every tactic is a row of its own too');
  check(await page.locator('#sc-first .item').count() >= 1 && /Knight forks.*You found 6 of 10/.test(await page.textContent('#sc-first .item >> nth=0')), 'work on these first leads with knight forks');
  await page.click('#sc-numbers summary');
  await page.click('#sc-side [data-side=b]');
  check(await page.locator('#sc-side [aria-pressed=true]').textContent() === 'As Black' && !/6/.test(await page.textContent('#sc-table')), 'the numbers can be for one side only');
  await page.click('#sc-side [data-side=all]');
  check(/Knight forks/.test(await page.textContent('#sc-table')), 'and for both again');
  await page.waitForSelector('#sc-first [data-set]');
  await page.click('#sc-first [data-set] >> nth=0');
  await page.waitForFunction(() => location.hash === '#train');
  await page.waitForSelector('#p-about .story', { state: 'attached' });
  await page.waitForSelector('#f-set:not([hidden])');
  check(!(await page.isHidden('#f-set')) && /Knight forks/.test(await page.textContent('#f-set')), 'Practice on a focus card opens those puzzles in Train');
  await page.click('#f-set-clear');

  // "Allowed" free pieces: the set opens the moves that left a piece for the taking.
  const LOOSE = '3rk3/8/8/8/8/4N3/8/4K3 w - - 0 20';
  const loose = JSON.parse(saved);
  for (const g of ['g4', 'g5', 'g6']) {
    loose.puzzles[`${g}#30`] = { id: `${g}#30`, gameId: g, category: 'blunder', moveNo: 30, ply: 58, fen: LOOSE, lastMove: null, solution: ['e3c4'], bestSan: 'Nc4', playedSan: 'Nd5', refutationSan: 'Rxd5', bestWin: 50, playedWin: 10, userColor: 'w', opponent: 'Rival', box: 0, due: now, attempts: 0, solved: 0 };
  }
  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), JSON.stringify(loose));
  await page.goto('http://127.0.0.1:8767/#scorecard');
  await page.reload();
  await page.waitForSelector('#sc-numbers');
  await page.click('#sc-numbers summary');
  const row = page.locator('table.score tr', { hasText: 'Free (hanging) pieces' });
  check(/^3$/.test((await row.locator('.sc-n.allowed').textContent()).trim()), 'free pieces: allowed in 3 games');
  await row.locator('button.sc-n.allowed').click();
  await page.waitForFunction(() => location.hash === '#train');
  await page.waitForSelector('#p-about .story', { state: 'attached' });
  const story = await page.textContent('#p-about .story');
  check(/In the game you played 30\. Nd5/.test(story) && /It let your opponent take one of your pieces for free\./.test(story), 'allowed free piece: the card says what the move gave away');
  check(/3 puzzles in this list/.test(await page.textContent('#p-about')), 'and holds only those 3 puzzles');
  await page.click('#p-show');
  await page.waitForSelector('#p-about .explain', { state: 'attached' });
  check(/It let your opponent play Rxd5/.test(await page.textContent('#p-about .explain')), 'the answer shows the capture it allowed');
  await page.click('#f-set-clear');

  await page.goto('http://127.0.0.1:8767/#profile'); await page.click('#yo-more a[href="#settings"]'); await page.click('#set-nav a[href="#how"]');
  await page.waitForSelector('#how-body h2');
  const how = await page.textContent('#how-body');
  check(/1\. Missed win/.test(how) && /at least 75% winning chances/.test(how), 'how page states the rules');
  check(await page.$eval('.side a.on', (a) => a.dataset.view) === 'you', 'You is marked, where the page belongs');
  await page.screenshot({ path: '/tmp/how.png', fullPage: true });

  await page.setViewportSize({ width: 390, height: 800 });
  for (const v of ['weaknesses', 'how']) {
    await page.goto(`http://127.0.0.1:8767/#${v}`);
    await page.waitForTimeout(200);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll on a phone (${v})`);
  }
  await page.goto('http://127.0.0.1:8767/#weaknesses');
  await page.screenshot({ path: '/tmp/weaknesses-phone.png', fullPage: true });
  await page.waitForSelector('#ha-body .yo-two');
  const cols = await page.$eval('#ha-body .yo-two', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  check(cols === 1, 'phone stacks the two columns');

  // Progress: a solved position counts down the Practice buttons.
  await page.setViewportSize({ width: 1200, height: 900 });
  const progress = JSON.parse(saved);
  progress.puzzles['g0#20'].solved = 1;
  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), JSON.stringify(progress));
  await page.goto('http://127.0.0.1:8767/#weaknesses');
  await page.reload();
  await page.waitForSelector('#yo-habits');
  check(/3/.test(await page.locator('#yo-habits li', { hasText: 'Missing knight forks' }).locator('button').textContent()), 'the button counts only what is left to solve');
  // A color link opens the Openings page for that color.
  await page.goto('http://127.0.0.1:8767/#openings/w');
  await page.waitForTimeout(200);
  check(await page.$eval('#o-color', (e) => e.value) === 'w', '#openings/w opens the Openings page for White');

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
