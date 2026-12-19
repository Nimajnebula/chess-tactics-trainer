// The account switch on the Your play pages: all games, Chess.com only or Lichess only (js/sites.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bySite, sitesIn, siteSwitchHtml, siteView, setSiteView, SITE_VIEWS } from '../js/sites.js';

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

test('the switch shows only when games come from both sites, with a count on each choice', () => {
  const html = siteSwitchHtml(games, 'lichess');
  assert.deepEqual([...html.matchAll(/data-site="(\w+)"/g)].map((m) => m[1]), ['all', 'chesscom', 'lichess']);
  assert.match(html, /data-site="lichess" aria-pressed="true">Lichess <small>1<\/small>/);
  assert.match(html, /data-site="all" aria-pressed="false">All games <small>4<\/small>/);
  assert.match(html, /Chess\.com <small>2<\/small>/);
  assert.equal(siteSwitchHtml([{ site: 'chesscom' }, { site: 'chesscom' }]), '');
});

test('the choice is kept between visits, and anything unknown reads as all games', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  try {
    assert.equal(siteView(), 'all');
    setSiteView('lichess');
    assert.equal(siteView(), 'lichess');
    setSiteView('bogus');
    assert.equal(siteView(), 'all');
    mem.set('tactics-trainer.site-view', 'chess24');
    assert.equal(siteView(), 'all');
  } finally {
    delete globalThis.localStorage;
  }
  assert.equal(siteView(), 'all', 'no storage at all still works');
  assert.deepEqual(SITE_VIEWS.map(([k]) => k), ['all', 'chesscom', 'lichess']);
});

test('Profile, Strengths & weaknesses and Openings each have the switch and read the choice', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal([...html.matchAll(/<div class="seg site-seg" role="group" aria-label="Which account" hidden><\/div>/g)].length, 3);
  for (const f of ['weaknesses-view', 'openings-view', 'profile-view']) {
    const js = readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8');
    assert.match(js, /yourPlay\((siteView\(\)|site)\)/, `${f} reads the choice and counts only your own games`);
  }
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /if \(YOU_VIEWS\.includes\(v\)\) siteSwitches\(\);/);
});
