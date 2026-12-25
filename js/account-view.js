// Your account: the first visit (a puzzle to play, link Chess.com and Lichess, import your first
// games, then an account to keep them) and the account parts of Settings (js/settings-view.js has the rest).
// Linked accounts are checked for new games when the site opens (unless turned off) and from
// the "Check for new games" button; new games are analyzed in the background and their
// puzzles join the collection.

import * as store from './store.js';
import { isClosed, setClosed } from './closed.js';
import { SITES, cleanUsername, linkedSites, dueSites, syncAccounts, summaryText, agoText } from './accounts.js';
import { lookupPlayer, chessComGames, lichessGames } from './importers.js';
import { getEngines } from './engine.js';
import { analyzeGameFull } from './analyzer.js';
import { playable } from './library.js';
import { Pace, analyzeMany, cfgFor, engineCount, modeOf } from './batch.js';
import { gameRecord } from './openings-view.js';
import { refreshTitled } from './titles.js';
import { findNames } from './names.js';
import { syncOnce, checkCredentials } from './cloud.js';
import { cloud, ownGamesOnly, importAccounts, alignAccounts, lichessTrip, lichessReturn } from './connect.js';
import { miniBoardHtml } from './lounge.js';
import { FIRST, mountFirst } from './first-puzzle.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Background checks use the Auto setting's time limit, and at most two engines so the
// page stays quick while you train.
const MODE = 'auto';
const MAX_ENGINES = 2;

let hooks = { onPuzzles: () => {}, onNames: () => {}, onReady: () => {}, isBusy: () => false };
export { cloud };
let changing = null; // the connected site being swapped for another account
let proving = ''; // the Chess.com username waiting for its code to be found
try { proving = localStorage.getItem('tactics-trainer.proving') || ''; } catch {}
let cloudMsg = { text: '', cls: '' };
let syncTimer = null;
let lastSync = 0; // when the last sync began
let syncing = null; // the cloud sync in progress (a promise)
let again = false; // a change came in while it ran: sync once more after it
let running = null; // AbortController of the check in progress
let status = { text: '', cls: '' };
const errors = {}; // site -> message from the last link attempt
// The check in progress or just finished, for the import step: { state, done, total, puzzles, found }.
let check = { state: 'idle', done: 0, total: 0, puzzles: 0, found: [], text: '' };
let first = null; // the opening puzzle, while it is on screen
let step = 'play'; // the first-visit step on screen
let mode = 'up'; // the sign-in form: 'up' creates an account, 'in' signs in, 'forgot' takes a recovery key and a new password
let typedEmail = ''; // goes along from signing in to Forgot your password?
// The recovery key just made, on screen until the player goes on: { key, next, fresh } (fresh: a new
// account, so setting up goes on from there). Never saved in the browser.
let newKey = null;
let firstGames = 25; // how many games the first import takes
const FOUND = 6; // boards shown while the import runs
const LOOKED = 'tactics-trainer.welcomed'; // set once the first-visit page has been skipped or finished

export function initAccount(opts = {}) {
  hooks = { ...hooks, ...opts };
  // Linking and unlinking work the same in the first-visit steps and in Settings.
  $('acct-sites').addEventListener('submit', onLink);
  $('acct-sites').addEventListener('click', unlinkClick);
  $('set-pgn').hidden = ownGamesOnly();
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
    if (e.target.closest('#c-newkey')) onNewKey(e.target);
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
  // A page left open on one device while another one is played: back at it, or on to its next page, it catches up.
  const catchUp = () => { if (cloud.user && document.visibilityState === 'visible' && Date.now() - lastSync > 15000) cloudSync(); };
  addEventListener('focus', catchUp);
  addEventListener('hashchange', catchUp);
  $('acct-check').addEventListener('click', () => runSync({ force: true, loud: true }));
  $('acct-stop').addEventListener('click', stopSync);
  document.body.addEventListener('click', (e) => {
    if (!e.target.closest('[data-toast-close]')) return;
    // Closed with the ×, it stays closed. A note about a check that is done has nothing more to say.
    const about = e.target.closest('[data-closes]')?.dataset.closes;
    if (about === 'connect' || (about === 'check' && running)) setClosed(about, true);
    toast(null);
  });
}

