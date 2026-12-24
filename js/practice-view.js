// The Practice page: squares of a board, one for each way to train beyond today's moves.
import { miniBoardHtml, positionAfter } from './lounge.js';
import { isSolved, sortPuzzles } from './library.js';
import { isBasic } from './basics.js';
import { CLASSICS } from './masters.js';
import { thumb } from './masters-view.js';
import { progressOf } from './study.js';
import { nextUp, endgameById, sideToPlay, ENDGAMES, totals } from './endgames.js';
import { BEST_KEY } from './survival-view.js';
import { openingStats } from './openings.js';
import { COMMON } from './opening-practice.js';
import { OPENER } from './survival.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const THREAT = { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 4 4', side: 'b' };
const best = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY))?.score || 0; } catch { return 0; } };

// The master game to go on with: one you have started, else the first you haven't.
export function masterNext(games = CLASSICS, progress = progressOf) {
  const at = games.map((g) => ({ g, p: progress(g) }));
  const open = at.find(({ p }) => p.found > 0 && p.found < p.total);
  if (open) return { game: open.g, started: true };
  return { game: (at.find(({ p }) => !p.found) || at[0])?.g || null, started: false };
}

const last = (name) => name.split(' ').pop();
export function practiceCells({ puzzles = [], games = [], unfinished = 0, threats = {}, waiting = null } = {}) {
  const own = puzzles.filter((p) => !isBasic(p));
  const left = own.filter((p) => !isSolved(p));
  const first = sortPuzzles(left.length ? left : own)[0] || puzzles[0] || waiting;
  const m = masterNext();
  const eg = nextUp();
  const t = totals();
  const score = best();
  const top = openingStats(games).find((s) => s.line.length >= 2);
  const line = positionAfter((top || COMMON[0]).line);
  const showEg = eg || endgameById(ENDGAMES[0].id);
  return [
    { key: 'mine', dark: true, title: 'Browse puzzles',
      text: own.length ? `${left.length ? `${left.length} move${left.length === 1 ? '' : 's'} still to find` : 'Every one solved'}, from ${own.length} in your games.` : puzzles.length ? 'Five basic ones for now. Your own come from your games.' : `The moves you missed, once your games are in.${waiting ? ' Until then, there is always one from Lichess.' : ''}`,
      ...(!puzzles.length && waiting ? { all: ['#train', 'Play this one'], boardHref: '#train' } : {}),
      ...(unfinished ? { all: ['#finish', `${unfinished} unfinished win${unfinished === 1 ? '' : 's'}`] } : {}),
      cta: puzzles.length ? 'Choose one' : 'Find my moves', href: puzzles.length ? '#library' : '#account/link',
      board: first ? miniBoardHtml(first.fen, first.userColor, first.lastMove) : miniBoardHtml('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1') },
    { key: 'masters', dark: false, title: 'Master games', text: 'Stop at the turning points of famous games and find what the master played.',
      cta: m.game ? `${m.started ? 'Continue' : 'Start with'} ${m.game.name || `${last(m.game.white)} against ${last(m.game.black)}`}` : 'See the games', href: m.game ? `#masters/${encodeURIComponent(m.game.id)}` : '#masters',
      all: ['#masters', 'All games'], board: m.game ? thumb(m.game) : '' },
    { key: 'endgames', dark: false, title: 'Endgames', text: `Play them out against Stockfish. ${t.done} of ${t.total} done.`,
      cta: eg ? eg.title : 'Play one again', href: eg ? `#endgames/${eg.id}` : '#endgames', all: ['#endgames', 'All endgames'],
      board: miniBoardHtml(showEg.fen, sideToPlay(showEg)) },
    { key: 'survival', dark: true, title: 'Survival', text: `Each puzzle is harder than the last. Three mistakes end it.${score ? ` Best run: ${score}.` : ''}`,
      cta: 'Start a run', href: '#survival', board: miniBoardHtml(OPENER) },
    { key: 'openings', dark: true, title: 'Opening practice', text: `Play ${top ? `your ${top.name}` : 'an opening'} against the replies masters choose. The coach steps in when you leave the book.`,
      cta: 'Pick an opening', href: '#lines', board: miniBoardHtml(line.fen, (top || COMMON[0]).color, line.lastMove) },
    { key: 'threats', dark: false, title: 'Spot the threat', text: `Before you move, find what your opponent is up to.${threats.left ? ` ${threats.left} from your games.` : threats.next ? ' You have spotted every one.' : ''}`,
      cta: threats.left ? 'Find the next one' : 'See the threats', href: threats.left ? `#threats/${encodeURIComponent(threats.next.id)}` : '#threats',
      ...(threats.left ? { all: ['#threats', 'All threats'] } : {}),
      board: threats.next ? miniBoardHtml(threats.next.fen, threats.next.userColor, threats.next.lastMove) : miniBoardHtml(THREAT.fen, THREAT.side) },
  ];
}

export function renderPractice(opts) {
  document.getElementById('pr-body').innerHTML = practiceCells(opts).map((c) => `<section class="quad${c.dark ? ' dark' : ''}" data-quad="${c.key}">
      <div><h2>${c.title}</h2><p>${esc(c.text)}</p>
        <p class="quad-go"><a class="txt u" href="${c.href}">${esc(c.cta)}</a>${c.all ? `<a class="txt" href="${c.all[0]}">${c.all[1]}</a>` : ''}</p></div>
      <a class="quad-b" href="${c.boardHref || c.href}" tabindex="-1" aria-hidden="true">${c.board}</a>
    </section>`).join('');
}
