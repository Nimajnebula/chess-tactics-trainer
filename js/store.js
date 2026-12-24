// Puzzles and review schedule, kept in this browser's localStorage.
import { dayKey } from './lounge.js';
import { START, KEEP_TRIES, cleanRating, rateTry, restartRating, mergeRatings, sameRating } from './rating.js';
import { note, cleanLog, mergeLogs, sameLog } from './practice-log.js';

const KEY = 'tactics-trainer.v1';
const DAY = 86400000;
export const INTERVALS = [0, 1, 3, 7, 16, 35]; // days until the next review, by box

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (isObj(s) && isObj(s.puzzles)) return cleanState(s);
  } catch {}
  return { puzzles: {}, analysed: {}, games: {}, lastImport: null };
}

// Function declarations: load() runs when this module starts, before any const below exists.
function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
// A saved state made safe to use: a damaged puzzle or game is dropped on its own, so one bad
// entry can't wipe the rest of the collection (the next save would write the empty one back).
export function cleanState(s) {
  const out = { ...s, analysed: isObj(s.analysed) ? s.analysed : {}, puzzles: {}, games: {} };
  for (const [id, p] of Object.entries(isObj(s.puzzles) ? s.puzzles : {})) {
    // Master games moved to their own page (js/study.js), so their old puzzles leave the collection.
    // The move of the day has that category too, and stays: it remembers that you solved it.
    if (isObj(p) && (p.category !== 'master' || p.daily)) out.puzzles[id] = p;
  }
  for (const [id, g] of Object.entries(isObj(s.games) ? s.games : {})) if (isObj(g)) out.games[id] = g;
  return out;
}

// While a big import runs, saves are held and written every few seconds instead of after
// every game (writing the whole store thousands of times would slow the import down).
let held = 0;
let dirty = false;
export let saveError = null;

export function save() {
  if (held) { dirty = true; return; }
  write();
}

function write() {
  dirty = false;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveError = null;
  } catch (e) {
    saveError = e;
    console.warn('Could not save', e);
  }
}

// Returns { flush, release }: flush writes pending changes now, release ends the hold.
export function holdSaves() {
  held++;
  let open = true;
  return {
    flush: () => { if (dirty) write(); },
    release: () => {
      if (!open) return;
      open = false;
      held--;
      if (!held && dirty) write();
    },
  };
}

/* ---------- The site open in two tabs ----------
   Each tab keeps its own copy of everything and saves all of it, so a tab left open from before
   the puzzles were cleared would save them, and how often you solved them, right back. A tab
   therefore takes over what another tab saved as soon as it is saved. */
let otherTab = null;
// fn() runs after this tab took over changes made in another one.
export function onOtherTab(fn) { otherTab = fn; }
// text: what the other tab saved. Returns true if it was taken over.
export function takeOver(text) {
  let s;
  try { s = JSON.parse(text); } catch { return false; }
  if (!isObj(s) || !isObj(s.puzzles)) return false;
  // With unsaved results of an import here, only a clear is worth dropping them for.
  if (held && dirty && !((+s.clearedAt || 0) > (+state.clearedAt || 0))) return false;
  state = cleanState(s);
  dirty = false;
  otherTab?.();
  return true;
}
if (typeof window !== 'undefined') {
  addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) takeOver(e.newValue); });
  // Back to a page the browser had put to sleep: it may have missed changes.
  addEventListener('pageshow', (e) => { if (e.persisted) takeOver(localStorage.getItem(KEY)); });
}

/* ---------- Changes waiting to go to the cloud (js/cloud.js) ----------
   Every change to a puzzle, a game or the profile (linked accounts, settings, review days) is
   stamped with the time it was made and listed in state.dirty until it has been uploaded.
   A deleted puzzle or game stays listed, so the deletion reaches the player's other devices. */
let lastStamp = 0;
const stamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));
const dirt = () => state.dirty || (state.dirty = { p: {}, g: {}, profile: 0 });
let listener = null;
// fn() runs after each change that should be uploaded (the cloud sync waits a moment, then uploads).
export function onChange(fn) { listener = fn; }
function touch(kind, id) {
  const t = stamp();
  if (kind === 'profile') { dirt().profile = t; state.profileMt = t; }
  else {
    dirt()[kind][id] = t;
    const row = (kind === 'p' ? state.puzzles : state.games)[id];
    if (row) row.mt = t;
  }
  listener?.();
}

