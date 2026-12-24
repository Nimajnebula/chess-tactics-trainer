// Training choices from Settings, kept in this browser: how many moves a day,
// what a hint gives away, and board sounds.
const KEY = 'tactics-trainer.prefs';
export const CHOICES = {
  moves: { label: 'Moves a day', note: 'How many are waiting on Today.', options: [[3, '3'], [5, '5'], [10, '10']] },
  hint: { label: 'Hints', note: 'Point at the piece, or name the idea first.', options: [['piece', 'Piece'], ['idea', 'Idea']] },
  sound: { label: 'Sounds', note: 'A soft tap for each move.<span class="wide"> M turns them on and off.</span>', options: [['on', 'On'], ['off', 'Off']] },
};
const DEFAULTS = { moves: 5, hint: 'piece', sound: 'on' };

// Anything damaged or no longer offered falls back to the usual choice.
export function clean(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, CHOICES[k].options.some(([o]) => o === s[k]) ? s[k] : v]));
}
export function prefs(storage = globalThis.localStorage) {
  try { return clean(JSON.parse(storage.getItem(KEY))); } catch { return { ...DEFAULTS }; }
}
// value may come from a data attribute, so it is compared as text.
export function setPref(key, value, storage = globalThis.localStorage) {
  const pick = CHOICES[key]?.options.find(([o]) => String(o) === String(value));
  if (!pick) return prefs(storage);
  const next = { ...prefs(storage), [key]: pick[0] };
  try { storage.setItem(KEY, JSON.stringify(next)); } catch {}
  return next;
}
export const segHtml = (key, now) => `<div class="seg" role="group" aria-label="${CHOICES[key].label}">${CHOICES[key].options.map(([v, label]) => `<button type="button" data-pref="${key}" data-value="${v}" aria-pressed="${v === now}">${label}</button>`).join('')}</div>`;
