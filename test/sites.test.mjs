// The account switch on the Your play pages: Chess.com only, Lichess only or all games (js/sites.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bySite, sitesIn, siteSwitchHtml, siteView, setSiteView } from '../js/sites.js';

const games = [{ id: 'a', site: 'chesscom' }, { id: 'b', site: 'lichess' }, { id: 'c', site: 'chesscom' }, { id: 'd', site: 'pgn' }];

test('bySite keeps one account, or every game for "all"', () => {
  assert.deepEqual(bySite(games, 'chesscom').map((g) => g.id), ['a', 'c']);
  assert.deepEqual(bySite(games, 'lichess').map((g) => g.id), ['b']);
  assert.equal(bySite(games, 'all').length, 4);
  assert.equal(bySite(games).length, 4);
});

test('sitesIn lists the accounts your games come from, Chess.com first', () => {
  assert.deepEqual(sitesIn(games), ['chesscom', 'lichess']);
  assert.deepEqual(sitesIn([{ site: 'lichess' }]), ['lichess']);
  assert.deepEqual(sitesIn([]), []);
});

const both = { chesscom: { user: 'ben' }, lichess: { user: 'ben_li' } };
const offered = (g, a) => [...siteSwitchHtml(g, a).matchAll(/data-site="(\w+)"/g)].map((m) => m[1]);
const pressed = (g, a) => siteSwitchHtml(g, a).match(/data-site="(\w+)" aria-pressed="true"/)?.[1];
function withStorage(fn) {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  try { fn(mem); } finally { delete globalThis.localStorage; }
}

test('both accounts linked: All games, Chess.com and Lichess, each with a count', () => {
  const html = siteSwitchHtml(games, both);
  assert.deepEqual(offered(games, both), ['all', 'chesscom', 'lichess']);
  assert.match(html, /data-site="all" aria-pressed="false">All games <small>4<\/small>/);
  assert.match(html, /data-site="chesscom" aria-pressed="true">Chess\.com <small>2<\/small>/);
  assert.match(html, /data-site="lichess" aria-pressed="false">Lichess <small>1<\/small>/);
});

test('All games is not offered with one account linked, or none', () => {
  for (const a of [{}, undefined, { chesscom: both.chesscom }, { lichess: both.lichess }]) assert.deepEqual(offered(games, a), ['chesscom', 'lichess']);
});

test('no switch when all your games come from one site, and nothing is filtered out', () => withStorage(() => {
  setSiteView('lichess'); // picked before the Lichess games were deleted
  for (const g of [[], [{ site: 'chesscom' }, { site: 'pgn' }], [{ site: 'lichess' }]]) {
    assert.equal(siteSwitchHtml(g, both), '');
    assert.equal(siteView(g, both), 'all');
  }
}));

test('the default is Chess.com, or Lichess when only Lichess is linked', () => {
  assert.equal(siteView(games, both), 'chesscom');
  assert.equal(siteView(games, {}), 'chesscom');
  assert.equal(siteView(games, { chesscom: both.chesscom }), 'chesscom');
  assert.equal(siteView(games, { lichess: both.lichess }), 'lichess');
  assert.equal(pressed(games, { lichess: both.lichess }), 'lichess');
});

test('the choice is kept between visits, and anything unknown reads as the default', () => withStorage((mem) => {
  for (const v of ['lichess', 'all', 'chesscom']) { setSiteView(v); assert.equal(siteView(games, both), v); assert.equal(pressed(games, both), v); }
  setSiteView('lichess');
  setSiteView('bogus');
  assert.equal(siteView(games, both), 'lichess');
  mem.set('tactics-trainer.site-pick', 'chess24');
  assert.equal(siteView(games, both), 'chesscom');
}));

test('a kept All games falls back to the default once an account is unlinked', () => withStorage(() => {
  setSiteView('all');
  assert.equal(siteView(games, { chesscom: both.chesscom }), 'chesscom');
  assert.equal(siteView(games, { lichess: both.lichess }), 'lichess');
}));

test('All games saved while it was still the default does not count as a pick', () => withStorage((mem) => {
  mem.set('tactics-trainer.site-view', 'all');
  assert.equal(siteView(games, both), 'chesscom');
}));

test('Profile, Your week, Strengths & weaknesses, Your clock and Openings each have the switch and read the choice', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal([...html.matchAll(/<div class="seg site-seg" role="group" aria-label="Which account" hidden><\/div>/g)].length, 5);
  for (const f of ['weaknesses-view', 'openings-view', 'profile-view', 'week-view', 'clock-view']) {
    const js = readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8');
    assert.match(js, /yourPlay\(\)/, `${f} reads the choice and counts only your own games`);
  }
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /if \(YOU_VIEWS\.includes\(v\)\) siteSwitches\(\);/);
});
