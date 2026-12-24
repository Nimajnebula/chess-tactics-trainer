// An open copy of the site picks up updates by itself. On a phone's home screen the site stays in
// memory for days and has no reload button, so it would go on running the version it was opened
// with. Back at it, it asks for the page again, and if any script or the style sheet has a new
// version (tools/versions.mjs), it reloads: right away on a page where nothing is being played or
// typed, else on the way to the next such page.

export const EVERY_MS = 5 * 60000; // at most one look in this time
const RELOADED = 'tactics-trainer.reloaded'; // the version it last reloaded for, so it can't go round in circles
// Pages with nothing to lose: no board in play, no form.
export const RESTING = ['home', 'done', 'practice', 'profile', 'week', 'openings', 'friends', 'library', 'scorecard', 'how'];

// Every version named in the page's import map and style sheet, as one text. '' if it has none
// (an error page, or a hotel's sign-in page in its place).
export function versionOf(html) {
  const map = /<script type="importmap">[\s\S]*?<\/script>/.exec(html)?.[0];
  const css = /css\/app\.css\?v=\w+/.exec(html)?.[0];
  const found = map?.match(/js\/[\w./-]+\?v=\w+/g);
  return found && css ? [...new Set([...found, css])].sort().join(' ') : '';
}

// page(): the name of the page on screen. isBusy(): something is running that a reload would stop.
export function initFresh({ page, isBusy = () => false, fetchFn = (...a) => fetch(...a), reload = () => location.reload() }) {
  const mine = versionOf([...document.querySelectorAll('script[type="importmap"], link[rel="stylesheet"][href^="css/"]')].map((el) => el.outerHTML).join(''));
  let last = Date.now(), next = '';
  const go = () => {
    if (!next || !RESTING.includes(page()) || isBusy() || document.querySelector('dialog[open]')) return;
    try {
      if (sessionStorage.getItem(RELOADED) === next) return;
      sessionStorage.setItem(RELOADED, next);
    } catch { return; }
    reload();
  };
  const look = async () => {
    if (!mine || document.visibilityState !== 'visible') return;
    if (!next && Date.now() - last >= EVERY_MS) {
      last = Date.now();
      try {
        const res = await fetchFn(location.pathname, { cache: 'no-cache' });
        const now = res.ok ? versionOf(await res.text()) : '';
        if (now && now !== mine) next = now;
      } catch { return; } // offline: next time
    }
    go();
  };
  addEventListener('visibilitychange', look);
  addEventListener('pageshow', look);
  addEventListener('focus', look);
  // After the page itself has changed (js/app.js draws it on the same event).
  addEventListener('hashchange', () => setTimeout(look, 0));
}
