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
  board: { label: 'Board', note: 'Match goes with the site colors you pick.',
    options: [['match', 'Match'], ['walnut', 'Walnut'], ['green', 'Green'], ['blue', 'Blue'], ['wood-walnut', 'Walnut wood'], ['marble', 'Marble'],
      ['slate', 'Slate'], ['gray', 'Gray'], ['rosewood', 'Rosewood'], ['purple', 'Purple'], ['sand', 'Sand'], ['teal', 'Teal'], ['pink', 'Pink'], ['night', 'Night'],
      ['wood-rosewood', 'Rosewood wood'], ['wood-green', 'Green wood'], ['wood-blue', 'Blue wood'], ['stone', 'Slate stone']],
    first: 6 }, // the rest are behind More boards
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

// The choices as buttons, each drawn in its own colors. Boards show two rows of real squares.
const squares = (men) => men.map((m, i) => `<i class="ms${(i + (i >> 2)) % 2 ? ' dark' : ''}">${m ? `<b class="pc ${m}"></b>` : ''}</i>`).join('');
const picture = {
  colors: (v) => `<i class="look-colors" data-colors="${v}"></i>`,
  board: (v) => `<i class="look-board" data-board="${v}">${squares(['', 'bN', '', 'bQ', 'wK', '', 'wP', ''])}</i>`,
  pieces: (v) => `<i class="look-pieces" data-pieces="${v}">${squares(['wK', 'bN', 'wQ', 'bR'])}</i>`,
};
export function lookHtml(key, now) {
  const { label, note, options, first = options.length } = LOOKS[key];
  // A choice from behind More stays in sight once you picked it: it takes the last place.
  const at = options.findIndex(([v]) => v === now), order = at < first ? options : [...options.slice(0, first - 1), options[at], options[first - 1], ...options.slice(first).filter((o) => o !== options[at])];
  const button = ([v, name]) => `<button type="button" class="look" data-look="${key}" data-value="${v}" aria-pressed="${v === now}">${picture[key](v)}${name}</button>`;
  const group = (list, name) => `<div class="looks" data-of="${key}" role="group" aria-label="${name}">${list.map(button).join('')}</div>`;
  return `<div class="lookrow"><b>${label}</b><p>${note}</p>${group(order.slice(0, first), label)}${order.length > first ? `<details class="look-more"><summary>More ${label.toLowerCase()}s</summary>${group(order.slice(first), `More ${label.toLowerCase()}s`)}</details>` : ''}</div>`;
}

/* ---------- The strip around the clock ---------- */
// A phone paints it in the page's theme color: the color the page starts with, which changes with
// the page, the evaluation bar's side and the site's colors. css/app.css gives body that color.
export function followTop(doc = globalThis.document) {
  const metas = [...doc.querySelectorAll('meta[name=theme-color]')];
  const paint = () => {
    const css = getComputedStyle(doc.body);
    const color = doc.documentElement.dataset.page === 'done' ? css.getPropertyValue('--side-b').trim() : css.backgroundColor;
    if (color) for (const m of metas) if (m.content !== color) m.content = color;
  };
  paint();
  new MutationObserver(paint).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-page', 'data-winbar', 'data-side', 'data-theme', 'data-colors'] });
  for (const q of ['(prefers-color-scheme: dark)', '(max-width: 860px)']) matchMedia(q).addEventListener('change', paint);
}
