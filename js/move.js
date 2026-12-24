// Moving to the site's own web address (js/address.js). A browser keeps what a site saved apart for
// each address, so a new address starts out empty: no puzzles, no sign-in. The old address therefore
// opens the new one and hands everything over, straight from one tab to the other.
//
// Someone with nothing saved at the old address is sent on at once, puzzle link and all.
import * as store from './store.js';
import { HOME, OLD_HOMES } from './address.js';
import { SESSION_KEY } from './cloud.js';

const PREFIX = 'tactics-trainer';
const STATE_KEY = 'tactics-trainer.v1';
export const MOVED_KEY = 'tactics-trainer.moved'; // set at the old address once everything has arrived
const MARK = 'moving'; // in the new address's query while it waits for the old one
const HELLO = 'winning-side:ready', PACK = 'winning-side:pack', DONE = 'winning-side:done';
const WAIT_MS = 12000;

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const folder = (href) => new URL('.', href).href.replace(/[?#].*$/, '');

// 'home', 'old', or '' (no new address yet, or a copy of the site somewhere else). Pure.
export function placeOfPage(href, { home = HOME, old = OLD_HOMES } = {}) {
  if (!home) return '';
  const here = folder(href);
  if (here === home) return 'home';
  return old.includes(here) || here === home.replace('://', '://www.') ? 'old' : '';
}

// The same page at the new address, with what follows # (a puzzle a friend sent, say). Pure.
export function sameAtHome(href, home = HOME) {
  const u = new URL(href);
  return `${home}${u.search}${u.hash}`;
}

// Everything the site saved in this browser: { key: text }.
export function packed(storage = localStorage) {
  const out = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k.startsWith(PREFIX) && k !== MOVED_KEY) out[k] = storage.getItem(k);
  }
  return out;
}

// Is any of it worth a click? Settings and downloaded lists alone are not. Pure.
export function worthMoving(pack) {
  if (pack[SESSION_KEY]) return true;
  const s = parse(pack[STATE_KEY]) || {};
  const some = (x) => !!x && typeof x === 'object' && Object.keys(x).length > 0;
  if (some(s.puzzles) || some(s.games) || some(s.accounts) || some(s.days) || s.rating?.n) return true;
  return ['community', 'masters.v1', 'endgames.v1', 'survival-best', 'reviews'].some((k) => {
    const v = parse(pack[`${PREFIX}.${k}`]);
    return some(v) || (typeof v === 'number' && v > 0);
  });
}

// At the new address: keeps what the old one sent. Puzzles already here stay, and of two copies the
// newer one wins, as between two devices. Anything else is only added, never replaced.
export function unpack(pack, storage = localStorage) {
  const texts = Object.entries(pack && typeof pack === 'object' ? pack : {}).filter(([k, v]) => k.startsWith(`${PREFIX}.`) && k !== MOVED_KEY && typeof v === 'string');
  const mine = storage.getItem(STATE_KEY), theirs = pack?.[STATE_KEY];
  const signedIn = parse(storage.getItem(SESSION_KEY))?.user?.id, wasSignedIn = parse(pack?.[SESSION_KEY])?.user?.id;
  // Signed in to one account there and another here: that account keeps its own puzzles.
  if (signedIn && wasSignedIn && signedIn !== wasSignedIn) return;
  for (const [k, v] of texts) if (k !== STATE_KEY && storage.getItem(k) === null) storage.setItem(k, v);
  const s = parse(theirs);
  if (!s?.puzzles || typeof s.puzzles !== 'object') return;
  const here = parse(mine);
  const empty = !here || !(Object.keys(here.puzzles || {}).length || Object.keys(here.games || {}).length || here.days?.length || here.rating?.n || here.cloud);
  if (empty && !signedIn) {
    if (!store.takeOver(theirs)) throw new Error('not a collection');
  } else {
    const rows = (x) => Object.entries(x && typeof x === 'object' ? x : {}).map(([id, data]) => ({ id, data: { ...data, mt: +data?.mt || +data?.last || +data?.added || 1 } }));
    store.applyRemote('p', rows(s.puzzles));
    store.applyRemote('g', rows(s.games));
    store.applyProfile({ accounts: s.accounts, autoCheck: s.autoCheck, days: s.days, rating: s.rating, mt: s.profileMt || 0 });
    // What just came in is not in the account yet: it goes up with the next sync.
    store.markAllDirty();
  }
  store.save();
  if (store.saveError) throw store.saveError;
}

