// Browser test: the lessons of every opening except the Sicilian (test/e2e-learn.mjs has that one). Each one opens
// with a setup to start with, every lesson and sideline reaches its end, and on a phone the board and the
// buttons are on the screen at every move.
// Run: node test/e2e-learn-all.mjs   (needs playwright and Chrome; starts python's http.server on :8900)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { openings, lessonAt, lessonsOf, learnHref, loadLessons } from '../js/opening-lessons.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8900', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8900/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
await loadLessons();

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(viewport, more = {}) {
  const page = await (await browser.newContext({ viewport, ...more })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route((u) => !u.href.startsWith(URL_), (r) => r.abort());
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  return { page, errors };
}
const go = (page, key, step) => page.evaluate((h) => { location.hash = h; }, learnHref(key, step));
const there = (page, key, step) => page.waitForFunction(([name, h]) => document.querySelector('#ol-about h2')?.textContent === name && location.hash === h && document.querySelector('#ll-hint:not([disabled]), #ll-next, #ll-play'), [lessonAt(key).name, learnHref(key, step)]);

async function desktop(o) {
  const { page, errors } = await open({ width: 1440, height: 900 });
  await page.goto(`${URL_}#lines/learn/${o.id}`);
  await page.waitForSelector('.ll-plan li');
  const at = await page.evaluate(() => ({ h1: document.querySelector('.ll-hero h1').textContent, all: document.querySelectorAll('.ll-setups button').length, first: document.querySelector('.ll-setups em').textContent, wide: [...document.querySelectorAll('.ll-pic')].map((x) => x.getBoundingClientRect().width), page: document.documentElement.scrollWidth }));
  check(at.h1 === o.name && at.all === o.setups.length && at.first === 'Start here' && at.wide.slice(1).every((w) => w < at.wide[0] / 2) && at.page <= 1440, `${o.name}: ${at.all} setups, and one says Start here`);
  const wrong = [];
  for (const key of lessonsOf(o, { withSides: true })) {
    const it = lessonAt(key), n = it.steps.length - 1;
    await go(page, key, n);
    await there(page, key, n).catch(() => wrong.push(key));
    const seen = await page.evaluate(() => ({ n: document.querySelectorAll('#ol-board .pc').length, white: document.querySelector('#ol-board [data-sq=a1]').getBoundingClientRect().top > document.querySelector('#ol-board [data-sq=a8]').getBoundingClientRect().top, page: document.documentElement.scrollWidth }));
    if (seen.n !== new Chess(it.steps.at(-1).fen).board().flat().filter(Boolean).length || seen.white !== (o.color === 'w') || seen.page > 1440) wrong.push(`${key} ${JSON.stringify(seen)}`);
  }
  check(!wrong.length, `${o.name}: every lesson and sideline opens at its end, from your side: ${wrong.join(', ') || 'all'}`);
  check(!errors.length, `${o.name}: no page errors ${errors.join(' | ')}`);
  await page.context().close();
}
async function phone(o) {
  const { page, errors } = await open({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  await page.goto(`${URL_}#lines/learn/${o.id}`);
  await page.waitForSelector('.ll-plan li');
  check(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, `${o.name}: its page fits a phone`);
  const out = [];
  for (const key of lessonsOf(o, { withSides: true })) for (let i = 0; i < lessonAt(key).steps.length; i++) {
    await go(page, key, i);
    await there(page, key, i);
    for (const said of await page.locator('#ll-show').count() ? [false, true] : [false]) {
      if (said) { await page.click('#ll-show'); await page.waitForSelector('#ll-next'); }
      const at = await page.evaluate(() => { scrollTo(0, 0); const r = (e) => e.getBoundingClientRect(); return { b: r(document.querySelector('#ol-say .acts button')).bottom, nav: r(document.querySelector('nav')).top, w: r(document.querySelector('#ol-board')).width, page: document.documentElement.scrollWidth }; });
      if (at.b > at.nav || at.w < 380 || at.page > 390) out.push(`${key}~${i}${said ? ' found' : ''} ${Math.round(at.b - at.nav)}`);
    }
  }
  check(!out.length, `${o.name}: on a phone the board fills the width and the buttons are on the screen: ${out.join(', ') || 'at every move'}`);
  check(!errors.length, `${o.name}: no page errors on a phone ${errors.join(' | ')}`);
  await page.context().close();
}

try {
  const jobs = openings.filter((o) => o.id !== 'sicilian').flatMap((o) => [() => phone(o), () => desktop(o)]);
  await Promise.all([1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
} catch (e) { console.error(e); ok = false; }
finally { await browser.close(); server.kill(); }
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
