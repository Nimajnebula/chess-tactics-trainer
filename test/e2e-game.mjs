// Browser test: a whole master game played through on this site, opened from Opening practice and from
// Master games, with Lichess mocked.
// Run: node test/e2e-game.mjs   (needs playwright and Chrome; starts python's http.server on :8905)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';
import { packPositions } from '../js/master-moves.js';
import { fileOf, packGames } from '../js/master-games.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8905', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const URL_ = 'http://127.0.0.1:8905/';
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };

// Master games: the Ruy Lopez to 5. O-O, one reply at each of Black's turns.
const at = (line) => { const c = new Chess(); line.split(' ').filter(Boolean).forEach((s) => c.move(s)); return positionKey(c.fen()); };
const masters = {
  source: 'Lichess broadcasts, https://lichess.org/broadcast', license: 'CC BY-SA 4.0', games: 1234, from: 2020, to: 2026, rating: 2300,
  positions: packPositions(new Map([
    ['', { e2e4: [40, 40, 20], d2d4: [30, 30, 20] }], ['e4', { e7e5: [30, 30, 20] }], ['e4 e5', { g1f3: [30, 30, 20] }], ['e4 e5 Nf3', { b8c6: [30, 30, 20] }],
    ['e4 e5 Nf3 Nc6', { f1b5: [25, 25, 15], f1c4: [10, 10, 5] }], ['e4 e5 Nf3 Nc6 Bb5', { a7a6: [20, 25, 10] }], ['e4 e5 Nf3 Nc6 Bb5 a6', { b5a4: [20, 24, 9], b5c6: [3, 3, 3] }],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4', { g8f6: [18, 20, 8] }], ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', { e1g1: [15, 18, 7] }],
  ].map(([l, m]) => [at(l), new Map(Object.entries(m))]))).packed,
};
// The games named along the way. The second one leaves with Black's fourth move.
const named = (white, black, id) => ({ white, black, year: 2024, result: 1, event: 'Test Cup', round: 'round123', id });
const [first, second] = [named('Ana Alpha', 'Bo Beta', 'gameone1'), named('Cy Gamma', 'Di Delta', 'gametwo2')];
const examples = new Map([['e4 e5 Nf3 Nc6 Bb5', [first, second]], ['e4 e5 Nf3 Nc6 Bb5 a6', [first, second]], ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4', [first, second]], ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', [first]]].map(([l, g]) => [at(l), g]));
const gamesFile = (name) => packGames(new Map([...examples].filter(([key]) => fileOf(key) === name)));

const PGN = `[White "Alpha, Ana"]\n[Black "Beta, Bo"]\n[Result "1-0"]\n[Date "2024.05.01"]\n[Round "3.1"]\n[BroadcastName "Test Cup 2024"]\n\n` +
  '1. e4 { [%eval 0.2] } { A note } e5 { [%eval 0.2] } 2. Nf3 { [%eval 0.2] } Nc6 { [%eval 0.3] } 3. Bb5 { [%eval 0.2] } a6 { [%eval 0.3] } 4. Ba4 { [%eval 0.3] } Nf6 { [%eval 0.3] } 5. O-O { [%eval 0.2] } Nxe4 { [%eval 3.1] } 1-0';

