// The Friends page: friends' brilliant moves to solve, requests, and what friends see of yours.
// Who may see what is decided in the database (supabase/friends.sql); the words are in js/friends.js.
import * as store from './store.js';
import { cloud, ownGamesOnly, importAccounts } from './connect.js';
import { cleanUsername, linkedSites, playedBy, SITES } from './accounts.js';
import { readPage, toFind, feedText, newsText } from './friends.js';
import { miniBoardHtml, dayText } from './lounge.js';
import { getEngine } from './engine.js';
import { brilliantIn } from './analyzer.js';
import { cfgFor } from './batch.js';
import { fetchGame } from './importers.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LOOKUPS = 20; // older games looked through in one visit
const OWN = 6; // boards of your own moves shown

let deps = { progress: () => ({}), onSolve: () => {}, onNews: () => {} };
let raw = null; // { user, data }: the database's last answer, and whose it is
let error = null;
let loading = null;
let armed = null; // the friend whose Remove was clicked once

const ready = () => ownGamesOnly() && !!cloud.user && linkedSites(importAccounts()).length > 0;
let read = null; // the answer as checked, kept until it or your progress changes
function page() {
  if (!raw || raw.user !== cloud.user?.id) return null;
  const progress = deps.progress(), key = JSON.stringify(progress);
  if (read?.data !== raw.data || read.key !== key) read = { data: raw.data, key, page: readPage(raw.data, progress) };
  return read.page;
}
export const friendMoves = () => page()?.moves || [];
export const friendsNews = () => { const p = page(); return p && newsText(p); };
const open = () => !$('view-friends').hidden;

export function initFriends(d) {
  deps = { ...deps, ...d };
  $('fr-form').addEventListener('submit', onAsk);
  $('view-friends').addEventListener('click', onClick);
}

// Asks the database. Quiet: a page that isn't open says nothing when it fails.
export function loadFriends() {
  if (!ready()) { raw = null; if (open()) render(); return Promise.resolve(); }
  loading ||= ask().finally(() => { loading = null; });
  return loading;
}
async function ask(fn, body) {
  const user = cloud.user.id;
  try {
    raw = { user, data: await cloud.friends(fn, body) };
    error = null;
  } catch (err) {
    if (fn) throw err;
    error = err;
    if (err.code !== 'off') console.warn('Friends:', err);
  }
  if (open()) { render(); fill(); }
  deps.onNews();
}

export function showFriends() {
  armed = null;
  $('fr-msg').textContent = '';
  render();
  loadFriends();
}

const gate = (title, text, acts) => `<section class="fr-gate"><h2>${title}</h2><p>${text}</p><div class="acts">${acts}</div></section>`;

