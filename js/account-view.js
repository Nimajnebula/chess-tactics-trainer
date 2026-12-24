// Your account: the first visit (a puzzle to play, link Chess.com and Lichess, import your first
// games, then an account to keep them) and the account parts of Settings (js/settings-view.js has the rest).
// Linked accounts are checked for new games when the site opens (unless turned off) and from
// the "Check for new games" button; new games are analyzed in the background and their
// puzzles join the collection.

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
import { miniBoardHtml } from './lounge.js';
import { FIRST, mountFirst } from './first-puzzle.js';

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
// The check in progress or just finished, for the import step: { state, done, total, puzzles, found }.
let check = { state: 'idle', done: 0, total: 0, puzzles: 0, found: [], text: '' };
let first = null; // the opening puzzle, while it is on screen
let step = 'play'; // the first-visit step on screen
let mode = 'up'; // the sign-in form: 'up' creates an account, 'in' signs in
let firstGames = 25; // how many games the first import takes
const FOUND = 6; // boards shown while the import runs
const LOOKED = 'tactics-trainer.welcomed'; // set once the first-visit page has been skipped or finished

export function initAccount(opts = {}) {
  hooks = { ...hooks, ...opts };
  // Linking and unlinking work the same in the first-visit steps and in Settings.
  $('acct-sites').addEventListener('submit', onLink);
  $('acct-sites').addEventListener('click', unlinkClick);
  $('acct-auto').addEventListener('change', (e) => store.setAutoCheck(e.target.checked));
  $('setup-body').addEventListener('submit', (e) => { if (e.target.id === 'c-form') onSignIn(e); });
  $('setup-body').addEventListener('click', setupClick);
  $('setup-body').addEventListener('change', (e) => {
    if (e.target.name === 'first-games') { firstGames = +e.target.value; renderSetup(); }
    if (e.target.id === 'setup-auto') store.setAutoCheck(e.target.checked);
  });
  $('acct-cloud').addEventListener('click', (e) => {
    if (e.target.closest('#c-signout')) onSignOut();
    if (e.target.closest('#c-sync')) cloudSync({ loud: true });
  });
  $('del-form').addEventListener('submit', onDelete);
  $('del-open').addEventListener('click', () => {
    $('del-what').textContent = `Your sign-in, ${store.all().length} puzzles, ${store.games().length} saved games, your puzzle rating, streak and linked usernames are erased from the account and from this browser.`;
    $('del-error').textContent = '';
    $('del-word').value = '';
    $('del-dialog').showModal();
  });
  $('del-cancel').addEventListener('click', () => $('del-dialog').close());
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

/* ---------- The first visit: a puzzle, chess accounts, first import, account ---------- */
export const STEPS = ['link', 'import', 'sign-in'];
const STEP_NAMES = { link: 'Your chess accounts', import: 'Your first games', 'sign-in': 'Keep your progress' };

// Nothing saved, linked or signed in, and the first-visit page was never skipped.
export function isNewVisitor() {
  let looked = null;
  try { looked = localStorage.getItem(LOOKED); } catch {}
  return !looked && !cloud.user && !linkedSites(store.accounts()).length && !store.all().length && !store.games().length;
}
function welcomed() { try { localStorage.setItem(LOOKED, '1'); } catch {} }

// Where #account leads: the settings once there is something to manage, else the first step.
export const hasAccount = () => !!cloud.user || linkedSites(store.accounts()).length > 0;

// Called by the router: #account (the puzzle), #account/create, #account/sign-in, #account/link or #account/import.
export function showSetup(name) {
  if (name === 'create') { step = 'sign-in'; mode = 'up'; }
  else if (name === 'sign-in') { step = 'sign-in'; mode = 'in'; }
  else step = STEPS.includes(name) ? name : 'play';
  if (step === 'sign-in' && (!cloud.enabled || cloud.user)) step = 'link';
  if (step === 'import' && check.state !== 'running') check = { state: 'idle', done: 0, total: 0, puzzles: 0, found: [], text: '' };
  // Moving between steps: keyboards and screen readers start at the new heading.
  const moved = !!$('setup-body').dataset.drawn;
  $('setup-body').dataset.drawn = '';
  renderAccount();
  if (moved) heading().focus({ preventScroll: true });
}

function setupClick(e) {
  const m = e.target.closest('[data-mode]')?.dataset.mode;
  if (m && m !== mode) {
    const email = $('c-email-in').value;
    mode = m;
    cloudMsg = { text: '', cls: '' };
    $('setup-body').dataset.drawn = '';
    renderSetup();
    $('c-email-in').value = email;
    $('setup-body').querySelector(`[data-mode="${m}"]`).focus();
  }
  if (e.target.closest('[data-skip]')) welcomed();
  if (e.target.closest('#setup-go')) {
    welcomed();
    if (hooks.isBusy()) {
      check = { ...check, state: 'done', error: true, text: 'An import is already running on the Import games page. Wait for it to finish, or stop it there first.' };
      renderSetup();
    } else runSync({ force: true, first: firstGames });
  }
  if (e.target.closest('#setup-stop')) stopSync();
}

const stepsHtml = () => {
  // Signing in is not a step of setting up, and with an account already there is none to make.
  if (step === 'sign-in' && (mode === 'in' || !linkedSites(store.accounts()).length)) return '';
  const list = STEPS.filter((s) => s !== 'sign-in' || (cloud.enabled && !cloud.user));
  const at = list.indexOf(step);
  return `<ol class="setup-steps" aria-label="Setting up">${list.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}><b>${i + 1}</b><span>${STEP_NAMES[s]}</span></li>`).join('')}</ol>`;
};

const diagramHtml = () => `<figure class="setup-fig">${miniBoardHtml(FIRST.fen, 'w', FIRST.last)}
    <figcaption>White can mate in two here. In a real game this moment passes in seconds. Winning Side finds the ones you missed. <a href="#account">Play this one</a></figcaption></figure>`;

const signInHtml = () => {
  const up = mode === 'up';
  return `<h1>${up ? 'Create your account' : 'Welcome back'}</h1>
    <p class="lede">${up ? 'It keeps your puzzles, ratings and progress, and brings them to every device you use.' : 'Sign in and your puzzles, ratings and linked accounts come with you.'}</p>
    <div class="seg setup-mode" role="group" aria-label="New or returning">
      <button type="button" data-mode="up" aria-pressed="${up}">Create account</button><button type="button" data-mode="in" aria-pressed="${!up}">Sign in</button>
    </div>
    <form class="signin-form" id="c-form" novalidate>
      <label>Email <input type="email" name="email" id="c-email-in" autocomplete="username" spellcheck="false" autocapitalize="off"></label>
      <label>Password <input type="password" name="password" id="c-pass" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" aria-describedby="c-note"></label>
      ${up ? '<p class="meta" id="c-note">At least 6 characters. Use a different one from your Chess.com or Lichess password.</p>' : ''}
      <button type="submit" class="primary" id="${up ? 'c-up' : 'c-in'}">${up ? 'Create account' : 'Sign in'}</button>
    </form>
    <p class="setup-skip"><a href="${linkedSites(store.accounts()).length ? '#home' : '#account/link'}">Continue without an account</a><span>Everything is then saved in this browser only.</span></p>`;
};

const linkHtml = () => {
  const n = linkedSites(store.accounts()).length;
  return `<h1>Where do you play?</h1>
    <p class="lede">Type your username for one site or both. Your games are public there, so no password is needed.</p>
    <div class="acct-sites"></div>
    <div class="row setup-next">${n ? '<a class="btn primary" href="#account/import">Continue</a>' : '<button type="button" class="primary" disabled>Continue</button>'}
      ${n ? '' : '<a class="btn ghost" href="#home" data-skip>Look around first</a>'}</div>`;
};

const importHtml = () => {
  const sites = linkedSites(store.accounts());
  if (!sites.length) return `<h1>Bring in your games</h1><p class="lede">Link Chess.com or Lichess first, so Winning Side knows whose games to look at.</p>
    <div class="row setup-next"><a class="btn primary" href="#account/link">Link an account</a><a class="btn" href="#import">Paste a PGN instead</a></div>`;
  const names = sites.map((s) => SITES[s].name).join(' and ');
  if (check.state === 'running') {
    const pct = check.total ? Math.round((check.done / check.total) * 100) : 0;
    return `<h1>Reading your games</h1>
      <p class="lede" id="setup-now" role="status">${check.total ? `${check.done} of ${check.total} games checked, ${check.puzzles} puzzle${check.puzzles === 1 ? '' : 's'} found so far.` : `Downloading your games from ${names}.`}</p>
      <div class="bar" role="progressbar" aria-label="Games checked" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
      <p class="meta">This takes up to 5 minutes. You can use the rest of the site while it runs, as long as this tab stays open.</p>
      <div class="row setup-next">${check.puzzles ? '<a class="btn primary" href="#train">Start solving now</a>' : ''}<button type="button" id="setup-stop">Stop</button></div>`;
  }
  if (check.state === 'done' && !check.error) return `<h1>${check.puzzles ? `${check.puzzles} puzzle${check.puzzles === 1 ? '' : 's'} from your own games` : 'Your games are in'}</h1>
      <p class="lede" id="setup-now" role="status">${esc(check.puzzles && check.done ? `From ${check.done} game${check.done === 1 ? '' : 's'}. The newest are waiting on Today, and You shows how you play.` : check.text)}</p>
      <div class="row setup-next">${check.puzzles ? '<a class="btn primary" href="#train">Solve the first one</a>' : '<a class="btn primary" href="#import">Import more games</a>'}<a class="btn" href="#analysis">Look through a game</a></div>
      ${cloud.enabled && !cloud.user ? '<p class="setup-keep"><b>Keep them.</b> These are saved in this browser only. <a href="#account/create">Create a free account</a> to have them on every device.</p>' : ''}
      <p class="meta">For older games, another player or a PGN file, use <a href="#import">Import games</a> at the top of the site. To unlink an account or stop automatic imports, go to <a href="#settings">Settings</a>.</p>`;
  return `<h1>Bring in your games</h1>
    <p class="lede">Winning Side downloads your newest games from ${names}, and Stockfish looks for the wins and the mistakes in each one.</p>
    ${check.error ? `<p class="err" role="alert">${esc(check.text)}</p>` : ''}
    <fieldset class="setup-count"><legend>How many games${sites.length > 1 ? ' from each site' : ''}?</legend>
      ${[10, 25, 50, 100].map((n) => `<label><input type="radio" name="first-games" value="${n}"${n === firstGames ? ' checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>
    <label class="check"><input type="checkbox" id="setup-auto"${store.autoCheck() ? ' checked' : ''}> Import my new games each time I open the site</label>
    <div class="row setup-next"><button type="button" class="primary" id="setup-go">Import ${firstGames} games${sites.length > 1 ? ' from each' : ''}</button>
      <a class="btn ghost" href="#home" data-skip>Not now</a></div>`;
};

// Beside the import: how it works, then the puzzles themselves as they are found.
const importAside = () => (check.found.length ? `<div class="setup-found" aria-hidden="true">${check.found.map((p) => miniBoardHtml(p.fen, p.userColor, p.lastMove)).join('')}</div>
    <p class="meta">${check.state === 'running' ? 'The latest puzzles from your games.' : 'Some of your new puzzles.'}</p>`
  : `<dl class="setup-how">
      <dt>Your games are downloaded</dt><dd>Straight from the site you play on to this browser.</dd>
      <dt>Stockfish checks your moves</dt><dd>It runs on your own computer, so nothing is sent away to be analyzed.</dd>
      <dt>Your mistakes become puzzles</dt><dd>Wins you missed, blunders, and quiet moves that decided the game.</dd>
    </dl>`);

const heading = () => { const h = $('setup-body').querySelector('h1'); h.tabIndex = -1; return h; };

function leaveFirst() { first?.stop(); first = null; }

function renderSetup() {
  const box = $('setup-body');
  if (!box) return;
  // Off screen, nothing is kept: the step is drawn again when it opens.
  if ($('view-account').hidden) { leaveFirst(); box.innerHTML = ''; box.dataset.drawn = ''; return; }
  if (step === 'play') {
    if (box.dataset.drawn !== 'play') { leaveFirst(); first = mountFirst(box, { account: cloud.enabled }); box.dataset.drawn = 'play'; }
    return;
  }
  leaveFirst();
  if (step === 'sign-in' && cloud.user) step = 'link';
  // Typed text and the focused field stay while only the message changes.
  const key = `${step}:${mode}`;
  if (step !== 'sign-in' || box.dataset.drawn !== key) {
    const focus = box.contains(document.activeElement) ? document.activeElement.id : '';
    const pick = box.contains(document.activeElement) && document.activeElement.name === 'first-games';
    if (step === 'link' && box.dataset.drawn === key) {
      // The rows are drawn by drawSites(), which keeps what was typed.
      const fresh = document.createElement('div');
      fresh.innerHTML = linkHtml();
      box.querySelector('.setup-next').replaceWith(fresh.querySelector('.setup-next'));
    } else {
      box.innerHTML = `${stepsHtml()}<div class="setup"><div class="setup-main">${step === 'sign-in' ? signInHtml() : step === 'link' ? linkHtml() : importHtml()}</div>
        <div class="setup-king" aria-hidden="true"><img src="img/pieces/bK.svg" alt=""><img src="img/pieces/wK.svg" alt=""></div>
        <div class="setup-side">${step === 'import' ? importAside() : diagramHtml()}</div></div>`;
      const sites = box.querySelector('.acct-sites');
      if (sites) { sites.addEventListener('submit', onLink); sites.addEventListener('click', unlinkClick); }
    }
    box.dataset.drawn = key;
    // The button just used may be gone (a new step, the import starting): go on from the heading.
    if (focus) ($(focus) || heading()).focus();
    else if (pick) box.querySelector('[name=first-games]:checked')?.focus();
  }
  if (step === 'sign-in') {
    $('c-msg')?.remove();
    if (cloudMsg.text) $('c-form').insertAdjacentHTML('beforeend', `<p class="${cloudMsg.cls}" id="c-msg" role="status">${esc(cloudMsg.text)}</p>`);
  }
}

// The linked accounts, or a form to link one, on the first visit and in Settings.
function drawSites(box) {
  const accounts = store.accounts();
  const typed = Object.fromEntries([...box.querySelectorAll('form[data-site]')].map((f) => [f.dataset.site, f.querySelector('input').value]));
  box.innerHTML = Object.entries(SITES).map(([site, info]) => {
    const a = accounts[site];
    if (a?.user) {
      return `<div class="acct-site linked" data-site="${site}">
        <div><span class="acct-name">${info.name}</span>
          <b><a href="${esc(info.profile(a.user))}" target="_blank" rel="noopener">${esc(a.user)}</a></b>
          <span class="meta">${a.checkedAt ? `Last checked ${esc(agoText(a.checkedAt))}` : 'Linked, no games imported yet'}</span></div>
        <button type="button" data-unlink="${site}" aria-label="Unlink ${info.name}">Unlink</button>
      </div>`;
    }
    return `<form class="acct-site" data-site="${site}">
      <label><span class="acct-name">${info.name}</span>
        <input name="user" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="Your username" value="${esc(typed[site] || '')}"></label>
      <button type="submit">Link</button>
      ${errors[site] ? `<p class="err" role="alert">${esc(errors[site])}</p>` : ''}
    </form>`;
  }).join('');
}

function unlinkClick(e) {
  const site = e.target.closest('[data-unlink]')?.dataset.unlink;
  if (!site) return;
  store.setAccount(site, null);
  delete errors[site];
  renderAccount();
}

export function renderAccount() {
  renderSetup();
  renderCloud();
  document.querySelectorAll('.acct-sites').forEach(drawSites);
  $('acct-auto').checked = store.autoCheck();
  const any = linkedSites(store.accounts()).length > 0;
  $('acct-check').disabled = !any || !!running;
  $('acct-stop').hidden = !running;
  $('acct-status').innerHTML = status.text ? `<p class="${status.cls}">${esc(status.text)}</p>` : '';
}

async function onLink(e) {
  e.preventDefault();
  const form = e.target.closest('form[data-site]');
  const site = form.dataset.site;
  const setup = !!form.closest('#setup-body');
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
    // On the first visit the next step imports the games; from Settings it starts right away.
    if (!setup) runSync({ loud: true });
  } catch (err) {
    errors[site] = err instanceof TypeError ? `Could not reach ${SITES[site].name}. Check your connection and try again.` : err.message;
    renderAccount();
  }
}