// A game whose opening has no name, then a short one, then one too long for a line.
const QGD = `[White "Deac, Bogdan-Daniel"]\n[Black "Artemiev, Vladislav"]\n[Result "1/2-1/2"]\n[Date "2021.05.01"]\n[Round "8.1"]\n[BroadcastName "European Hybrid Qualification"]\n\n` +
  '1. d4 { [%eval 0.0] } d5 { [%eval 0.2] } 2. c4 { [%eval 0.1] } e6 { [%eval 0.4] } 3. Nf3 { [%eval 0.1] } Nf6 { [%eval 0.2] } 4. Bg5 { [%eval 0.0] } Nbd7 { [%eval 0.9] } 5. Nc3 { [%eval 0.1] } Be7 { [%eval 0.1] } 6. e3 { [%eval 0.0] } O-O { [%eval 0.0] } 1/2-1/2';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(viewport, more = {}) {
  const ctx = await browser.newContext({ viewport, ...more });
  const page = await ctx.newPage();
  const errors = [], lichess = { status: 200, asked: 0 };
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = ''; export const SUPABASE_KEY = '';" }));
  await page.route('**/data/openings/masters.json', (r) => r.fulfill({ json: masters }));
  await page.route('**/data/openings/games/*.json', (r) => r.fulfill({ json: gamesFile(r.request().url().match(/(\w+)\.json/)[1]) }));
  await page.route('https://api.chess.com/**', (r) => r.fulfill({ json: { players: [] }, headers: { 'access-control-allow-origin': '*' } }));
  await page.route('https://lichess.org/**', (r) => {
    if (r.request().url().includes('/api/study/roundqgd/')) return r.fulfill({ body: QGD, headers: { 'access-control-allow-origin': '*' } });
    if (!r.request().url().includes('/api/study/round123/')) return r.fulfill({ status: 404, body: '', headers: { 'access-control-allow-origin': '*' } });
    lichess.asked++;
    return r.fulfill({ status: lichess.status, body: lichess.status === 200 ? PGN : '', headers: { 'access-control-allow-origin': '*' } });
  });
  return { page, errors, lichess };
}
const on = (page) => page.textContent('#gm-list .on').catch(() => null);
const head = (page) => page.textContent('#gm-say .say');
const ready = (page) => page.waitForSelector('#gm-list .rv-mv', { timeout: 15000 });
const at_ = (page) => page.evaluate(() => location.hash);
const move = async (page, board, a, b) => { await page.click(`${board} [data-sq="${a}"]`); await page.click(`${board} [data-sq="${b}"]`); };

