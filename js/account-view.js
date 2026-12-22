// The Account page: link a Chess.com and a Lichess account, and check them for new games.
// Checks run when the site opens (unless turned off) and from the "Check now" button; new
// games are analyzed in the background and their puzzles join the collection.

import * as store from './store.js';
import { SITES, cleanUsername, linkedSites, dueSites, syncAccounts, summaryText, agoText } from './accounts.js';
import { lookupPlayer, chessComGames, lichessGames } from './importers.js';
import { getEngines } from './engine.js';
import { analyzeGameFull } from './analyzer.js';
import { playable } from './library.js';
import { Pace, analyzeMany, cfgFor, engineCount, modeOf } from './batch.js';
import { gameRecord } from './openings-view.js';
import { refreshTitled } from './titles.js';
import { findNames } from './names.js';
import { Cloud, syncOnce, checkCredentials } from './cloud.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Background checks use the Auto setting's time limit, and at most two engines so the
// page stays quick while you train.
const MODE = 'auto';
const MAX_ENGINES = 2;

let hooks = { onPuzzles: () => {}, onNames: () => {}, isBusy: () => false };
export const cloud = new Cloud();
let cloudMsg = { text: '', cls: '' };
let syncTimer = null;
let syncing = null; // the cloud sync in progress (a promise)
let again = false; // a change came in while it ran: sync once more after it
let running = null; // AbortController of the check in progress
let status = { text: '', cls: '' };
const errors = {}; // site -> message from the last link attempt

export function initAccount(opts = {}) {
  hooks = { ...hooks, ...opts };
  $('acct-sites').addEventListener('submit', onLink);
  $('acct-sites').addEventListener('click', (e) => {
    const site = e.target.closest('[data-unlink]')?.dataset.unlink;
    if (!site) return;
    store.setAccount(site, null);
    delete errors[site];
    renderAccount();
  });
  $('acct-auto').addEventListener('change', (e) => store.setAutoCheck(e.target.checked));
  $('acct-cloud').addEventListener('submit', onSignIn);
  $('acct-cloud').addEventListener('click', (e) => {
    if (e.target.closest('#c-signout')) onSignOut();
    if (e.target.closest('#c-sync')) cloudSync({ loud: true });
  });
  // Changes go up a few seconds after they are made, and again when the tab is hidden.
  store.onChange(() => {
    if (!cloud.user) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => cloudSync(), 4000);
  });
  addEventListener('visibilitychange', () => {
    if (!cloud.user) return;
    if (document.visibilityState === 'hidden') { clearTimeout(syncTimer); cloudSync(); }
    else cloudSync(); // back on this tab: pick up what other devices did
  });
  $('acct-check').addEventListener('click', () => runSync({ force: true, loud: true }));
  $('acct-stop').addEventListener('click', stopSync);
  document.body.addEventListener('click', (e) => {
    if (e.target.closest('[data-toast-close]')) toast(null);
  });
}

export function renderAccount() {
  renderCloud();
  const accounts = store.accounts();
  // Keep what was typed in a form that is drawn again.
  const typed = Object.fromEntries([...$('acct-sites').querySelectorAll('form[data-site]')].map((f) => [f.dataset.site, f.querySelector('input').value]));
  $('acct-sites').innerHTML = Object.entries(SITES).map(([site, info]) => {
    const a = accounts[site];
    if (a?.user) {
      return `<div class="acct-site linked" data-site="${site}">
        <div><span class="meta">${info.name}</span>
          <b><a href="${esc(info.profile(a.user))}" target="_blank" rel="noopener">${esc(a.user)}</a></b>
          <span class="meta">Linked ${esc(agoText(a.linkedAt))} · last checked ${esc(agoText(a.checkedAt))}</span></div>
        <button type="button" data-unlink="${site}">Unlink</button>
      </div>`;
    }
    return `<form class="acct-site" data-site="${site}">
      <label><span>${info.name} username</span>
        <input name="user" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="Your ${info.name} username" value="${esc(typed[site] || '')}"></label>
      <button type="submit" class="primary">Link</button>
      ${errors[site] ? `<p class="err">${esc(errors[site])}</p>` : ''}
    </form>`;
  }).join('');
  $('acct-auto').checked = store.autoCheck();
  const any = linkedSites(accounts).length > 0;
  $('acct-check').disabled = !any || !!running;
  $('acct-stop').hidden = !running;
  $('acct-status').innerHTML = status.text ? `<p class="${status.cls}">${esc(status.text)}</p>` : '';
}

async function onLink(e) {
  e.preventDefault();
  const form = e.target.closest('form[data-site]');
  const site = form.dataset.site;
  const input = form.querySelector('input');
  const { user, error } = cleanUsername(site, input.value);
  if (error) { errors[site] = error; renderAccount(); return; }
  const button = form.querySelector('button');
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    const found = await lookupPlayer(site, user);
    delete errors[site];
    store.setAccount(site, { user: found.user, linkedAt: Date.now() });
    renderAccount();
    runSync({ loud: true });
  } catch (err) {
    errors[site] = err instanceof TypeError ? `Could not reach ${SITES[site].name}. Check your connection and try again.` : err.message;
    renderAccount();
  }
}

