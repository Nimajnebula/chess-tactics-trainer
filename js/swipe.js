// Swipes on a phone: through the moves of a game, and between the pages of You. Every swipe has a
// button that does the same.
const FAR = 50; // px sideways before it is a swipe
const EDGE = 24; // a swipe from the edge of the screen is the browser's own way back
const SLOW = 700; // ms: slower is a drag

// 'next' for a swipe to the left, 'prev' for one to the right, else null. a, b: { x, y, t }, start and end.
export function swipeOf(a, b, width) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (a.x < EDGE || a.x > width - EDGE || b.t - a.t > SLOW) return null;
  return Math.abs(dx) >= FAR && Math.abs(dx) > 2 * Math.abs(dy) ? (dx < 0 ? 'next' : 'prev') : null;
}

// Does anything between el and top scroll sideways itself?
function scrolls(el, top) {
  for (let e = el; e && e !== top; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
  return false;
}
// can(target): may a swipe begin here right now?
export function onSwipe(el, go, can = () => true) {
  let from = null;
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    from = e.touches.length === 1 && !e.target.closest('input, select, textarea') && !scrolls(e.target, el) && can(e.target) ? { x: t.clientX, y: t.clientY, t: e.timeStamp } : null;
  }, { passive: true });
  el.addEventListener('touchcancel', () => { from = null; });
  el.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], way = from && swipeOf(from, { x: t.clientX, y: t.clientY, t: e.timeStamp }, innerWidth);
    from = null;
    if (way) go(way);
  });
}
