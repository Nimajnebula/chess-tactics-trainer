// Opening lessons: the theory of an opening, one move at a time.
// The words are our own. The moves are the ones masters choose. Where Lichess studies by titled players
// (read in December 2026) teach the same line, or Wikipedia does, the lesson names them to learn more.
// test/opening-lessons.test.mjs replays every line: the moves are legal, masters play them, Stockfish
// sees nothing wrong with yours, and each piece and square the words name is where they say it is.
import { Chess } from './vendor/chess.js';
import { mastersAt } from './master-moves.js';

// Studies only the lessons use. The others are in js/opening-theory.js.
export const LESSON_STUDIES = {
  UYLsUjvy: ['FM', 'Mr_Penings', 'the Sicilian when White avoids the main lines'],
  qmD0Zm8V: ['FM', 'CheckRaiseMate', 'Sicilians with e6'],
  eg3Y97cJ: ['FM', 'CheckRaiseMate', 'the Four Knights Sicilian'],
  VyWxCYPe: ['FM', 'White_Phoenix', 'the Sicilian for Black'],
};
// The texts are in js/lessons-*.js, a file for each opening: { id, setups, always, lessons }.
// setups: what you choose between, in the order they are offered. look: the step whose position is on the
// picture. others: what the other side can do instead that this setup has to be ready for. always: what every
// setup has to be ready for.
// A lesson: from (moves already on the board), intro (the words for them), then a step on each line. In a
// step the other side moves and you answer. With White to start, the first step is your move alone:
//   moves | what they want > what to look for | what your move did | their arrows / your arrows
// The part after the > is what you go by to find the move, so it never names it. A step of theirs alone
// only has the words. end: what to play for once the moves run out. sides: other tries for them, each leaving the main
// line just before the step that starts with their move `at`. rare: masters hardly ever get there.

// The openings you can learn, for Black and for White. Their lessons come with loadLessons().
const OPENINGS = [
  ['sicilian', 'Sicilian Defense', 'b', 'e4 c5'],
  ['italian', 'Italian Game', 'w', 'e4 e5 Nf3 Nc6 Bc4'],
  ['ruy-lopez', 'Ruy Lopez', 'w', 'e4 e5 Nf3 Nc6 Bb5'],
  ['queens-gambit', "Queen's Gambit", 'w', 'd4 d5 c4'],
  ['london', 'London System', 'w', 'd4 d5 Bf4'],
  ['english', 'English Opening', 'w', 'c4'],
  ['french', 'French Defense', 'b', 'e4 e6'],
  ['caro-kann', 'Caro-Kann Defense', 'b', 'e4 c6'],
  ['kings-indian', "King's Indian Defense", 'b', 'd4 Nf6 c4 g6'],
  ['queens-gambit-declined', "Queen's Gambit Declined", 'b', 'd4 d5 c4 e6'],
].map(([id, name, color, line]) => ({ id, name, color, line: line.split(' '), setups: [], always: [], lessons: [] }));
let loading = null;
// The texts are only needed on Opening practice, so the other pages don't wait for them.
export function loadLessons() {
  loading ||= import('./lesson-texts.js').then(({ TEXTS }) => { for (const text of TEXTS) Object.assign(openingAt(text.id), text); });
  loading.catch(() => { loading = null; }); // try again next time
  return loading;
}