/* ---------- Sign-in and cloud sync ---------- */
function renderCloud() {
  const box = $('acct-cloud');
  if (!box) return;
  box.hidden = !cloud.enabled;
  if (!cloud.enabled) return;
  const msg = cloudMsg.text ? `<p class="${cloudMsg.cls}" id="c-msg">${esc(cloudMsg.text)}</p>` : '';
  const user = cloud.user;
  if (user) {
    const at = store.cloud()?.syncedAt;
    box.innerHTML = `<div class="signed-in">
        <div><span class="meta">Signed in as</span> <b id="c-email">${esc(user.email || 'your account')}</b>
          <span class="meta">Your puzzles, progress and linked accounts are saved to your account. Last saved ${esc(agoText(at))}.</span></div>
        <div class="row"><button type="button" id="c-sync">Sync now</button><button type="button" id="c-signout">Sign out</button></div>
      </div>${msg}`;
    return;
  }
  // Signed out with the form already showing: only the message changes, so typed text stays.
  const form = $('c-form');
  if (form) {
    $('c-msg')?.remove();
    if (msg) form.insertAdjacentHTML('beforeend', msg);
    return;
  }
  box.innerHTML = `<form class="signin-form" id="c-form" novalidate>
      <h2>Sign in</h2>
      <p class="meta">Keep your puzzles, progress and linked accounts on every device. New here? Type an email and a password and choose Create account.</p>
      <div class="row">
        <label>Email <input type="email" name="email" id="c-email-in" autocomplete="username" spellcheck="false" autocapitalize="off"></label>
        <label>Password <input type="password" name="password" id="c-pass" autocomplete="current-password" minlength="6"></label>
      </div>
      <div class="row">
        <button type="submit" class="primary" value="in" id="c-in">Sign in</button>
        <button type="submit" value="up" id="c-up">Create account</button>
      </div>
      ${msg}
    </form>`;
}

function setCloudMsg(text, cls = '') { cloudMsg = { text, cls }; renderCloud(); }

async function onSignIn(e) {
  e.preventDefault();
  const form = e.target.closest('form');
  const creating = e.submitter?.value === 'up';
  const email = form.email.value.trim();
  const password = form.password.value;
  const problem = checkCredentials(email, password);
  if (problem) { setCloudMsg(problem, 'err'); return; }
  form.querySelectorAll('button').forEach((b) => (b.disabled = true));
  try {
    if (creating) {
      const r = await cloud.signUp(email, password);
      if (r.confirm) { setCloudMsg('Almost done: open the confirmation email we sent, then come back and sign in.'); return; }
    } else {
      await cloud.signIn(email, password);
    }
    setCloudMsg(creating ? 'Account created. Saving your puzzles to it…' : 'Signed in. Bringing your puzzles over…');
    await cloudSync({ loud: true });
    runSync(); // linked accounts that came with the account may have new games
  } catch (err) {
    setCloudMsg(err instanceof TypeError ? 'Could not reach the sign-in service. Check your connection and try again.' : err.message, 'err');
  } finally {
    form.querySelectorAll('button').forEach((b) => (b.disabled = false));
  }
}

async function onSignOut() {
  stopSync();
  clearTimeout(syncTimer);
  // Save the last changes first. If that fails, stay signed in so nothing is lost.
  if (syncing) await syncing;
  try {
    await cloudSync({ loud: true, throws: true });
  } catch (err) {
    setCloudMsg(`Could not save your latest changes, so you are still signed in: ${err.message}`, 'err');
    return;
  }
  await cloud.signOut();
  store.resetLocal();
  cloudMsg = { text: 'Signed out. Your puzzles are saved in your account; sign in to see them again.', cls: '' };
  hooks.onPuzzles({ reset: true });
  renderAccount();
}

// Downloads changes from the account and uploads this browser's. One at a time.
export function cloudSync({ loud = false, throws = false } = {}) {
  if (!cloud.user) return Promise.resolve(null);
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    try {
      const r = await syncOnce(cloud, store);
      if (r.down) hooks.onPuzzles({ synced: true });
      if (loud) cloudMsg = { text: '', cls: '' };
      return r;
    } catch (err) {
      if (err.signedOut) { cloudMsg = { text: 'Your sign-in ran out. Sign in again to keep saving to your account.', cls: 'err' }; }
      else if (loud) cloudMsg = { text: err instanceof TypeError ? 'Could not reach your account. Your changes are kept here and saved next time.' : err.message, cls: 'err' };
      else console.warn('Sync', err);
      if (throws) throw err;
      return null;
    } finally {
      syncing = null;
      if (again) { again = false; setTimeout(() => cloudSync(), 0); }
      if (!$('view-account')?.hidden) renderAccount();
    }
  })();
  return syncing;
}

