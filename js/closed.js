// Notes you closed (js/account-view.js shows them), so they stay closed. 'check' is a check for new
// games: closed, it says nothing more until it is done, also when the site is opened again before that.
// 'connect' is the reminder to connect a chess account, which is said once.
const KEY = 'tactics-trainer.closed';
let here = null; // without storage, what was closed lasts until the page is

const read = (storage) => { try { return JSON.parse(storage.getItem(KEY)) || {}; } catch { return {}; } };
export const isClosed = (what, storage = globalThis.localStorage) => !!{ ...read(storage), ...here }[what];
export function setClosed(what, on, storage = globalThis.localStorage) {
  here = { ...here, [what]: on };
  try { storage.setItem(KEY, JSON.stringify({ ...read(storage), [what]: on })); } catch { /* private mode */ }
}