export const all = () => Object.values(state.puzzles);
export const get = (id) => state.puzzles[id];
export const isAnalysed = (gameId) => !!state.analysed[gameId];
// When a game was first analyzed. Kept with the game (`first`), so analyzing it again or syncing
// it from another device doesn't make it look newer than it is.
export const analysedAt = (gameId) => state.games[gameId]?.first || state.analysed[gameId] || 0;
export const lastImport = () => state.lastImport;
export function setLastImport(v) { state.lastImport = v; save(); }

// Per-game records for the opening report (result, opening, winning chances by move).
export const games = () => Object.values(state.games);
export const game = (gameId) => state.games[gameId] || null;
// Games analyzed before the strengths report (no `found` list) or the skill records (no `sk`) count as not done, so they are checked again.
export const hasGame = (gameId) => !!(state.games[gameId]?.found && state.games[gameId].sk);

// Add details to a saved game record (such as ratings) without analyzing it again.
// Returns true if anything changed.
export function updateGame(gameId, fields) {
  const g = state.games[gameId];
  if (!g) return false;
  const changed = Object.entries(fields).filter(([k, v]) => v != null && g[k] !== v);
  if (!changed.length) return false;
  if (!g.first && analysedAt(gameId)) g.first = analysedAt(gameId);
  for (const [k, v] of changed) g[k] = v;
  touch('g', gameId);
  save();
  return true;
}

// Add details to a saved puzzle (ratings, time control looked up later). Returns true if anything changed.
export function updatePuzzle(id, fields) {
  const p = state.puzzles[id];
  if (!p) return false;
  const changed = Object.entries(fields).filter(([k, v]) => v != null && p[k] !== v);
  if (!changed.length) return false;
  for (const [k, v] of changed) p[k] = v;
  touch('p', id);
  save();
  return true;
}

// Moves found in the same game at different times, once each. The newest look wins.
export const keepBrilliant = (old, now) => {
  const byPly = new Map([...(Array.isArray(old) ? old : []), ...(Array.isArray(now) ? now : [])].map((b) => [b.ply, b]));
  return byPly.size ? [...byPly.values()].sort((a, b) => a.ply - b.ply) : now ?? old;
};
// Analyzing a game again keeps that you won its position on the Unfinished wins page, and the
// brilliant moves found in it before (a quicker look may pass over one).
const kept = (g, now) => ({
  ...(g?.wonOut ? { wonOut: g.wonOut, ...(g.wonOutMoves ? { wonOutMoves: g.wonOutMoves } : {}) } : {}),
  ...(Array.isArray(g?.brilliant) ? { brilliant: keepBrilliant(g.brilliant, now?.brilliant) } : {}),
});

export function addGame(gameId, puzzles, summary) {
  const first = analysedAt(gameId) || Date.now();
  state.analysed[gameId] = Date.now();
  if (summary) { state.games[gameId] = { id: gameId, ...summary, ...kept(state.games[gameId], summary), first }; touch('g', gameId); }
  for (const p of puzzles) {
    if (!state.puzzles[p.id]) { state.puzzles[p.id] = { ...p, box: 0, due: Date.now(), attempts: 0, solved: 0, added: Date.now() }; touch('p', p.id); }
  }
  save();
}

// One puzzle on its own (the move of the day), without marking its game as analyzed.
export function addPuzzle(p) {
  if (!state.puzzles[p.id]) { state.puzzles[p.id] = { ...p, box: 0, due: Date.now(), attempts: 0, solved: 0, added: Date.now() }; touch('p', p.id); }
  save();
  return state.puzzles[p.id];
}

export function record(id, correct) {
  const p = state.puzzles[id];
  if (!p) return;
  p.attempts++;
  if (correct) p.solved++;
  p.box = correct ? Math.min(p.box + 1, INTERVALS.length - 1) : 0;
  p.due = Date.now() + (correct ? INTERVALS[p.box] * DAY : 10 * 60000);
  p.last = Date.now();
  noteDay(p.last);
  touch('p', id);
  save();
}