/* ---------- Sign-in and cloud sync ---------- */
// Settings: who is signed in, with Sync now, Sign out and Delete account; or the way to sign in.
function renderCloud() {
  const box = $('acct-cloud');
  $('set-account').hidden = !cloud.enabled;
  if (!cloud.enabled) return;
  const msg = cloudMsg.text ? `<p class="${cloudMsg.cls}" id="acct-msg" role="status">${esc(cloudMsg.text)}</p>` : '';
  const user = cloud.user;
  $('set-delete').hidden = !user;
  box.innerHTML = user ? `<div class="signed-in">
        <div><b id="c-email">${esc(user.email || 'Your account')}</b>
          <span class="meta">Your puzzles, progress and linked accounts are saved to your account. Last saved ${esc(agoText(store.cloud()?.syncedAt))}.</span></div>
        <div class="row"><button type="button" id="c-sync">Sync now</button><button type="button" id="c-signout">Sign out</button></div>
      </div>${msg}`
    : `<div class="signed-in"><div><b>You are not signed in</b>
          <span class="meta">Your puzzles are saved in this browser only. With an account they follow you to every device.</span></div>
        <div class="row"><a class="btn primary" href="#account/create">Create account</a><a class="btn" href="#account/sign-in">Sign in</a></div>
      </div>${msg}`;
}

