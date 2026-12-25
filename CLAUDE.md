# Working on this repo

- Ben's rule: every update must pass at least 100 test cases before it is pushed or merged. Run the whole suite and report the count:
  ```sh
  node --test test/*.test.mjs   # unit tests (keep this above 100 passing)
  node test/e2e.mjs             # browser run (needs Playwright and Chrome)
  node test/e2e-openings.mjs    # Your openings: the list, and the page each opening has
  node test/e2e-weaknesses.mjs  # Weaknesses and How it works pages
  node test/e2e-daily.mjs       # Move of the day, mocked shared database
  node test/e2e-history.mjs     # big (up to 500 games) import in the browser
  node test/e2e-analysis.mjs    # Games page: grade a game, solve its puzzle
  node test/e2e-account.mjs     # create an account, connect Chess.com (code) and Lichess (sign-in), import, sync, Settings, delete account (mocked Supabase)
  node test/e2e-endgames.mjs    # Endgames page: play a position out against Stockfish
  node test/e2e-lines.mjs       # What masters play here, and practicing an opening against their replies
  node test/e2e-learn.mjs       # Opening lessons: pick a setup of the Sicilian, find its moves, sidelines, from memory, phones
  node test/e2e-learn-all.mjs   # Opening lessons of the other nine openings: every lesson to its end, every move on a phone
  node test/e2e-game.mjs        # a master game played through on the site: from Opening practice and Master games, back again, no connection, phones
  node test/e2e-phone.mjs       # every page at phone size: fits the screen, board and buttons without scrolling, on its side
  node test/e2e-iphone.mjs      # what Ben's iPhone recordings showed: page tops after a game, the bar's edge between lines, long names, the clock on the home screen, one frame on a tapped setup
  node test/e2e-masters-library.mjs  # Master games page: games from top events
  node test/e2e-resilience.mjs  # fresh files after an update; one broken page can't blank the site
  node test/e2e-survival.mjs    # Other players switch on Train, and a Puzzle survival run (mocked shared database)
  node test/e2e-profile.mjs     # You: how the week went, what to work on, the rows to everything else, and Which games count
  node test/e2e-board.mjs       # board: promotion choice, dragging, Train keyboard shortcuts
  node test/e2e-rating.mjs      # your puzzle rating: Train, Today and the chart on Ratings
  node test/e2e-level.mjs       # My level on Train: Lichess puzzles near your rating
  node test/e2e-starter.mjs     # a new visitor gets a real puzzle on Train, and a way on from every empty page
  node test/e2e-own-rating.mjs  # rating on You: another player's old games never count as yours
  node test/e2e-mates.mjs       # solved with another good move: each mate count names its move
  node test/e2e-losing.mjs      # puzzles that stay losing are never shown
  node test/e2e-winbar.mjs      # the page as an evaluation bar: Train, a game on Games, phones
  node test/e2e-import.mjs      # Import: games from the linked accounts, the switch, another player
  node test/e2e-note.mjs        # the note about new games: closed, it stays closed until that check is done, phones
  node test/e2e-today.mjs       # today's set from start to finish, Settings for training, Practice and Puzzles
  node test/e2e-session.mjs     # the daily session: moves, a threat, an endgame, Skip, no games yet, phones
  node test/e2e-start-over.mjs  # Start over: clear every puzzle, five basic ones, undo
  node test/e2e-feel.mjs        # the first position to play, sliding pieces, sounds, arrows, the end of the set, phones
  node test/e2e-lessons.mjs     # Why not?, Play it out, Your week, adding the site to a phone
  node test/e2e-finish.mjs      # Unfinished wins: the games collected, looking up older ones, playing one until it is won, phones
  node test/e2e-threats.mjs     # Spot the threat: the opponent's move, then yours, older puzzles looked up, phones
  node test/e2e-menu.mjs        # the four words, every page under them and the way back: mouse, keyboard, phones
  node test/e2e-looks.mjs       # Settings: site colors, boards and pieces
  node test/e2e-carry-over.mjs  # Does practice carry over: before and since, too few games, the practice log
  node test/e2e-sharing.mjs     # your puzzles go to other players by themselves, with the names, and one a day is another player's (mocked database), phones
  node test/e2e-share.mjs       # Share on a finished puzzle, and the link opened by a friend
  node test/e2e-clock.mjs       # Clock management: rushed mistakes, time trouble, looking up older games, phones
  node test/e2e-feedback.mjs    # Feedback, in Settings: sending a message signed in or out, a failed send, phones
  node test/e2e-community.mjs   # Community numbers on Today: shown, counted, not turned on, phones (mocked database)
  node test/e2e-friends.mjs     # Friends: ask, accept, solve a friend's brilliant move, remove (mocked database), phones
  node test/e2e-layout.mjs      # one layout: the board, the chance, the headline and the buttons in the same place on every practice page, through the daily session, phones
  node test/e2e-password.mjs    # the recovery key: shown with a new account, a new password with it, a new key from Settings, phones
  node test/e2e-simpler.mjs     # Continue on Practice, the opening search, swipes, the top bar and whole-row buttons on a phone
  node test/e2e-design.mjs      # new visitors, the answer after a puzzle, the hint, See the game, your side of a graph, sample reports, dark mode, the finished day never names a missed move, phones
  node test/e2e-repeat.mjs      # the next puzzle on Train: skips and misses never go back and forth between the same two, phones
  node test/database.mjs        # the SQL files on a real PostgreSQL: who can see what, deleting an account (needs PostgreSQL)
  ```
- Add tests for every new feature or fix. Never skip or delete a test to get green.
- Text sizes and colors are the named ones at the top of `css/app.css` (`--t-…`, `--ink`, `--signal`, …). Don't write a size or a color out anywhere else; `test/you.test.mjs` checks.
- It is a static site (GitHub Pages): no build step, plain ES modules in `js/`.
- After changing anything in `js/` or `css/app.css`, run `node tools/versions.mjs`. It stamps each file's version into `index.html` (an import map), so browsers never mix a cached old file with a new page. `test/versions.test.mjs` fails until you do. On a merge conflict in the import map, take either side and run it again.
