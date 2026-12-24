// How the site looks, picked in Settings and kept in this browser: light or dark, the site's
// colors, the board and the pieces. index.html applies the choices before the page is drawn, so
// nothing flashes. css/app.css ("Colors, boards and pieces") has the colors behind each name.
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

/* ---------- Colors, board, pieces ---------- */
export const LOOK_KEY = 'tactics-trainer.look';
// The first option of each is the usual one: it is never saved and sets no attribute.
export const LOOKS = {
  colors: { label: 'Site colors', note: 'The two sides of the page, and the main button.',
    options: [['mono', 'Black and white'], ['forest', 'Forest'], ['ocean', 'Ocean'], ['rosewood', 'Rosewood'], ['violet', 'Violet']] },
  board: { label: 'Board', note: 'Match follows the site colors.',
    options: [['match', 'Match'], ['slate', 'Slate'], ['walnut', 'Walnut'], ['green', 'Green'], ['blue', 'Blue'], ['gray', 'Gray'], ['rosewood', 'Rosewood'], ['purple', 'Purple']] },
  pieces: { label: 'Pieces', note: 'Drawn sharp at any size.',
    options: [['staunton', 'Staunton'], ['merida', 'Merida'], ['papercut', 'Paper Cut'], ['fantasy', 'Fantasy'], ['cartoon', 'Cartoon'], ['classic', 'Classic']] },
};
const usual = (key) => LOOKS[key].options[0][0];
const offered = (key, v) => LOOKS[key].options.some(([o]) => o === v);

// Anything damaged or no longer offered falls back to the usual look.
export function looks(storage = globalThis.localStorage) {
  let s = null;
  try { s = JSON.parse(storage.getItem(LOOK_KEY)); } catch {}
  return Object.fromEntries(Object.keys(LOOKS).map((k) => [k, offered(k, s?.[k]) ? s[k] : usual(k)]));
}

export function setLook(key, value, { storage = globalThis.localStorage, root = globalThis.document?.documentElement } = {}) {
  const now = looks(storage);
  if (!Object.hasOwn(LOOKS, key) || !offered(key, value)) return now;
  now[key] = value;
  const kept = Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== usual(k)));
  try {
    if (Object.keys(kept).length) storage.setItem(LOOK_KEY, JSON.stringify(kept));
    else storage.removeItem(LOOK_KEY);
  } catch {}
  if (root) {
    if (value === usual(key)) delete root.dataset[key];
    else root.dataset[key] = value;
  }
  return now;
}

// The choices as buttons, each drawn in its own colors.
const picture = {
  colors: (v) => `<i class="look-colors" data-colors="${v}"></i>`,
  board: (v) => `<i class="look-board" data-board="${v}"></i>`,
  pieces: (v) => `<i class="look-pieces" data-pieces="${v}"><b class="pc wN"></b><b class="pc bQ"></b></i>`,
};
export const lookHtml = (key, now) => `<div class="lookrow"><b>${LOOKS[key].label}</b><p>${LOOKS[key].note}</p><div class="looks" role="group" aria-label="${LOOKS[key].label}">${LOOKS[key].options.map(([v, label]) => `<button type="button" class="look" data-look="${key}" data-value="${v}" aria-pressed="${v === now}">${picture[key](v)}${label}</button>`).join('')}</div></div>`;