function setCloudMsg(text, cls = '') { cloudMsg = { text, cls }; renderSetup(); renderCloud(); }

async function onSignIn(e) {
  e.preventDefault();
  const form = e.target;
  const creating = mode === 'up';
  const email = form.email.value.trim();
  const password = form.password.value;
  const problem = checkCredentials(email, password);
  if (problem) { setCloudMsg(problem, 'err'); return; }
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    if (creating) {
      const r = await cloud.signUp(email, password);
      if (r.confirm) {
        mode = 'in';
        $('setup-body').dataset.drawn = '';
        setCloudMsg('Almost done: open the confirmation email we sent, then come back and sign in.');
        $('c-email-in').value = email;
        return;
      }
    } else {
      await cloud.signIn(email, password);
    }
    welcomed();
    cloudMsg = { text: '', cls: '' };
    button.textContent = creating ? 'Saving your puzzles…' : 'Bringing your puzzles over…';
    await cloudSync({ loud: true });
    // Straight on: to linking, or with accounts already linked, to the site itself.
    if (linkedSites(store.accounts()).length) { location.hash = '#home'; runSync(); }
    else location.hash = '#account/link';
  } catch (err) {
    setCloudMsg(err instanceof TypeError ? 'Could not reach the sign-in service. Check your connection and try again.' : err.message, 'err');
  } finally {
    button.disabled = false;
  }
}

