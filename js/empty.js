// A page that has nothing to show yet says what it will show, with an example, and has one way on.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const EMPTY = {
  week: { title: 'One page a week, about your own games', text: 'It takes a few games to fill it in.',
    rows: [['What got better', 'This week next to the four weeks before.'], ['What cost you the most', 'The mistakes your lost points went to.'], ['Three puzzles to fix it', 'Positions from your own games, picked for that mistake.']] },
  clock: { title: 'Where your time goes', text: 'Chess.com and Lichess keep the clock times of every move.',
    rows: [['Rushed mistakes', 'The ones you played in seconds, with minutes left.'], ['Time trouble', 'The ones that came when your clock ran low.'], ['Easy moves', 'Where you spent time you could have kept.']] },
  library: { title: 'Your puzzles collect here', text: 'Each one is a moment from a game you played, waiting for a better move.',
    rows: [['Missed wins', 'You had a winning move and played something else.'], ['Blunders', 'One move gave the game away.'], ['Positional', 'A quiet move decided who came out better.']] },
  weaknesses: { title: 'What you do well, and what costs you games', text: 'It takes about five games to see the first patterns.',
    rows: [['What costs you most', 'Missed forks, say, or endgames you were winning.'], ['What you do well', 'So you know which positions to aim for.'], ['What to do about it', 'Puzzles from your own games for each weak spot.']] },
  openings: { title: 'How each opening treats you', text: 'Every opening you play gets its own score, as White and as Black.',
    rows: [['Your score', 'How many points you take with it.'], ['After 15 moves', 'Whether you leave the opening better or worse.'], ['What decided it', 'The move each game turned on.']] },
  finish: { title: 'The wins that got away', text: 'Games you were winning and didn\'t win collect here.',
    rows: [['The position', 'The last moment the win was still there.'], ['Stockfish defends', 'You play your side until you win.'], ['No clock', 'Take back a move or start over as often as you like.']] },
  threats: { title: 'See it coming next time', text: 'Moments from your games where your opponent was threatening something and you didn\'t stop it.',
    rows: [['Find the threat', 'Play the move your opponent wants to make.'], ['Deal with it', 'Then find your own best move.'], ['See what happened', 'Last, what you played in the game.']] },
  scorecard: { title: 'Every tactic, counted', text: 'Forks, pins, skewers and mates from your games, side by side.',
    rows: [['Found', 'The ones you saw and played.'], ['Missed', 'The ones that were there for you.'], ['Allowed', 'The ones you let your opponent have.']] },
};

// linked: an account is linked already, so more games are what is missing.
export function emptyHtml(page, { linked = false, basics = false } = {}) {
  const e = EMPTY[page];
  return `<section class="empty-page"><div><h2>${esc(e.title)}</h2><p>${esc(e.text)}</p>
      <div class="acts"><a class="btn primary" href="${linked ? '#import' : '#account/link'}">Add my games</a>${basics ? '<button type="button" data-basics>Try five basic puzzles</button>' : ''}</div></div>
    <dl>${e.rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></section>`;
}

// Filters, tabs and rows of zeros step aside while there is nothing to filter or count.
export const markEmpty = (view, on) => document.getElementById(`view-${view}`)?.toggleAttribute('data-empty', !!on);