// One entry per day with a review, for your days in a row.
function noteDay(t) {
  const days = state.days || (state.days = []);
  const today = dayKey(t);
  if (days[days.length - 1] !== today) { days.push(today); touch('profile'); }
  if (days.length > 400) days.splice(0, days.length - 400);
}
// Something practiced that isn't a puzzle of yours: a threat, an endgame, a puzzle at your level.
export function practicedToday() { noteDay(Date.now()); save(); }

// Linked Chess.com and Lichess accounts: { chesscom: { user, linkedAt, checkedAt }, lichess: ... }.
// New games from them are turned into puzzles when the site opens (js/accounts.js).
export const accounts = () => state.accounts || {};
export function setAccount(site, account) {
  const a = { ...accounts() };
  if (account) a[site] = account;
  else delete a[site];
  state.accounts = a;
  touch('profile');
  save();
}
export function markChecked(site, checkedAt = Date.now()) {
  const a = accounts()[site];
  if (!a) return;
  state.accounts = { ...accounts(), [site]: { ...a, checkedAt } };
  touch('profile');
  save();
}
// Your puzzle rating (js/rating.js): { r, rd, vol, n, wins, hist, mt }, or null before the first
// rated puzzle. It travels with the profile when signed in.
export const puzzleRating = () => (state.rating?.n ? cleanRating(state.rating) : null);
// Back to the start. Kept as a change with its own time, so the account's older rating can't return.
function resetRating() {
  if (!state.rating) return;
  state.rating = restartRating(START, Math.max(Date.now(), (+state.rating.mt || 0) + 1));
  delete state.ratingTries;
  touch('profile');
}
export function setPuzzleRating(r) { state.rating = r; touch('profile'); save(); }
// A rated try: it changes the rating, and stays listed here (state.ratingTries), so it still counts
// if another device changed the account's rating in the meantime. `opp`: the puzzle's rating.
// Returns { rating, before, after, diff }.
export function addRatedTry({ opp, solved, day, rd, measured = false }, now = Date.now()) {
  const dev = state.device || (state.device = Math.random().toString(36).slice(2, 10));
  const tries = state.ratingTries || [];
  // Always later than what the rating already counts, even if this device's clock is behind.
  const t = Math.max(now, (tries.at(-1)?.t || 0) + 1, (+state.rating?.mt || 0) + 1);
  const one = { t, opp, solved: !!solved, day, ...(rd ? { rd } : {}), ...(measured ? { measured } : {}) };
  const res = rateTry(state.rating, dev, one);
  state.ratingTries = [...tries, one].slice(-KEEP_TRIES);
  setPuzzleRating(res.rating);
  return res;
}

// How often you practiced each tactic (js/practice-log.js), or null before the first time.
export const practiceLog = () => (state.practice ? cleanLog(state.practice) : null);
// log: what it goes on from, which the first time is worked out from the saved puzzles.
export function addPractice(keys, log = practiceLog(), now = Date.now()) {
  state.practice = note(log || {}, keys, dayKey(now));
  touch('profile');
  save();
}

// Whether to check linked accounts for new games each time the site opens (on unless turned off).
export const autoCheck = () => state.autoCheck !== false;
export function setAutoCheck(on) { state.autoCheck = !!on; touch('profile'); save(); }

export function remove(id) { delete state.puzzles[id]; touch('p', id); save(); }

// Clearing puzzles also clears the saved games behind them (the reports count both together, and
// importing the same games again starts clean), and the puzzle rating earned on them. The linked
// accounts, settings, review days and practice log stay. Automatic checks only look at games played from now on: otherwise the next
// visit would bring back the last day's games. When signed in, the deletions are
// uploaded too, so the puzzles leave the account (and the player's other devices) as well.
export function clearAll() {
  const gone = { p: Object.keys(state.puzzles), g: Object.keys(state.games) };
  const keep = ['lastImport', 'accounts', 'autoCheck', 'profileMt', 'dirty', 'cloud', 'rating', 'days', 'practice', 'device'];
  state = { puzzles: {}, analysed: {}, games: {}, ...Object.fromEntries(keep.filter((k) => state[k] !== undefined).map((k) => [k, state[k]])) };
  state.clearedAt = Date.now();
  resetRating();
  const linked = Object.entries(accounts()).filter(([, a]) => a?.checkedAt);
  if (linked.length) {
    const from = Date.now();
    state.accounts = { ...accounts(), ...Object.fromEntries(linked.map(([site, a]) => [site, { ...a, from }])) };
    touch('profile');
  }
  if (state.cloud) { for (const id of gone.p) touch('p', id); for (const id of gone.g) touch('g', id); }
  save();
}

