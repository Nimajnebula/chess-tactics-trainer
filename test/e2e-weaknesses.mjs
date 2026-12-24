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
  check(await page.getAttribute('#pf-body .empty-page .btn.primary', 'href') === '#account/link' && await page.isHidden('#weaknesses') && await page.isHidden('#clock'), 'without games, Your play says how to start and has no empty sections');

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
  const allGood = await page.$$eval('.sw-col.good .wk h3', (els) => els.map((e) => e.textContent.trim()));
  check(allGood.length >= 6, `strengths shown, core and more: ${allGood.length} (${allGood.join(' | ')})`);
  check(allGood.some((t) => /No early blunders/.test(t)) && allGood.some((t) => /Hard to trick/.test(t)), 'newer strengths listed');
  check(await page.locator('.wk-tiles .stat').count() === 4, 'stat cards on top');
  check(/100%/.test(await page.textContent('.wk-tiles')), 'chances taken shown');
  check(!/analyzed before strengths were tracked/.test(body), 'no re-import note when data is there');
  check(await page.locator('.phase i.middlegame').count() === 1, 'phase bar drawn');
  check(await page.locator('#wk-body table.score').count() === 0 && await page.isVisible('#wk-body .tactics-link a[href="#scorecard"]'), 'the scorecard has its own page, linked from here');
  check(/Most costly/.test(await page.textContent('#wk-body .tactics-link')), 'the link card names the most costly tactic: ' + (await page.textContent('#wk-body .tactics-link')).replace(/\s+/g, ' '));
  // Lounge layout: hero with stats, two columns, badge cards with tips, phase bars, scorecard.
  check(/Strengths (&|and) weaknesses/.test(await page.textContent('#weaknesses h2')) && await page.$eval('#view-profile .subnav a.on', (a) => a.textContent) === 'Your play', 'its old address opens Your play');
  check(await page.locator('#weaknesses header #w-stats .stat').count() === 4, 'stat cards sit beside its title');
  check(/What's working/.test(await page.textContent('.sw-col.good h2')) && /What to fix/.test(await page.textContent('.sw-col.bad h2')), 'two columns: working and to fix');
  check(await page.locator('.sw-col.good .wk.core').count() >= 1 && await page.locator('.sw-col.bad .wk.core').count() >= 1, 'core cards in each column');
  const nwk = await page.locator('.wk').count();
  const badges = await page.$$eval('.wk-badge b', (els) => els.map((e) => e.textContent.trim()));
  check(badges.length === nwk && badges.every((b) => b && b !== '–'), 'every card leads with a big number: ' + badges.join(' '));
  check(badges.some((b) => /^\d+\/\d+$/.test(b)), 'counts read as X/Y');
  check(await page.locator('.wk .tip').count() === nwk, 'every card ends with a tip');
  check(await page.locator('.sw-col.bad .wk-item:has(.wk.core) button.primary[data-set]').count() >= 1, 'weakness cards get a gold Practice button');
  const nested = await page.evaluate(() => {
    const I = 'a[href],button,summary,input,select,textarea,[tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll(I)].filter((e) => e.querySelector(I)).map((e) => e.tagName + ' ' + e.className);
  });
  check(nested.length === 0, `no button or link inside another (${nested.join(', ') || 'none'})`);
  const align = await page.$$eval('.wk-item.has-go', (items) => items.map((it) => {
    const s = it.querySelector('summary').getBoundingClientRect(); const b = it.querySelector('.wk-go').getBoundingClientRect();
    return b.top >= s.top && b.bottom <= s.bottom && b.left >= s.right - 4;
  }));
  check(align.length > 0 && align.every(Boolean), 'each Practice button sits at the right of its row: ' + align.join(','));
  check(await page.locator('.phase .ph').count() === 3 && await page.locator('.phase .ph.top').count() === 1, 'three phase bars, the biggest marked');
  check(/% of your big mistakes come in the/.test(await page.textContent('.phases .tip')), 'phase tip names the worst phase');
  // Compact: one report card, slim rows, tips folded until you open a row.
  const wkH = await page.$eval('#weaknesses', (e) => Math.round(e.getBoundingClientRect().height));
  // Taller than before: the Start here plan sits above the report, and the
  // masthead puts the pages on their own row under the title.
  check(wkH < 1600, `the section is short (${wkH}px at 1200x900)`);
  const rowHs = await page.$$eval('.wk.core > summary', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check(rowHs.length > 0 && rowHs.every((h) => h <= 80), 'each finding is a slim row: ' + rowHs.join(','));
  check(await page.locator('.wk[open]').count() === 0 && !(await page.isVisible('.wk.core .tip')), 'tips stay folded at first');
  await page.click('.sw-col.good .wk.core >> nth=0 >> summary');
  check(await page.isVisible('.sw-col.good .wk.core[open] .tip'), 'clicking a row shows its tip');
  check(await page.locator('.also').count() >= 1 && await page.locator('.also[open]').count() === 0, '"also" findings are folded away');
  check(!(await page.getAttribute('#weaknesses .how-calc', 'open')), 'how it is worked out starts folded');
  await page.click('#weaknesses .how-calc summary');
  check(await page.isVisible('#weaknesses .how-calc p'), 'and opens on click');
  await page.screenshot({ path: '/tmp/weaknesses.png', fullPage: true });

  // Start here: the top weakness as a plan, a tactic first, with steps you can act on.
  check(/Start here · Tactical vision/.test(await page.textContent('.plan .eyebrow')), 'the plan starts with a tactic: ' + await page.textContent('.plan .eyebrow'));
  check(/Missing knight forks/.test(await page.textContent('.plan h2')), 'the plan is for missing knight forks');
  check(await page.locator('.plan .pl-steps li').count() >= 4, 'the plan has numbered steps');
  check(await page.isVisible('.plan .pl-practice button[data-set="missed:knight-fork"]') && /Practice 4/.test(await page.textContent('.plan .pl-practice')), 'step 1 practices the 4 positions');
  check(await page.isVisible('.plan .pl-drill a[href="#survival"]'), 'a tactic is drilled further in Puzzle survival');
  check(!/learn from|model:|Mikhail Tal/i.test(await page.textContent('#weaknesses')), 'no comparisons with named players');
  check(await page.locator('.pl-checks li').count() >= 2, 'a checklist to use before every move');
  // Is it getting better? The knight forks were all in the oldest games.
  check(/Improving/.test(await page.textContent('.plan h2 .trend.better')), 'the plan says the weakness is improving');
  check(await page.locator('.sw-col.bad .wk .trend').count() >= 1, 'weakness rows carry a trend');
  check(/\d+ of your last \d+ games, against \d+ of the \d+ before/.test(await page.textContent('.plan > .meta')), 'the trend is spelled out: ' + await page.textContent('.plan > .meta'));
  // The eight areas are the bars above, once on the page; what is behind each opens under them.
  check(await page.locator('#pf-areas .split-bar').count() === 8 && await page.locator('#weaknesses .sk').count() === 0, 'eight skill areas, shown once');
  const ratings = await page.$$eval('#pf-areas .split-bar b', (els) => els.map((e) => +e.textContent));
  check(ratings.length >= 4 && ratings.every((r) => r >= 0 && r <= 100), 'rated areas out of 100: ' + ratings.join(','));
  check(/Too few/.test(await page.textContent('#pf-areas .bars')), 'areas without enough games say so');
  check(!await page.isVisible('.pf-behind dl'), 'how each is measured stays folded');
  await page.click('.pf-behind summary');
  check(await page.isVisible('.pf-behind [data-area="tactics"] dd') && /typical: \d+%/.test(await page.textContent('.pf-behind [data-area="tactics"] dd')), 'an area says what is typical for your rating');
  await page.click('.plan .pl-practice button');
  await page.waitForFunction(() => location.hash === '#train');
  check(/Missing knight forks/.test(await page.textContent('#f-set')), 'the plan opens its positions in Train');
  await page.click('#f-set-clear');
  await page.goto('http://127.0.0.1:8767/#weaknesses');
  await page.waitForSelector('.plan');

  await page.selectOption('#w-color', 'b');
  check(/Games analyzed\s*5/.test(await page.textContent('.wk-tiles')), 'color filter');
  await page.selectOption('#w-color', 'all');

  // Practice a weakness: its puzzles open in Train as a set.
  await page.locator('.wk-item', { hasText: 'Missing knight forks' }).locator('[data-set]').click();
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
  await page.goto('http://127.0.0.1:8767/#practice'); await page.click('.pr-more a[href="#scorecard"]');
  await page.waitForSelector('#sc-body table.score');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'you' && await page.$eval('#view-scorecard .subnav a.on', (a) => a.dataset.sub) === 'scorecard', 'the scorecard is one of the You pages');
  check(/Knight forks/.test(await page.textContent('#sc-body table')), 'pattern table lists knight forks');
  check(/You found it/.test(await page.textContent('#sc-body table')), 'pattern table has a found column');
  const rows = await page.locator('#sc-body table.score tbody tr').count();
  check(rows >= 1 && await page.locator('#sc-body table.score .pill').count() === rows * 3, 'each scorecard row has found, missed and allowed pills');
  check(await page.locator('#sc-body table.score button.pill[data-set]').count() >= 1, 'scorecard numbers are practice buttons');
  check(await page.locator('#sc-body td.sc-rate').count() === rows, 'each row shows a spot rate');
  check(await page.locator('#sc-stats .stat').count() === 4 && /Spot rate/.test(await page.textContent('#sc-stats')), 'four stats with the spot rate');
  check(await page.locator('.sc-focus').count() >= 1 && /Knight forks/.test(await page.textContent('.sc-focus >> nth=0')), 'work on these first leads with knight forks');
  await page.selectOption('#sc-color', 'b');
  check(/Tactics found|No games match|named tactics/.test(await page.textContent('#view-scorecard')), 'scorecard color filter redraws');
  await page.selectOption('#sc-color', 'all');
  await page.waitForSelector('.sc-focus [data-set]');
  await page.click('.sc-focus [data-set] >> nth=0');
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
  await page.waitForSelector('table.score');
  const row = page.locator('table.score tr', { hasText: 'Free (hanging) pieces' });
  check(/^3$/.test((await row.locator('.pill.allowed').textContent()).trim()), 'free pieces: allowed in 3 games');
  await row.locator('button.pill.allowed').click();
  await page.waitForFunction(() => location.hash === '#train');
  await page.waitForSelector('#p-about .story', { state: 'attached' });
  const story = await page.textContent('#p-about .story');
  check(/In the game you played 30\. Nd5/.test(story) && /It let your opponent take one of your pieces for free\./.test(story), 'allowed free piece: the card says what the move gave away');
  check(/3 puzzles in this list/.test(await page.textContent('#p-about')), 'and holds only those 3 puzzles');
  await page.click('#p-show');
  await page.waitForSelector('#p-about .explain', { state: 'attached' });
  check(/It let your opponent play Rxd5/.test(await page.textContent('#p-about .explain')), 'the answer shows the capture it allowed');
  await page.click('#f-set-clear');

  await page.goto('http://127.0.0.1:8767/#practice'); await page.click('.pr-more a[href="#how"]');
  await page.waitForSelector('#how-body h2');
  const how = await page.textContent('#how-body');
  check(/1\. Missed win/.test(how) && /at least 75% winning chances/.test(how), 'how page states the rules');
  check(await page.$eval('nav a.on', (a) => a.dataset.view) === 'practice', 'the menu marks Practice, where the page belongs');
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

  // Progress: a solved position counts down the Practice buttons.
  await page.setViewportSize({ width: 1200, height: 900 });
  const progress = JSON.parse(saved);
  progress.puzzles['g0#20'].solved = 1;
  await page.evaluate((s) => localStorage.setItem('tactics-trainer.v1', s), JSON.stringify(progress));
  await page.goto('http://127.0.0.1:8767/#weaknesses');
  await page.reload();
  await page.waitForSelector('.plan');
  check(/1 done, 3 to go/.test(await page.textContent('.plan .pl-practice')) && /Practice 3/.test(await page.textContent('.plan .pl-practice button')), 'the plan counts solved positions');
  check(/Practice 3/.test(await page.locator('.wk-item', { hasText: 'Missing knight forks' }).locator('.wk-go').textContent()), 'the row button counts down too');
  check(await page.$eval('.pl-bar i', (e) => e.style.width) === '25%', 'a progress bar fills');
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