/* ---------- The first visit: a puzzle, chess accounts, first import, account ---------- */
// With sign-in, games only come from accounts the player has proved are theirs, so the account is first.
export const STEPS = ['sign-in', 'link', 'import'];
const STEP_NAMES = { link: 'Your chess accounts', import: 'Your first games', 'sign-in': 'Your account' };

// Nothing saved, linked or signed in, and the first-visit page was never skipped.
export function isNewVisitor() {
  let looked = null;
  try { looked = localStorage.getItem(LOOKED); } catch {}
  return !looked && !cloud.user && !linkedSites(store.accounts()).length && !store.all().length && !store.games().length;
}
function welcomed() { try { localStorage.setItem(LOOKED, '1'); } catch {} }

// Where #account leads: the settings once there is something to manage, else the first step.
export const hasAccount = () => !!cloud.user || linkedSites(store.accounts()).length > 0;

// Called by the router: #account (the puzzle), #account/create, #account/sign-in, #account/forgot, #account/key, #account/link or #account/import.
export function showSetup(name) {
  if (name === 'create') { step = 'sign-in'; mode = 'up'; }
  else if (name === 'sign-in') { step = 'sign-in'; mode = 'in'; }
  else if (name === 'forgot') { step = 'sign-in'; mode = 'forgot'; }
  else if (name === 'key' && newKey && cloud.user) step = 'key';
  else if (name === 'key') { location.replace('#settings/account'); return; } // it is only shown once
  else step = STEPS.includes(name) ? name : 'play';
  if (step !== 'key') newKey = null;
  if (step === 'sign-in' && (!cloud.enabled || cloud.user)) step = 'link';
  if (['link', 'import'].includes(step) && cloud.enabled && !cloud.user) { step = 'sign-in'; mode = 'up'; }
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
  if (e.target.closest('#c-forgot')) typedEmail = $('c-email-in').value.trim();
  if (e.target.closest('#key-copy')) copyKey();
  if (e.target.closest('#key-save')) saveKey();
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
  // Signing in is not a step of setting up.
  if ((step === 'sign-in' && mode !== 'up') || (step === 'key' && !newKey.fresh)) return '';
  const list = STEPS.filter((s) => s !== 'sign-in' || cloud.enabled);
  const at = list.indexOf(step === 'key' ? 'sign-in' : step); // the key is part of making the account
  return `<ol class="setup-steps" aria-label="Setting up">${list.map((s, i) => `<li class="${i < at ? 'past' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}><b>${i + 1}</b><span>${STEP_NAMES[s]}</span></li>`).join('')}</ol>`;
};

const diagramHtml = () => `<figure class="setup-fig">${miniBoardHtml(FIRST.fen, 'w', FIRST.last)}
    <figcaption>White can mate in two here. In a real game this moment passes in seconds. Winning Side finds the ones you missed. <a href="#account">Play this one</a></figcaption></figure>`;

const forgotHtml = () => `<h1>Choose a new password</h1>
    <p class="lede">You need the recovery key you were given with your account. Capital letters and dashes make no difference.</p>
    <form class="signin-form" id="c-form" novalidate>
      <label>Email <input type="email" name="email" id="c-email-in" autocomplete="username" spellcheck="false" autocapitalize="off" value="${esc(typedEmail)}"></label>
      <label>Recovery key <input type="text" name="key" id="c-key" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"></label>
      <label>New password <input type="password" name="password" id="c-pass" autocomplete="new-password" minlength="6" aria-describedby="c-note"></label>
      <p class="meta" id="c-note">At least 6 characters. Your other devices are signed out and need the new one too.</p>
      <button type="submit" class="primary" id="c-reset">Save and sign in</button>
    </form>
    <p class="setup-skip"><a href="#account/sign-in">Back to sign in</a><span>No key? If a device is still signed in, make a new one there in Settings. If not, send us a message with Feedback, and say how to reach you.</span></p>`;

const keyHtml = () => `<h1>Keep this key safe</h1>
    <p class="lede">This is your recovery key. If you forget your password, it is the only way to choose a new one yourself. You see it only now.</p>
    <p class="key"><code id="key-text">${esc(newKey.key)}</code></p>
    <div class="row"><button type="button" id="key-copy">Copy</button><button type="button" id="key-save">Download</button><span class="meta" id="key-said" role="status"></span></div>
    <p class="meta">Keep it in a password manager or write it down. Do not share it: with your email, it opens your account.</p>
    <div class="row setup-next"><a class="btn primary" id="key-done" href="${newKey.next}">I have saved it</a></div>`;

