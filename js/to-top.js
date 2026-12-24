// Back to the top of the page: for a new page, the next puzzle or a game just opened.
// Safari on an iPhone makes its toolbar small while you scroll down. Going to the top from a script
// brings the toolbar back, but Safari counts the page as being at the top a moment too early: it
// stays about 40px too high, with the title under the clock, until a finger pulls it down. So
// on a phone the page is sent there again once the toolbar has grown: one pixel down and back,
// because Safari ignores a scroll to where it thinks it already is.
export const AGAIN_MS = [120, 420, 900];
const NEAR = 90; // further down than this, something moved the page there on purpose

let stop = null;
export function toTop(win = globalThis) {
  stop?.();
  win.scrollTo(0, 0);
  if (!win.matchMedia?.('(hover: none)').matches) return;
  const again = () => {
    if (win.scrollY > NEAR) return;
    win.scrollTo(0, 1);
    win.scrollTo(0, 0);
  };
  const timers = AGAIN_MS.map((ms) => win.setTimeout(again, ms));
  const last = win.setTimeout(() => stop?.(), AGAIN_MS.at(-1) + 50);
  const hands = ['touchstart', 'wheel', 'keydown']; // the player has taken over
  const mine = stop = () => {
    [...timers, last].forEach((t) => win.clearTimeout(t));
    hands.forEach((h) => win.removeEventListener(h, mine));
    win.visualViewport?.removeEventListener('resize', again);
    if (stop === mine) stop = null;
  };
  hands.forEach((h) => win.addEventListener(h, mine, { passive: true }));
  win.visualViewport?.addEventListener('resize', again);
}
// A page that opens at a part further down (#clock, #weaknesses) stays there.
export const stayHere = () => stop?.();
