// The daily session: one path through Today. First the day's moves (js/today.js), then one threat
// from your own games (js/threat.js), then one endgame (js/endgames.js). A step that has nothing
// for you is left out, and Skip leaves one for another day. Everything here is pure apart from the
// saved state, so it can be tested in Node.
import { dayKey } from './lounge.js';
import { lower, word, minutesText } from './today.js';

const KEY = 'tactics-trainer.daily-session';
const DAY = 86400000;
const REST = 14; // days before a threat you spotted can be the day's threat again
const SKIP_REST = 7; // days a skipped endgame stays away, while there are others

/* ---------- Picking ---------- */
// The day's threat: one still to spot, newest first. One whose move you played lately comes after the
// others, because that move is the answer. Not one of today's moves either way.
export function pickThreat(list = [], { taken = [], now = Date.now() } = {}) {
  const free = list.filter((p) => !taken.includes(p.id) && !(p.last && dayKey(p.last) === dayKey(now)));
  const open = free.filter((p) => !p.spotted);
  const lately = (p) => !!p.last && p.last > now - 7 * DAY;
  const old = free.filter((p) => p.spotted && p.spotted < now - REST * DAY).sort((a, b) => a.spotted - b.spotted);
  return (open.find((p) => !lately(p)) || open[0] || old[0])?.id ?? null;
}

// The day's endgame: the easiest you haven't finished; then those short of three stars; then, with
// every star won, a different one each day.
export function pickEndgame(all, resultOf = () => null, { skips = {}, now = Date.now() } = {}) {
  if (!all.length) return null;
  const rested = all.filter((e) => !(skips[e.id] > now - SKIP_REST * DAY));
  const pool = rested.length ? rested : all;
  const byLevel = [...pool].sort((a, b) => a.level - b.level);
  const next = byLevel.find((e) => !resultOf(e.id)) || byLevel.find((e) => (resultOf(e.id).stars || 0) < 3);
  return (next || pool[Math.floor(now / DAY) % pool.length]).id;
}

/* ---------- The saved session: { day, threat, endgame, res: { threat: 1 | 0 | 's', endgame: 1 | 's' }, skips: { endgame id: when } } ---------- */
export function loadSession(storage = globalThis.localStorage) {
  try {
    const s = JSON.parse(storage.getItem(KEY));
    if (s && typeof s === 'object' && s.day) return { day: s.day, threat: s.threat ?? null, endgame: s.endgame ?? null, res: s.res && typeof s.res === 'object' ? s.res : {}, skips: s.skips && typeof s.skips === 'object' ? s.skips : {} };
  } catch {}
  return null;
}
const save = (s, storage) => { try { storage.setItem(KEY, JSON.stringify(s)); } catch {} };
// The puzzle kept back as today's threat: it can't also be one of today's moves.
export function threatOfDay({ now = Date.now(), storage = globalThis.localStorage } = {}) {
  const s = loadSession(storage);
  return s?.day === dayKey(now) ? s.threat : null;
}

// set: today's moves, from todaySet(). threats: () => puzzles with a threat, asked for only while there
// is none yet. Returns { steps: [{ kind, id, n, done, over, res }], step (the one you are on, or null),
// finished }.
export function daySession({ set, threats = () => [], getThreat = () => null, endgames = [], resultOf, now = Date.now(), storage = globalThis.localStorage }) {
  const day = dayKey(now);
  const old = loadSession(storage);
  const s = old?.day === day ? { ...old, res: { ...old.res } } : { day, threat: null, endgame: null, res: {}, skips: Object.fromEntries(Object.entries(old?.skips || {}).filter(([, t]) => t > now - SKIP_REST * DAY)) };
  // Deleted since: another one takes its place.
  if (s.threat && !('threat' in s.res) && !getThreat(s.threat)) s.threat = null;
  // Spotted today from the list of threats: that counts too.
  if (s.threat && !('threat' in s.res) && dayKey(getThreat(s.threat).spotted || 0) === day) s.res.threat = 1;
  // Once you are past it, a threat found later waits for tomorrow.
  if (!s.threat && !('endgame' in s.res)) s.threat = pickThreat(threats(), { taken: set.ids, now });
  if (!endgames.some((e) => e.id === s.endgame)) s.endgame = pickEndgame(endgames, resultOf, { skips: s.skips, now });
  if (JSON.stringify(s) !== JSON.stringify(old)) save(s, storage);

  const one = (kind) => ({ kind, id: s[kind], n: 1, done: kind in s.res ? 1 : 0, over: kind in s.res, res: s.res[kind] });
  const steps = [
    ...(set.ids.length ? [{ kind: 'moves', id: null, n: set.ids.length, done: set.done, over: set.finished }] : []),
    ...(s.threat ? [one('threat')] : []),
    ...(s.endgame ? [one('endgame')] : []),
  ];
  const step = steps.find((x) => !x.over) || null;
  return { steps, step, finished: steps.length > 0 && !step, started: steps.some((x) => x.done) };
}

