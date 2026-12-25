// What the Your play pages and the Tactics scorecard count: only your own games (ownGames:
// games imported from another player still make puzzles to train on, but aren't your play),
// for the games picked under Which games count, and only the puzzles from those games.
import * as store from './store.js';
import { ownGames } from './accounts.js';
import { bySite, siteView } from './sites.js';
import { byTime, timeView } from './which.js';

// pick: 'all' for every game. Left out, it is the games picked under Which games count (js/which.js).
export function yourPlay(pick) {
  const every = store.games();
  const mine = ownGames(every, store.accounts(), store.analysedAt);
  const site = pick || siteView(mine, store.accounts());
  const time = pick ? 'all' : timeView();
  const games = byTime(bySite(mine, site), time);
  const ids = new Set(games.map((g) => g.id));
  const others = new Set(every.map((g) => g.id).filter((id) => !ids.has(id)));
  // On All games, puzzles with no saved game (older saves, the move of the day) still count.
  const puzzles = site === 'all' && time === 'all' ? store.all().filter((p) => !others.has(p.gameId)) : store.all().filter((p) => ids.has(p.gameId));
  return { site, time, mine, games, puzzles };
}