// Signing out: forget everything in this browser (it is kept in the account).
export function resetLocal() {
  state = { puzzles: {}, analysed: {}, games: {}, lastImport: state.lastImport };
  save();
}

// After deleting the account: forget everything the site saved in this browser (puzzles, games,
// analyzed games, Masters and Endgames progress). Only how the site looks stays (js/theme.js).
export function eraseBrowser() {
  state = { puzzles: {}, analysed: {}, games: {}, lastImport: null };
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('tactics-trainer') && k !== 'tactics-trainer.theme' && k !== 'tactics-trainer.look') localStorage.removeItem(k);
  } catch {}
}

/* ---------- Cloud sync: what to upload, and taking in what other devices uploaded ---------- */
// The signed-in account this browser syncs with: { user, cursor: { p, g } } (null when signed out).
export const cloud = () => state.cloud || null;
export function setCloud(c) { state.cloud = c; save(); }

export const profileData = () => ({ accounts: accounts(), autoCheck: autoCheck(), days: reviewDays(), ...(state.rating ? { rating: state.rating } : {}), ...(state.practice ? { practice: state.practice } : {}), mt: state.profileMt || 0 });

// Everything not uploaded yet: rows of { id, data }; a deleted row is { id, data: { deleted: true, mt } }.
export function pending() {
  const d = dirt();
  const rows = (kind, coll) => Object.entries(d[kind]).map(([id, mt]) => ({ id, data: coll[id] ? { ...coll[id], mt } : { deleted: true, mt } }));
  return { p: rows('p', state.puzzles), g: rows('g', state.games), profile: d.profile ? profileData() : null, stamps: { p: { ...d.p }, g: { ...d.g }, profile: d.profile } };
}

// After an upload: forget the changes that were sent, but keep any made while it ran.
export function markSynced(stamps) {
  const d = dirt();
  for (const kind of ['p', 'g']) for (const [id, t] of Object.entries(stamps[kind] || {})) if (d[kind][id] === t) delete d[kind][id];
  if (stamps.profile && d.profile === stamps.profile) d.profile = 0;
  save();
}

// The first sync with an account: everything in this browser counts as a change to upload,
// stamped with when it last changed, so newer copies in the account still win.
export function markAllDirty() {
  const d = dirt();
  for (const [id, p] of Object.entries(state.puzzles)) d.p[id] = d.p[id] || p.mt || p.last || p.added || 1;
  for (const [id, g] of Object.entries(state.games)) d.g[id] = d.g[id] || g.mt || state.analysed[id] || 1;
  if (Object.keys(accounts()).length || reviewDays().length || state.autoCheck === false || state.rating || state.practice) d.profile = d.profile || state.profileMt || 1;
  save();
}

// Rows from the account ({ id, data }). For each, the newer copy wins: a row changed here
// after the account's copy stays (and is uploaded); otherwise the account's copy replaces it.
// Returns how many rows changed here.
export function applyRemote(kind, rows) {
  const coll = kind === 'p' ? state.puzzles : state.games;
  const d = dirt()[kind];
  let changed = 0;
  for (const { id, data } of rows) {
    if (!id || !data) continue;
    const rmt = +data.mt || 0;
    const local = coll[id];
    const lmt = d[id] ?? (local ? (+local.mt || 0) : 0);
    if (lmt > rmt) { d[id] = lmt; continue; }
    delete d[id];
    if (data.deleted) {
      if (local) { delete coll[id]; changed++; }
      if (kind === 'g') delete state.analysed[id];
      continue;
    }
    if (local && JSON.stringify(local) === JSON.stringify(data)) continue;
    if (kind === 'p' && data.category === 'master' && !data.daily) continue;
    coll[id] = data;
    if (kind === 'g') state.analysed[id] = state.analysed[id] || rmt || 1;
    changed++;
  }
  if (changed) save();
  return changed;
}

