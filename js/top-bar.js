// On a phone the header scrolls away with the page. Once the title is gone, a slim bar at the top says
// which page this is. The title itself is still there for a screen reader, so the bar is only for the eye.
export function initTopBar(nameOf, doc = document) {
  const bar = doc.createElement('div');
  bar.className = 'top-bar';
  bar.setAttribute('aria-hidden', 'true');
  bar.hidden = true;
  doc.body.append(bar);
  let asked = false;
  const look = () => {
    asked = false;
    const title = matchMedia('(max-width: 860px)').matches && doc.querySelector('main > section:not([hidden]) h1:not(.sr)');
    // A page with a board on it says where you are in its own first line.
    const playing = doc.documentElement.hasAttribute('data-winbar');
    const gone = title && !playing && scrollY > 0 && title.getBoundingClientRect().height > 0 && title.getBoundingClientRect().bottom < bar.offsetTop + 8;
    if (gone) bar.textContent = nameOf();
    bar.hidden = !gone;
  };
  const ask = () => { if (!asked) { asked = true; requestAnimationFrame(look); } };
  for (const [on, what] of [[window, 'scroll'], [window, 'resize'], [window, 'hashchange']]) on.addEventListener(what, ask, { passive: true });
}
