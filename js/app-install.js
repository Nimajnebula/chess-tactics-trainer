// Settings: Winning Side on the phone's home screen, where it opens full screen like any other app.
// Chrome and Edge can add it at the press of a button; Safari and the rest only from their own menu.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 'app' (already opened from the home screen), 'button' (the browser offered to add it), 'ios',
// 'android', or 'desktop'. Pure.
export function installWay({ ua = '', standalone = false, offered = false, touch = 0 } = {}) {
  if (standalone) return 'app';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'ios'; // an iPad says it is a Mac
  if (offered) return 'button';
  return /Android/.test(ua) ? 'android' : 'desktop';
}

const KEEPS = 'An iPhone keeps the app\'s puzzles apart from Safari\'s: sign in to have the same ones in both.';
export function installHtml(way, { signedIn = false } = {}) {
  const open = '<p>It gets its own icon and opens full screen, like any other app.</p>';
  const steps = (list) => `<ol class="app-steps">${list.map((s) => `<li>${s}</li>`).join('')}</ol>`;
  if (way === 'ios') return `${open}${steps(['Tap the <b>Share</b> button in your browser.', 'Choose <b>Add to Home Screen</b>, then <b>Add</b>.'])}${signedIn ? '<p class="meta">Sign in once in the app too, and your puzzles are there.</p>' : `<p class="meta">${esc(KEEPS)}</p>`}`;
  if (way === 'button') return `${open}<div class="row"><button type="button" id="app-add">Add Winning Side</button></div>`;
  if (way === 'android') return `${open}${steps(['Open your browser\'s menu, <b>⋮</b>.', 'Choose <b>Add to Home screen</b> or <b>Install app</b>.'])}`;
  return `${open}<p>On your phone, open <b>${esc(globalThis.location?.host || '')}${esc(globalThis.location?.pathname || '')}</b> and come to this page: it shows how.</p>`;
}

let offer = null;
export function renderInstall({ signedIn = false } = {}) {
  const box = document.getElementById('set-app');
  const way = installWay({ ua: navigator.userAgent, touch: navigator.maxTouchPoints, offered: !!offer,
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true });
  box.hidden = way === 'app';
  document.getElementById('app-how').innerHTML = way === 'app' ? '' : installHtml(way, { signedIn });
}

export function initInstall(opts = () => ({})) {
  const again = () => { if (!document.getElementById('view-settings').hidden) renderInstall(opts()); };
  // Kept for the button in Settings, instead of the browser's own banner over the board.
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; again(); });
  addEventListener('appinstalled', () => { offer = null; again(); });
  document.getElementById('app-how').addEventListener('click', async (e) => {
    if (e.target.id !== 'app-add' || !offer) return;
    const mine = offer;
    offer = null; // it can be used once
    try { await mine.prompt(); } catch (err) { console.warn(err); }
    again();
  });
}