// Deletes the account and everything saved in it, then forgets it all in this browser too.
async function onDelete(e) {
  e.preventDefault();
  if ($('del-word').value.trim().toLowerCase() !== 'delete') { $('del-error').textContent = 'Type delete to confirm.'; $('del-word').focus(); return; }
  $('del-go').disabled = true;
  $('del-error').textContent = '';
  stopSync();
  clearTimeout(syncTimer);
  try {
    if (syncing) await syncing;
    await cloud.deleteAccount();
  } catch (err) {
    $('del-error').textContent = err instanceof TypeError ? 'Could not reach your account, so nothing was deleted. Check your connection and try again.' : err.message;
    $('del-go').disabled = false;
    return;
  }
  clearTimeout(syncTimer);
  store.eraseBrowser();
  location.hash = '#account/create';
  location.reload();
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
  cloudMsg = { text: 'Signed out. Your puzzles are safe in your account. Sign in to see them again.', cls: '' };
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
      if (!$('view-account')?.hidden || !$('view-settings')?.hidden) renderAccount();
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
// `first` imports that many of the newest games instead of only those since the last check.
export async function runSync({ force = false, loud = false, first = 0 } = {}) {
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
  check = { state: 'running', done: 0, total: 0, puzzles: 0, found: [], text: '' };
  renderSetup();
  try {
    const titled = accounts.chesscom ? await Promise.race([refreshTitled().catch(() => new Map()), new Promise((r) => setTimeout(() => r(new Map()), 4000))]) : new Map();
    const result = await syncAccounts({
      accounts,
      now: started,
      force,
      first,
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
          check = { ...check, done: analysed, total, puzzles };
          setStatus(text);
          toast(text);
          renderSetup();
        };
        progress();
        await analyzeMany({
          engines: pool, queue, pace, signal,
          total: () => queue.added,
          analyze: (g, engine, level) => analyzeGameFull(g, engine, { cfg: cfgFor(level), signal }),
          onResult: (g, res) => {
            analysed++;
            store.addGame(g.id, res.puzzles, gameRecord(g, res.summary));
            const fresh = playable(res.puzzles);
            puzzles += fresh.length;
            check.found = [...fresh, ...check.found].slice(0, FOUND);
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
    check = { ...check, state: 'done', done: analysed, puzzles, text, error: result.errors.length > 0 && !result.checked.length };
    if (puzzles) toast(`${text}`, { train: true });
    else if (loud || result.errors.length) toast(text);
    else toast(null);
    return { ...result, puzzles };
  } catch (err) {
    const text = err?.name === 'AbortError'
      ? `Stopped. ${puzzles} new puzzle${puzzles === 1 ? '' : 's'} kept from ${analysed} game${analysed === 1 ? '' : 's'}.`
      : `The check stopped: ${err?.message || err}`;
    setStatus(text, err?.name === 'AbortError' ? '' : 'err');
    check = { ...check, state: 'done', done: analysed, puzzles, text, error: err?.name !== 'AbortError' };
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
  // The import step already shows all of this.
  if (!text || (step === 'import' && !$('view-account').hidden)) { el?.remove(); return; }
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
