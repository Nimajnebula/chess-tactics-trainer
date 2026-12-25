# Winning Side

A browser app that downloads your own games from **Chess.com** or **Lichess**, has Stockfish check every move you made, and turns the important moments into puzzles you can study.

It finds three kinds of puzzles, in this order of priority:

1. **Missed wins**: you had a winning move (often a tactic or a mate) and played something else.
2. **Blunders**: your move threw away a good or equal position.
3. **Critical positional moves**: a quiet move (no capture or check) that kept the game balanced or winning, where your move changed the likely result.

Puzzles come back on a spaced-repetition schedule: solve one cleanly and it waits longer before the next review; miss it and it returns soon.

Everything runs in your browser. Games are fetched from the public Chess.com and Lichess APIs, Stockfish 19 runs as WebAssembly in a Web Worker, and puzzles are saved in your browser's local storage, and in your account if you sign in (see below). Use the backup in Settings to move them to another browser.

**Start over** (in Settings) clears every puzzle and imported game (also in your account, when signed in) and adds five basic puzzles for trying out the site (`js/basics.js`). The puzzle rating starts again too. Day streak, linked accounts and Masters stay; Undo works until the page is closed or you import again. Basic puzzles count as solved, but never toward reports, your rating or Survival, and are never shared.

## Pages

Four words in the top bar (at the bottom of the screen on phones): Today, Practice, Your games and You. Practice opens a menu of pages (`js/menu.js`), and so does your name in the corner: Friends, Settings and How it works. Every page with a board has the same layout: the words on the left, the board on the right, the buttons in one place (`test/e2e-layout.mjs` measures it). Every page has a name of its own:

- **Today**: a few moves from your own games, picked once a day (`js/today.js`), one big board and one button; starting leaves the board where it is. Moves you missed come back the next day, moves you found rest for a week, and the newest games go first. When the set is finished it says how you did, what it did to your puzzle rating, which days of the week you played, and the pattern you miss most (`js/set-end.js`). After the moves the same session goes on to one threat from your own games and one endgame, each with a Skip (`js/session.js`). A player with no moves of their own left gets Lichess puzzles near their level instead.
- **Puzzles** (`#train`): one puzzle at a time. Another list can be picked beside the board. The list says whose puzzles they are: *My games*, *Everyone* (puzzles players shared, nearest to your rating first), or *My level*: 2,058 Lichess puzzles from beginner to about 2350, nearest to your puzzle rating first (`js/level.js`, `data/level-puzzles.json`). They never join your collection. Until there are puzzles from your own games, *My games* plays Lichess puzzles too, starting with an easy one that is built in (`js/starter.js`); your own take over as soon as they are in. After a wrong move, *Why not?* plays Stockfish's answer to it on the board and says what it does, without naming the right move (`js/punish.js`). After a puzzle, *Play it out* goes on from there against Stockfish (`js/playout.js`): win it, or hold it when the position is even. *Share* makes a link with the whole puzzle in it (`js/share-link.js`), so a friend can solve it with no account: nothing is stored on a server, and the link names neither the opponent nor the game. Chats show one picture for every link, `img/share.png` (`node tools/share-image.mjs` draws it), because a static site can't make one for each puzzle.
- **Endgames**: classic positions to play out against Stockfish, for up to three stars (`js/endgames.js`).
- **Survival**: puzzles that get harder until three mistakes end the run (`js/survival.js`).
- **Your games**: every game as one row with its graph, drawn like Lichess's, a red dot at the move that cost the most, and that move's name (`js/game-graph.js`). Opening a game goes through it with Stockfish, starting at that move.
- **The Practice page**: what to practice next with its positions, then your own positions, new ones, and master games, each a row with a small board (`js/practice-view.js`). The move of the day is there too.
- **You** is one page with five tabs. *Overview* (`js/you-view.js`) leads with the mistake that cost you the most points, in a week or in all your games, and a button that plays the positions (`js/week.js`); below it are your last six weeks and your ratings. *Habits* is what keeps happening in your games, good and bad, and eight areas next to players of your rating. *Tactics* counts every fork, pin and mate you found, missed or allowed, and *Does practice carry over?* compares how often you found each tactic you practiced before you started and since (`js/carry-over.js`): it needs 8 chances on each side, and calls a change a change only when luck would rarely make one that big. *Openings* scores each opening. *Clock* (`js/clock.js`) reads the clock times in your games: which big mistakes were rushed, which came in time trouble, and where time went on easy moves. Games imported before clock times were kept are looked up once.
- **Settings**, in five groups: moves a day and what a hint gives away (`js/prefs.js`), light or dark, the site's colors, the board (six, the rest behind *More boards*) and the pieces (`js/theme.js`), adding the site to a phone's home screen, where it opens full screen (`manifest.webmanifest`, `js/app-install.js`), the account, linked usernames, backup and start over.

**One look.** The text sizes and the colors have names at the top of `css/app.css`: nine sizes, none under 13px, and about 40 colors besides the site's color themes and boards. Nothing else in the file spells out a size or a color, and `test/you.test.mjs` checks it. The two fonts (Zalando Sans, SIL Open Font License) come with the site, in `fonts/`.

**The page is the evaluation bar.** Behind a board the page is split into a white and a black part, as tall as each side's winning chances, with your chance written on the edge (`js/winbar.js`). While you solve a puzzle it rests in the middle, so it doesn't give away who is better. A wrong move swings it down to what that move leaves (98% to 15%) before the piece goes back, and the last right move brings it up.

## How hard a puzzle is

Lichess's puzzles come with ratings earned from solvers. For the rest, `js/difficulty.js` estimates one from the position, its answer and the rating of the player who missed it. The weights are fitted to about 5,100 of Lichess's puzzles, and the estimate is off by about 300 points on average, so in your puzzle rating (`js/rating.js`) an estimated puzzle counts for less than a measured one. To make both again (Lichess releases its puzzles under CC0):

