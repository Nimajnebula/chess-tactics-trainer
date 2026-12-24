// Browser test for Import with linked accounts: games come from them without typing a name, the
// Chess.com / Lichess switch picks which, one site failing doesn't stop the other, and another
// player's games stay one click away.
// Run: node test/e2e-import.mjs   (needs playwright and Chrome; starts python's http.server on :8792)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8792', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8792/';

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

const cors = { 'access-control-allow-origin': '*' };
const MOVES = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1/2-1/2';
const now = Date.now();
const archive = 'https://api.chess.com/pub/player/ann/games/2026/12';
const ccGame = { url: 'https://www.chess.com/game/live/1', uuid: 'c1', rules: 'chess', time_class: 'blitz', time_control: '180', end_time: Math.floor(now / 1000) - 4000,
  pgn: `[White "Ann"]\n[Black "CcRival"]\n[Result "1/2-1/2"]\n\n${MOVES}`, white: { username: 'Ann', rating: 1400, result: 'agreed' }, black: { username: 'CcRival', rating: 1410, result: 'agreed' } };
const liGame = { id: 'l1', rated: true, variant: 'standard', speed: 'rapid', createdAt: now - 9e6, status: 'draw',
  players: { white: { user: { name: 'ann_li' }, rating: 1600 }, black: { user: { name: 'LiRival' }, rating: 1610 } }, pgn: `[White "ann_li"]\n[Black "LiRival"]\n[Result "1/2-1/2"]\n\n${MOVES}` };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function open(accounts, { lichessDown = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const asked = [];
  await ctx.addInitScript((s) => { if (!localStorage.getItem('tactics-trainer.v1')) localStorage.setItem('tactics-trainer.v1', s); }, JSON.stringify({ puzzles: {}, analysed: {}, games: {}, autoCheck: false, accounts }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // Without a database there is no sign-in, so a typed username or a PGN is enough (js/connect.js).
  // Importing with a connected account is in e2e-account.mjs.
  await ctx.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await ctx.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url();
    if (u.includes('/titled/')) return r.fulfill({ json: { players: [] }, headers: cors });
    asked.push(u.match(/player\/([^/]+)/)?.[1].toLowerCase());
    if (u.endsWith('/archives')) return r.fulfill({ json: { archives: [archive] }, headers: cors });
    return r.fulfill({ json: u === archive ? { games: [ccGame] } : {}, headers: cors });
  });
  await ctx.route('https://lichess.org/**', (r) => {
    asked.push(r.request().url().match(/user\/([^/?]+)/)?.[1]);
    return lichessDown ? r.fulfill({ status: 404, body: '', headers: cors }) : r.fulfill({ body: JSON.stringify(liGame), contentType: 'application/x-ndjson', headers: cors });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_ + '#import');
  await page.waitForSelector('#import-form');
  return { page, asked };
}
const run = async (page) => {
  await page.selectOption('#i-depth', 'quick');
  await page.click('#i-go');
  await page.waitForFunction(() => /Done/.test(document.getElementById('st-head')?.textContent || ''), null, { timeout: 60000 });
  return (await page.textContent('#st-log')) + (await page.textContent('#st-err'));
};
const both = { chesscom: { user: 'Ann', linkedAt: now, checkedAt: now }, lichess: { user: 'ann_li', linkedAt: now, checkedAt: now } };

try {
  // Both accounts linked.
  const a = await open(both);
  check(await a.page.isHidden('#i-user') && await a.page.isHidden('input[name=site] >> nth=0'), 'with accounts linked there is no name to type and no site to pick');
  const seg = await a.page.$$eval('#i-mine .site-seg button', (bs) => bs.map((b) => b.textContent));
  check(seg.join() === 'All games,Chess.com,Lichess', 'the same switch as on Analysis: ' + seg.join());
  check(await a.page.textContent('.i-from') .then((t) => /Ann/.test(t) && !/ann_li/.test(t)), 'it opens on Chess.com and names the account');
  await a.page.evaluate(() => {
    window.moods = [];
    new MutationObserver(() => { const t = document.getElementById('st-mood')?.textContent; if (t) window.moods.push(t); const g = document.getElementById('st-games'); if (t && (!g.hidden || document.getElementById('st-head').offsetWidth > 1 || /puzzle/.test(document.getElementById('st-sub').textContent))) window.leaked = true; }).observe(document.getElementById('import-status'), { childList: true, subtree: true, characterData: true });
  });
  await a.page.click('#i-mine [data-site=lichess]');
  check(await a.page.evaluate(() => document.activeElement.dataset.site) === 'lichess', 'the switch keeps the keyboard focus');
  let log = await run(a.page);
  check(/LiRival/.test(log) && !/CcRival/.test(log), 'Lichess picked: only its games come in: ' + log);
  check(await a.page.evaluate(() => window.moods[0]) === 'Thinking…', 'a line keeps you company while it runs');
  check(!await a.page.evaluate(() => window.leaked), 'no game count, games or puzzles on the screen while it runs');
  check(await a.page.isVisible('#st-games') && await a.page.isVisible('#st-head'), 'the result and the games come at the end');
  check(await a.page.isHidden('#st-mood'), 'and is gone when the import is done');
  check(!a.asked.includes('ann'), 'and Chess.com is not asked');
  await a.page.click('#i-mine [data-site=all]');
  check(await a.page.textContent('#i-max-label') === 'Games from each', 'All games says the number is for each account');
  await a.page.uncheck('#i-skip');
  log = await run(a.page);
  check(/LiRival/.test(log) && /CcRival/.test(log), 'All games brings in both: ' + log);
  await a.page.goto(URL_ + '#analysis');
  await a.page.waitForSelector('#rv-site');
  check(await a.page.$eval('#rv-site [aria-pressed=true]', (b) => b.dataset.site) === 'all', 'the pick carries over to Analysis');

  // Another player's games.
  await a.page.goto(URL_ + '#import');
  await a.page.click('#i-switch');
  check(await a.page.isVisible('#i-user') && await a.page.isHidden('#i-mine') && await a.page.isHidden('#i-link'), 'another player or a PGN is one click away');
  check(await a.page.inputValue('#i-user') === '', 'without your own name in the field');
  await a.page.click('#i-switch');
  check(await a.page.isVisible('#i-mine') && await a.page.isHidden('#i-user'), 'and so is the way back');

  // One linked; one site down.
  const [b, c, d] = await Promise.all([open({ lichess: both.lichess }), open(both, { lichessDown: true }), open({})]);
  check(await b.page.locator('#i-mine .site-seg').count() === 0 && /ann_li/.test(await b.page.textContent('.i-from')), 'one account linked: its name, and no switch');
  check(/Link Chess\.com too/.test(await b.page.textContent('#i-mine')), 'with a way to link the other');
  await c.page.click('#i-mine [data-site=all]');
  log = await run(c.page);
  check(/CcRival/.test(log) && /Lichess:/.test(log), 'one site failing is named, and the other still comes in: ' + log);
  check(await d.page.isVisible('#i-user') && await d.page.isVisible('#i-link') && await d.page.isHidden('#i-switch'), 'nothing linked: type a name, or link an account');

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All import checks passed.' : 'Some import checks FAILED.');
process.exit(ok ? 0 : 1);