function render() {
  const p = ready() ? page() : null;
  $('fr-main').hidden = !p;
  $('fr-body').innerHTML = p ? ''
    : !ownGamesOnly() || error?.code === 'off' ? gate('Not open yet', 'Friends are not turned on for this site yet. You can still send any puzzle to a friend with Share, once you have finished it.', '<a class="btn primary" href="#train">Go to Puzzles</a>')
    : !cloud.user ? gate('Friends need an account', 'That way only the people you say yes to can see your moves. Everything else on the site stays open without one.', '<a class="btn primary" href="#account/create">Create account</a><a class="txt" href="#account/sign-in">Sign in</a>')
    : !ready() ? gate('Connect your chess account', 'Friends find each other by their Chess.com or Lichess name, so yours has to be connected first.', '<a class="btn primary" href="#account/link">Connect an account</a>')
    : error ? gate('Could not load your friends', error instanceof TypeError ? 'Check your connection and try again.' : esc(error.message), '<button type="button" class="btn primary" data-reload>Try again</button>')
    : '<p role="status">Loading your friends…</p>';
  if (!p) return;
  // The button just used may be drawn again: the focus stays on it.
  const at = $('view-friends').contains(document.activeElement) ? document.activeElement.dataset : {};
  const back = ['remove', 'solve'].filter((k) => at[k]).map((k) => `[data-${k}="${CSS.escape(at[k])}"]`)[0];
  $('fr-asking').innerHTML = p.asking.map((x) => `<section class="fr-ask"><div><h2>${esc(x.name)} wants to be friends</h2><p>${whereHtml(x)}. If you say yes, you see each other's brilliant moves.</p></div>
      <div class="acts"><button type="button" data-yes="${esc(x.id)}">Accept</button><button type="button" class="txt" data-no="${esc(x.id)}">Decline</button></div></section>`).join('');
  $('fr-feed').innerHTML = feedHtml(p);
  // One yellow button: solving what is there, or with no friends yet, asking the first one.
  $('fr-go').classList.toggle('primary', !p.friends.length);
  $('fr-people').innerHTML = `${p.friends.length ? `<section><h2>Your friends</h2><ul class="fr-list">${p.friends.map((x) => `<li><div><b>${esc(x.name)}</b><span class="meta">${whereHtml(x)}</span></div>
      <button type="button" class="txt" data-remove="${esc(x.id)}" aria-label="${armed === x.id ? `Click again to remove ${esc(x.name)}` : `Remove ${esc(x.name)}`}">${armed === x.id ? 'Click again to remove' : 'Remove'}</button></li>`).join('')}</ul></section>` : ''}
    ${p.sent.length ? `<section><h2>Waiting for an answer</h2><ul class="fr-list">${p.sent.map((x) => `<li><div><b>${esc(x.name)}</b><span class="meta">${whereHtml(x)}</span></div>
      <button type="button" class="txt" data-cancel="${esc(x.id)}" aria-label="Take back the request to ${esc(x.name)}">Cancel</button></li>`).join('')}</ul></section>` : ''}`;
  renderOwn();
  if (back) $('view-friends').querySelector(back)?.focus();
}

const whereHtml = (x) => x.names.map((n) => `<a href="${esc(SITES[n.site].profile(n.user))}" target="_blank" rel="noopener">${n.user === x.name ? '' : `${esc(n.user)} on `}${n.siteName}</a>`).join(', ');

// The newest first. A card names the move only once you have solved it.
const cardHtml = (p) => `<article class="mcard fr-move${p.solved ? ' done' : ''}"><button type="button" class="mcard-link pc-board" data-solve="${esc(p.id)}" aria-label="${p.solved ? 'Play again' : 'Solve'} ${esc(p.by)}'s move${p.opponent ? ` against ${esc(p.opponent)}` : ''}">
    <div class="mboard" aria-hidden="true">${miniBoardHtml(p.fen, p.userColor, p.lastMove)}</div>
    <div class="mcard-body"><h3>${esc(p.by)}</h3><p class="meta">${esc([p.opponent ? `Against ${p.opponent}` : '', dayText(p.date)].filter(Boolean).join(', '))}</p>
      <p class="meta">${p.solved ? `You found ${esc(p.bestSan)}` : `${p.userColor === 'w' ? 'White' : 'Black'} to play`}</p></div></button></article>`;

function feedHtml({ friends, moves }) {
  if (!friends.length) return '<h2>No friends here yet</h2><p>Add one by their Chess.com or Lichess name. Once they say yes, you see each other\'s brilliant moves.</p>';
  if (!moves.length) return '<h2>No brilliant moves yet</h2><p>They are rare: a real sacrifice that works. The next one a friend plays turns up here.</p>';
  const left = toFind(moves);
  return `<h2>Brilliant moves by your friends</h2><p>${feedText(moves)}</p>
    ${left.length ? `<div class="acts"><button type="button" class="btn primary" data-solve="${esc(left[0].id)}">Solve the newest</button></div>` : ''}
    <div class="mgrid">${moves.map(cardHtml).join('')}</div>`;
}

/* ---------- Your own ---------- */
const myGames = () => store.games().filter((g) => playedBy(g, importAccounts()));