const arrowsIn = (s = '') => s.split(' ').filter(Boolean).map((a) => [a.slice(0, 2), a.slice(2, 4)]);
// One line of steps as moves on a board. The first step is the start; in each of the others
// { sans, ply, fen, last, text, arrows } is where it ends, and ask is what you have to find on the way:
// { ply, san, uci, fen, theirs, task, arrows }, or null when the step is theirs alone.
function build(from, intro, steps, color) {
  const c = new Chess();
  for (const san of from) c.move(san);
  const out = [{ sans: [], ply: from.length, fen: c.fen(), last: c.history({ verbose: true }).at(-1)?.lan ?? null, text: intro, arrows: [], ask: null }];
  for (const row of steps.trim().split('\n')) {
    const [moves, before, text, arrows = ''] = row.split('|').map((x) => x.trim());
    const [theirs, task] = before.split('>').map((x) => x.trim());
    const [first, second] = arrows.split('/').map((x) => arrowsIn(x.trim()));
    const start = out.at(-1).ply;
    let m, ask = null;
    const sans = moves.split(' ').map((san, i) => {
      const fen = c.fen();
      m = c.move(san);
      if (m.color === color) ask = { ply: start + i, san: m.san, uci: m.lan, fen, theirs, task, arrows: first };
      return m.san;
    });
    out.push({ sans, ply: start + sans.length, fen: c.fen(), last: m.lan, text, arrows: ask ? second || [] : first, ask });
  }
  return out;
}
export const foeOf = (o) => (o.color === 'w' ? 'Black' : 'White');
const made = new Map();
// A lesson, or one of its sidelines, ready to play through.
// { key, opening, lesson, side, name, color, moves, steps, end, rare, forks: [{ step, side, key }], studies, wiki }
export function lessonAt(key) {
  if (made.has(key)) return made.get(key);
  const [o, l, x] = String(key || '').split('.');
  const opening = OPENINGS.find((y) => y.id === o), lesson = opening?.lessons.find((y) => y.id === l);
  const side = x ? lesson?.sides?.find((y) => y.id === x) : null;
  if (!lesson || (x && !side)) return null;
  const from = lesson.from.split(' ').filter(Boolean);
  const main = build(from, lesson.intro, lesson.steps, opening.color);
  // The step before their move `at`: that is where a sideline leaves the lesson.
  const forkOf = (sd) => main.findIndex((st) => st.sans[0] === sd.at) - 1;
  let steps = main;
  if (side) {
    const k = forkOf(side), before = main.slice(0, k + 1).flatMap((st) => st.sans);
    steps = build([...from, ...before], k ? `You are here in the ${lesson.name} lesson. This time ${foeOf(opening)} tries something else.` : lesson.intro, side.steps, opening.color);
  }
  const moves = [...from];
  if (side) moves.push(...main.slice(0, forkOf(side) + 1).flatMap((st) => st.sans));
  for (const st of steps) moves.push(...st.sans);
  const it = { key, opening, lesson, side, color: opening.color, moves, steps, end: (side || lesson).end, rare: (side || lesson).rare ?? Infinity,
    name: side ? `${lesson.name}: ${side.name}` : lesson.name,
    forks: side ? [] : (lesson.sides || []).map((sd) => ({ step: forkOf(sd), side: sd, key: `${o}.${l}.${sd.id}` })),
    studies: lesson.studies.split(' ').filter(Boolean), wiki: lesson.wiki || [] };
  made.set(key, it);
  return it;
}
export const openings = OPENINGS;
export const openingAt = (id) => OPENINGS.find((o) => o.id === id) || null;
// The opening with lessons that one of yours belongs to, or null. White's go by the first moves
// too, whatever Black's answer is called. Black's go by name alone: a Grünfeld starts like a King's Indian.
export const openingOf = ({ color, name, line }) => OPENINGS.find((o) => o.color === color && (name.split(':')[0] === o.name || (color === 'w' && o.line.every((san, i) => line[i] === san)))) || null;
// The one to put on top: the one you have begun, else the one you play most, else the first. yours: your openings.
export function leadOf(yours = [], done = {}) {
  const begun = (o) => { const n = planOf(o, setupOf(o)).filter((x) => done[x.key]).length; return n && n < planOf(o, setupOf(o)).length; };
  const list = [...new Set([...yours.map(openingOf).filter(Boolean), ...OPENINGS])];
  return list.find(begun) || list[0];
}
// Every lesson of an opening, in the order they are listed. withSides: the sidelines too.
export const lessonsOf = (o, { withSides = false } = {}) => o.lessons.flatMap((l) => [`${o.id}.${l.id}`, ...(withSides ? (l.sides || []).map((x) => `${o.id}.${l.id}.${x.id}`) : [])]);