// How a step went: 1 found or won, 0 shown, 's' skipped. The first result stands.
export function markStep(kind, id, res, { now = Date.now(), storage = globalThis.localStorage } = {}) {
  const s = loadSession(storage);
  if (!s || s.day !== dayKey(now) || !id || s[kind] !== id || kind in s.res) return false;
  s.res[kind] = res;
  if (kind === 'endgame' && res === 's') s.skips[id] = now;
  save(s, storage);
  return true;
}

/* ---------- Where each step is, and its words ---------- */
export const stepHref = (step) => (!step ? '#done' : step.kind === 'moves' ? '#train' : `#${step.kind === 'threat' ? 'threats' : 'endgames'}/${encodeURIComponent(step.id)}`);
export const nextWords = (step) => ({ moves: 'Next: your moves', threat: 'Next: a threat', endgame: 'Next: an endgame' }[step?.kind] || 'See how you did');
// The headline on Today for the steps after the moves.
export const stepTitle = (step, name = '') => `${step.kind === 'threat' ? 'One threat to spot' : 'One endgame to play'}${name ? `, ${name}` : ''}`;

const MINUTES = { moves: 1.2, threat: 1.5, endgame: 3 };
export const timeText = (steps) => minutesText(steps.reduce((t, x) => t + (x.n - x.done) * MINUTES[x.kind], 0));

// The session as a row of marks, the same on Today and on every step. labels: the names under them.
// What comes after the moves, in the line under the headline: "Then a threat and an endgame."
export const thenText = (steps) => {
  const rest = steps.filter((x) => x.kind !== 'moves' && !x.over).map((x) => (x.kind === 'threat' ? 'a threat' : 'an endgame'));
  return rest.length ? `Then ${rest.join(' and ')}.` : '';
};

const NAME = { moves: 'Moves', threat: 'Threat', endgame: 'Endgame' };
export function pathHtml(session, { labels = false, now = session.step?.kind, marks = null } = {}) {
  const k = session.steps.findIndex((x) => x.kind === now);
  const at = session.steps[k];
  const say = session.steps.map((x) => (x.kind === 'moves' ? `${lower(x.n)} move${x.n === 1 ? '' : 's'}` : x.kind === 'threat' ? 'a threat' : 'an endgame')).join(', then ');
  const where = at ? `Step ${k + 1} of ${session.steps.length}` : 'All done';
  const tick = (x, i) => (x === at && marks ? marks[i] : i < x.done ? 'on' : x === at && i === x.done ? 'now' : '');
  return `<div class="path${labels ? ' named' : ''}" role="img" aria-label="${where}: ${say}">${session.steps.map((x) => `<span class="${x === at ? 'at' : ''}"><span class="ticks">${Array.from({ length: x.n }, (_, i) => `<i class="${tick(x, i)}"></i>`).join('')}</span>${labels ? `<b>${NAME[x.kind]}</b>` : ''}</span>`).join('')}</div>`;
}
export const stepPlace = (session, kind) => {
  const k = session.steps.findIndex((x) => x.kind === kind);
  return k < 0 ? '' : k === session.steps.length - 1 && k > 0 ? 'Last one for today' : `${word(k + 1)} of ${lower(session.steps.length)}`;
};
