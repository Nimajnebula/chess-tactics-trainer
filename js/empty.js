// A page that has nothing to show yet says what it will show, with an example, and has one main way on.
import { miniBoardHtml } from './lounge.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const EMPTY = {
  library: { title: 'Your puzzles collect here', text: 'Each one is a moment from a game you played, waiting for a better move.',
    rows: [['Missed wins', 'You had a winning move and played something else.'], ['Blunders', 'One move gave the game away.'], ['Positional', 'A quiet move decided who came out better.']] },
  openings: { title: 'How each opening treats you', text: 'See how many games you win with every opening you play, as White and as Black.',
    now: ['#lines', 'Practice an opening now'],
    rows: [['Your results', 'How many games you win with it.'], ['After 15 moves', 'Whether you leave the opening better or worse.'], ['What decided it', 'The move each game turned on.']] },
  finish: { title: 'The wins that got away', text: 'Games you were winning and didn\'t win collect here.',
    now: ['#endgames', 'Play an endgame now'],
    rows: [['The position', 'The last moment the win was still there.'], ['Stockfish defends', 'You play your side until you win.'], ['No clock', 'Take back a move or start over as often as you like.']] },
  threats: { title: 'See it coming next time', text: 'Moments from your games where your opponent was threatening something and you didn\'t stop it.',
    now: ['#train', 'Play a puzzle now'],
    rows: [['Find the threat', 'Play the move your opponent wants to make.'], ['Deal with it', 'Then find your own best move.'], ['See what happened', 'Last, what you played in the game.']] },
  scorecard: { title: 'Every tactic, counted', text: 'Forks, pins, skewers and mates from your games, side by side.',
    now: ['#train', 'Play a puzzle now'],
    rows: [['Found', 'The ones you saw and played.'], ['Missed', 'The ones that were there for you.'], ['Allowed', 'The ones you let your opponent have.']] },
  weaknesses: { title: 'Your habits, good and bad', text: 'A few games are enough to see what keeps costing you, and what keeps working.',
    now: ['#train', 'Play a puzzle now'],
    rows: [['Costing you', 'Mistakes that come back from game to game, with puzzles against each one.'], ['Working for you', 'What you do well again and again.'], ['Your level', 'Eight areas, next to players of your rating.']] },
  clock: { title: 'Your time, move by move', text: 'Chess.com and Lichess save the clock with every game.',
    now: ['#train', 'Play a puzzle now'],
    rows: [['Rushed', 'Big mistakes you played too fast.'], ['Time trouble', 'The ones that came with little time left.'], ['Easy moves', 'Recaptures and forced moves that ate your clock.']] },
};

export const NONE_PICKED = '<section class="empty-page"><div><h2>None of the games you picked</h2><p>You have games, but none from the site and time control you picked.</p><div class="acts"><a class="btn primary" href="#which">Pick other games</a></div></div></section>';
// linked: an account is linked already, so more games are what is missing. waiting: the puzzle that
// Train has on the board meanwhile, shown in place of the example.
// picked: there are games, but none of the ones picked under Which games count.
export function emptyHtml(page, { linked = false, basics = false, waiting = null, picked = false } = {}) {
  if (picked) return NONE_PICKED;
  const e = EMPTY[page];
  return `<section class="empty-page"><div><h2>${esc(e.title)}</h2><p>${esc(e.text)}</p>
      <div class="acts"><a class="btn primary" href="${linked ? '#import' : '#account/link'}">Add my games</a>${waiting ? '<a class="txt" href="#train">Play this one</a>' : e.now ? `<a class="txt" href="${e.now[0]}">${e.now[1]}</a>` : ''}${basics ? '<button type="button" data-basics>Try five basic puzzles</button>' : ''}</div></div>
    ${waiting ? `<a class="ep-board" href="#train" aria-label="Play this puzzle">${miniBoardHtml(waiting.fen, waiting.userColor, waiting.lastMove)}</a>` : `<dl>${e.rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`}</section>`;
}

// Filters, tabs and rows of zeros step aside while there is nothing to filter or count.
export const markEmpty = (view, on) => document.getElementById(`view-${view}`)?.toggleAttribute('data-empty', !!on);
