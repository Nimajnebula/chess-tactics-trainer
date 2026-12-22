// Light or dark: follows the device unless the player picks one in Settings. The choice is kept
// in this browser. index.html applies it before the page is drawn, so nothing flashes.
export const THEME_KEY = 'tactics-trainer.theme';
export const THEMES = [['auto', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']];

export function theme(storage = globalThis.localStorage) {
  let t = null;
  try { t = storage.getItem(THEME_KEY); } catch {}
  return t === 'light' || t === 'dark' ? t : 'auto';
}

export function setTheme(t, { storage = globalThis.localStorage, root = globalThis.document?.documentElement } = {}) {
  const pick = t === 'light' || t === 'dark' ? t : 'auto';
  try {
    if (pick === 'auto') storage.removeItem(THEME_KEY);
    else storage.setItem(THEME_KEY, pick);
  } catch {}
  if (root) {
    if (pick === 'auto') delete root.dataset.theme;
    else root.dataset.theme = pick;
  }
  return pick;
}
