// The Practice menu, and the one under your name: two words in the header that open a list of pages. On a computer it
// drops down under the header, on a phone it comes up over the bar at the bottom. The lists are in
// index.html, so every page has its link there; this file opens, closes and marks them.
const root = () => document.documentElement;
const toggles = () => [...document.querySelectorAll('[data-menu]')];
const panel = (name) => document.getElementById(`menu-${name}`);

export const openMenu = () => root().dataset.menuOpen || null;

export function closeMenu({ focus = false } = {}) {
  const name = openMenu();
  if (!name) return;
  delete root().dataset.menuOpen;
  for (const t of toggles()) {
    t.setAttribute('aria-expanded', 'false');
    panel(t.dataset.menu).hidden = true;
    if (focus && t.dataset.menu === name) t.focus();
  }
}

// before(): called with the menu about to open, to leave out what isn't there today.
export function initMenus({ before = () => {} } = {}) {
  const show = (toggle, byKey) => {
    closeMenu();
    const name = toggle.dataset.menu;
    before(name);
    panel(name).hidden = false;
    panel(name).scrollTop = 0;
    toggle.setAttribute('aria-expanded', 'true');
    root().dataset.menuOpen = name;
    if (byKey) panel(name).querySelector('a:not([hidden])').focus();
  };
  document.addEventListener('click', (e) => {
    const toggle = e.target.closest?.('[data-menu]');
    if (toggle) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // a new tab still opens the page behind the word
      e.preventDefault();
      if (openMenu() === toggle.dataset.menu) closeMenu(); else show(toggle, e.detail === 0);
      return;
    }
    // A pick closes the menu, also the page you are already on. So does a click anywhere else.
    if (openMenu() && (!e.target.closest?.('.menu') || e.target.closest('a, button'))) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    const toggle = e.target.closest?.('[data-menu]');
    if (toggle && e.key === ' ') { e.preventDefault(); toggle.click(); return; }
    if (!openMenu()) return;
    if (e.key === 'Escape') { e.stopPropagation(); closeMenu({ focus: true }); return; }
    // From the word, Tab goes into its menu; past either end of the list the menu closes.
    if (e.key !== 'Tab') return;
    const links = [...panel(openMenu()).querySelectorAll('a, button')].filter((a) => a.getClientRects().length);
    if (toggle?.dataset.menu === openMenu() && !e.shiftKey) { e.preventDefault(); links[0].focus(); return; }
    if (e.target === links[0] && e.shiftKey) { e.preventDefault(); closeMenu({ focus: true }); return; }
    if (e.target === links.at(-1) && !e.shiftKey) closeMenu({ focus: true }); // Tab goes on from the word
  }, true);
}

// Marks the page you are on. sub: the page's own name, whichever word of the menu it is under.
export function markMenu(sub) {
  document.querySelectorAll('.menu a').forEach((a) => {
    const on = a.dataset.sub === sub;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}