async function copyKey() {
  try { await navigator.clipboard.writeText(newKey.key); $('key-said').textContent = 'Copied.'; }
  catch { getSelection().selectAllChildren($('key-text')); $('key-said').textContent = 'Your browser blocked copying. The key is selected: copy it from there.'; }
}
function saveKey() {
  const url = URL.createObjectURL(new Blob([`Winning Side recovery key\n\nEmail: ${cloud.user?.email || ''}\nKey: ${newKey.key}\n\nForgot your password? On the sign-in page, choose "Forgot your password?" and type both.\n`], { type: 'text/plain' }));
  Object.assign(document.createElement('a'), { href: url, download: 'winning-side-recovery-key.txt' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('key-said').textContent = 'Downloaded.';
}

const signInHtml = () => {
  if (mode === 'forgot') return forgotHtml();
  const up = mode === 'up';
  return `<h1>${up ? 'Create your account' : 'Welcome back'}</h1>
    <p class="lede">${up ? 'Next you connect Chess.com or Lichess, and your own games become puzzles that follow you to every device.' : 'Sign in and your puzzles, ratings and linked accounts come with you.'}</p>
    <div class="seg setup-mode" role="group" aria-label="New or returning">
      <button type="button" data-mode="up" aria-pressed="${up}">Create account</button><button type="button" data-mode="in" aria-pressed="${!up}">Sign in</button>
    </div>
    <form class="signin-form" id="c-form" novalidate>
      <label>Email <input type="email" name="email" id="c-email-in" autocomplete="username" spellcheck="false" autocapitalize="off"></label>
      <label>Password <input type="password" name="password" id="c-pass" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" aria-describedby="c-note"></label>
      ${up ? '<p class="meta" id="c-note">At least 6 characters. Use a different one from your Chess.com or Lichess password.</p>' : ''}
      <button type="submit" class="primary" id="${up ? 'c-up' : 'c-in'}">${up ? 'Create account' : 'Sign in'}</button>
      ${up ? '' : '<a class="c-forgot" id="c-forgot" href="#account/forgot">Forgot your password?</a>'}
    </form>
    <p class="setup-skip"><a href="#home" data-skip>Keep playing without an account</a><span>Every puzzle here stays open to you. Only adding your own games needs an account.</span></p>`;
};

const linkHtml = () => {
  const n = linkedSites(importAccounts()).length;
  return `<h1>${ownGamesOnly() ? 'Connect your chess account' : 'Where do you play?'}</h1>
    <p class="lede">${ownGamesOnly() ? 'One site or both. You show that the account is yours, and only your own games come in. We never see your password there. Puzzles from your games also go to other players, with your name and your opponent\'s.' : 'Type your username for one site or both. Your games are public there, so no password is needed.'}</p>
    <div class="acct-sites"></div>
    <div class="row setup-next">${n ? '<a class="btn primary" href="#account/import">Continue</a>' : '<button type="button" class="primary" disabled>Continue</button>'}
      ${n ? '' : '<a class="btn ghost" href="#home" data-skip>Look around first</a>'}</div>`;
};

const importHtml = () => {
  const sites = linkedSites(importAccounts());
  if (!sites.length) return `<h1>Bring in your games</h1><p class="lede">${ownGamesOnly() ? 'Connect' : 'Link'} Chess.com or Lichess first, so Winning Side knows whose games to look at.</p>
    <div class="row setup-next"><a class="btn primary" href="#account/link">${ownGamesOnly() ? 'Connect' : 'Link'} an account</a>${ownGamesOnly() ? '' : '<a class="btn" href="#import">Paste a PGN instead</a>'}</div>`;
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
      <p class="meta">For older games${ownGamesOnly() ? '' : ', another player or a PGN file'}, use <a href="#import">Import games</a>. To change your chess accounts or stop automatic imports, go to <a href="#settings/games">Settings</a>.</p>`;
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
      box.innerHTML = `${stepsHtml()}<div class="setup"><div class="setup-main">${step === 'key' ? keyHtml() : step === 'sign-in' ? signInHtml() : step === 'link' ? linkHtml() : importHtml()}</div>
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
  if (ownGamesOnly()) { drawConnect(box); return; }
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

// The same place on a site with sign-in: connect an account by proving it is yours.
function drawConnect(box) {
  if (!cloud.user) {
    const old = linkedSites(store.accounts()).length;
    box.innerHTML = `<div class="acct-gate"><p>${old ? 'New games now come in only from accounts people have shown are theirs. Your puzzles are still here. To keep adding games, ' : 'To turn your own games into puzzles, '}create an account and connect Chess.com or Lichess.</p>
      <div class="row"><a class="btn primary" href="#account/create">Create account</a><a class="btn" href="#account/sign-in">Sign in</a></div></div>`;
    return;
  }
  const mine = importAccounts(), n = linkedSites(mine).length;
  const focus = box.contains(document.activeElement) ? document.activeElement.id || document.activeElement.name : '';
  const typed = box.querySelector('form[data-site="chesscom"] input[name="user"]')?.value;
  const err = (site) => (errors[site] ? `<p class="err" role="alert">${esc(errors[site])}</p>` : '');
  box.innerHTML = Object.entries(SITES).map(([site, info]) => {
    const a = mine[site];
    if (a && changing !== site) {
      return `<div class="acct-site linked" data-site="${site}">
        <div><span class="acct-name">${info.name}, connected</span>
          <b><a href="${esc(info.profile(a.user))}" target="_blank" rel="noopener">${esc(a.user)}</a></b>
          <span class="meta">${a.checkedAt ? `Last checked ${esc(agoText(a.checkedAt))}` : 'No games imported yet'}</span></div>
        <div class="row"><button type="button" data-change="${site}" aria-label="Use a different ${info.name} account">Change</button>${n > 1 ? `<button type="button" data-unlink="${site}" aria-label="Disconnect ${info.name}">Disconnect</button>` : ''}</div>${err(site)}
      </div>`;
    }
    const back = a ? '<button type="button" class="txt" data-change="">Cancel</button>' : '';
    if (site === 'lichess') return `<div class="acct-site" data-site="lichess">
        <div class="acct-what"><span class="acct-name">Lichess</span><span class="meta">Sign in on lichess.org and come straight back.${a ? ' Sign out there first to use a different account.' : ''}</span></div>
        <div class="row"><button type="button" data-lichess>Connect Lichess</button>${back}</div>${err(site)}</div>`;
    if (!proving) return `<form class="acct-site" data-site="chesscom">
        <label><span class="acct-name">Chess.com</span>
          <input name="user" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="Your username" value="${esc(typed ?? store.accounts().chesscom?.user ?? '')}"></label>
        <button type="submit">Connect Chess.com</button>${back}${err(site)}</form>`;
    return `<form class="acct-site proving" data-site="chesscom">
        <div class="acct-what"><span class="acct-name">Chess.com</span><b>Show that ${esc(proving)} is you</b></div>
        <ol><li>Copy your code: <code id="prove-code">${esc(cloud.code)}</code> <button type="button" data-copy-code>Copy</button></li>
          <li>Open <a href="https://www.chess.com/settings/profile" target="_blank" rel="noopener">your Chess.com profile settings</a>, paste it into <b>Location</b> under Details, and save.</li>
          <li>Once it is saved, come back here and check. After you are connected you can put your location back.</li></ol>
        <div class="row"><button type="submit" class="primary" id="prove-go">Check my profile</button><button type="button" class="txt" data-prove-stop>Use a different name</button></div>${err(site)}
        ${recheckAt ? `<p class="meta" id="prove-wait" role="status">Leave the code there. You can use the rest of the site: it checks every minute, and again each time you come back. Chess.com can take up to 12 hours to show a change, though it is often quicker.</p>` : ''}</form>`;
  }).join('');
  if (focus) (document.getElementById(focus) || box.querySelector(`[name="${CSS.escape(focus)}"]`))?.focus();
}

// Chess.com publishes a profile change late (its rule is within 12 hours), so after a first look the
// site keeps looking by itself: once a minute for up to half an hour, and again on each visit.
const WAIT_KEY = 'tactics-trainer.prove-wait'; // set once the player has said the code is saved
const RECHECK_MS = 60000, RECHECKS = 30;
let recheckAt = null; // the timer
let rechecks = 0;
function lookAgain() {
  const name = proving;
  return cloud.connectChesscom(name).then(() => {
    const setup = !$('view-account').hidden;
    setProving('');
    connected('chesscom', setup);
    if (setup) toast(null); else toast(`Chess.com is connected as ${name}.`);
  }, (err) => {
    if (['no_code', 'too_fast', 'unreachable'].includes(err.code) || err instanceof TypeError || err.status) return;
    setProving(proving);
    errors.chesscom = reachText(err);
    renderAccount();
  });
}
function stopRecheck() { clearInterval(recheckAt); recheckAt = null; rechecks = 0; }
function startRecheck() {
  stopRecheck();
  try { localStorage.setItem(WAIT_KEY, '1'); } catch {}
  recheckAt = setInterval(() => {
    if (!proving || !cloud.user) { stopRecheck(); return; }
    if (document.hidden) return;
    if (++rechecks > RECHECKS) { stopRecheck(); renderAccount(); return; }
    lookAgain();
  }, RECHECK_MS);
}

function setProving(user) {
  proving = user;
  stopRecheck();
  try { localStorage.removeItem(WAIT_KEY); } catch {}
  try { if (user) localStorage.setItem('tactics-trainer.proving', user); else localStorage.removeItem('tactics-trainer.proving'); } catch {}
}

async function connectClick(e) {
  const change = e.target.closest('[data-change]');
  if (change) { changing = change.dataset.change || null; setProving(''); Object.keys(errors).forEach((k) => delete errors[k]); renderAccount(); return; }
  if (e.target.closest('[data-prove-stop]')) { setProving(''); delete errors.chesscom; renderAccount(); return; }
  const copy = e.target.closest('[data-copy-code]');
  if (copy) { try { await navigator.clipboard.writeText(cloud.code); copy.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('prove-code')); } return; }
  const go = e.target.closest('[data-lichess]');
  if (go) {
    go.disabled = true;
    location.href = await lichessTrip(location.href, { userId: cloud.user.id });
  }
}

// An account was just connected: the games and names follow it.
function connected(site, setup) {
  changing = null;
  delete errors[site];
  alignAccounts();
  renderAccount();
  if (!setup) runSync({ loud: true });
}

const reachText = (err) => (err instanceof TypeError ? 'Could not reach the account service. Check your connection and try again.' : err.message);

async function onProve(form) {
  const setup = !!form.closest('#setup-body');
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    if (!proving) {
      const { user, error } = cleanUsername('chesscom', form.user.value);
      if (error) throw new Error(error);
      // The profile is not looked at yet: Chess.com keeps handing out the copy it made for the last
      // look, so looking before the code is saved would hide the code afterwards.
      if (!cloud.code) await cloud.loadConnections();
      setProving(user);
      delete errors.chesscom;
      renderAccount();
    } else {
      await cloud.connectChesscom(proving);
      setProving('');
      connected('chesscom', setup);
    }
  } catch (err) {
    errors.chesscom = reachText(err);
    if (proving && err.code === 'no_code') startRecheck();
    renderAccount();
  }
}

// Back from lichess.org. Runs before the page is drawn, so the code leaves the address bar at once.
let lichessAnswer = null;
export function catchReturn() {
  lichessAnswer = lichessReturn(location.search, { userId: cloud.user?.id });
  if (lichessAnswer) history.replaceState(null, '', `${location.pathname}#account/link`);
  // The link in a confirmation email comes back signed in, on whatever device it was opened.
  // Following a link should not sign anyone in to an account, so it asks for the password.
  const mail = new URLSearchParams(location.hash.slice(1));
  if (mail.get('access_token') || mail.get('error_description')) {
    cloudMsg = mail.get('access_token') ? { text: 'Your email is confirmed. Sign in to go on.', cls: '' } : { text: `${mail.get('error_description')}. Sign in, or create the account again for a new link.`, cls: 'err' };
    history.replaceState(null, '', `${location.pathname}#account/sign-in`);
  }
}
async function finishLichess() {
  const r = lichessAnswer;
  lichessAnswer = null;
  if (!r) return;
  try {
    if (r.error) throw new Error(r.error);
    await cloud.connectLichess(r.code, r.verifier);
    connected('lichess', true);
  } catch (err) { errors.lichess = reachText(err); renderAccount(); }
}

// Asks the database which accounts are connected. Offline, the last answer stands.
async function refreshConnections() {
  if (!cloud.user) return;
  try { await cloud.loadConnections(); alignAccounts(); } catch (err) { console.warn('Connected accounts:', err); }
}

async function unlinkClick(e) {
  if (ownGamesOnly()) await connectClick(e);
  const site = e.target.closest('[data-unlink]')?.dataset.unlink;
  if (!site) return;
  if (ownGamesOnly()) {
    stopSync();
    try { await cloud.disconnect(site); } catch (err) { errors[site] = reachText(err); renderAccount(); return; }
  }
  store.setAccount(site, null);
  delete errors[site];
  renderAccount();
}

export function renderAccount() {
  renderSetup();
  renderCloud();
  document.querySelectorAll('.acct-sites').forEach(drawSites);
  $('acct-auto').checked = store.autoCheck();
  const any = linkedSites(importAccounts()).length > 0;
  $('acct-check').disabled = !any || !!running;
  $('acct-stop').hidden = !running;
  $('acct-status').innerHTML = status.text ? `<p class="${status.cls}">${esc(status.text)}</p>` : '';
}

async function onLink(e) {
  e.preventDefault();
  const form = e.target.closest('form[data-site]');
  if (ownGamesOnly()) { onProve(form); return; }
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
      </div>
      <div class="signed-in key-row"><div><b>Recovery key</b>
          <span class="meta">Lets you choose a new password if you forget yours. A new key replaces the one you had.</span></div>
        <div class="row"><button type="button" id="c-newkey">Make a new key</button></div>
      </div>${msg}`
    : `<div class="signed-in"><div><b>You are not signed in</b>
          <span class="meta">Your puzzles are saved in this browser only. With an account and your own Chess.com or Lichess connected, you can add your games and have them on every device.</span></div>
        <div class="row"><a class="btn primary" href="#account/create">Create account</a><a class="btn" href="#account/sign-in">Sign in</a></div>
      </div>${msg}`;
}

function setCloudMsg(text, cls = '') { cloudMsg = { text, cls }; renderSetup(); renderCloud(); }

// Settings: a new key, for a lost one or for an account from before there were keys.
async function onNewKey(button) {
  button.disabled = true;
  try { newKey = { key: await cloud.makeKey(), next: '#settings/account' }; cloudMsg = { text: '', cls: '' }; location.hash = '#account/key'; }
  catch (err) { setCloudMsg(reachText(err), 'err'); }
}

async function onSignIn(e) {
  e.preventDefault();
  const form = e.target;
  const creating = mode === 'up', resetting = mode === 'forgot';
  const email = form.email.value.trim();
  const password = form.password.value;
  const problem = checkCredentials(email, password);
  if (problem) { setCloudMsg(problem, 'err'); return; }
  if (resetting && !form.key.value.trim()) { setCloudMsg('Type your recovery key.', 'err'); return; }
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
      if (resetting) {
        // The key is used up now, so the next one is shown even if signing in has to be tried again.
        newKey = { key: await cloud.resetPassword(email, form.key.value, password), next: '#home' };
        mode = 'in';
      }
      await cloud.signIn(email, password);
    }
    welcomed();
    cloudMsg = { text: '', cls: '' };
    button.textContent = creating ? 'Saving your puzzles…' : 'Bringing your puzzles over…';
    await cloudSync({ loud: true });
    await refreshConnections();
    // Straight on: to connecting a chess account, or with one connected, to the site itself.
    hooks.onReady();
    const linked = linkedSites(importAccounts()).length > 0;
    const next = linked ? '#home' : '#account/link';
    // A new account gets its key first. If that fails, Settings can still make one.
    if (creating) { try { newKey = { key: await cloud.makeKey(), fresh: true }; } catch (err) { console.warn('Recovery key:', err); } }
    if (newKey) newKey.next = next;
    location.hash = newKey ? '#account/key' : next;
    if (linked) runSync();
  } catch (err) {
    if (resetting && newKey) {
      // The password is new, but this browser could not sign in with it: the ordinary form takes over.
      $('setup-body').dataset.drawn = '';
      setCloudMsg('Your password is changed. Sign in with the new one.', 'err');
      $('c-email-in').value = email;
      return;
    }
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
  setProving('');
  changing = null;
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
    const before = store.puzzleRating();
    const moved = () => { const now = store.puzzleRating(); return before?.r !== now?.r || before?.n !== now?.n; };
    try {
      lastSync = Date.now();
      const r = await syncOnce(cloud, store);
      const rating = moved();
      alignAccounts(); // an older copy of the profile may name another account
      if (r.down) hooks.onPuzzles({ synced: true, rating });
      if (loud || cloudMsg.quiet) cloudMsg = { text: '', cls: '' };
      return r;
    } catch (err) {
      if (err.signedOut) { cloudMsg = { text: 'Your sign-in ran out. Sign in again to keep saving to your account.', cls: 'err' }; }
      else if (loud) cloudMsg = { text: err instanceof TypeError ? 'Could not reach your account. Your changes are kept here and saved next time.' : err.message, cls: 'err' };
      else {
        console.warn('Sync', err);
        // Settings says so too, unless it is only a lost connection.
        if (!(err instanceof TypeError)) cloudMsg = { text: `Your latest changes are not in your account yet: ${err.message}`, cls: 'err', quiet: true };
      }
      if (moved()) hooks.onPuzzles({ synced: true, rating: true }); // the rating came in before the trouble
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
  await finishLichess();
  if (cloud.user) { await cloudSync(); await refreshConnections(); }
  let waiting = false;
  try { waiting = !!proving && !!localStorage.getItem(WAIT_KEY); } catch {}
  if (cloud.user && waiting) { startRecheck(); await lookAgain(); }
  else if (cloud.user && cloud.code && !cloud.connections.length && $('view-account').hidden && !isClosed('connect')) toast('To keep adding games, connect your Chess.com or Lichess account.', { connect: true, about: 'connect' });
  renderAccount();
  hooks.onReady();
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

// Looking through new games right now.
export const isChecking = () => !!running;
export function stopSync() { running?.abort(); }
export const checking = () => !!running;

// Checks the linked accounts that are due. `force` checks even if one was checked minutes ago;
// `loud` shows the toast even when nothing new turns up.
// `first` imports that many of the newest games instead of only those since the last check.
export async function runSync({ force = false, loud = false, first = 0 } = {}) {
  const accounts = importAccounts();
  if (running || hooks.isBusy() || !dueSites(accounts, Date.now(), force).length) return null;
  running = new AbortController();
  const signal = running.signal;
  const started = Date.now();
  const names = dueSites(accounts, started, force).map((s) => SITES[s].name).join(' and ');
  setStatus(`Checking ${names} for new games…`);
  if (loud) setClosed('check', false); // asked for by hand
  const note = (text, opts) => toast(isClosed('check') ? null : text, { ...opts, about: 'check' });
  if (loud) note(`Checking ${names} for new games…`);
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
          note(text);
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
    if (puzzles) note(text, { train: true });
    else if (loud || result.errors.length) note(text);
    else note(null);
    if (!result.errors.length) setClosed('check', false); // the next new games get a note of their own
    return { ...result, puzzles };
  } catch (err) {
    const text = err?.name === 'AbortError'
      ? `Stopped. ${puzzles} new puzzle${puzzles === 1 ? '' : 's'} kept from ${analysed} game${analysed === 1 ? '' : 's'}.`
      : `The check stopped: ${err?.message || err}`;
    setStatus(text, err?.name === 'AbortError' ? '' : 'err');
    check = { ...check, state: 'done', done: analysed, puzzles, text, error: err?.name !== 'AbortError' };
    note(analysed ? text : null);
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
  if (check) check.disabled = !!running || !linkedSites(importAccounts()).length;
  if (stop) stop.hidden = !running;
}

// A small note in the corner while a check runs on another page. null hides it.
function toast(text, { train = false, connect = false, about = '' } = {}) {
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
  el.innerHTML = `<span>${esc(text)}</span>${train ? ' <a href="#train" data-toast-close>Solve them</a>' : ''}${connect ? ' <a href="#account/link" data-toast-close>Connect</a>' : ''}
    <button type="button" data-toast-close${about ? ` data-closes="${about}"` : ''} aria-label="Close">×</button>`;
}
