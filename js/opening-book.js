// The opening book: every position on the way through the named openings Lichess publishes
// (github.com/lichess-org/chess-openings, public domain / CC0), so the site knows a book move and
// the opening's name by the position on the board, whatever order the moves came in.
// data/openings/book.json is made by tools/build-openings.mjs. It ships with the site: nobody is
// asked anything while you look at a game.
import { Chess } from './vendor/chess.js';
import { openingIdea } from './opening-ideas.js';

export const BOOK_FILE = 'data/openings/book.json';

// A short key for a position: the board, the side to move, castling and en passant, not the counters.
export function positionKey(fen) {
  const s = fen.split(' ').slice(0, 4).join(' ');
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// data: { names, positions: "key name lines;..." } with numbers in base 36.
export function readBook({ names, positions }) {
  const map = new Map();
  for (const row of positions.split(';')) {
    const [key, name, lines] = row.split(' ');
    map.set(key, { name: names[parseInt(name, 36)], lines: parseInt(lines, 36) });
  }
  return map;
}

let loading = null;
export function loadBook(fetchFn = (...a) => fetch(...a)) {
  if (!loading) {
    loading = fetchFn(BOOK_FILE).then((r) => { if (!r.ok) throw new Error('The opening book did not load.'); return r.json(); }).then(readBook);
    loading.catch(() => { loading = null; }); // try again next time
  }
  return loading;
}

// { name, lines } of a position in the book (`lines`: how many named lines run through it), or null.
export const bookAt = (book, fen) => book?.get(positionKey(fen)) || null;

// The book moves in a position, the ones with the most named lines first.
export function bookMoves(book, fen) {
  if (!bookAt(book, fen)) return [];
  return new Chess(fen).moves({ verbose: true }).map((m) => ({ san: m.san, uci: m.lan, ...bookAt(book, m.after) }))
    .filter((m) => m.name).sort((a, b) => b.lines - a.lines);
}

const family = (name) => name.split(':')[0];
// A name after another one: only what is new, "Morphy Defense" after "Ruy Lopez".
function shorter(name, from) {
  if (name.startsWith(`${from}: `) || name.startsWith(`${from}, `)) return name.slice(from.length + 2);
  return family(name) === family(from) && name.includes(': ') ? name.split(': ')[1] : name;
}
const GAP = 4; // half-moves outside the book that still count as another move order

// A whole game against the book. For each move: { book: it is a book move, name: the opening so
// far, text: what to say about it ('' once the opening is over), left: the named moves here, when
// this move leaves them }. moves: chess.js moves with before and after.
export function gameBook(book, moves) {
  const at = moves.map((m) => bookAt(book, m.after));
  const said = new Set();
  let name = moves.length ? bookAt(book, moves[0].before)?.name || '' : '';
  let over = !name;
  return moves.map((m, i) => {
    if (over) return { book: false, name, text: '' };
    const here = at[i];
    if (!here) {
      const back = at.slice(i + 1, i + 1 + GAP).find(Boolean);
      if (back) return { book: true, name, text: `The moves come in another order here, on the way to the ${back.name}.` };
      over = true;
      const next = bookMoves(book, m.before).slice(0, 3).map((x) => (x.name === name ? x.san : `${x.san} (${shorter(x.name, name)})`));
      if (!next.length) return { book: false, name, text: `The named opening lines end here, in the ${name}.` };
      const go = next.length > 1 ? `${next.slice(0, -1).join(', ')} or ${next.at(-1)}` : next[0];
      return { book: false, name, text: 'This leaves the named opening lines.', left: `In the ${name}, they go on with ${go}.` };
    }
    const from = name;
    // Back to a plainer name of the same opening: nothing new to say.
    const same = here.name === from || (family(from) === here.name);
    if (!same) name = here.name;
    const idea = openingIdea(name);
    const fresh = idea && !said.has(idea);
    if (idea) said.add(idea);
    return { book: true, name, text: `${same ? `It stays in the ${name}` : `This is the ${name}`}.${fresh ? ` ${idea}` : ''}` };
  });
}

// What the book says about the best move in a position, for the coach: { opening, name } or null.
// `opening`: the position's own name; `name`: what the move makes of it, when that is new.
export function bookBest(book, fen, uci) {
  const from = bookAt(book, fen);
  if (!from) return null;
  const m = bookMoves(book, fen).find((x) => x.uci === uci);
  return { opening: from.name, known: !!m, name: m && m.name !== from.name ? m.name : null };
}