```sh
node tools/build-level-puzzles.mjs download /tmp/puzzles   # about 10 minutes
node tools/build-level-puzzles.mjs build /tmp/puzzles      # data/level-puzzles.json
node tools/calibrate-difficulty.mjs /tmp/puzzles           # prints WEIGHTS for js/difficulty.js
```

## Study your puzzles on Lichess or Chess.com

**Your puzzles**, under Practice, can save your puzzles as a PGN file (or copy it), for your own games, one kind of puzzle, master games, or everything. Each puzzle is one game in the file: it starts at the position before your move, the best line is the main line, and the move you played is a side line with both moves' winning chances in comments.

- **Lichess**: create a study at lichess.org/study, choose *Add chapter*, then the *PGN* tab, and paste or upload. Each puzzle becomes a chapter. A study holds 64 chapters, so bigger sets are offered in parts of 64.
- **Chess.com**: paste a puzzle's PGN into the analysis board (*Load PGN*), or add the file to a collection in your Chess.com Library.

Once you have solved a puzzle, its card also links straight to that position on the Lichess and Chess.com analysis boards, and can copy that one puzzle's PGN. The code is in `js/export.js`.

## Going through a game

The **Games** page gives any one game a free, full Stockfish analysis. Games from the Chess.com and Lichess accounts you have connected are listed by themselves. Pick one and step through it:

- the **page as the evaluation bar** and a **graph** of White's winning chances through the game, like Lichess's (point at it for the move and score, click to jump);
- every move **graded** like Chess.com's game review: book, brilliant, only good move, best, excellent, good, inaccuracy, mistake, miss or blunder. The cutoffs are Chess.com's published expected-points ranges (best 0, excellent up to 2 points of winning chances, good 5, inaccuracy 10, mistake 20, blunder beyond). Book moves come from Chess.com's opening link in the PGN (or Lichess's opening length), and from the site's own opening book: [Lichess's list of named openings](https://github.com/lichess-org/chess-openings) (CC0), looked up by position in `js/opening-book.js`. `tools/build-openings.mjs` makes `data/openings/book.json` from it, and the idea of each common opening is in `js/opening-ideas.js`. Where a game leaves the book, the page gives the plan for your side, and it explains well-known opening mistakes (see "What the studies teach"). A miss hands back what the opponent's last move gave away (a mistake or worse), or lets a winning position slip. Brilliant is a sound sacrifice (best or nearly best, at least 2 pawns of material given up, not already completely winning). Captures are never the "only good move" (`gradeMove` in `js/review.js`);
- a **Chess.com-style estimate** of accuracy, shown under the main number when neither site has its own, calibrated against Chess.com. Chess.com's formula isn't public, so the settings (`ACCURACY` in `js/review.js`) were fitted to the accuracies Chess.com gave 307 real games: each move scores 100·e^(−0.1 × winning chances lost) on a flatter winning-chances curve, combined with a 0.25 power mean so bad moves weigh more. On those games it lands within about 3.4 points of Chess.com on average (half of them within 3), where the plain Lichess average was 11 points too high;
- **which accuracy is shown**: Chess.com's own number when the game has been through Chess.com's Game Review, or Lichess's own number when the game has Lichess's server analysis. Both come with the game download, and when a game is opened without one, the site looks it up again in case it was analyzed there since (`chessComAccuracies` and `lichessGameStats` in `js/importers.js`). Otherwise it is **Lichess's open formula** on our analysis, ported from Lichess's source (`AccuracyPercent.scala`): a mean of a volatility-weighted mean and a harmonic mean of the move accuracies. Every tile is labeled with where its number came from;
- **average centipawn loss (ACPL)** for both players in every analysis: Lichess's own number when the game has one, else Lichess's method (`AccuracyCP.scala`: scores capped at ±1000, mates count as the cap, each move's loss never below 0, averaged and rounded);
- **performance rating** for both players, Lichess's formula for one game (as its arenas use, `TournamentApi.performanceOf`): the opponent's rating, plus 500 for a win, minus 500 for a loss, the same for a draw;
- the **best move as an arrow**, the best line, and for a mistake the move played next to the better one;
- **your own lines**: move a piece and Stockfish evaluates the new position.

Your missed wins and blunders in that game become puzzles, with the same ids and rules as the import, and you can solve them right on the board. Solve one cleanly and it counts as solved, so it leaves the Puzzles queue and shows under Solved in Your puzzles. The last 12 analyzed games are kept, so reopening one is instant. The code is in `js/review.js` (grading, pure) and `js/review-view.js` (the page).

## Master games

The **Master games** page is its own place to learn from famous games, apart from your puzzles and with no schedule. Pick a game (one menu narrows them to Morphy, Anderssen, Fischer, Tal, Nezhmetdinov, Karpov, Kasparov and others), and it stops at each turning point so you can find the move the master played. The game move is the answer, and any other move that mates on the spot counts too. Afterwards a short note explains the idea. The page remembers which moments you found (`js/study.js`, its own localStorage key).

There are 19 famous games with 44 moments, in `js/masters.js`.

### Games from top events

Next to the famous games, each top event is in the same menu at the top of the Masters page: a library of decisive classical games from top events (World Championship 2024, the Candidates and Women's Candidates 2024 and 2026, Tata Steel, Norway Chess, the Sinquefield Cup and the World Cup). The games come from [Lichess broadcasts](https://lichess.org/broadcast), which Lichess releases under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Stockfish found each game's moments ahead of time, so the site never analyzes them: each event is one small JSON file in `data/masters/`, downloaded only when it is opened, and the gallery shows 24 cards at a time. The player search looks through every event (downloading them all on the first search) and the famous games.

To rebuild the library or add an event, add its Lichess broadcast id to `EVENTS` in `tools/build-master-library.mjs` and run `node tools/build-master-library.mjs [event ids]` (a few seconds a game). It keeps decisive classical games of 30 plies or more, leaves out rapid, blitz, armageddon and playoff games, and keeps up to four moments a game.

 Under "Add more games" you can also add a top player's online games or any PGN: Stockfish picks the moments where one move keeps a clear advantage (at least 65% winning chances) and the next-best move is at least 20 points worse, or where the move starts a mate in five or fewer (`MASTER_DEFAULTS` in `js/analyzer.js`).

## Unfinished wins

The **Unfinished wins** page under Practice collects every game where your winning chances reached 80% and you lost or drew. Each one opens at the last position where the win was still there, and you play it against Stockfish until you win it: by checkmate, or by still having at least a 95% chance after 10 moves. You can take back moves and start over. New imports save the position with the game. Games imported before that use their puzzles, or are looked up on Chess.com or Lichess when the page opens, 20 at a time.

## Spot the threat

The **Spot the threat** page under Practice collects the mistakes where your opponent was already threatening something before you moved, and your move let it happen. You play the opponent's move first, then your own answer to it. The background stays neutral until your last move is played.

`js/threat.js` finds them. Stockfish looks at the position before your move as if it were the opponent's turn. Their best move counts as a threat when it mates or wins something, costs you at least 20 points of winning chances, and was still there after the move you played. Any other move that is just as strong has to be a threat too, and is accepted as an answer. In 100 mistakes from 48 club games on Lichess, 16 had one. New imports save the threat with the puzzle; very large imports and older puzzles are looked at while the page's list is open. Asking to be shown the move keeps the position on the list.

## Endgames

The **Endgames** page has 13 classic endgame positions to play out against Stockfish, in four groups: the basic checkmates (queen, two rooks, rook, two bishops, bishop and knight), pawn endings (king in front, the opposition, stopping the pawn, the breakthrough), rook endings (Lucena and Philidor) and tricks (the wrong bishop, queen against a pawn on the seventh).

Each position has a goal: **checkmate the computer**, **make a queen and keep it** (you queen, and the computer can't win it back on its reply), or **hold the draw** (reach a drawn result, or last 15 moves without Stockfish thinking it is winning). Hints and take backs are always there; finishing without them earns three stars, with one or two of them two stars, and with more one star. The page keeps your best stars and fewest moves, in its own localStorage key, and nothing else: no schedule and no due dates. The computer plays at full strength by default, or "Relaxed" for an easier opponent.

Positions, goals and scoring are in `js/endgames.js`; the page is `js/endgames-view.js`. The tests check every position with Stockfish and play several of them out move by move.

## Opening results

The **Opening results** page groups every imported game by opening (or by variation) and color, and shows:

- your score with each opening, and which ones you do best and worst with;
- your **winning chances after move 15** (Stockfish's evaluation once both sides have played 15 moves, on the Lichess win-chance scale, where 50% is level), plus a move-by-move chart of your average winning chances;
- **why**: how often you came out of the opening better or worse, how often you converted a good position, and what decided each loss (worse out of the opening, an early mistake, a mistake after move 15, the clock, or a slow slide). Mistakes you repeated in the same position are called out, with buttons to practice them.

- **what to play for** with your color, and up to four **well-known mistakes** in that opening to avoid or punish, with links to the studies they come from. A mistake that would answer one of your unsolved puzzles is left out.

### What masters play here

For a position from the opening, a small table shows the moves masters choose, how often, and how those games ended for White and Black (`js/master-moves.js`, `js/master-table.js`). It is on Opening results, under a game's opening moves on the Games page, and in Opening practice. It never shows a position that one of your unsolved puzzles asks about.

A **master** here is a player rated 2300 or higher, which is the rating the FIDE Master title takes, and both players must be. The games come from [Lichess broadcasts](https://database.lichess.org/#broadcasts): finished standard and rapid games, no blitz. The first 16 moves are counted by position, and a position is kept when at least 8 games reached it (`RULES`). The result, `data/openings/masters.json`, ships with the site, so nothing is asked of any server while you look around. To rebuild it, see the top of `tools/build-master-moves.mjs`.

### Opening practice

The **Opening practice** page (`js/opening-practice.js`, `js/opening-practice-view.js`) plays one of your own openings against the replies masters choose most, in the proportion they choose them. When your move is not one masters play, the coach stops, says why and what it costs, and you try again or ask to see their moves. When the book ends, it says how many of your moves were masters' moves and what to play for next. *Look around* walks through the positions without being asked for a move.

As you play, the page says **how many master games you are still following** and names up to three of them, each a link that opens the game at that position. Games played at the board with an hour or more for each player come first, then the highest rated players (`js/master-games.js`). The names are in 256 small files in `data/openings/games/`, about 45 KB each, and only the file with the position on the board is loaded. In a position that one of your unsolved puzzles asks about, the games are counted but not named.

### A whole master game on the site

A game named in Opening practice, and every game on the Master games page, opens on its own page (`js/game-view.js`, addresses `#game/...`): the board, every move in a list, the winning chances as the page behind the board and as a graph, and the arrow keys, Home and End. Play a move of your own to try an idea against Stockfish, then go back to the game. Back leads to the position you came from. The moves of a broadcast game come from Lichess when you open it (its public study address, no sign-in), with its score after each move; the famous games and the library are stored on the site.

### What the studies teach

### Opening lessons

**Every opening in Opening practice** has lessons that teach its theory by having you play it: the Italian Game, Ruy Lopez, Queen's Gambit, London System and English Opening for White, and the Sicilian, French, Caro-Kann, King's Indian and Queen's Gambit Declined for Black. The rules are in `js/opening-lessons.js`, the texts in `js/lessons-*.js` (one file for each opening, loaded only on this page), and the page in `js/lesson-view.js`. The opening on top of the page is the one you have begun, else the one you play most.

You pick a setup by its picture. The easiest one is big and says **Start here**. You get a plan: the first moves, the setup, and what the other side can do instead, the most common first. The bars show how many master games go that way when you play that setup.

In a lesson the other side moves, the page says what they want and what to look for, and you find the move on the board. Then it says what your move did, with arrows. Hint marks the piece, and Show me plays the move. A wrong move stays on the board while the page says what it costs and what the best answer is. Another good move is never called wrong: the page says how often masters play it, and that this lesson goes another way. Next to the board are the moves so far, the other side's other tries (each a short lesson of its own) and the master games you are following. At the end you play the lesson from memory, without the ideas.

The words are our own. A lesson names the studies by titled players, or the Wikipedia page, that teach the same line. Where there is none, it rests on the master games and Stockfish alone. `test/opening-lessons.test.mjs` replays every line: every position was reached in at least 8 master games (except the last moves of a few lines, which are marked `rare`), and every piece the words place on a square is there. `test/lessons-engine-*.test.mjs` check that Stockfish sees none of your moves costing more than 6 points of winning chances.

To add an opening, add it to `OPENINGS` in `js/opening-lessons.js`, and its text to `js/lesson-texts.js`. The first setup in a text is the one to start with.

The plans and mistakes in `js/opening-theory.js` come from Lichess studies by titled players (titles checked on their Lichess profiles), written in our own words with every study credited. `test/opening-theory.test.mjs` replays each mistake and has Stockfish confirm that it costs at least 10 points of winning chances. The same reading showed what strong players explain about quiet moves, such as pawn breaks, preparing a central push, room for a bishop, files for the rooks and clearing the way to castle. The coach now names those too (`planFacts` in `js/coach.js`).

Opening names come from Chess.com's and Lichess's own opening data. Games analyzed before this page existed are checked once more on the next import, to fill it in.

## Core strengths and weaknesses

The **Habits** tab of You looks across all your analyzed games for the patterns behind your mistakes and ranks them by how many games they affect. The top three are your core weaknesses; each says how often it happened, gives one piece of advice, and has a button to practice exactly those puzzles. It looks for:

- **tactics you missed or walked into**: knight forks, other forks, pins, skewers, discovered attacks and checks, checkmates, back-rank mates, free (hanging) pieces and promotions. Each puzzle's best line is checked for the tactic you missed, and the opponent's best reply for the one your move allowed (`js/motifs.js`);
- **trouble out of the opening**: a blunder by move 15, or already worse at move 15;
- **letting winning positions slip**, **endgame mistakes**, **losing on time**, **missing the key quiet move**, a **weaker color**, and **more mistakes in one time control**.

**Core strengths** sit beside them, ranked the same way (`js/strengths.js`, thresholds in `STRENGTH_RULES`):

- **punishing mistakes**: every time the opponent's move handed you a winning position (a jump of 20+ points to 70%+), the analysis notes whether you kept it, and names the tactic you played (`chancesTaken` in `js/analyzer.js`);
- **finding a tactic** (knight forks, pins, free pieces, mates, ...) at least 3 times and at least 3 times in 4;
- **good openings**, **your best opening** (by score, with its color), **no early blunders**, **converting winning positions**, **fighting back** from bad positions, **clean games** with no big mistake, a **strong color**, **your strongest time control**, **good clock handling** and **keeping your pieces safe**;
- **beating stronger players** (opponents rated 100+ above you; ratings are saved from Chess.com, Lichess or PGN Elo tags), **steady in endgames** (few big mistakes once few pieces are left), **finishing with checkmate**, **quick wins** (25 moves or fewer), **improving** (your last 10 games against the 10 before), **hard to trick** (rarely walking into forks, pins, skewers or discoveries), **solid in quiet positions** and a **sharp tactical eye** (all named tactics together);
- when fewer than three strengths qualify, your **better color** is shown anyway, so there is always something to build on.

The *Tactics* tab has a table of every tactic pattern: found, missed and allowed. Weakness thresholds are in `RULES` in `js/weaknesses.js`.

To turn the report into training:

- **Trends**: each weakness says whether it is improving, getting worse or unchanged, comparing your most recent third of games with the ones before.
- **Your skill profile**: the eight areas a coach looks at (tactical vision, safety, openings, positional play, endgames, converting, defense, clock management), each rated out of 100 against players of your own rating, the way Aimchess frames it. 50 is typical for your rating, 70 is better than about 70% of those players, and under 40 needs work. See "How the skill ratings work" below. The ratings are one vector (`skillProfile().vector` in `js/skills.js`). Games analyzed before the skill records were kept count only in part, and are checked once more on the next import.

### How the skill ratings work

Each import saves a small skill record with every game (`js/skill-stats.js`), from the winning chances in every position, both players' clocks and the result:

| Area | What is measured |
| --- | --- |
| Tactics | When the opponent's move cost them 20 points of winning chances or more, how much of it you kept with your reply |
| Safety | Serious slips (10 points or more) per move, in games not yet decided |
| Openings | Your winning chances after move 15, or at the end of a shorter game |
| Positional | Winning chances lost per move in balanced positions with pieces on the board, at most 10 a move |
| Endgames | Points scored in endgames, against what the position was worth when the endgame began |
| Converting | Points scored in games where you reached 80% winning chances |
| Defense | Points scored in games where you fell to 20% |
| Clock | Your average lead on the clock, less half the winning chances you still had whenever you lost on time |

`js/skill-score.js` then compares you with your peers. For each game it works out what is typical for your rating, the speed, the opponent's rating, your color and how deep the import searched. The typical values (`js/skill-peers.js`) were measured with the same code on several thousand rated Lichess games; Chess.com ratings are placed on the Lichess scale with published comparison tables. A few games are mostly luck, so every rating starts at 50 and moves away from it only as far as the number of games supports; until your games carry 30% of the weight it is marked as an early estimate.

To measure the typical values again, run `tools/calibrate-skills.mjs` (its header says how). That is needed after any change to `js/skill-stats.js`.

## How puzzles are chosen

The **How it works** page explains, in plain words, which moves become puzzles, the three kinds and their thresholds, what you must find, the order puzzles come in and the review schedule. Its numbers are read from the analyzer's settings (`js/how.js`), so it stays in step with the code.

## Sign in and linked accounts

**Everyone can play; only your own games can be added.** Without an account, visitors can play the opening position, other players' puzzles, Masters, Endgames, Survival and the basic puzzles. Adding games takes an account (email and password) with at least one Chess.com or Lichess account the player has **proved is theirs**. Another player's username and pasted PGNs are not accepted, because neither shows whose games they are. (Masters is separate: adding a top player's games to study there still works, and they never count as yours.) The rule is in `js/connect.js`.

How an account is proved, always checked in the database (`supabase/connect.sql`) and never just in the page:

- **Lichess**: the player signs in on lichess.org and comes back (OAuth with PKCE, no permissions asked for; Lichess needs no registration for this). The database trades in the one-time code, asks Lichess whose it is and throws the key away.
- **Chess.com**: signing in with Chess.com needs [their approval](https://www.chess.com/blog/CHESScom/chess-com-oauth-login-connected-board-application), so the player pastes a short code into the *Location* field of their Chess.com profile, and the database looks for it there. Each code only works for the player it was made for. They can remove it afterwards. Chess.com publishes profile changes late (up to 12 hours by its own rule) and keeps handing out the copy made for the last look, so the site never looks before the player says the code is saved, then looks again every minute and on each visit.

A first visit opens on a position to play: White can mate in two (`js/first-puzzle.js`). Then come three steps (`js/account-view.js`): create an account, connect Chess.com or Lichess, and import the first games, with the puzzles showing up as they are found. After that **Settings** is in the top corner: how you train, light or dark (`js/theme.js`), the account, connected chess accounts, automatic imports, backup, start over, and deleting the account.

Each time the site opens, it downloads the games played since the last check (the newest 25 the first time, then up to 50 new ones), has Stockfish analyze them in the background and adds their puzzles. Games already analyzed are skipped, and an account is not checked again within 10 minutes. The checks are in `js/accounts.js`.

People from before this rule keep everything: puzzles from a typed username still play, and an account with nothing connected still opens and saves. New games wait until an account is connected.

Signed in, their puzzles, progress, games, linked accounts and review days are saved to their account in the site's Supabase project and follow them to any device; each row can only be read or changed by its owner. Changes go up a few seconds after they happen; on another device the newer copy of each puzzle wins. Signing out saves the last changes and empties that browser. Signed out, puzzles are kept in the browser only. The code is `js/cloud.js` (Supabase's Auth and REST APIs, no library).

To turn on sign-in (same Supabase project as the move of the day, about five minutes):

1. Open **SQL Editor**, paste `supabase/accounts.sql` and run it. It makes three tables (`user_puzzles`, `user_games`, `user_profiles`) that only the signed-in owner of a row can see or change, and the function behind *Delete my account*. It also keeps, out of everyone's reach, whose account each newly shared puzzle came from (`shared_puzzle_owners`), so deleting an account deletes the puzzles it shared too. Puzzles shared while signed out, or before this was run, have no owner and stay. Run `supabase/setup.sql` first. Running it again is safe; until the current version has been run, deleting an account says it is not turned on yet and deletes nothing.
2. Open **Authentication → Sign In / Providers → Email**. Keep Email turned on, and turn **Confirm email** off. Supabase's built-in email only reaches the project's own team, so with it on, other players would never get their confirmation email. To have every email address proved as well, set up your own email service under **Authentication → Emails → SMTP Settings**, then turn **Confirm email** on: the site already handles the confirmation link.
3. Paste `supabase/connect.sql` into the **SQL Editor** and run it. It must end with **ok** under both Chess.com and Lichess: that is this database reaching the two sites. If the site's address changes, change it in `private.site_address()` there too, or Lichess will refuse. Running it again is safe. Until it is run, nobody can connect an account, so nobody can add games.
4. Open **Authentication → URL Configuration** and set **Site URL** to the site's address (for GitHub Pages, `https://<user>.github.io/chess-tactics-trainer/`).
5. Paste `supabase/recovery.sql` into the **SQL Editor** and run it. It must end with **ready**. Running it again is safe, and keys already given out keep working. Until it is run, accounts are created without a key, and *Forgot your password?* says keys are not turned on yet.

Until step 1 is done, signing in works but saving says the account tables are not set up yet.

A player who forgets their password chooses a new one with their **recovery key**, so no email service is needed. The key is shown once, when the account is created; **Settings** makes a new one, also for accounts from before there were keys. Using a key signs the player's other devices out and gives them the next key. The database keeps only a fingerprint of each key. If someone has lost both, and you are sure it is them, run `select private.recovery_key_for('their@email.com');` in the **SQL Editor** and send them the key it prints.

## Move of the day

The Practice page shows a move of the day that every player sees. It comes only from positions players have shared from their own imported games (never the built-in master games, and not just your own games), and only flashy or hard-to-spot moves are featured (`standout()` in `js/daily.js`):

- **Sacrifice**: the first move gives up material, and it still wins.
- **Mate in N**: a forced mate in two or more. A mate in one never counts.
- **Underpromotion**: promoting to a rook, bishop or knight.
- **Quiet move, fork or combination**: only when it turns the game into a win (at least 70% winning chances) and is at least 30 points better than what was played, so the player missed it. A quiet move has no check, capture or promotion. A fork has to be played out over several moves, and a combination can't start with a capture.

A plain capture, a simple check or a one-move tactic is never featured. Each day at 7:00 AM Eastern Time (New York, daylight saving time included) every player gets the same new pick: the site picks the most interesting standout move (see `interest()`) that no earlier day has shown. Once every one has been shown, a new round starts. Positions shared after 7:00 AM join the running the next day.

Every puzzle from a player's own games is shared by itself, after an import, a background check and each visit to Today (`shareNew()` in `js/app.js`); there is nothing to turn on. It takes a connected chess account (the database refuses anyone else). Puzzles imported earlier go up the same way, except any from before December 22, 2026, and any a player imported while they had turned off the box there used to be. The position, the answer, both players' names, ratings and titles, the time control and the site are shared, so the player gets the credit (ratings show once the puzzle is solved); dates and game links are not. One puzzle of each day's set on Today comes from another player (`todaySet()` in `js/today.js`), and *Everyone* on Puzzles has them all. The name columns came later: run `supabase/setup.sql` again on a table made before them. Until then the names travel as tags in the `themes` column (themes are always worked out again on reading, so nothing else uses it). Once it is run, players' browsers also fill in the names on puzzles they shared before names were kept (only on rows with no names). The pick favors positions shared with names. Every shared row is checked in the browser (legal moves, sane values) before it is shown.

The shared puzzles were cleared on December 22, 2026: `SHARED_SINCE` in `js/shared.js` leaves out everything shared before, and `supabase/clear-shared.sql` deletes those rows.

Until a shared database is set up, or while nobody has shared a standout move, there is no move of the day. 

To turn on sharing (free Supabase project, about five minutes):

1. Sign up at supabase.com and create a project (the free plan is enough).
2. Open **SQL Editor**, paste `supabase/setup.sql` and run it. It makes one table that anyone can add to and read, but not change or delete.
3. In **Project Settings → API keys**, copy the project URL and the **publishable** key (or the legacy `anon` key) into `js/config.js`. Both are meant to be public; never paste the secret or `service_role` key.

Note: Supabase pauses free projects after a week with no traffic; the move of the day is hidden until it is woken up in the dashboard.

## Friends

The **Friends** page under You is a friends list and a feed of friends' brilliant moves, each one a puzzle: you get the position and look for the move. It needs an account with a connected Chess.com or Lichess account; everything else on the site works without it.

- **Adding a friend**: by Chess.com or Lichess name. Nothing is shown until they accept, and either of you can end it at any time. A declined request isn't told to the one who asked.
- **What counts as brilliant** (`js/brilliant.js`): the grade on the Games page (a sound sacrifice, close to the best move, in a position that wasn't already won), and on top of that the piece that moved is the one given up, and it still holds after a longer look by Stockfish. So a move marked brilliant on the Games page is sometimes left out. New games are checked as they are imported, and older ones 20 at a time while the Friends page is open.
- **What a friend sees**: your connected names, and for each brilliant move the position, the move, both players' names, ratings and titles, the time control and the date. Only from your own games on accounts you connected. Never your email, the result or a link to the game, or your other puzzles. The database decides this (`private.friends_page` in `supabase/friends.sql`), not the page.

Solving a friend's move doesn't change your puzzle rating, and friends are never ranked or compared.

To turn it on, open **SQL Editor** in the site's Supabase project (after `setup.sql`, `accounts.sql` and `connect.sql`), paste `supabase/friends.sql` and run it. It must end with **ready**. Running it again is safe. Until it is run, the page says friends are not turned on yet and the rest of the site is unchanged.

## Feedback

**Feedback** in the header (a speech bubble on phones, beside the board on Puzzles) sends a short message from any page, signed in or not (`js/feedback.js`). With it go the page, the position on the Train board, the browser and, for a signed-in player, the account; the form says so. If a message can't be sent it stays in the form, with a button to copy it.

To turn it on, open **SQL Editor** in the site's Supabase project (after `setup.sql`), paste `supabase/feedback.sql` and run it. Running it again is safe. Read the messages under **Table Editor → feedback**, newest at the bottom. Nobody can read them with the site's key, at most 100 an hour are accepted, and deleting an account deletes the messages sent from it.

## Community numbers

One line at the bottom of **Today**, labeled *Community stats* (*Community* on phones; `js/community.js`): puzzles solved, puzzles shared, players online and, later, how much players' ratings changed. The database counts (`supabase/community.sql`) and only ever gives out totals.

- **Puzzles solved**: every puzzle solved without help on Puzzles, Your games, Survival and Spot the threat, and the first position, signed in or not. It starts with what was saved in accounts when the file was first run. Solving one again counts again. Endgames and master games are not in it.
- **Shared**: the puzzles from players' own games in the shared table, since the clear of December 22, 2026.
- **Online**: signed-in accounts with the site open, in view and in use (a click, key, touch or mouse move in the last five minutes). An account counts once, on however many devices, and goes as soon as its last page is closed or left (two minutes if the browser never says so). Visitors who are not signed in see the line but are not counted. It shows from two on, because a lone "1" is mostly just you. Which accounts are online is never given out, and is forgotten when they leave.
- **Rating change**: shown once 100 players qualify (`private.players_needed()`). A player qualifies a month after joining, with practice on 4 days and 30 games at one speed on one site in that month, and 5 games at that speed in the 90 days before. The last 5 ratings before are compared with the last 5 of the month. Everyone who qualifies counts, up or down, and the line says what happened, not that the site caused it. On phones there is one row, so this part is left out.

A copy of the site on your own machine (localhost), such as a test run, is never counted and shows no line. To see it there, set `tactics-trainer.count-here` to `1` in the browser's local storage; that copy then counts.

To turn it on, open **SQL Editor** in the site's Supabase project (after `setup.sql`, `accounts.sql` and `connect.sql`), paste `supabase/community.sql` and run it. It must end with **ready**. Running it again is safe and keeps the count. Until it is run there is no line, and nothing else changes. The site's key is public, so at most 5000 solved puzzles are counted an hour; raise it in the file if the site gets that busy.

## Run it

It is a static site, so any static host works (GitHub Pages included). To run it locally:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` straight from disk will not work, because browsers block modules and workers on `file://` pages.

### Fresh files after an update

GitHub Pages lets browsers keep a file for 10 minutes. Right after an update, a browser could run the new page with an old cached script, and one such mix once crashed the whole site. So `index.html` asks for every script and the style sheet by a version made from the file's contents (`js/app.js?v=1a2b3c4d`), through an import map for the modules: a changed file gets an address no cache holds. After changing anything in `js/` or `css/app.css`, run `node tools/versions.mjs`; `test/versions.test.mjs` fails until you do. On top of that, `js/app.js` starts each page on its own, so if one fails to start the others still work.

## 500 games in five minutes

An import takes at most your newest **500** games (some players have tens of thousands, far more than is useful to study at once). Pick 500 and leave Analysis on **Auto: 5 minutes or less**. Three things make that possible:

- **A quick screen first.** Stockfish takes one small look at every position of the game. Only your moves where that look shows a drop in winning chances, or where it preferred a check, capture or promotion, get the full two-line check. Most moves need nothing more, so a game takes a fraction of the time.
- **Phones**: board sizes come from the part of the screen Safari leaves free (`svh`), so the board, whose move it is and the buttons fit without scrolling, clear of the notch and the home indicator. The strip around the clock takes the color the page starts with (`followTop` in `js/theme.js`).
- **Several engines at once.** One Stockfish per processor core (leaving one free, up to eight; fewer on low-memory phones) analyzes games side by side.
- **Pacing.** The import measures how fast your computer is going and picks the depth so the whole batch finishes within the setting's time limit: a handful of games get that setting's deepest check, hundreds get a lighter one. Newest games go first.

Downloads stream in while analysis runs (for imports over 100 games, Chess.com months arrive four at a time; Lichess games as they are sent, with Lichess's own evaluations used where you had a game analyzed there). On a 4-core test machine (three engines), 500 games finished in under five minutes; the old one-engine, full-check analysis would have taken over an hour and a half.

Each Analysis setting has a time limit, and a longer one buys a deeper look (`MODES` in `js/batch.js`):

| Setting | Time limit | Deepest check it uses |
| --- | --- | --- |
| Quick | 2 minutes or less | quick screen, depth 10 on flagged moves |
| Auto (default) | 5 minutes or less | screen, depth 14 on flagged moves |
| Standard | 10 minutes or less | bigger screen, depth 16 on flagged moves |
| Deep | 20 minutes or less | every move checked fully at depth 16 |

With many games, every setting steps down to lighter checks to stay inside its limit.

## How the analysis works

For each of your moves (from move 5 on), Stockfish evaluates the position before the move with its two best lines and the position after your move. Evaluations become winning chances with the same curve Lichess uses, and the drop between the best move and your move decides the category. Thresholds live in `DEFAULTS` in `js/analyzer.js`.

Every puzzle found then gets a **second, longer look** (`confirmPuzzle`, 100,000 to 400,000 positions per search depending on the setting): the position before the move, after the move played, and where the solution ends. A light first check can miss the opponent's answer to the "best" move; if the solution doesn't hold up, the puzzle is dropped. And a puzzle is **only shown if solving it leaves you with at least 35% winning chances** (`solvedAtLeast`, about 1.7 pawns down or better). Mistakes in positions worse than that stay saved, because the reports on your play count them, but they never appear as puzzles (`isPlayable`).

Missed-win puzzles follow the engine's line while it stays forcing (checks, captures, promotions, or a forced mate), so some ask for several moves. If you find a different move that is just as good, the app checks it with Stockfish and accepts it.

## Tests

```sh
node --test test/*.test.mjs          # all unit tests (analysis with the real engine, importers, opening report)
node test/e2e.mjs                    # full browser run (needs Playwright and Chrome)
node test/e2e-openings.mjs           # Openings page in the browser
node test/e2e-lines.mjs              # What masters play here, and practicing an opening against their replies
node test/e2e-learn.mjs              # Opening lessons: pick a setup, find its moves, sidelines, from memory, phones
node test/e2e-learn-all.mjs          # Opening lessons of the other nine openings: every lesson to its end, every move on a phone
node test/e2e-game.mjs               # A master game played through on the site: from Opening practice and Master games, back again, no connection, phones
node test/e2e-history.mjs            # big import in the browser (GAMES=500 to time the full 500)
node test/e2e-weaknesses.mjs         # Weaknesses and How it works pages in the browser
node test/e2e-daily.mjs              # Move of the day, with a mocked shared database
node test/e2e-analysis.mjs           # Games page: grade a game, solve the puzzle it finds
node test/e2e-today.mjs              # today's set from start to finish, and how you train (Settings)
node test/e2e-finish.mjs             # Unfinished wins: play a winning position you let slip until you win it
node test/e2e-clock.mjs              # Clock management: rushed mistakes, time trouble, older games
node test/e2e-threats.mjs            # Spot the threat: find the opponent's move, then your answer
node test/e2e-lessons.mjs            # Why not?, Play it out, Your week, adding the site to a phone
node test/e2e-sharing.mjs            # your puzzles go to other players by themselves, with the names, and one a day is another player's (mocked database), phones
node test/e2e-share.mjs              # Share on a finished puzzle, and the link opened by a friend
node test/e2e-menu.mjs               # the Practice menu and the one under your name: mouse, keyboard, phones, every page in them
node test/e2e-looks.mjs              # Settings: site colors, boards and pieces
node test/e2e-feedback.mjs           # the Feedback button: sending, failing, phones (mocked database)
node test/e2e-community.mjs          # the community numbers on Today: shown, counted, not turned on, phones (mocked database)
node test/e2e-friends.mjs            # Friends: ask, accept, solve a friend's brilliant move, remove (mocked database)
node test/e2e-password.mjs           # the recovery key: shown with a new account, a new password with it, a new one from Settings
node test/e2e-feel.mjs               # the first position to play, sliding pieces, sounds, arrows, the end of the set
```

## Code

| Path | What it does |
| --- | --- |
| `js/importers.js` | Chess.com and Lichess game download, plus pasted PGN |
| `js/analyzer.js` | Finds and classifies puzzle moments, builds solutions and theme tags |
| `js/uci.js`, `js/engine.js` | Talks to Stockfish over UCI in Web Workers |
| `js/batch.js` | Runs several engines over a game queue and paces the depth to the five-minute goal |
| `js/board.js` | Click or drag chessboard, with arrows |
| `js/glide.js`, `js/sound.js` | Which pieces slide after a move; the short sounds and the speaker button (M turns them off and on) |
| `js/coach-links.js` | The coach's words with their moves as buttons, and the arrows for its tactic |
| `js/first-puzzle.js`, `js/set-end.js`, `js/empty.js` | The first visit's position, the end of today's set, and pages with nothing to show yet |
| `js/opening-theory.js` | Plans and well-known mistakes by opening, with the studies they come from |
| `js/openings.js` | Opening names, results, scores, move-15 chances and the "why" findings |
| `js/openings-view.js` | The Openings screen and its chart |
| `js/master-moves.js`, `js/master-table.js`, `js/master-games.js`, `data/openings/`, `tools/build-master-moves.mjs` | What masters play here: which games count, the moves by position, the table, the data and the script that builds it |
| `js/opening-practice.js`, `js/opening-practice-view.js` | Opening practice: your openings against the replies masters choose |
| `js/opening-lessons.js`, `js/lesson-texts.js`, `js/lessons-*.js`, `js/lesson-view.js` | Opening lessons: picking a setup of an opening, finding its moves, its sidelines, and playing it from memory |
| `js/game-view.js` | A whole master game, move by move |
| `js/export.js` | PGN export and Lichess / Chess.com analysis links |
| `js/motifs.js` | Names the tactic in a move: forks, pins, skewers, discoveries, mates, free pieces |
| `js/weaknesses.js`, `js/strengths.js`, `js/skills.js`, `js/weaknesses-view.js` | Core weaknesses and strengths, and their screen |
| `js/how.js` | The How it works page, built from the analyzer's settings |
| `js/daily.js` | Move of the day: interest score, daily pick, what is shared and the checks on shared rows |
| `js/shared.js`, `js/config.js`, `supabase/setup.sql` | The shared puzzle table (Supabase REST) and its setup |
| `js/feedback.js`, `supabase/feedback.sql` | The Feedback button and form, and the table messages go to |
| `js/community.js`, `supabase/community.sql` | The community numbers at the bottom of Today, and who counts them |
| `js/brilliant.js` | Finds the brilliant moves in your games |
| `js/friends.js`, `js/friends-view.js`, `supabase/friends.sql` | The Friends page: its wording and checks, its screen, and who can see what |
| `js/store.js` | Saved puzzles, analyzed games and review schedule |
| `js/session.js` | The daily session: which threat and endgame come after today's moves, where you are in it, and its wording |
| `js/today.js`, `js/prefs.js` | Today's set: what is picked, how it went and its wording; the training choices in Settings |
| `js/game-graph.js` | A game as one graph, the way Lichess draws it, with a dot at the move that cost the most |
| `js/practice-view.js`, `js/profile-view.js` | The Practice and You pages |
| `js/app.js` | The Today, Train, Import and Your puzzles screens |
| `js/scorecard.js`, `js/scorecard-view.js` | The Tactics scorecard (under Practice): each tactic found, missed and allowed, spot rates and what to practice first |
| `js/masters.js`, `js/study.js`, `js/masters-view.js` | Famous games, the find-the-move logic and progress, and the Masters page |
| `js/master-library.js`, `data/masters/`, `tools/build-master-library.mjs` | Games from top events: loading them one event at a time, the data, and the script that builds it |

## Looks

Five site themes, 17 boards and six piece sets, at the end of `css/app.css` ("Colors, boards and pieces") and listed in `js/theme.js`. A theme is a light side, a dark side, their grays, a board and one accent, which only the main button wears. Write page colors as variables (`--side-b`, `--paper`, `--n-card`, `--n-line`, ...), never as a fixed black, or the themes miss them; `test/looks.test.mjs` checks this and measures every theme's contrast.

The wood, marble and stone boards are pictures made from noise by `tools/board-textures.py`, 32 squares of one color in a file. A board's width is rounded to whole screen pixels per square (`--px`), so squares are equal at Windows' 125% and 150% display scaling too.

## Licenses

Stockfish.js is GPL-3.0 (`engine/Copying.txt`); chess.js is BSD-2-Clause (`js/vendor/LICENSE`). The six piece sets in `img/pieces` are by five artists, under MIT, GPLv2+, CC BY 4.0 and CC0: see `img/pieces/LICENSES.md`. Sets that rule out commercial use were left out.

The master games in `data/masters/` and the counts in `data/openings/masters.json` are made from Lichess broadcasts, and are shared under the same license: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
