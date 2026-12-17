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

  // 1. The library opens on the first event, and only that event is downloaded.
  await page.goto(`${URL0}#masters`);
  await page.waitForSelector('#m-lib-games .mcard');
  check(await page.locator('#m-games .mcard').count() >= 19, 'the famous games are still there');
  check(await page.locator('#m-events [data-ev]').count() === index.length, `one tab per event (${index.length})`);
  check(await page.getAttribute('#m-events .tab.on', 'data-ev') === index[0].id, `it opens on ${index[0].name}`);
  check(await libCards(page).count() === Math.min(24, first.length), 'the first event\'s games are shown');
  check(asked.join() === `index.json,${index[0].id}.json`, 'only the index and one event were downloaded: ' + asked.join());
  check(/CC0/.test(await page.textContent('#m-lib')), 'the source and its license are credited');
  const total = index.reduce((n, c) => n + c.count, 0);
  check(total >= 100, `the library holds ${total} games`);
  check(await page.isVisible('#m-jump') && (await page.textContent('#m-jump')).includes(`${total} games from top events`), 'the top of the page points to the library');
  await page.click('#m-jump-btn');
  await page.waitForFunction(() => { const r = document.getElementById('m-lib').getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight / 2; });
  check(true, 'the jump link scrolls down to it');
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => !document.querySelector('#m-lib-games .mwait'), null, { timeout: 8000 });
  check(await page.$$eval('#m-lib-games .mboard', (bs) => bs.every((b) => b.querySelectorAll('.ms').length === 64)), 'every library card gets its board');
  await page.screenshot({ path: '/tmp/e2e-masters-library.png', fullPage: false, clip: { x: 0, y: 0, width: 1280, height: 900 } });

  // 2. Another event, show more, search.
  if (big) {
    await page.click(`#m-events [data-ev="${big.id}"]`);
    await page.waitForFunction((n) => document.querySelectorAll('#m-lib-games .mcard').length === n, 24);
    check(await page.isVisible('#m-lib-more'), `${big.name}: a Show more button for the rest`);
    check(new RegExp(`${big.count - 24} left`).test(await page.textContent('#m-lib-more')), 'it says how many are left');
    await page.click('#m-lib-more');
    check(await libCards(page).count() === Math.min(48, big.count), 'Show more adds the next games');
    const meta = await page.locator('#m-lib-games .mcard .meta').first().textContent();
    check(meta.includes(big.name) && /round \d+$/.test(meta.trim()), 'the cards name the event and the round: ' + meta.trim());
  } else check(false, 'some event has more than 24 games');
  await page.click(`#m-events [data-ev="${index[0].id}"]`);
  await page.waitForSelector('#m-lib-games .mcard');
  const name = first[0].wShort;
  await page.fill('#m-lib-q', name.toLowerCase());
  const texts = await page.locator('#m-lib-games .mcard').allTextContents();
  check(texts.length >= 1 && texts.every((t) => t.includes(name)), `searching "${name.toLowerCase()}" keeps only their games (${texts.length})`);
  await page.fill('#m-lib-q', 'zzqqxx');
  check(/No games with "zzqqxx"/.test(await page.textContent('#m-lib-games')), 'a search with no games says so');
  await page.fill('#m-lib-q', '');

  // 3. Play a library game: the moment, Show me, and the progress on the card.
  const g = first[0];
  await page.click(`#m-lib-games .mcard a[href="#masters/${g.id}"]`);
  await page.waitForSelector('#m-study:not([hidden]) .mstudy');
  check(await page.isHidden('#m-jump'), 'the jump link is hidden while playing a game');
  const prompt = await page.textContent('.mstudy .prompt');
  check(/^Find the move \S+ played/.test(prompt) && (prompt.includes(g.wShort) || prompt.includes(g.bShort)), 'it asks for the winner\'s move by name: ' + prompt);
  check((await page.textContent('.mstudy')).includes(index[0].name), 'the event is named');
  check(await page.getAttribute('.mstudy a[target=_blank]', 'href') === g.url, 'it links to the game on Lichess');
  check(/Moment 1 of/.test(await page.textContent('.mstudy .eyebrow')), 'moment 1 is up');
  await page.click('#m-show');
  await page.waitForFunction(() => /Here is what happened/.test(document.querySelector('.mstudy .status')?.textContent || ''), null, { timeout: 15000 });
  check(true, 'Show me plays the moment out');
  check(await page.locator('.mstudy .found i.helped').count() === 1, 'it counts as found with help');
  await page.click('.mstudy .back');
  await page.waitForSelector('#m-lib-games .mcard');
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
  await page.waitForSelector('#m-lib-games .mcard');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: nothing runs off the side');
  await page.locator('#m-lib').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '/tmp/e2e-masters-library-phone.png' });

  check(errors.length === 0, 'no errors in the console: ' + errors.join(' | '));

  // 6. The library can't be downloaded: the famous games still work and it says so.
  const page2 = await browser.newPage();
  await page2.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page2.route('**/data/masters/**', (r) => r.fulfill({ status: 500, body: '' }));
  await page2.goto(`${URL0}#masters`);
  await page2.waitForSelector('#m-games .mcard');
  await page2.waitForFunction(() => /could not be loaded/.test(document.querySelector('#m-lib-games')?.textContent || ''));
  check(true, 'a failed download says so');
  check(await page2.locator('#m-games .mcard').count() >= 19, 'and the famous games still show');
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? '\nAll Masters library checks passed' : '\nSome Masters library checks FAILED');
process.exit(ok ? 0 : 1);
