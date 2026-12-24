// Browser test for the Endgames page: the gallery, playing a position against Stockfish,
// hints, take backs, finishing one for stars, and the phone layout.
// Run: node test/e2e-endgames.mjs   (needs playwright and Chrome; starts python's http.server on :8773)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('python3', ['-m', 'http.server', '8773', '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const URL_ = 'http://127.0.0.1:8773/';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  const sq = (s) => page.locator(`#eg-board [data-sq="${s}"]`);
  const move = async (from, to) => { await sq(from).click(); await sq(to).click(); };
  const waitTurn = () => page.waitForFunction(() => !/thinking/.test(document.querySelector('#eg-panel')?.textContent || ''), null, { timeout: 30000 });

  // Gallery
  await page.goto(URL_ + '#endgames');
  await page.waitForSelector('.es-row');
  check(await page.locator('nav a.on').count() === 1 && await page.locator('nav a[data-view="endgames"].on').count() === 1, 'Endgames is in the menu, and marked as open');
  check(await page.locator('#view-endgames .subnav, #view-endgames .submenu').count() === 0, 'it has no tabs of another page');
  check(/Play out the endgame/.test(await page.textContent('#view-endgames h1')), 'page title');
  const cards = await page.locator('.es-row').count();
  check(cards >= 12, `endgame cards shown: ${cards}`);
  check(await page.locator('.es').count() === 5, 'five sets');
  check(/Checkmates/.test(await page.textContent('#eg-groups')) && /Famous checkmate patterns/.test(await page.textContent('#eg-groups')) && /Rook endings/.test(await page.textContent('#eg-groups')), 'group names');
  check(await page.locator('.es-board .mini').count() === 5, 'each set has a board');
  check(await page.locator('.es-row.on').count() === 5, 'and marks the endgame on it');
  const men = (sel) => page.$eval(sel, (el) => el.querySelectorAll('.mini .pc').length);
  const mates = '.es[aria-label="Checkmates"]';
  check(await page.textContent(`${mates} .es-row.on b`) !== await page.textContent('#eg-hero h2'), 'the first set does not repeat the big board');
  await page.hover(`${mates} a[href="#endgames/bishop-knight"]`);
  check(await page.getAttribute(`${mates} .es-board`, 'href') === '#endgames/bishop-knight' && await men(`${mates} .es-board`) === 4 && await page.locator(`${mates} .es-row.on`).count() === 1, 'pointing at an endgame puts it on the board');
  await page.focus('.es[aria-label="Rook endings"] a[href="#endgames/philidor"]');
  check(await page.getAttribute('.es[aria-label="Rook endings"] .es-board', 'href') === '#endgames/philidor', 'so does tabbing to it');
  check(/0 of 22 done, 0 of 66 stars/.test(await page.textContent('#eg-stats')), 'stats start at zero: ' + (await page.textContent('#eg-stats')).replace(/\s+/g, ' '));
  check(await page.textContent('#eg-hero h2') === 'Queen and king' && await page.locator('#eg-hero .btn.primary[href="#endgames/queen-mate"]').count() === 1, 'the big board and the main button are the next endgame');
  check(await page.locator('#view-endgames .btn.primary').count() === 1, 'one main button');
  const body = await page.textContent('#view-endgames');
  check(!/\bdue\b|review in|schedule/i.test(body), 'no due dates or schedule');
  check(!/practis|colour|defence/i.test(body), 'American spelling');

  // Play: the wrong-bishop draw, as Black. Shuffle in the corner until it's held or stalemated.
  await page.click('.es-row a[href="#endgames/wrong-bishop"]');
  await page.waitForSelector('#eg-board [data-sq]');
  check(!(await page.isVisible('#eg-gallery')), 'gallery hides while playing');
  check(/Hold the draw/.test(await page.textContent('#eg-panel')), 'shows the goal');
  check(/You play Black/.test(await page.textContent('#eg-panel')), 'says which side you play');
  const firstRank = await page.$eval('#eg-board [data-sq]', (d) => d.dataset.sq);
  check(firstRank === 'h1', 'board turned to Black: first square ' + firstRank);
  check(await page.isDisabled('#eg-undo'), 'take back is off before any move');
  await move('h8', 'g8');
  await page.waitForFunction(() => /thinking/.test(document.querySelector('#eg-panel').textContent) || document.querySelector('#eg-board .last'), null, { timeout: 5000 });
  await waitTurn();
  await page.waitForFunction(() => document.querySelectorAll('#eg-board .last').length === 2);
  check(/1\.\.\. Kg8 2\. /.test(await page.textContent('#eg-panel details:last-of-type p')), 'move list numbers moves from Black');
  check(await page.isEnabled('#eg-undo'), 'take back is on after a move');

  // Hint
  await page.click('#eg-hint');
  await page.waitForSelector('#eg-board .hint', { timeout: 30000 });
  check(/Hint: King from [a-h][1-8] to [a-h][1-8]\./.test(await page.textContent('#eg-panel')), 'hint names the piece and where it goes: ' + await page.textContent('#eg-panel .status'));
  check(await page.locator('#eg-board .hint').count() === 2, 'hint marks the from and to squares');
  // Take back returns to the start
  await page.click('#eg-undo');
  const afterUndo = await page.textContent('#eg-panel details:last-of-type p');
  check(/None yet/.test(afterUndo), 'take back undoes both moves: ' + afterUndo);
  check((await page.$eval('#eg-board [data-sq="h8"]', (d) => d.innerHTML)).includes('bK'), 'king back on h8');

  // Now hold the draw for real.
  let done = false;
  for (let i = 0; i < 40 && !done; i++) {
    const legal = await page.evaluate(() => {
      const king = [...document.querySelectorAll('#eg-board [data-sq]')].find((d) => d.querySelector('.bK'));
      return king.dataset.sq;
    });
    const to = legal === 'h8' ? 'g8' : legal === 'g8' ? 'h8' : legal === 'h7' ? 'h8' : 'h8';
    await move(legal, to);
    await waitTurn();
    done = /Play it again/.test(await page.textContent('#eg-panel'));
    if (!done && await page.locator('#eg-panel .status.no').count() && /got away/.test(await page.textContent('#eg-panel'))) break;
  }
  check(done, 'the draw is held: ' + (await page.textContent('#eg-panel .prompt').catch(() => '')));
  check(await page.locator('#eg-panel .eg-earned .eg-stars i.on').count() === 2, 'two stars after a hint and a take back');
  await page.click('a[href="#endgames"].back');
  await page.waitForSelector('.es-row');
  check(await page.locator('.es-row.is-done').count() === 1 && await page.locator('.es-row.is-done .eg-stars i.on').count() === 2, 'its row shows the stars');
  check(/1 of 2 done/.test(await page.textContent('.es[aria-label="Tricks and traps"]')), 'and its set counts it');
  check(/1 of 22 done/.test(await page.textContent('#eg-stats')), 'stats count it');
  check(/2 of 66 stars/.test(await page.textContent('#eg-stats')), 'stars counted');

  // Strength setting is remembered.
  await page.goto(URL_ + '#endgames/queen-mate');
  await page.waitForSelector('#eg-strength');
  await page.selectOption('#eg-strength', 'relaxed');
  await page.reload();
  await page.waitForSelector('#eg-strength');
  check(await page.inputValue('#eg-strength') === 'relaxed', 'computer strength remembered');
  check(/Queen and king/.test(await page.textContent('#eg-panel h2')), 'opens straight from a link');
  check(/You play White/.test(await page.textContent('#eg-panel')), 'White to play the queen mate');

  // A losing try: walk into a stalemate is not possible here, but a quick result screen with "Start over" works.
  await page.click('#eg-again');
  check(/None yet/.test(await page.textContent('#eg-panel details:last-of-type p')), 'start over resets');

  // Famous checkmate patterns: a move limit, a miss, a take back, then the mate.
  await page.goto(URL_ + '#endgames');
  await page.waitForSelector('.es-row');
  check(await page.locator('.es[aria-label="Famous checkmate patterns"] .es-row').count() >= 8, 'the patterns are there');
  check(/Mate in 2/.test(await page.textContent('.es-row a[href="#endgames/anastasia"]')), 'a pattern shows its move limit');
  await page.goto(URL_ + '#endgames/back-rank');
  await page.waitForSelector('#eg-board [data-sq]');
  check(/Checkmate in one move/.test(await page.textContent('#eg-panel')), 'pattern goal says one move');
  const bar = () => page.evaluate(() => document.documentElement.dataset.winbar + ' ' + document.querySelector('[data-win=endgames]').textContent.replace(/\s+/g, ' ').trim());
  check(/^endgames 100% chance for Black/.test(await bar()), 'the page behind the board shows your chances: ' + await bar());
  check(/Famous checkmate patterns/.test(await page.textContent('#eg-panel .eyebrow')), 'eyebrow names the group');
  await move('g8', 'f8');
  await page.waitForFunction(() => /got away/.test(document.querySelector('#eg-panel').textContent));
  check(/No mate in time/.test(await page.textContent('#eg-panel')), 'missing the mate ends it: ' + (await page.textContent('#eg-panel .prompt')));
  await page.click('#eg-undo');
  await move('d8', 'd1');
  await page.waitForSelector('#eg-panel .eg-win');
  check(/Checkmate!/.test(await page.textContent('#eg-panel .eg-win')), 'back-rank mate delivered');
  check(/^endgames 100%/.test(await bar()), 'mate fills the bar: ' + await bar());
  check(await page.locator('#eg-panel .eg-earned .eg-stars i.on').count() === 2, 'two stars after a take back');
  await page.click('#eg-about summary');
  await page.click('#eg-again');
  check(await page.locator('#eg-about details[open]').count() === 1, 'an open list stays open when the words change');
  await page.goto(URL_ + '#endgames/anastasia');
  await page.waitForSelector('#eg-board [data-sq]');
  check(/0 of 2 played/.test(await page.textContent('#eg-panel .eg-turn')), 'counts moves toward the limit');
  await move('h5', 'h7');
  await waitTurn();
  await page.waitForFunction(() => document.querySelector('#eg-board [data-sq="h7"]').innerHTML.includes('bK'));
  check(/1 of 2 played/.test(await page.textContent('#eg-panel .eg-turn')), 'one of two played');
  await move('e3', 'h3');
  await page.waitForSelector('#eg-panel .eg-win');
  check(await page.locator('#eg-panel .eg-earned .eg-stars i.on').count() === 3, "three stars for Anastasia's mate with no help");
  check(/Done in 2 moves/.test(await page.textContent('#eg-panel')), 'done in two moves');

  // Phone
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await phone.route('https://*.supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await phone.goto(URL_ + '#endgames');
  await phone.waitForSelector('.es-row');
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `no sideways scroll on a phone (${overflow}px)`);
  await phone.goto(URL_ + '#endgames/lucena');
  await phone.waitForSelector('#eg-board [data-sq]');
  const bw = await phone.$eval('#eg-board', (b) => b.getBoundingClientRect().width);
  check(bw > 300 && bw <= 390, `board fits the phone: ${Math.round(bw)}px`);

  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? 'All Endgames checks passed.' : 'Some Endgames checks FAILED.');
process.exit(ok ? 0 : 1);