// On opening the site: sync with the account (if signed in), then check linked accounts.
export async function startAccount() {
  if (cloud.user) await cloudSync();
  await fillNames();
  if (store.autoCheck()) await runSync();
}

// Works out who played the games saved before names were kept (js/names.js), and gives their
// puzzles the name too. Usually there are none, and nothing is asked of either site.
async function fillNames() {
  const saves = store.holdSaves();
  const ids = new Map(); // game -> its puzzles that don't say who played
  for (const p of store.all()) if (p.gameId && !p.user) ids.set(p.gameId, [...(ids.get(p.gameId) || []), p.id]);
  let changed = false;
  try {
    await findNames({
      games: store.games(),
      accounts: store.accounts(),
      onFound: (id, fields) => {
        if (store.updateGame(id, fields)) changed = true;
        if (fields.user) for (const p of ids.get(id) || []) store.updatePuzzle(p, { user: fields.user });
      },
    });
  } catch (err) { console.warn('Player names:', err); } finally { saves.release(); }
  if (changed) hooks.onNames();
}

export function stopSync() { running?.abort(); }
export const checking = () => !!running;

// Checks the linked accounts that are due. `force` checks even if one was checked minutes ago;
// `loud` shows the toast even when nothing new turns up.
export async function runSync({ force = false, loud = false } = {}) {
  const accounts = store.accounts();
  if (running || hooks.isBusy() || !dueSites(accounts, Date.now(), force).length) return null;
  running = new AbortController();
  const signal = running.signal;
  const started = Date.now();
  const names = dueSites(accounts, started, force).map((s) => SITES[s].name).join(' and ');
  setStatus(`Checking ${names} for new games…`);
  if (loud) toast(`Checking ${names} for new games…`);
  const saves = store.holdSaves();
  let analysed = 0, puzzles = 0, total = 0;
  try {
    const titled = accounts.chesscom ? await Promise.race([refreshTitled().catch(() => new Map()), new Promise((r) => setTimeout(() => r(new Map()), 4000))]) : new Map();
    const result = await syncAccounts({
      accounts,
      now: started,
      force,
      signal,
      hasGame: store.hasGame,
      fetchers: {
        chesscom: (user, opts) => chessComGames(user, { ...opts, titled }),
        lichess: (user, opts) => lichessGames(user, opts),
      },
      analyze: async (queue) => {
        if (!(await queue.ready())) return;
        const pool = await getEngines(Math.min(MAX_ENGINES, engineCount(navigator.hardwareConcurrency, navigator.deviceMemory)));
        const pace = new Pace({ deadlineMs: modeOf(MODE).minutes * 60000, workers: pool.length, maxLevel: modeOf(MODE).maxLevel });
        const progress = () => {
          total = queue.added;
          const text = `Analyzing your new games: ${analysed} of ${total} done, ${puzzles} new puzzle${puzzles === 1 ? '' : 's'}.`;
          setStatus(text);
          toast(text);
        };
        progress();
        await analyzeMany({
          engines: pool, queue, pace, signal,
          total: () => queue.added,
          analyze: (g, engine, level) => analyzeGameFull(g, engine, { cfg: cfgFor(level), signal }),
          onResult: (g, res) => {
            analysed++;
            store.addGame(g.id, res.puzzles, gameRecord(g, res.summary));
            puzzles += playable(res.puzzles).length;
            saves.flush();
            hooks.onPuzzles();
            progress();
          },
          onError: () => { analysed++; progress(); },
        });
      },
    });
    for (const site of result.checked) store.markChecked(site, started);
    const text = summaryText(result, puzzles);
    setStatus(text, result.errors.length ? 'err' : '');
    if (puzzles) toast(`${text}`, { train: true });
    else if (loud || result.errors.length) toast(text);
    else toast(null);
    return { ...result, puzzles };
  } catch (err) {
    const text = err?.name === 'AbortError'
      ? `Stopped. ${puzzles} new puzzle${puzzles === 1 ? '' : 's'} kept from ${analysed} game${analysed === 1 ? '' : 's'}.`
      : `The check stopped: ${err?.message || err}`;
    setStatus(text, err?.name === 'AbortError' ? '' : 'err');
    toast(analysed ? text : null);
    return null;
  } finally {
    saves.release();
    running = null;
    hooks.onPuzzles();
    renderAccount();
  }
}

function setStatus(text, cls = '') {
  status = { text, cls };
  const el = $('acct-status');
  if (el) el.innerHTML = text ? `<p class="${cls}">${esc(text)}</p>` : '';
  const check = $('acct-check'), stop = $('acct-stop');
  if (check) check.disabled = !!running || !linkedSites(store.accounts()).length;
  if (stop) stop.hidden = !running;
}

// A small note in the corner while a check runs on another page. null hides it.
function toast(text, { train = false } = {}) {
  let el = $('sync-toast');
  if (!text) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'sync-toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.innerHTML = `<span>${esc(text)}</span>${train ? ' <a href="#train" data-toast-close>Train</a>' : ''}
    <button type="button" data-toast-close aria-label="Close">×</button>`;
}
