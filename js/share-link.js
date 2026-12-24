// Send a puzzle to a friend: the whole puzzle is in the link, so it opens for anyone, with no
// account and nothing stored on a server. Everything read from a link is checked: the position and
// its moves have to be legal, and a name keeps only the letters a username can have.
// Pure, so it can be tested in Node.
import { Chess } from './vendor/chess.js';
import { fromShared, hash } from './daily.js';

const KINDS = ['missed_win', 'blunder', 'positional'];
const MAX = 2000; // characters: far more than the longest puzzle needs

const encode = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (s) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
export const cleanName = (s) => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 30) : '');

// The part of the link after #p/. by: the sharer's name, only for a move from their own game.
export function puzzleCode(p, by = '') {
  const row = [1, p.fen, p.solution.join(' '), KINDS.indexOf(p.category), p.lastMove || '', p.mate || 0, p.moveNo || 0, p.bestWin ?? null, p.playedWin ?? null];
  // A move that was missed: not the famous move of a master game.
  if (KINDS.includes(p.category) && !p.community && p.playedSan) row.push(cleanName(by), p.playedSan);
  return encode(JSON.stringify(row));
}
export const puzzleLink = (p, by, base) => `${String(base).split('#')[0]}#p/${puzzleCode(p, by)}`;

// A puzzle for the Train board from a link, or null when the link is broken.
export function readPuzzle(code) {
  if (typeof code !== 'string' || !code || code.length > MAX) return null;
  let row;
  try { row = JSON.parse(decode(code)); } catch { return null; }
  if (!Array.isArray(row) || row[0] !== 1 || typeof row[1] !== 'string' || typeof row[2] !== 'string') return null;
  const [, fen, line, kind, last, mate, moveNo, bestWin, playedWin, by, played] = row;
  const p = fromShared({ fen, solution: line.split(' '), category: KINDS[kind] || KINDS[0], side: fen.split(' ')[1], last_move: last, mate, move_no: moveNo, best_win: bestWin, played_win: playedWin });
  if (!p) return null;
  let playedSan = null;
  if (typeof played === 'string') { try { playedSan = new Chess(p.fen).move(played).san; } catch {} }
  const id = `sent:${hash(`${p.fen}|${p.solution.join(' ')}`).toString(36)}`;
  return { ...p, id, gameId: id, sent: true, community: true, by: cleanName(by), playedSan };
}

// The line under the headline, before and after.
export const sentLine = (p) => (p.playedSan ? `${p.by || 'A friend'} missed this one. Can you find it?` : 'A friend sent you this one. Can you find it?');
export const sentDone = (p) => (p.playedSan ? `${p.by || 'Your friend'} played ${p.playedSan} in the game.` : '');
// The words that go with the link in a chat. They say no more than the board does.
export const shareText = (p) => `Can you find the best move? ${p.userColor === 'w' ? 'White' : 'Black'} to play.`;