function renderOwn() {
  const mine = myGames().filter((g) => Array.isArray(g.brilliant)).flatMap((g) => g.brilliant.map((b) => ({ g, b }))).sort((x, y) => (y.g.date || 0) - (x.g.date || 0));
  $('fr-own').innerHTML = mine.length ? `<ul class="fr-own">${mine.slice(0, OWN).map(({ g, b }) => `<li>${miniBoardHtml(b.fen, g.userColor, b.lastMove)}<b>${esc(`${b.moveNo}${g.userColor === 'b' ? '...' : '.'} ${b.san}`)}</b>
      <a href="#analysis/${encodeURIComponent(g.id)}">Against ${esc(g.opponent || 'unknown')}</a></li>`).join('')}</ul>${mine.length > OWN ? `<p class="meta">And ${mine.length - OWN} more.</p>` : ''}`
    : '<p class="meta">None found in your games so far.</p>';
}

// Games imported before brilliant moves were kept are looked through here, newest first, a few on
// each visit, while the page is open.
const failed = new Set();
let filling = false;
async function fill() {
  if (filling || !ready()) return;
  const missing = myGames().filter((g) => g.brilliant === undefined && !failed.has(g.id)).sort((a, b) => (b.date || 0) - (a.date || 0));
  const say = (text) => { $('fr-status').textContent = text; };
  if (!missing.length) return say('');
  filling = true;
  const signal = { get aborted() { return !open(); } };
  const months = new Map(); // one month of Chess.com games answers for every game in it
  const fetchFn = (url, opts) => {
    if (!months.has(url)) months.set(url, fetch(url, opts).then(async (r) => ({ ok: r.ok, status: r.status, body: r.ok ? await r.json() : null })));
    return months.get(url).then((r) => ({ ok: r.ok, status: r.status, json: async () => r.body }));
  };
  const list = missing.slice(0, LOOKUPS);
  let n = 0;
  try {
    for (const g of list) {
      if (signal.aborted) break;
      say(`Looking through your older games, ${++n} of ${list.length}…`);
      try {
        const found = await brilliantIn(await fetchGame(g, { fetchFn }), await getEngine(), { cfg: cfgFor(4), signal });
        store.updateGame(g.id, { brilliant: found.length ? found : false });
        if (found.length && open()) renderOwn();
      } catch (err) {
        if (err.name === 'AbortError') break;
        console.warn(err);
        failed.add(g.id);
      }
    }
  } finally { filling = false; }
  if (!open()) return;
  const left = missing.length - list.length;
  say(left ? `${left} older game${left === 1 ? '' : 's'} left. They are looked through the next times you open this page.` : '');
}

/* ---------- Buttons ---------- */
async function act(fn, body, button) {
  if (button) button.disabled = true;
  try { await ask(fn, body); $('fr-msg').textContent = ''; return true; } catch (err) {
    $('fr-msg').textContent = err instanceof TypeError ? 'Could not reach the account service. Check your connection and try again.' : err.message;
    if (button) button.disabled = false;
    return false;
  }
}

async function onAsk(e) {
  e.preventDefault();
  const site = $('fr-site').value;
  const { user, error: problem } = cleanUsername(site, $('fr-name').value);
  if (problem) { $('fr-msg').textContent = problem.replace('your username', 'their username'); $('fr-name').focus(); return; }
  const before = page()?.friends.length || 0;
  if (!await act('ask_friend', { which: site, player: user }, $('fr-go'))) return;
  $('fr-go').disabled = false;
  $('fr-name').value = '';
  $('fr-msg').textContent = (page()?.friends.length || 0) > before ? `You and ${user} are friends now.` : `Request sent. ${user} sees it on their Friends page.`;
}

function onClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const { yes, no, remove, cancel, solve } = b.dataset;
  if (b.hasAttribute('data-reload')) { error = null; render(); loadFriends(); return; }
  if (solve) return deps.onSolve(solve);
  if (yes) return act('answer_friend', { which: yes, yes: true }, b);
  if (no) return act('answer_friend', { which: no, yes: false }, b);
  if (cancel) return act('remove_friend', { which: cancel }, b);
  if (remove && armed !== remove) { armed = remove; return render(); }
  if (remove) { armed = null; return act('remove_friend', { which: remove }, b); }
}