// The account's profile: the newer one wins, and review days from both are kept.
export function applyProfile(data) {
  if (!data) return false;
  const days = [...new Set([...reviewDays(), ...(Array.isArray(data.days) ? data.days : [])])].sort().slice(-400);
  const daysChanged = days.length !== reviewDays().length;
  state.days = days;
  // The puzzle rating: the account's, with the tries made here that it lacks.
  const theirs = isObj(data.rating) ? data.rating : null;
  const { rating, tries, aside } = mergeRatings(state.rating, theirs, state.ratingTries, state.device);
  const ratingChanged = !!rating && !sameRating(rating, state.rating);
  if (rating) state.rating = rating;
  if (tries?.length) state.ratingTries = tries; else delete state.ratingTries;
  if (aside) state.ratingAside = aside; // not shown, but not thrown away either
  // The practice log: both are kept, and one the account lacks part of goes back up.
  const practice = mergeLogs(state.practice, data.practice);
  const practiceChanged = !sameLog(practice, state.practice);
  // What the account lacks goes up, even when the rest of its profile is newer than the one here.
  const unsent = !sameLog(practice, data.practice) || (!!rating && !sameRating(rating, theirs));
  if (Object.keys(practice).length) state.practice = practice;
  const lmt = dirt().profile || state.profileMt || 0;
  if ((+data.mt || 0) >= lmt) {
    state.accounts = data.accounts && typeof data.accounts === 'object' ? data.accounts : {};
    state.autoCheck = data.autoCheck !== false;
    state.profileMt = +data.mt || 0;
    dirt().profile = unsent ? stamp() : 0;
    save();
    return true;
  }
  if (unsent && !dirt().profile) dirt().profile = stamp();
  if (daysChanged || ratingChanged || practiceChanged || unsent) save();
  return daysChanged || ratingChanged || practiceChanged;
}

export function exportJson() { return JSON.stringify(state); }
// Restoring is the newest change to everything in the backup, so it wins over the account's copies
// and over puzzles deleted since the backup was made.
export function importJson(text) {
  let s;
  try { s = JSON.parse(text); } catch { s = null; }
  if (!isObj(s) || !isObj(s.puzzles)) throw new Error('That is not a puzzle backup.');
  s = cleanState(s);
  const signedIn = state.cloud;
  // The device's own mark stays out: a backup opened on two devices would make them look like one.
  delete s.dirty; delete s.cloud; delete s.device; delete s.ratingTries;
  state = { ...s, ...(signedIn ? { cloud: signedIn } : {}) };
  if (state.rating) state.rating = restartRating(state.rating, Date.now());
  if (signedIn) {
    for (const id of Object.keys(state.puzzles)) touch('p', id);
    for (const id of Object.keys(state.games)) touch('g', id);
    touch('profile');
  }
  save();
}

// Totals for the menu badges: all puzzles, and those due for review now.
export function counts(now = Date.now()) {
  const ps = Object.values(state.puzzles);
  return { all: ps.length, due: ps.filter((p) => p.due <= now).length };
}

// Days (YYYY-MM-DD) with at least one review.
export const reviewDays = () => state.days || [];

// The first version of the clear (December 22, 2026) left the puzzle rating counting puzzles that
// were gone. Once, for a collection cleared that way (it left `from` on the linked accounts, or the
// basic puzzles) whose rating counts more tries than there are puzzles tried: start it again.
export function fixOldClear() {
  if (state.clearedAt || !state.rating?.n) return false;
  const cleared = Object.values(accounts()).some((a) => a?.from) || all().some((p) => p.category === 'basic');
  if (!cleared) return false;
  let others = {};
  try { others = JSON.parse(localStorage.getItem('tactics-trainer.community')) || {}; } catch {}
  const tried = [...all().filter((p) => p.category !== 'basic'), ...Object.values(others)].filter((p) => p?.attempts > 0).length;
  // Puzzles at your level (`lib`) are never in the collection, and another device may have played them.
  if (state.rating.n - (state.rating.lib || 0) <= tried) return false;
  resetRating();
  state.clearedAt = Date.now();
  save();
  return true;
}
