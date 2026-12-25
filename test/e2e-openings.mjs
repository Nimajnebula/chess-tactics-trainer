// Browser test for the Openings page: imports three fake Chess.com games and checks the report.
// Run: node test/e2e-openings.mjs   (needs playwright and Chrome; starts python's http.server on :8771)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8771', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const ruy = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8 14. Ng3 g6 15. a4 c5 16. d5 c4 17. Bg5 h6 18. Be3 Nc5';
const mk = (n, moves, result, eco, white = 'TestUser', black = 'Rival') => ({
  url: `https://www.chess.com/game/live/${n}`, uuid: `u${n}`, rules: 'chess', time_class: 'blitz', end_time: 1765900000 + n,
  eco, pgn: `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n\n${moves} ${result}`,
  white: { username: white, result: result === '1-0' ? 'win' : result === '0-1' ? 'resigned' : 'agreed' },
  black: { username: black, result: result === '0-1' ? 'win' : result === '1-0' ? 'resigned' : 'agreed' },
});
const RUY = 'https://www.chess.com/openings/Ruy-Lopez-Opening-Morphy-Defense-Closed-Variation-6.Re1';
const games = [
  mk(1, ruy, '1-0', RUY),
  mk(2, ruy, '1/2-1/2', RUY),
  mk(3, '1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. h3 Bh5 6. Nxe5 Bxd1 7. a3 Nxe5', '0-1', 'https://www.chess.com/openings/Italian-Game-Paris-Defense-4.Nc3'),
  mk(4, '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 h6 7. Bh4 b6', '0-1', 'https://www.chess.com/openings/Queens-Gambit-Declined-Tartakower', 'Rival', 'TestUser'),
];
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    const body = url.endsWith('/archives') ? { archives: ['https://api.chess.com/pub/player/testuser/games/2026/12'] } : { games };
    route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Never touch the live puzzle-of-the-week database from a test: it answers with no shared puzzles.
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));

  await page.goto('http://127.0.0.1:8771/#openings');
  check(await page.getAttribute('#op-list .empty-page .btn.primary', 'href') === '#account/link', 'empty state points to import');

  await page.goto('http://127.0.0.1:8771/#import');
  await page.fill('#i-user', 'TestUser');
  await page.selectOption('#i-depth', 'quick');
  await page.click('#i-go');
  await page.waitForFunction(() => /Done\./.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 120000 });
  await page.click('text=See your openings');
  await page.waitForSelector('#op-high .hl');
  // The full list is folded away: only the headline cards show until you ask for every opening.
  check(await page.locator('details.op').count() === 0 && await page.isVisible('#op-all'), 'only the headline openings show at first');
  check(/Show all \d+ openings?/.test(await page.textContent('#op-all')), 'button says how many openings there are: ' + await page.textContent('#op-all'));
  await page.click('#op-high .hl.fav');
  await page.waitForSelector('details.op[open]');
  const favName = (await page.textContent('#op-high .hl.fav b')).trim();
  check((await page.textContent('details.op[open] .op-name')).includes(favName), 'choosing one of the three opens that opening: ' + favName);
  await page.click('#op-fewer');
  check(await page.locator('details.op').count() === 0 && await page.isVisible('#op-all'), 'Show fewer folds the list again');
  await page.evaluate(() => document.querySelectorAll('details.op[open]').forEach((d) => { d.open = false; }));
  await page.click('#op-all');
  await page.waitForSelector('details.op');
  await page.evaluate(() => document.querySelectorAll('details.op[open]').forEach((d) => d.removeAttribute('open')));
  const names = await page.$$eval('.op-name', (els) => els.map((e) => e.textContent.trim()));
  check(names[0].startsWith('Ruy Lopez'), 'most played opening first: ' + names.join(' | '));
  check(names.some((n) => /Queen's Gambit Declined\s*As Black/.test(n)), 'black opening labelled');
  const high = await page.textContent('#op-high');
  check(/You play it most/.test(high) && /\d+ of \d+ won/.test(high) && !/score|points/i.test(high) && !/Click/.test(high), 'the three at the top say what they are, with how many games you won');
  const nhl = await page.locator('#op-high .hl').count();
  check(nhl >= 1, `rows at the top (${nhl})`);
  check((await page.locator('#op-high .mini').count()) === nhl && (await page.locator('#op-high .mini >> nth=0 >> .ms').count()) === 64, 'each with a board');
  check((await page.locator('.op-name .mini').count()) === (await page.locator('details.op').count()), 'each opening row has a thumbnail');
  check(/^You play the|^Your best opening/.test(await page.textContent('#op-title')), 'the page starts with the answer: ' + await page.textContent('#op-title'));
  check(/won/.test(await page.textContent('.wdl-n >> nth=0')) && !/\dW \dD/.test(await page.textContent('#op-list')), 'results are in words: ' + await page.textContent('.wdl-n >> nth=0'));
  const line0 = (await page.textContent('details.op >> nth=0 >> .op-body .line >> nth=0')).trim();
  check(/e4/.test(line0) && /Bb5/.test(line0), 'an opening shows your usual moves: ' + line0);
  const tones = await page.$$eval('.op-15 b.good, .op-15 b.bad, .op-15 b.even', (els) => els.length);
  check(tones > 0, 'move-15 chances coloured by result');
  const mw = await page.$$eval('.meter i', (els) => els.map((e) => parseFloat(e.style.width)));
  check(mw.length > 0 && mw.every((w) => w >= 0 && w <= 100), 'meters fill 0–100%');
  await page.click('details.op >> nth=0 >> summary');
  await page.waitForSelector('details.op[open] .chart svg');
  check((await page.locator('details.op[open] .chart .area').count()) === 1, 'chart shades the area under the line');
  const why = await page.textContent('details.op[open] .why');
  check(/After move 15 your winning chances average \d+%/.test(why), 'why: ' + why.replace(/\s+/g, ' ').slice(0, 160));
  const theory = (await page.textContent('details.op[open] .op-theory')).replace(/\s+/g, ' ');
  check(/What to play for as White/.test(theory) && /Well-known mistakes ?(Avoid|Punish) /.test(theory), 'the plan for your side, and the known mistakes: ' + theory.slice(0, 200));
  const links = await page.$$eval('details.op[open] .op-theory a', (els) => els.map((a) => a.href));
  check(links.length > 0 && links.every((h) => /^https:\/\/lichess\.org\/study\/\w{8}$/.test(h)) && /by (GM|IM|FM|CM) \w+/.test(theory), 'it credits the studies, with links: ' + links.length);
  // The chart can sit below the fold now the list opens under the headline cards: hover scrolls to it.
  const hit = page.locator('details.op[open] .chart .hit');
  const box = await hit.boundingBox();
  await hit.hover({ position: { x: box.width * 0.5, y: box.height / 2 } });
  check(/Move \d+/.test(await page.textContent('details.op[open] .tip')), 'chart tooltip on hover');
  await page.screenshot({ path: '/tmp/openings.png', fullPage: true });

  await page.selectOption('#o-color', 'b');
  check((await page.locator('details.op').count()) === 1, 'filter to Black');
  await page.selectOption('#o-color', 'all');
  await page.selectOption('#o-level', 'variation');
  check(/Morphy Defense/.test(await page.textContent('#op-list')), 'variation grouping');

  const italian = page.locator('details.op', { hasText: 'Italian Game' });
  await italian.locator('summary').click();
  const mist = await italian.locator('.mist').textContent().catch(() => '');
  check(!/\bbest\b/i.test(mist) && !/Better was/.test(await italian.textContent()), 'mistakes to practice do not give away the answer');
  const practice = italian.locator('[data-go]');
  if (await practice.count()) {
    await practice.first().click();
    await page.waitForFunction(() => location.hash === '#train');
    check(true, 'practice button opens the puzzle');
  } else check(false, 'Italian loss lists a mistake to practice');

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('http://127.0.0.1:8771/#openings');
  await page.click('details.op >> nth=0 >> summary');
  await page.screenshot({ path: '/tmp/openings-phone.png', fullPage: true });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on a phone (report open)');

  const mobile = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await mobile.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Never touch the live puzzle-of-the-week database from a test: it answers with no shared puzzles.
  await mobile.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await mobile.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await mobile.goto('http://127.0.0.1:8771/#openings');
  check(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on a phone (empty)');

  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(ok ? 0 : 1);
