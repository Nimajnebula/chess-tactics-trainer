// The coach's words with their moves as buttons: each one goes to that position on the board.
// Pure, so it can be tested in Node.
import { playLine } from './coach.js';

const SAN = /\b(?:O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h](?:x[a-h])?[1-8](?:=[QRBN])?)[+#]?/g;
const bare = (san) => san.replace(/[+#]+$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Splits a text into pieces: { text } or { text, ply }, where ply is how many moves of the line have
// been played once that move is on the board. "the pawn on e4" is a square, not a move, and a move
// that isn't in the line (a threat, a named book move) stays plain. `not`: moves to leave alone.
export function moveLinks(text, fen, line, { not = [] } = {}) {
  const sans = playLine(fen, line || []).map((m) => bare(m.san));
  const skip = new Set(not.map(bare));
  const out = [];
  let from = 0, next = 0;
  for (const m of String(text ?? '').matchAll(SAN)) {
    const san = bare(m[0]);
    if (skip.has(san) || (/^[a-h][1-8]$/.test(san) && /\b(?:on|of|to|at|from|the)\s$/.test(text.slice(0, m.index)))) continue;
    // The same move can come twice in a line: read on from the last one named.
    let k = sans.indexOf(san, next);
    if (k < 0) k = sans.indexOf(san);
    if (k < 0) continue;
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ text: m[0], ply: k + 1 });
    from = m.index + m[0].length;
    next = k + 1;
  }
  if (from < String(text ?? '').length) out.push({ text: text.slice(from) });
  return out;
}

// The words as HTML. part: 'best' or 'played', the line a button belongs to.
export const linkedHtml = (text, fen, line, part, opts) => moveLinks(text, fen, line, opts)
  .map((x) => (x.ply ? `<button type="button" class="cm" data-line="${part}" data-at="${x.ply}">${esc(x.text)}</button>` : esc(x.text))).join('');

const WORD = { fork: 'the fork', pin: 'the pin', skewer: 'the skewer', 'double check': 'the double check', 'discovered check': 'the discovered check', 'discovered attack': 'the discovered attack', attack: 'the attack' };

// Everything the coach says about one move: the short words (or all of them), and a button that
// shows the tactic with arrows. best: whether the best move may be explained yet.
export function coachWords(c, fen, { best = true, played = true, full = false } = {}) {
  if (!c) return '';
  const words = full ? c : c.short || c;
  const not = c.lines?.not || [];
  const out = [];
  if (best && words.best) out.push(linkedHtml(words.best, fen, c.lines?.best, 'best', { not }));
  if (played && words.played) out.push(linkedHtml(words.played, fen, c.lines?.played, 'played', { not: [] }));
  if (best && !full && c.show && WORD[c.show.kind]) out.push(`<button type="button" class="cm show" data-line="best" data-at="${c.show.ply}">Show ${WORD[c.show.kind]}</button>`);
  return out.join(' ');
}

// The arrows for a position of a line: the coach's tactic, when this is where it happens.
export const arrowsAt = (c, part, ply) => (part === 'best' && c?.show?.ply === ply ? c.show.arrows : []);

// The line and place a button in the words leads to, or null.
export function coachTarget(el, c) {
  const b = el.closest?.('.cm');
  const line = b && c?.lines?.[b.dataset.line];
  return line ? { part: b.dataset.line, line, ply: +b.dataset.at } : null;
}

// The same words where there is no line to step through: moves are plain text, and "show" buttons are gone.
export const plainWords = (html) => html.replace(/<button[^>]*class="cm show"[^>]*>.*?<\/button>/g, '').replace(/<\/?button[^>]*>/g, '');
