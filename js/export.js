// Export puzzles as PGN (for a Lichess study or Chess.com analysis) and build analysis links.
import { Chess } from './vendor/chess.js';
import { uciToMove } from './analyzer.js';

export const LICHESS_STUDY_MAX = 64; // chapters a Lichess study can hold

const CAT = { missed_win: 'Missed win', blunder: 'Blunder', positional: 'Critical positional move', master: 'Master game', basic: 'Basic puzzle' };
const TASK = {
  missed_win: 'You had a winning move here. Find it.',
  blunder: 'Your move here threw away the position. Find a better one.',
  positional: 'A quiet move decided this game. Find it.',
};

const tag = (k, v) => `[${k} "${String(v ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
// PGN comments end at "}", so a brace inside one would break the file.
const comment = (s) => `{${String(s).replace(/[{}]/g, '')}}`;

export function pgnDate(t) {
  if (!t) return '????.??.??';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '????.??.??';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())}`;
}

// Move number prefix for the side to move in `chess`: "12." for White, "12..." for Black.
const num = (chess, force) => {
  const [, turn, , , , full] = chess.fen().split(' ');
  return turn === 'w' ? `${full}. ` : force ? `${full}... ` : '';
};

// Chapter title for a puzzle, short enough for a Lichess study's chapter list.
export function puzzleTitle(p) {
  const move = `move ${p.moveNo}`;
  if (p.category === 'master') return `${p.white || 'White'} vs ${p.black || 'Black'}, ${move}`;
  if (p.category === 'basic') return `${CAT.basic}: ${p.name}`;
  return `${CAT[p.category] || 'Puzzle'} vs ${p.opponent || 'opponent'}, ${move}`;
}

// One puzzle as a PGN game that starts at the puzzle position. The solution is the main line;
// the move played in the game, when it differs, is a side line. `me` names the user
// when the puzzle doesn't say who played it.
export function puzzleToPgn(p, { me } = {}) {
  const basic = p.category === 'basic';
  const master = p.category === 'master' || basic; // no "you" and no move you played
  const you = p.user || me || 'Me';
  const white = master ? p.white || 'White' : p.userColor === 'w' ? you : p.opponent || 'Opponent';
  const black = master ? p.black || 'Black' : p.userColor === 'b' ? you : p.opponent || 'Opponent';
  const title = puzzleTitle(p);
  const tags = [
    tag('Event', title),
    tag('Site', p.gameUrl || p.site || '?'),
    tag('Date', p.year && !p.date ? `${p.year}.??.??` : pgnDate(p.date)),
    tag('White', white),
    tag('Black', black),
    tag('Result', '*'),
    tag('SetUp', '1'),
    tag('FEN', p.fen),
    tag('ChapterName', title),
    tag('Orientation', p.userColor === 'b' ? 'black' : 'white'),
    tag('Annotator', 'Tactics from your games'),
  ];
  if (p.themes?.length) tags.push(tag('Themes', p.themes.join(', ')));

  const who = master ? p.player || (p.userColor === 'w' ? 'White' : 'Black') : 'You';
  const intro = basic ? `${CAT.basic}. Find the best move.` : master ? `${CAT.master}: find what ${who} found.` : `${CAT[p.category] || 'Puzzle'}. ${TASK[p.category] || 'Find the best move.'}`;
  const chess = new Chess(p.fen);
  const parts = [comment(intro)];
  let forceNum = true;
  (p.solution || []).forEach((u, i) => {
    const prefix = num(chess, forceNum);
    let san;
    try { san = chess.move(uciToMove(u)).san; } catch { return; }
    forceNum = false;
    parts.push(prefix + san);
    if (i !== 0) return;
    forceNum = true; // a comment or side line follows, so the next move carries its number again
    if (master) {
      if (p.altSan && p.altWin != null) {
        parts.push(comment(`${who} played this, keeping ${p.playedWin}% winning chances.`));
        const alt = new Chess(p.fen);
        parts.push(`(${num(alt, true)}${p.altSan} ${comment(`Next-best move: ${p.altWin}%.`)})`);
      }
    } else {
      parts.push(comment(`Best move: ${p.bestWin}% winning chances.`));
      if (p.playedSan && p.playedSan !== p.bestSan) {
        const alt = new Chess(p.fen);
        const refute = p.refutationSan ? ` Your opponent could answer ${p.refutationSan}.` : '';
        parts.push(`(${num(alt, true)}${p.playedSan} ${comment(`Played in the game: ${p.playedWin}%.${refute}`)})`);
      }
    }
  });
  parts.push('*');
  return `${tags.join('\n')}\n\n${wrap(parts.join(' '))}\n`;
}

// Keep movetext lines under 80 characters, as the PGN standard asks.
function wrap(text, width = 79) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) { out.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.join('\n');
}

export function puzzlesToPgn(list, opts) {
  return list.map((p) => puzzleToPgn(p, opts)).join('\n');
}

// Which puzzles to export, matching the Train page's filter names.
export function selectPuzzles(list, which = 'mine') {
  return list
    .filter((p) => which === 'all' || p.category === which || (which === 'mine' && p.category !== 'master' && p.category !== 'basic'))
    .sort((a, b) => (a.date || 0) - (b.date || 0) || String(a.id).localeCompare(String(b.id)));
}

// Split into groups that each fit in one Lichess study.
export function chunks(list, size = LICHESS_STUDY_MAX) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function lichessAnalysisUrl(fen, color = 'w') {
  return `https://lichess.org/analysis/standard/${fen.trim().replace(/\s+/g, '_')}?color=${color === 'b' ? 'black' : 'white'}`;
}

export function chessComAnalysisUrl(fen, color = 'w') {
  return `https://www.chess.com/analysis?fen=${encodeURIComponent(fen.trim())}${color === 'b' ? '&flip=true' : ''}`;
}

export function exportFileName(which, part, parts, now = new Date()) {
  const d = pgnDate(now.getTime()).replace(/\./g, '-');
  return `tactics-${which}-${d}${parts > 1 ? `-part${part + 1}` : ''}.pgn`;
}