try {
  const { page, errors, lichess } = await open({ width: 1440, height: 900 });
  await page.goto(`${URL_}#lines/w/e4_e5_Nf3_Nc6_Bb5`);
  const rated = () => page.waitForFunction(() => /Your move/.test(document.querySelector('#ol-say').textContent) && /%/.test(document.querySelector('.win-now[data-win=lines]').innerText), null, { timeout: 20000 });
  await rated();
  await move(page, '#ol-board', 'b5', 'a4'); // on from the start of the practice, so starting over would show
  await page.waitForFunction(() => /Ba4 Nf6/.test(document.querySelector('#ol-play').innerText));
  await rated();
  await page.waitForSelector('.ol-follow a');
  const before = await page.evaluate(() => ({ at: location.hash, panel: document.querySelector('#ol-play').innerText, board: document.querySelector('#ol-board').innerHTML.replaceAll(' gliding', '') }));
  await page.locator('.ol-follow a').first().click();
  await ready(page);
  check(page.context().pages().length === 1 && /^#game\/round123\/gameone1\/\d+$/.test(await at_(page)), 'a game named in Opening practice opens on this site, in the same tab');
  const ply = +(await at_(page)).split('/').pop();
  check(await on(page) === ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Nxe4'][ply - 1], 'at the position you were on');
  check(/Ana Alpha – Bo Beta/.test(await page.textContent('#gm-about')) && /1-0, Test Cup.*round 3/.test(await page.textContent('#gm-about')), 'it says who played, the result and where');
  check(/Ruy Lopez/.test(await page.textContent('#gm-say .gm-name')), 'and the name of the opening, under the move');
  check(await page.locator('#gm-graph svg').count() === 1, 'with the winning chances as a graph');

  await page.click('#gm-list [data-ply="1"]');
  check(await head(page) === '1. e4' && await at_(page) === '#game/round123/gameone1/1', 'a move in the list goes to it, and the address follows');
  check(/^52% chance for White \+0\.2/.test((await page.innerText('.win-now[data-win=game]')).replace(/\s+/g, ' ')), "the chance is the game's own score");
  await page.click('[data-go=next]');
  check(await head(page) === '1... e5', 'Next move');
  check(await page.evaluate(() => document.activeElement?.dataset.go) === 'next', 'the button keeps the keyboard');
  await page.click('[data-go=prev]');
  check(await head(page) === '1. e4', 'Previous');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  check(await head(page) === '2. Nf3', 'the right arrow key goes on');
  await page.keyboard.press('End');
  check(await head(page) === '5... Nxe4' && /Ana Alpha/.test(await page.textContent('#gm-say p:last-child')), 'End goes to the last move and says who won');
  await page.keyboard.press('Home');
  check(await head(page) === 'The first move' && await page.isDisabled('[data-go=prev]'), 'Home goes to the first position');
  const box = await page.locator('#gm-graph').boundingBox();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
  check(await on(page) === 'a6', 'a click on the graph goes to that move');

  await page.click('#gm-list [data-ply="4"]');
  await move(page, '#gm-board', 'f1', 'c4');
  check(await head(page) === '3. Bc4' && /Your line: 3\. Bc4/.test(await page.textContent('#gm-say')), 'a move of your own starts your line');
  await page.waitForFunction(() => /%/.test(document.querySelector('.win-now[data-win=game]').innerText), null, { timeout: 20000 });
  check(true, 'Stockfish rates it');
  check(await page.locator('#gm-list .rv-mv').count() === 10, "the game's moves stay in the list");
  await page.click('[data-go=game]');
  check(await head(page) === '2... Nc6', 'Back to the game returns to where you left it');
  await move(page, '#gm-board', 'f1', 'b5');
  check(await head(page) === '3. Bb5' && await on(page) === 'Bb5', "playing the game's own move goes on with the game");
  const e4 = () => page.evaluate(() => document.querySelector('#gm-board [data-sq="e4"]').getBoundingClientRect().left);
  const x = await e4(); await page.click('[data-go=flip]');
  check(await e4() !== x, 'Flip board');

  await page.click('#gm-back');
  await page.waitForSelector('#view-lines:not([hidden])');
  await rated();
  const after = await page.evaluate(() => ({ at: location.hash, panel: document.querySelector('#ol-play').innerText, board: document.querySelector('#ol-board').innerHTML.replaceAll(' gliding', '') }));
  check(after.at === before.at && after.board === before.board && after.panel === before.panel, 'Back returns to the practice exactly where you left it');
  check(await page.isVisible('.win-now[data-win=lines]') , 'with its winning chance');
  await page.locator('.ol-follow a').first().click();
  await ready(page);
  await page.goBack();
  await page.waitForSelector('#view-lines:not([hidden])');
  check(await page.evaluate(() => document.querySelector('#ol-board').innerHTML.replaceAll(' gliding', '')) === before.board, "so does the browser's own Back");
  check(lichess.asked === 1, 'Lichess is asked for a game once');

  await page.locator('.ol-follow a').first().click();
  await ready(page);
  await page.click('#gm-list [data-ply="5"]');
  await page.reload();
  await ready(page);
  check(await on(page) === 'Bb5' && await page.getAttribute('#gm-back', 'href') === before.at, 'a reload keeps the position and the way back');

  // Lichess is busy, then not there, then back.
  lichess.status = 429;
  await page.goto(`${URL_}#game/round123/gametwo2/3`);
  await page.waitForFunction(() => /short break/.test(document.querySelector('#gm-say').textContent));
  check(await page.getAttribute('#gm-say a.btn', 'href') === 'https://lichess.org/broadcast/-/-/round123/gametwo2#3', 'when Lichess is busy the page says so and offers the game there');
  lichess.status = 500;
  await page.reload();
  await page.waitForFunction(() => /Check your connection/.test(document.querySelector('#gm-say').textContent));
  check(await page.isHidden('#gm-moves'), 'a game that did not load shows no empty list');
  lichess.status = 200;
  await page.reload();
  await ready(page);
  check(await on(page) === 'Nf3', 'and it opens once Lichess answers');
  await page.goto(`${URL_}#game/nonsense`);
  await page.waitForFunction(() => /no game at this address/.test(document.querySelector('#gm-say').textContent));
  check(true, 'an address without a game says so');

  // Master games: a famous one, stored on this site.
  await page.goto(`${URL_}#masters/opera`);
  await page.waitForSelector('#m-about a[href^="#game/"]');
  await page.click('#m-about a[href^="#game/"]');
  await ready(page);
  check(await page.locator('#gm-list .rv-mv').count() === 33 && /Paul Morphy/.test(await page.textContent('#gm-about')), 'a famous game plays from the first move to the last');
  check(await page.textContent('#gm-from') === '', 'without a credit to Lichess, which it is not from');
  await page.click('#gm-back');
  check(await at_(page) === '#masters/opera', 'and Back returns to it');
  const lib = await page.evaluate(async () => { const m = await import('./js/master-library.js'); const [e] = await m.libraryIndex(); return (await m.libraryGames(e.id))[0]; });
  await page.goto(`${URL_}#game/m/${lib.id}/2`);
  await ready(page);
  check((await page.textContent('#gm-about')).includes(lib.white) && /Lichess broadcasts/.test(await page.textContent('#gm-from')), 'a game of the library opens from its address, with Lichess out of reach');
  check(!errors.length, `no page errors ${errors.join(' | ')}`);

  const phone = await open({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  await phone.page.goto(`${URL_}#game/round123/gameone1/6`);
  await ready(phone.page);
  const fit = await phone.page.evaluate(() => ({ wide: document.documentElement.scrollWidth, next: document.querySelector('[data-go=next]').getBoundingClientRect().bottom - document.querySelector('nav').getBoundingClientRect().top, bar: document.querySelector('#gm-board').getBoundingClientRect().width }));
  check(fit.wide <= 390 && fit.next <= 0 && fit.bar > 380, `on a phone the board fills the width and Next move is above the menu: ${JSON.stringify(fit)}`);
  await phone.page.tap('[data-go=next]');
  check(await head(phone.page) === '4. Ba4' && await phone.page.evaluate(() => scrollY) === 0, 'stepping does not move the page');

  // Ben's report: the gold button and the words moved with every change of the opening's name.
  for (const [width, height] of [[1502, 730], [1280, 720], [1024, 768], [1440, 900], [1920, 1080], [390, 844]]) {
    const { page: p, errors: bad } = await open({ width, height }, width < 861 ? { isMobile: true, hasTouch: true } : {});
    await p.goto(`${URL_}#game/roundqgd/gameqgd1`);
    await ready(p);
    await p.waitForFunction(() => /%/.test(document.querySelector('.win-now[data-win=game]').innerText), null, { timeout: 20000 });
    const spots = [], names = new Set();
    const look = async () => spots.push(await p.evaluate(() => {
      const at = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top + scrollY].map(Math.round).join(); };
      return { button: at('#gm-say .btn'), headline: at('#gm-say .say'), chance: at('.win-now[data-win=game]'), 'the words after it': at('.win-now[data-win=game] span'), list: at('#gm-list'), foot: Math.round(document.querySelector('#gm-say .btn').getBoundingClientRect().bottom) };
    }));
    await look();
    for (let i = 0; i < 12; i++) { await p.click('[data-go=next]'); await look(); names.add(await p.textContent('.gm-name')); }
    await p.click('#gm-list [data-ply="1"]');
    for (let i = 0; i < 10; i++) { const [a, b] = [['g8', 'f6'], ['g1', 'f3'], ['f6', 'g8'], ['f3', 'g1']][i % 4]; await move(p, '#gm-board', a, b); await look(); }
    check(/^Your line: … /.test(await p.textContent('.gm-words p:last-child')), `${width}x${height}: of a long line of your own the last moves show`);
    for (const k of ['button', 'headline', 'chance', 'the words after it', 'list']) { const v = [...new Set(spots.map((s) => s[k]))]; check(v.length === 1, `${width}x${height}: ${k} in one place through ${spots.length} positions: ${v.join(' ')}`); }
    check(names.size > 3 && [...names].some((n) => n.length > 50), `${width}x${height}: while the opening's name changed ${names.size} times`);
    check(Math.max(...spots.map((s) => s.foot)) <= height, `${width}x${height}: the whole button is on the first screen`);
    check(!bad.length, `${width}x${height}: no page errors ${bad.join(' | ')}`);
    await p.context().close();
  }
  check(!phone.errors.length, `no page errors on a phone ${phone.errors.join(' | ')}`);
} catch (e) {
  console.error(e); ok = false;
} finally {
  await browser.close(); server.kill();
}
console.log(ok ? '\nALL OK' : '\nFAILED');
process.exit(ok ? 0 : 1);
