// Browser test for the "Games from top events" library on the Masters page: events load one at
// a time, search, show more, playing a library game, links straight to one, and a failed download.
// Run: node test/e2e-masters-library.mjs   (needs playwright and Chrome; starts python's http.server on :8770)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8770', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL0 = 'http://127.0.0.1:8770/';
const index = JSON.parse(fs.readFileSync(new URL('../data/masters/index.json', import.meta.url), 'utf8')).collections;
const first = JSON.parse(fs.readFileSync(new URL(`../data/masters/${index[0].id}.json`, import.meta.url), 'utf8')).games;
const big = index.find((c) => c.count > 24);
const allLib = index.flatMap((c) => JSON.parse(fs.readFileSync(new URL(`../data/masters/${c.id}.json`, import.meta.url), 'utf8')).games);

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const libCards = (page) => page.locator('#m-lib-games .mcard');

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => r.url().includes('/data/masters/') && asked.push(r.url().split('/').pop()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));

  // 1. Every event is a tab at the top of the page, next to the famous games; nothing big is downloaded yet.
  await page.goto(`${URL0}#masters`);
  await page.waitForSelector('#m-games .mcard');
  await page.waitForFunction((n) => document.querySelectorAll('#m-shelves optgroup[label="Top events"] option').length === n, index.length);
  check(true, `one menu holds the famous games and every event (${index.length})`);
  check(await page.locator('#m-games .mcard').count() >= 19, 'it opens on the famous games');
  check(await page.inputValue('#m-shelves') === 'famous', 'Famous games is picked');
  const tabs = await page.locator('#m-shelves optgroup[label="Top events"] option').allTextContents();
  check(await page.locator('#m-gallery button').evaluateAll((bs) => bs.filter((b) => b.checkVisibility()).length) === 0, 'and no row of filter buttons stands between you and the games');
  check((await page.locator('#m-games .mcard').first().boundingBox()).y < 500, 'the first game is near the top of the page');
  check(tabs.length === index.length && tabs.every((t, i) => t.includes(index[i].name) && t.includes(String(index[i].count))), 'each event shows its name and number of games');
  const total = index.reduce((n, c) => n + c.count, 0);
  check(total >= 100, `the library holds ${total} games`);
  check((await page.textContent('#m-shelf-sub')).includes(`${total} games`), 'the page says how many event games there are');
  check(asked.join() === 'index.json', 'only the small index was downloaded: ' + asked.join());
  await page.screenshot({ path: '/tmp/e2e-masters-library-top.png' });

  // 2. Open an event: its games replace the famous ones, with Show more; no search needed.
  await page.selectOption('#m-shelves', index[0].id);
  await page.waitForSelector('#m-lib-games .mcard');
  check(await page.isHidden('#m-famous'), 'the famous games make way');
  check(await libCards(page).count() === Math.min(24, first.length), `${index[0].name}: its games are shown`);
  check(asked.join() === `index.json,${index[0].id}.json`, 'only that event was downloaded: ' + asked.join());
  check(/CC BY-SA 4\.0/.test(await page.textContent('#m-lib')), 'the source and its license are credited');
  check((await libCards(page).first().boundingBox()).y < 500, 'the first event game is near the top of the page');
  await page.waitForFunction(() => !document.querySelector('#m-lib-games .mwait'), null, { timeout: 8000 });
  check(await page.$$eval('#m-lib-games .mboard', (bs) => bs.every((b) => b.querySelectorAll('.ms').length === 64)), 'every library card gets its board');
  await page.screenshot({ path: '/tmp/e2e-masters-library.png' });
  if (big) {
    await page.selectOption('#m-shelves', big.id);
    await page.waitForFunction((n) => document.querySelectorAll('#m-lib-games .mcard').length === n, 24);
    check(await page.isVisible('#m-lib-more'), `${big.name}: a Show more button for the rest`);
    check(new RegExp(`${big.count - 24} left`).test(await page.textContent('#m-lib-more')), 'it says how many are left');
    await page.click('#m-lib-more');
    check(await libCards(page).count() === Math.min(48, big.count), 'Show more adds the next games');
    const meta = await page.locator('#m-lib-games .mcard .meta').first().textContent();
    check(meta.includes(big.name) && /round \d+$/.test(meta.trim()), 'the cards name the event and the round: ' + meta.trim());
  } else check(false, 'some event has more than 24 games');
  await page.selectOption('#m-shelves', 'famous');
  check(await page.isVisible('#m-famous') && await page.isHidden('#m-lib'), 'Famous games brings the classics back');

  // Search looks through every event and the famous games.
  const name = first[0].wShort;
  await page.fill('#m-lib-q', name.toLowerCase());
  await page.waitForFunction(() => document.querySelectorAll('#m-lib-games .mcard').length > 0);
  const texts = await page.locator('#m-lib-games .mcard').allTextContents();
  const theirs = allLib.filter((x) => `${x.white} ${x.black}`.toLowerCase().includes(name.toLowerCase()));
  check(texts.length === Math.min(24, theirs.length) && texts.every((t) => t.includes(name)), `searching "${name.toLowerCase()}" finds their games in every event (${texts.length} of ${theirs.length})`);
  check(await page.$eval('#m-shelves', (s) => s.value === '' && s.selectedOptions[0].textContent === 'Every game'), 'the menu says every game while searching');
  await page.fill('#m-lib-q', 'kasparov');
  await page.waitForFunction(() => /Kasparov/.test(document.querySelector('#m-lib-games')?.textContent || ''));
  check(true, 'search finds famous games too');
  await page.fill('#m-lib-q', 'zzqqxx');
  await page.waitForFunction(() => /No games with "zzqqxx"/.test(document.querySelector('#m-lib-games')?.textContent || ''));
  check(true, 'a search with no games says so');
  await page.fill('#m-lib-q', '');
  check(await page.isVisible('#m-famous'), 'clearing the search goes back to what you had picked');
  await page.selectOption('#m-shelves', index[0].id);
  await page.waitForSelector('#m-lib-games .mcard');

  // 3. Play a library game: the moment, Show me, and the progress on the card.
  const g = first[0];
  await page.click(`#m-lib-games .mcard a[href="#masters/${g.id}"]`);
  await page.waitForSelector('#m-study:not([hidden]) .mstudy');
  const prompt = await page.textContent('.mstudy .prompt');
  check(/^Find the move \S+ played/.test(prompt) && (prompt.includes(g.wShort) || prompt.includes(g.bShort)), 'it asks for the winner\'s move by name: ' + prompt);
  check((await page.textContent('.mstudy')).includes(index[0].name), 'the event is named');
  check(await page.getAttribute('#m-about a[href^="#game/"]', 'href') === `#game/m/${g.id}`, 'the whole game opens on this site');
  check(/Moment 1 of/.test(await page.textContent('.mstudy .eyebrow')), 'moment 1 is up');
  const bar = () => page.evaluate(() => { const r = document.documentElement; return { on: r.dataset.winbar, win: document.querySelector('[data-win=masters]').textContent.trim(), rest: getComputedStyle(r).getPropertyValue('--win').trim() }; });
  const rest = await bar();
  check(rest.on === 'masters' && !/\d/.test(rest.win), 'the bar does not say how good the position is while you look: ' + JSON.stringify(rest));
  await page.click('#m-show');
  await page.waitForFunction(() => /Here is what happened/.test(document.querySelector('.mstudy .status')?.textContent || ''), null, { timeout: 15000 });
  check(true, 'Show me plays the moment out');
  await page.waitForFunction(() => /^\d+%/.test(document.querySelector('[data-win=masters]').textContent.trim()), null, { timeout: 30000 });
  check(true, 'then the bar shows the chances: ' + (await bar()).win);
  check(await page.locator('.mstudy .found i.helped').count() === 1, 'it counts as found with help');
  await page.click('.mstudy .back');
  await page.waitForSelector('#m-lib-games .mcard');
  check(await page.inputValue('#m-shelves') === index[0].id, 'All games returns to the event you were in');
  check(new RegExp(`1 of ${g.keys.length} found|All found`).test(await page.textContent(`#m-lib-games .mcard:has(a[href="#masters/${g.id}"])`)), 'the card remembers the moment');

  // 4. A link straight to a library game opens it after a reload.
  const other = first[1] || first[0];
  await page.goto(`${URL0}#masters/${other.id}`);
  await page.reload();
  await page.waitForSelector('#m-study:not([hidden]) .mstudy', { timeout: 8000 });
  check((await page.textContent('.mstudy h2')) === other.title, 'a link to a library game opens it: ' + other.title);
  await page.goto(`${URL0}#masters/${index[0].id}-nosuchgame`);
  await page.waitForSelector('#m-gallery:not([hidden])');
  check(true, 'a link to a game that does not exist shows the gallery');

  // 5. Phone layout.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${URL0}#masters`);
  await page.waitForSelector('#m-games .mcard');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: nothing runs off the side');
  check(await page.isVisible('#m-shelves') && (await page.locator('#m-games .mcard').first().boundingBox()).y < 600, 'phone: one menu, then the games');
  await page.screenshot({ path: '/tmp/e2e-masters-library-phone.png' });

  check(errors.length === 0, 'no errors in the console: ' + errors.join(' | '));

  // 6. The library can't be downloaded: the famous games still work and it says so.
  const page2 = await browser.newPage();
  await page2.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page2.route('**/data/masters/**', (r) => r.fulfill({ status: 500, body: '' }));
  await page2.goto(`${URL0}#masters`);
  await page2.waitForSelector('#m-games .mcard');
  await page2.waitForFunction(() => /could not be loaded/.test(document.querySelector('#m-shelf-sub')?.textContent || ''));
  check(true, 'a failed download says so');
  check(await page2.locator('#m-games .mcard').count() >= 19, 'and the famous games still show');
  // Small boards are big enough to read the pieces, at every width, and all sit in one page width.
  for (const [w, min] of [[1440, 224], [1200, 224], [900, 224], [390, 160], [360, 144]]) {
    await page2.setViewportSize({ width: w, height: 850 });
    const b = await page2.evaluate(() => ({ boards: [...document.querySelectorAll('#m-games .mini')].map((x) => x.getBoundingClientRect().width), wide: document.documentElement.scrollWidth - innerWidth }));
    check(Math.min(...b.boards) >= min && b.wide <= 0, `${w} wide: Masters boards are ${Math.round(Math.min(...b.boards))} pixels, no sideways scroll`);
  }
  // 7. Typing a search on a slow connection downloads each event once, not once per key press.
  const page3 = await browser.newPage();
  await page3.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  const slow = [];
  await page3.route('**/data/masters/*.json', async (r) => {
    if (!r.request().url().endsWith('index.json')) { slow.push(r.request().url()); await new Promise((res) => setTimeout(res, 600)); }
    r.continue();
  });
  await page3.goto(`${URL0}#masters`);
  await page3.waitForSelector('#m-shelves optgroup[label="Top events"]', { state: 'attached' });
  await page3.locator('#m-lib-q').pressSequentially('gukesh', { delay: 40 });
  await page3.waitForFunction(() => document.querySelectorAll('#m-lib-games .mcard').length > 0, null, { timeout: 15000 });
  check(slow.length === index.length && new Set(slow).size === index.length, `slow connection: a typed search downloads each of the ${index.length} events once (${slow.length} downloads)`);
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? '\nAll Masters library checks passed' : '\nSome Masters library checks FAILED');
process.exit(ok ? 0 : 1);
