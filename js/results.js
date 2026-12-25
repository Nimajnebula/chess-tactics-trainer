// Results in plain words: how many games were won, out of how many, and how many were drawn. The site
// says these instead of points or a score, because half a point for a draw needs explaining.

// { n, wins, draws, losses } of the games that have a result.
export function tally(games = []) {
  const count = (r) => games.filter((g) => g.result === r).length;
  const wins = count('win'), draws = count('draw'), losses = count('loss');
  return { n: wins + draws + losses, wins, draws, losses };
}

// Of 100 games, how many were won. null without results.
export const winShare = (games) => { const t = tally(games); return t.n ? Math.round((100 * t.wins) / t.n) : null; };

// "won 12 of 20", "won 12 of 20 and drew 2"; with games: "won 12 of 20 games and drew 2"
export const wonText = ({ n, wins, draws }, games = false) => `won ${wins} of ${n}${games ? ` game${n === 1 ? '' : 's'}` : ''}${draws ? ` and drew ${draws}` : ''}`;

// "4 of the 7 games you lost", "the one game you drew", "every game you lost or drew": part of the
// games in t that weren't won.
export function notWonText(part, { losses, draws }) {
  const all = losses + draws, how = [losses && 'lost', draws && 'drew'].filter(Boolean).join(' or ');
  return `${all === 1 ? 'the one game' : part >= all ? 'every game' : `${part} of the ${all} games`} you ${how}`;
}