/* ---------- The setup you picked, and the lessons it needs ---------- */
export const SETUP_KEY = 'tactics-trainer.openingSetup';
const saved = (key, storage) => { try { return JSON.parse(storage.getItem(key)) || {}; } catch { return {}; } };
// The setup you picked for an opening, or the first one.
export function setupOf(o, storage = globalThis.localStorage) {
  const id = saved(SETUP_KEY, storage)[o.id];
  return o.setups.find((x) => x.id === id) || o.setups[0];
}
export function pickSetup(o, id, storage = globalThis.localStorage) {
  if (!o.setups.some((x) => x.id === id)) return;
  try { storage.setItem(SETUP_KEY, JSON.stringify({ ...saved(SETUP_KEY, storage), [o.id]: id })); } catch { /* private mode */ }
}
// How often they go for a lesson when you play its moves: the share of master games, from 0 to 1.
// Your own moves don't count against it. db: the master moves.
export function metIn(db, it) {
  const c = new Chess();
  // Up to their move that makes it this lesson: the first new one, or for a setup the last one before you choose it.
  // met: the number of moves that count, where that isn't right: on a lesson, or for all setups of an opening.
  const start = it.steps[0].ply, until = it.side ? start + 1 : it.lesson.met || (it.lesson.group === 'main' ? it.opening.met || start : start + 1);
  let share = 1;
  it.moves.slice(0, until).forEach((san, ply) => {
    const theirs = c.turn() !== it.color && ply >= it.opening.line.length, here = theirs ? mastersAt(db, c.fen()) : null;
    c.move(san);
    if (theirs) share *= here?.moves.find((m) => m.san === san)?.share || 0;
  });
  return share;
}
// The lessons for a setup: the first moves, the setup itself, then what they can do instead, the most
// common first. [{ key, share }]
export function planOf(o, setup, db) {
  const at = (id) => { const key = `${o.id}.${id}`; return { key, share: db ? metIn(db, lessonAt(key)) : 0 }; };
  const rest = [...setup.others, ...o.always].map(at);
  return [{ ...at('basics'), share: 1 }, at(setup.id), ...rest.sort((a, b) => b.share - a.share)];
}
// The lesson to go on with after this one: the next in the plan that you haven't done, or null.
export function nextLesson(key, plan, done = {}) {
  const keys = plan.map((x) => x.key), k = keys.indexOf(key.split('.').slice(0, 2).join('.'));
  return [...keys.slice(k + 1), ...keys.slice(0, Math.max(k, 0))].find((x) => !done[x]) || null;
}

/* ---------- Addresses ---------- */
// "#lines/learn/sicilian", "#lines/learn/sicilian.najdorf" and "#lines/learn/sicilian.najdorf.bg5~3" (its fourth move).
export const learnHref = (key, step = 0) => `#lines/learn/${key}${step ? `~${step}` : ''}`;
export function readLearn(arg, rest = '') {
  if (arg !== 'learn') return null;
  const [key, n] = rest.split('~');
  const lesson = lessonAt(key);
  if (lesson) return { lesson, step: Math.min(Math.max(0, Math.trunc(+n) || 0), lesson.steps.length - 1) };
  return { opening: openingAt(key.split('.')[0]) || OPENINGS[0] };
}

/* ---------- Playing it from memory ---------- */
// The moves of a lesson that are yours to find: [{ ply, san, uci, fen }].
export function yourMoves({ moves, steps, color }) {
  const c = new Chess(), out = [];
  moves.forEach((san, ply) => {
    const fen = c.fen(), m = c.move(san);
    if (ply >= steps[0].ply && m.color === color) out.push({ ply, san: m.san, uci: m.lan, fen });
  });
  return out;
}

/* ---------- What is saved: which lessons you played through, and your best try from memory ---------- */
export const LESSONS_KEY = 'tactics-trainer.openingLessons';
export const allDone = (storage = globalThis.localStorage) => { try { return JSON.parse(storage.getItem(LESSONS_KEY)) || {}; } catch { return {}; } };
export function saveLesson(key, { first = null, asked = null } = {}, storage = globalThis.localStorage) {
  const all = allDone(storage), had = all[key];
  const better = asked && (!had?.asked || first / asked > had.first / had.asked);
  all[key] = { ...had, read: 1, ...(better ? { first, asked } : {}) };
  try { storage.setItem(LESSONS_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  return all[key];
}
export const doneText = (r) => (!r ? '' : !r.asked ? 'Done' : r.first === r.asked ? 'Known by heart' : `${r.first} of ${r.asked} from memory`);
