// The "How puzzles are chosen" page. The numbers come straight from the analyzer's settings,
// so the page always says what the code does.
import { DEFAULTS, MASTER_DEFAULTS } from './analyzer.js';
import { INTERVALS } from './store.js';
import { MAX_GAMES } from './importers.js';
import { AT_MOVE } from './openings.js';
import { START, MAX_CHANGE } from './rating.js';
import { CLOCK } from './clock.js';

export function howHtml(cfg = DEFAULTS, master = MASTER_DEFAULTS, intervals = INTERVALS, maxGames = MAX_GAMES) {
  const mw = cfg.missedWin, bl = cfg.blunder, po = cfg.positional;
  return `
<section aria-labelledby="h-steps">
  <h2 id="h-steps">From your games to a puzzle</h2>
  <ol class="steps">
    <li><b>Download.</b> Your newest games (up to ${maxGames}) come from the Chess.com or Lichess account you connected.</li>
    <li><b>Which moves are checked.</b> Only your own moves, from move ${cfg.skipMoves} on, so opening book moves are left alone.</li>
    <li><b>A quick screen.</b> Stockfish takes a short look at every position (up to ${cfg.screenNodes.toLocaleString('en')} positions searched). A move gets the full check if your winning chances fell by ${cfg.screenDrop} points or more, or if Stockfish wanted a check, capture or promotion there and you were not already losing. The <i>Deep</i> setting skips the screen and checks every move fully.</li>
    <li><b>The full check.</b> Stockfish searches the position before your move to a depth set by the Analysis choice (Quick 10, Standard 14, Deep 18; Auto picks 8 to 14 so the import finishes in about five minutes), finds its two best moves, and also scores the position after the move you played.</li>
    <li><b>Nothing to learn?</b> If you played Stockfish's first choice, or its second choice and that was within 8 points of the best, the move is skipped.</li>
    <li><b>Sorting.</b> What is left is compared with the rules below. The first rule that fits names the puzzle; a move that fits none is not a puzzle. A second, longer search then drops puzzles whose answer doesn't hold up or still leaves you below <b>${cfg.solvedAtLeast}%</b> winning chances.</li>
  </ol>
</section>

<section aria-labelledby="h-chances">
  <h2 id="h-chances">Winning chances</h2>
  <p>Every evaluation is turned into <b>winning chances</b> from 0% to 100% for the side to move, with the same curve Lichess uses: 50% is a level game, 75% is roughly a piece up in a quiet position, and a forced mate is 100%. Comparing the best move's winning chances with your move's says how much your move cost.</p>
  <p><b>The page is the evaluation bar.</b> Behind a board, the white part of the page is White's winning chance and the black part Black's. The number on the edge is your own chance, and beside it is Stockfish's score, which counts for White: +1.8 is good for White and -1.8 for Black. While you solve a puzzle the bar rests in the middle, so it doesn't give away who is better. A wrong move swings it to what that move leaves you, and it comes on for good once the puzzle is over.</p>
</section>

<section aria-labelledby="h-kinds">
  <h2 id="h-kinds">The three kinds of puzzle, in order</h2>
  <div class="kinds">
    <div class="kind missed_win">
      <h3>1. Missed win</h3>
      <p>The best move gave you at least <b>${mw.bestAtLeast}%</b> winning chances, your move cost at least <b>${mw.dropAtLeast} points</b>, and it left you below 70%.</p>
      <p class="meta">Example: the best move kept 92%, you played one worth 55%.</p>
    </div>
    <div class="kind blunder">
      <h3>2. Blunder</h3>
      <p>Your move cost at least <b>${bl.dropAtLeast} points</b> of winning chances, from any position that was not already a missed win.</p>
      <p class="meta">Example: a level game at 50% that your move turned into 20%.</p>
    </div>
    <div class="kind positional">
      <h3>3. Critical positional move</h3>
      <p>The best move was <b>quiet</b> (no check, capture or promotion) and did not win material quickly (less than 2 pawns in Stockfish's line), your move cost at least <b>${po.dropAtLeast} points</b>, and either:</p>
      <ul>
        <li>it changed the likely result: winning (70%+), drawn, or losing (30% or less); or</li>
        <li>it was the only good move: the next-best was at least ${po.onlyMoveGap} points worse.</li>
      </ul>
    </div>
  </div>
</section>

<section aria-labelledby="h-solve">
  <h2 id="h-solve">What you have to find</h2>
  <ul>
    <li><b>Missed wins</b> follow Stockfish's line for up to 3 of your moves, while the line stays forcing (checks, captures, promotions). A forced mate in 5 or fewer is played out to the mate.</li>
    <li><b>Blunders and positional moves</b> ask for one move.</li>
    <li>A different first move counts if it gives checkmate, or if Stockfish rates it within 5 points of the best (and, for a missed win, still winning).</li>
    <li>Once it is over, a few sentences say <b>why the move is best</b> and what yours allowed, worked out in your browser from Stockfish's line. <b>Openings</b> are named from Lichess's free list of 3,865 lines, which doesn't hold every good move, so leaving it isn't always a mistake.</li>
    <li>Tags such as <i>fork</i>, <i>mate in 2</i> or <i>quiet move</i> describe the best move and appear once you have solved the puzzle.</li>
  </ul>
</section>

<section aria-labelledby="h-order">
  <h2 id="h-order">Which puzzle you see next</h2>
  <p>There are no due dates. <b>Today</b> picks a few moves from your own games each day: the newest games first, and at most half of them moves you missed before. A move you miss comes back the next day; one you find rests for at least a week. Settings says how many a day.</p>
  <p>After that, or with another list picked on Train, play as many as you like, whenever you like. There, Train puts new puzzles and ones you missed first, and missed wins come before blunders, then critical positional moves.</p>
  <p>Solve a puzzle cleanly (no wrong moves, no hint) and it moves further back in the line each time. Miss it, or use the hint, and it moves near the front so you see it again soon.</p>
</section>

<section aria-labelledby="h-rating">
  <h2 id="h-rating">Your puzzle rating</h2>
  <p>Glicko-2, from ${START.r}. Only your <b>first try</b> counts, for at most ${MAX_CHANGE.provisional} points while new ("?"), ${MAX_CHANGE.settled} once settled. <i>My level</i> on Train has 2,058 free (CC0) Lichess puzzles rated by real solvers: up to ${MAX_CHANGE.measured} points while new. Other puzzles get an estimate, off by about 300 points, and count for less.</p>
</section>

<section aria-labelledby="h-master">
  <h2 id="h-master">The Masters page</h2>
  <p>The <a href="#masters">Masters</a> page is separate from your puzzles and has no review schedule. Each famous game stops at its turning points and asks you to find the move the master played. The game move is the answer, and any other move that mates on the spot counts too.</p>
  <p>Next to the famous games, each top event has its own tab at the top of the page, with hundreds of decisive games in all: World Championships, the Candidates and super tournaments. They come from Lichess broadcasts, which Lichess releases free for anyone to use (CC0). Stockfish found their turning points ahead of time, so they open right away, and each event downloads only when you open it. The search box looks through every event and the famous games at once.</p>
  <p>You can add more games from a top player's account or a PGN. For those, Stockfish (depth ${master.depth}, from move ${master.skipMoves}) looks for moves the player <i>found</i>: the move leaves them at least <b>${master.atLeast}%</b> winning chances and the next-best move is at least <b>${master.onlyMoveGap} points</b> worse, or it starts a mate in 5 or fewer. Plain recaptures and forced replies to check are skipped, and the moves inside one combination become one moment.</p>
</section>

<section aria-labelledby="h-weak">
  <h2 id="h-weak">How the strengths and weaknesses page uses them</h2>
  <p>The <a href="#weaknesses">Strengths and weaknesses</a> page looks across all your games at once. For strengths, it also notes every time your opponent's move handed you a winning position and you kept it, and names the tactic you played (a knight fork, a free piece, a mate). It names the tactic in each best line and in each move your opponent could answer with, splits mistakes into opening (moves 1 to ${AT_MOVE}), middlegame and endgame, and adds your results, so patterns such as "missing knight forks" or "blundering out of the opening" stand out.</p>
  <p>On <a href="#clock">Your clock</a> the usual pace is your time shared out over ${CLOCK.moves} moves: 15 seconds a move in a 10-minute game. A mistake in a third of that or less was rushed. With a tenth of your time left, it was time trouble. Easy moves are recaptures, forced moves, and any move with a ${CLOCK.won}% chance or better.</p>
</section>`;
}