/* ---------- The new address, opened by the old one ---------- */
// Waits for the old tab's things, then opens the page properly. False when this is an ordinary visit.
async function receive() {
  const q = new URLSearchParams(location.search);
  if (!q.has(MARK)) return false;
  q.delete(MARK);
  const next = `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`;
  const from = window.opener, origins = OLD_HOMES.map((o) => new URL(o).origin);
  if (from) {
    await new Promise((done) => {
      const timer = setTimeout(done, WAIT_MS);
      addEventListener('message', (e) => {
        if (e.source !== from || !origins.includes(e.origin) || e.data?.type !== PACK) return;
        clearTimeout(timer);
        let kept = true;
        try { unpack(e.data.pack); } catch (err) { kept = false; console.warn('Moving', err); }
        from.postMessage({ type: DONE, kept }, e.origin);
        done();
      });
      for (const o of origins) from.postMessage({ type: HELLO }, o);
    });
  }
  location.replace(next); // a fresh start, so every page reads what has just arrived
  return true;
}

/* ---------- The old address ---------- */
const host = (url) => new URL(url).host;
function draw(html) {
  document.querySelector('main').innerHTML = `<section class="moving" id="moving">${html}</section>`;
  document.documentElement.classList.add('ready');
  document.querySelectorAll('.side nav, .side .me').forEach((n) => n.remove());
  const h = document.querySelector('#moving h1');
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
}

function backupWay(url, pack) {
  const signedIn = !!pack[SESSION_KEY];
  draw(`<h1>Move your puzzles another way</h1>
    <p class="lede">This browser did not let the two addresses talk to each other. Nothing is lost: your puzzles are still saved here.</p>
    <ol class="app-steps">
      <li><button type="button" id="mv-copy">Copy your puzzles</button> <span id="mv-said" role="status"></span></li>
      <li>Open <a href="${url}" target="_blank" rel="noopener">${host(url)}</a> in your browser${signedIn ? ' and sign in' : ''}.</li>
      <li>There, go to Settings, then <b>Back up your puzzles</b>. Paste into <b>Restore from a backup</b> and press Restore.</li>
    </ol>
    <textarea id="mv-text" rows="4" readonly hidden aria-label="Your puzzles as text"></textarea>
    <p class="meta">This copies your puzzles, games, rating and streak. ${signedIn ? 'Everything saved to your account is there as soon as you sign in.' : 'Progress on Masters and Endgames stays behind.'}</p>`);
  document.getElementById('mv-copy').addEventListener('click', async () => {
    const box = document.getElementById('mv-text'), said = document.getElementById('mv-said');
    box.value = store.exportJson();
    try { await navigator.clipboard.writeText(box.value); said.textContent = 'Copied.'; }
    catch { box.hidden = false; box.select(); said.textContent = 'Copy the text below.'; }
  });
}

function send() {
  const pack = packed();
  const url = sameAtHome(location.href);
  if (localStorage.getItem(MOVED_KEY) || !worthMoving(pack)) { location.replace(url); return; }
  const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  draw(`<h1>Winning Side has its own address</h1>
    <p class="lede">It is now <b>${host(url)}</b>. Your puzzles are saved in this browser under the old address, so bring them along. It takes a second.</p>
    <div class="row"><button type="button" class="primary" id="mv-go">Take my puzzles there</button></div>
    ${app ? `<p class="meta">Afterwards, add the new address to your home screen and delete this icon.</p>` : ''}`);
  document.getElementById('mv-go').addEventListener('click', () => {
    const to = new URL(url);
    to.searchParams.set(MARK, '1');
    const tab = window.open(to.href, '_blank');
    if (!tab) { backupWay(url, pack); return; }
    const origin = new URL(HOME).origin;
    const button = document.getElementById('mv-go');
    button.disabled = true;
    button.textContent = 'Moving…';
    const stop = () => { clearTimeout(timer); removeEventListener('message', hear); };
    const timer = setTimeout(() => { stop(); backupWay(url, pack); }, WAIT_MS);
    function hear(e) {
      if (e.source !== tab || e.origin !== origin) return;
      if (e.data?.type === HELLO) tab.postMessage({ type: PACK, pack: packed() }, origin);
      if (e.data?.type !== DONE) return;
      stop();
      if (!e.data.kept) { backupWay(url, pack); return; }
      localStorage.setItem(MOVED_KEY, String(Date.now()));
      localStorage.removeItem(SESSION_KEY); // the sign-in moved too, and only works in one place
      draw(`<h1>Everything has moved</h1>
        <p class="lede">Your puzzles are at <a href="${url}">${host(url)}</a>, in the tab that just opened. You can close this one.</p>`);
    }
    addEventListener('message', hear);
  });
}

// Runs before anything else on the page. True when the page is on its way somewhere else, so the
// rest of the site should not start.
export async function moving() {
  const place = placeOfPage(location.href);
  if (place === 'home') return receive();
  if (place === 'old') { send(); return true; }
  return false;
}
