// Browser test: after an update the site loads fresh files, and one page that fails to start
// (as when a browser mixed a stale cached script with a new page) does not blank the rest.
// Run: node test/e2e-resilience.mjs   (needs playwright and Chrome; starts python's http.server on :8772)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8772', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL0 = 'http://127.0.0.1:8772/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  // 1. Every script and the style sheet are asked for by their versioned address.
  const page = await browser.newPage();
  const asked = [];
  const errors = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.host === '127.0.0.1:8772' && /\.(js|css)$/.test(u.pathname)) asked.push(u.pathname + u.search); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.goto(`${URL0}#home`);
  await page.waitForSelector('html.ready');
  const plain = asked.filter((a) => !a.includes('?v=') && a.startsWith('/js/') || a === '/css/app.css');
  check(asked.length > 10 && plain.length === 0, `all ${asked.length} scripts and styles load by version${plain.length ? ': not ' + plain.join(', ') : ''}`);
  check(asked.includes('/js/masters-view.js?v=' + asked.find((a) => a.startsWith('/js/masters-view.js?v=')).split('=')[1]), 'nested modules come through the import map');
  check(errors.length === 0, 'no errors: ' + errors.join(' | '));
  const homeLen = (await page.innerHTML('#view-home')).length;

  // 2. A page whose script throws on start: home, the menu and the other pages still work.
  const page2 = await browser.newPage();
  const logged = [];
  page2.on('console', (m) => m.type() === 'error' && logged.push(m.text()));
  await page2.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page2.route('**/js/masters-view.js*', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "export function initMasters() { document.getElementById('no-such-element').addEventListener('click', () => {}); }\nexport function showMasters() {}\nexport function thumb() { return ''; }" }));
  await page2.goto(`${URL0}#home`);
  await page2.waitForSelector('html.ready');
  const len2 = (await page2.innerHTML('#view-home')).length;
  check(await page2.isVisible('#view-home') && len2 > homeLen * 0.8, `home is still drawn (${len2} of ${homeLen} characters)`);
  check(logged.some((t) => /Could not start Masters/.test(t)), 'the failure is logged by name');
  await page2.click('nav a[data-view="practice"]');
  await page2.click('#pr-three a[href="#endgames"]');
  await page2.waitForSelector('#view-endgames:not([hidden]) .es-row, #view-endgames:not([hidden]) [data-eg]');
  check(true, 'another page still opens from Practice');

  // 3. An update while the site is open (as from a phone's home screen): it reloads by itself once
  // back at it, but never on a page with a board in play, and only once for each update.
  const page3 = await browser.newPage();
  await page3.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page3.clock.install();
  let updated = false, looks = 0, loads = 0;
  page3.on('load', () => loads++);
  // The update reaches only the look for it: the reload gets the old page again, the worst case.
  await page3.route((u) => u.host === '127.0.0.1:8772' && u.pathname === '/', async (r) => {
    if (r.request().isNavigationRequest()) return r.continue();
    looks++;
    const res = await r.fetch();
    const body = await res.text();
    return r.fulfill({ contentType: 'text/html', body: updated ? body.replace(/store\.js\?v=\w+/, 'store.js?v=00000000') : body });
  });
  const back = async () => { await page3.evaluate(() => dispatchEvent(new Event('visibilitychange'))); await page3.waitForTimeout(700); };
  await page3.goto(`${URL0}#train`);
  await page3.waitForSelector('html.ready');
  await back();
  check(looks === 0, 'just opened, it does not look for an update');
  await page3.clock.fastForward(6 * 60000);
  await back();
  check(looks === 1 && loads === 1, 'later it looks, and with nothing new it stays as it is');
  updated = true;
  await page3.clock.fastForward(6 * 60000);
  await back();
  check(looks === 2 && loads === 1, 'an update does not reload the board in play');
  await page3.evaluate(() => { location.hash = '#home'; });
  await page3.waitForTimeout(1200);
  check(loads === 2 && page3.url().endsWith('#home'), 'the way to Today does, and Today opens');
  await page3.waitForSelector('html.ready');
  await page3.clock.fastForward(6 * 60000);
  await back();
  check(looks === 3 && loads === 2, 'the same update never reloads it twice');
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? '\nAll resilience checks passed' : '\nSome resilience checks FAILED');
process.exit(ok ? 0 : 1);
