// The Feedback button: a short message to whoever runs the site, from any page, signed in or not.
// It goes into a table only the owner can read (supabase/feedback.sql), with what is needed to
// find a problem again: the page, the position on the Train board and the browser. The form says so.
import { sharedConfig } from './shared.js';

export const MAX_MESSAGE = 2000;
const cut = (s, n) => String(s ?? '').trim().slice(0, n) || null;

// The row that is sent. Everything but the message may be missing.
export function feedbackRow({ message, name, page, position, device }) {
  return { message: cut(message, MAX_MESSAGE), name: cut(name, 40), page: cut(page, 200), position: cut(position, 100), device: cut(device, 300) };
}

export const deviceText = (nav = navigator, win = window) => `${win.innerWidth}x${win.innerHeight}, ${nav.userAgent}`;

// token: a signed-in player's, so the database notes the account. Without one it still goes.
export async function sendFeedback(cfg, row, { fetchFn = fetch, token = null } = {}) {
  if (!cfg) throw new Error('No database');
  const post = (t) => fetchFn(`${cfg.url}/rest/v1/feedback`, {
    method: 'POST',
    headers: { apikey: cfg.key, 'Content-Type': 'application/json', Prefer: 'return=minimal', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: JSON.stringify(row),
  });
  let res = await post(token);
  if (res.status === 401 && token) res = await post(null); // the sign-in ran out
  if (!res.ok) throw new Error(`Feedback: HTTP ${res.status}`);
}

export const feedbackButton = '<button type="button" class="fb txt" data-feedback aria-label="Feedback" title="Feedback"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 5h16v11H11l-4.5 4v-4H4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span>Feedback</span></button>';

export const feedbackDialog = `<dialog id="fb-dialog" aria-labelledby="fb-h">
  <form id="fb-form" novalidate>
    <h2 id="fb-h">What should we fix or add?</h2>
    <label>Your message <textarea id="fb-text" rows="5" maxlength="${MAX_MESSAGE}" aria-describedby="fb-msg"></textarea></label>
    <label>Your name (optional) <input type="text" id="fb-name" maxlength="40" autocomplete="off" spellcheck="false"></label>
    <p class="meta">Sent with it: the page you are on, the position if you are on Puzzles, your browser and, if you are signed in, your account.</p>
    <p class="err" id="fb-msg" role="alert"></p>
    <div class="row"><button type="submit" class="primary" id="fb-send">Send</button><button type="button" id="fb-copy" hidden>Copy message</button><button type="button" data-fb-close>Cancel</button></div>
  </form>
  <div id="fb-done" hidden>
    <h2 tabindex="-1">Thanks, your message was sent</h2>
    <p>Every message gets read.</p>
    <div class="row"><button type="button" data-fb-close>Close</button></div>
  </div>
</dialog>`;

// context() -> { name, position }; token() resolves with the player's access token, or null.
export function initFeedback({ context = () => ({}), token = async () => null, cfg = sharedConfig() } = {}) {
  if (!cfg) return; // a copy of the site without a database has nowhere to send it
  const $ = (id) => document.getElementById(id);
  $('me-link').insertAdjacentHTML('beforebegin', feedbackButton);
  $('menu-site').nextElementSibling.insertAdjacentHTML('beforeend', '<button type="button" class="menu-fb" data-feedback><b>Feedback</b> <span>Tell us what to fix</span></button>');
  $('p-ticks').insertAdjacentHTML('beforebegin', feedbackButton);
  document.body.insertAdjacentHTML('beforeend', feedbackDialog);
  const box = $('fb-dialog');
  let named = false; // the name was typed, so it is not filled in again
  const say = (text) => { $('fb-msg').textContent = text; };

  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('[data-feedback]')) return;
    // What was typed before closing is still there.
    if (!named) $('fb-name').value = context().name || '';
    $('fb-form').hidden = false;
    $('fb-done').hidden = true;
    $('fb-copy').hidden = true;
    say('');
    box.showModal();
    $('fb-text').focus();
  });
  // The page's own shortcuts (H for a hint, M for sounds) rest while the form is open.
  box.addEventListener('keydown', (e) => e.stopPropagation());
  box.addEventListener('click', (e) => { if (e.target.closest('[data-fb-close]')) box.close(); });
  $('fb-name').addEventListener('input', () => { named = true; });
  $('fb-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('fb-text').value.trim()); $('fb-copy').textContent = 'Copied'; } catch { $('fb-text').focus(); $('fb-text').select(); }
  });
  $('fb-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('fb-send').disabled) return;
    if (!$('fb-text').value.trim()) { say('Write a message first.'); $('fb-text').focus(); return; }
    const row = feedbackRow({ message: $('fb-text').value, name: $('fb-name').value, page: location.hash || '#home', position: context().position, device: deviceText() });
    say('');
    $('fb-send').disabled = true;
    $('fb-send').textContent = 'Sending…';
    try {
      await sendFeedback(cfg, row, { token: await token().catch(() => null) });
      $('fb-text').value = '';
      $('fb-form').hidden = true;
      $('fb-done').hidden = false;
      $('fb-done').querySelector('h2').focus();
    } catch (err) {
      console.warn(err);
      say('That did not go through. Your message is still here: try again in a minute, or copy it and send it to whoever invited you.');
      $('fb-copy').textContent = 'Copy message';
      $('fb-copy').hidden = false;
    } finally {
      $('fb-send').disabled = false;
      $('fb-send').textContent = 'Send';
    }
  });
}
