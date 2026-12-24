// On a phone the pages of a section don't fit in one row of tabs. There they are one menu instead:
// the page you are on, and under it the others. Made from the tabs themselves, so the two can't differ.
const label = (nav) => (nav.querySelector('a.on') || nav.querySelector('a')).textContent;

export function submenuHtml(name, links, current) {
  return `<summary><span class="sr">${name} pages: </span>${current}</summary><div role="navigation" aria-label="${name}">${links}</div>`;
}

export function initSubmenus(root = document) {
  root.querySelectorAll('.subnav').forEach((nav) => {
    const box = document.createElement('details');
    box.className = 'submenu';
    box.innerHTML = submenuHtml(nav.getAttribute('aria-label'), nav.innerHTML, label(nav));
    nav.before(box);
  });
  const shut = (except) => root.querySelectorAll('.submenu[open]').forEach((d) => { if (d !== except) d.open = false; });
  root.addEventListener('click', (e) => shut(e.target.closest('a') ? null : e.target.closest('.submenu')));
  root.addEventListener('keydown', (e) => {
    const open = e.key === 'Escape' && root.querySelector('.submenu[open]');
    if (open) { open.open = false; open.querySelector('summary').focus(); }
  });
}
