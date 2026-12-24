// The Practice and You menus in a real browser: every page in them, the keyboard, clicks elsewhere, phones.
// Run: node test/e2e-menu.mjs   (needs playwright and Chrome; starts python's http.server on :8904)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8904', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8904/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const id = 'chesscom:look#13', date = Date.now() - 3600000;
const STATE = JSON.stringify({
  puzzles: { [id]: { id, gameId: 'chesscom:look', site: 'Chess.com', date, user: 'Ben', opponent: 'Rival', userColor: 'w', ply: 12, moveNo: 18, fen: 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', lastMove: 'e7e8', category: 'missed_win', themes: [], playedWin: 30, bestWin: 98, mate: null, box: 0, due: 0, attempts: 0, solved: 0, added: date } },
  games: { 'chesscom:look': { id: 'chesscom:look', site: 'Chess.com', user: 'Ben', opponent: 'Rival', result: 'loss', userColor: 'w', date, timeClass: 'blitz', found: [], curve: [[1, 50]] } },
  analysed: {}, lastImport: null, autoCheck: false,
});
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(viewport, hash, opts = {}) {
  const phone = viewport.width < 860;
  const ctx = await browser.newContext({ viewport, colorScheme: opts.dark ? 'dark' : 'light', reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, STATE);
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route(/api\.chess\.com|lichess\.org/, (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + hash);
  return { ctx, page };
}
const at = (page) => page.evaluate(() => ({ open: document.documentElement.dataset.menuOpen || null, shown: [...document.querySelectorAll('.menu:not([hidden])')].map((m) => m.id),
  expanded: [...document.querySelectorAll('[data-menu]')].map((a) => a.getAttribute('aria-expanded')).join(), hash: location.hash, focus: document.activeElement?.textContent.trim().split('  ')[0] || '' }));
const word = (page, name) => page.click(`.side [data-menu=${name}]`);
const marked = (page) => page.$$eval('.menu a[aria-current=page]', (as) => as.map((a) => a.dataset.sub).join());
const SHOTS = process.env.SHOTS;

try {
  /* ---------- A computer ---------- */
  const { page, ctx } = await open({ width: 1280, height: 800 }, '#home');
  await page.waitForSelector('html.ready');
  check((await at(page)).shown.length === 0, 'the menus start closed');
  await word(page, 'practice');
  let s = await at(page);
  check(s.open === 'practice' && s.shown.join() === 'menu-practice' && s.expanded === 'true,false' && s.hash === '#home', 'Practice opens its menu and stays on the page');
  const box = await page.$eval('#menu-practice', (m) => { const r = m.getBoundingClientRect(); return [r.left, r.top, r.width]; });
  check(box.join() === '0,80,1280', `it is as wide as the page, right under the header (${box})`);
  check(await page.$$eval('#menu-practice > section', (ds) => ds.length === 3 && ds.every((d) => new Set([...d.querySelectorAll('a:not([hidden])')].map((a) => Math.round(a.getBoundingClientRect().left))).size === 1)), 'its three lists are columns');
  check(await page.isHidden('#menu-daily'), 'Move of the day is left out when there is none');
  check(await page.isHidden('.menu-fb'), 'Feedback is in the header here, not twice');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/practice.png` });
  await word(page, 'me');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/you.png` });
  s = await at(page);
  check(s.shown.join() === 'menu-me' && s.expanded === 'false,true', 'the menu under your name takes its place');
  check(await page.$eval('#menu-site + div', (d) => [...d.querySelectorAll('a b')].map((b) => b.textContent).join()) === 'Friends,Settings,How it works', 'it has Friends, Settings and How it works');
  await word(page, 'me');
  check((await at(page)).open === null, 'a second click closes it');
  await word(page, 'practice');
  await page.mouse.click(640, 700);
  check((await at(page)).open === null && (await at(page)).hash === '#home', 'a click on the page behind only closes it');

  // Every page in both menus opens, is marked there, and marks its word.
  for (const name of ['practice', 'me']) {
    const subs = await page.$$eval(`#menu-${name} a:not([hidden])`, (as) => as.map((a) => a.dataset.sub));
    check(subs.length === (name === 'practice' ? 7 : 3), `${name} lists ${subs.length} pages`);
    for (const v of subs) {
      await word(page, name);
      await page.click(`#menu-${name} a[data-sub=${v}]`);
      await page.waitForSelector(`#view-${v}:not([hidden])`);
      const on = await page.$$eval('.side a.on', (as) => as.map((a) => a.dataset.view).join());
      check((await at(page)).open === null && await marked(page) === v && on === (name === 'me' ? 'settings' : name), `${name}: ${v} opens, closes the menu and is marked (${on})`);
    }
  }
  await word(page, 'practice');
  await page.click('#menu-practice a[data-sub=endgames]');
  await word(page, 'practice');
  await page.click('#menu-practice a[data-sub=endgames]');
  check((await at(page)).open === null, 'picking the page you are on closes the menu too');

  // The header stays readable: white on black while a menu is open.
  await page.goto(URL_ + '#profile');
  check(await page.$$eval('.you-tabs a:not(#x)', (as) => as.filter((a) => a.offsetWidth).map((a) => a.textContent).join()) === 'Overview,Habits,Tactics,Openings,Clock', 'You is one page with five tabs');
  await word(page, 'practice');
  check(await page.evaluate(() => getComputedStyle(document.querySelector('.side')).backgroundColor === 'rgb(8, 8, 11)' && [...document.querySelectorAll('.side nav a, .side .me')].every((a) => getComputedStyle(a).color === 'rgb(255, 255, 255)') && getComputedStyle(document.querySelector('nav')).mixBlendMode === 'normal'), 'the header is white on black while a menu is open: ' + await page.evaluate(() => [getComputedStyle(document.querySelector('.side')).backgroundColor, ...[...document.querySelectorAll('.side nav a, .side .me')].map((a) => a.textContent + getComputedStyle(a).color), getComputedStyle(document.querySelector('nav')).mixBlendMode].join(' ')));
  await page.keyboard.press('Escape');

  /* ---------- The keyboard ---------- */
  await page.goto(URL_ + '#train');
  await page.focus('nav [data-menu=practice]');
  await page.keyboard.press('Enter');
  s = await at(page);
  check(s.open === 'practice' && /^Puzzles/.test(s.focus), 'Enter opens the menu at its first page');
  await page.keyboard.press('Escape');
  s = await at(page);
  check(s.open === null && s.focus === 'Practice', 'Escape closes it and goes back to the word');
  for (const name of ['practice', 'me']) {
    await page.focus(`.side [data-menu=${name}]`);
    const ring = await page.$eval(`.side [data-menu=${name}]`, (a) => {
      const text = document.createRange(); text.selectNodeContents(a);
      const box = a.getBoundingClientRect(), b = getComputedStyle(a, '::before'), next = a.nextElementSibling || a.previousElementSibling, n = next.getBoundingClientRect();
      return { left: -parseFloat(b.left), right: -parseFloat(b.right), line: b.outlineStyle, own: getComputedStyle(a).outlineStyle, start: Math.round(text.getBoundingClientRect().left - box.left), room: next === a.nextElementSibling ? n.left - box.right : box.left - n.right };
    });
    check((name === 'me' ? ring.own === 'solid' : ring.line === 'solid' && ring.own === 'none' && ring.left === ring.right && ring.left >= 8 && ring.start === 0 && ring.room > ring.left + 3), `the outline has even space around ${name} and its arrow: ${JSON.stringify(ring)}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ring-${name}.png`, clip: { x: 0, y: 0, width: 900, height: 90 } });
  }
  await page.focus('nav [data-menu=practice]');
  await page.keyboard.press('Space');
  check((await at(page)).open === 'practice', 'Space opens it too');
  await page.keyboard.press('Shift+Tab');
  s = await at(page);
  check(s.open === null && s.focus === 'Practice', 'going back from the first page closes it');
  await page.keyboard.press('Enter');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  check(/^Opening practice/.test((await at(page)).focus), 'Tab walks through the pages');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  s = await at(page);
  check(s.open === null && s.focus === 'Your games', `after the last one it goes on to the next word (${s.focus})`);
  await word(page, 'me');
  await page.goBack().catch(() => {});
  await page.waitForTimeout(200);
  check((await at(page)).open === null, 'the back button closes the menu');
  await ctx.close();

  /* ---------- Smaller windows ---------- */
  for (const w of [1100, 870]) {
    const t = await open({ width: w, height: 700 }, '#home');
    await t.page.waitForSelector('html.ready');
    for (const name of ['practice', 'me']) {
      await word(t.page, name);
      const r = await t.page.$eval(`#menu-${name}`, (m) => ({ bottom: m.getBoundingClientRect().bottom, over: [...m.querySelectorAll('b')].filter((b) => b.getClientRects().length && b.getBoundingClientRect().right > b.closest('a, button').getBoundingClientRect().right + 1).length }));
      check(r.bottom <= 700 && !r.over && await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits a ${w}px window (${Math.round(r.bottom)})`);
    }
    await t.ctx.close();
  }

  /* ---------- Phones ---------- */
  for (const [w, h, dark] of [[390, 844, false], [320, 568, true]]) {
    const p = await open({ width: w, height: h }, '#practice', { dark });
    await p.page.waitForSelector('html.ready');
    for (const name of ['practice', 'me']) {
      await p.page.keyboard.press('Escape');
      await word(p.page, name);
      const r = await p.page.$eval(`#menu-${name}`, (m) => { const b = m.getBoundingClientRect(), bar = document.querySelector('nav').getBoundingClientRect(); const as = [...m.querySelectorAll('a, button')].filter((a) => a.getClientRects().length).map((a) => a.getBoundingClientRect());
        return { top: b.top, gap: Math.round(bar.top - b.bottom), wide: as.every((a) => a.left >= 0 && a.right <= innerWidth && a.height >= 44), columns: new Set(as.map((a) => Math.round(a.left))).size }; });
      check(r.top >= 40 && (name === 'me' ? r.top <= 80 && r.gap > 0 : Math.abs(r.gap) <= 1) && r.wide && r.columns === (name === 'me' ? 1 : 2), `${w}px: ${name === 'me' ? 'your menu opens under your name' : 'practice comes up over the bar, in two columns'}: ${JSON.stringify(r)}`);
      check(await p.page.evaluate((n) => { const word = document.querySelector(`nav [data-menu=practice]`); const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).reduce((a, b) => a + +b, 0); return Math.abs(lum(getComputedStyle(word).color) - lum(getComputedStyle(word.closest('nav')).backgroundColor)) > 500; }, name), `${w}px: the bar can be read under it`);
      if (SHOTS) await p.page.screenshot({ path: `${SHOTS}/${name}-${w}.png` });
    }
    await p.page.click('.menu a[data-sub=friends]');
    await p.page.waitForSelector('#view-friends:not([hidden])');
    check((await at(p.page)).open === null && await p.page.$eval('.side a.on', (a) => a.dataset.view) === 'settings', `${w}px: a tap opens the page and closes the menu`);
    await p.ctx.close();
  }
  const online = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await online.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await online.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  const f = await online.newPage();
  await f.goto(URL_ + '#endgames');
  await f.waitForSelector('html.ready');
  await word(f, 'me');
  check(await f.evaluate(() => { const at = (s) => document.querySelector(s).getBoundingClientRect(), a = at('.menu-fb b'), h = at('#menu-me a[data-sub=how] b'); return Math.abs(a.left - h.left) <= 1 && a.top > h.top; }), 'on a phone, Feedback is under How it works, on the same line down');
  await f.click('.menu-fb');
  check(await f.isVisible('#fb-dialog') && (await at(f)).open === null, 'on a phone, Feedback is in the menu under your name');
  await online.close();
  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} catch (e) {
  console.error(e); ok = false;
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
