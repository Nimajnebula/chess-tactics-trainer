-- Move of the day: the shared table. Paste this into the Supabase SQL editor once.
-- Anyone with the site's public key can add a puzzle and read puzzles, nothing else:
-- no updates, no deletes, and the time a puzzle was shared is set by the database.

create table if not exists public.shared_puzzles (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  fen         text not null unique check (char_length(fen) between 20 and 100),
  solution    jsonb not null check (jsonb_typeof(solution) = 'array' and jsonb_array_length(solution) between 1 and 15),
  category    text not null check (category in ('missed_win', 'blunder', 'positional', 'master')),
  themes      jsonb not null default '[]' check (jsonb_typeof(themes) = 'array' and jsonb_array_length(themes) <= 8),
  move_no     int check (move_no between 1 and 500),
  side        text not null check (side in ('w', 'b')),
  last_move   text check (char_length(last_move) <= 5),
  mate        int check (mate between -30 and 30),
  best_win    int check (best_win between 0 and 100),
  played_win  int check (played_win between 0 and 100),
  time_class  text check (char_length(time_class) <= 20)
);

-- The players' names, ratings and titles, the time control and the site, shown with the puzzle
-- (added later: running this file again adds them to a table made before).
alter table public.shared_puzzles add column if not exists white        text check (char_length(white) <= 40);
alter table public.shared_puzzles add column if not exists black        text check (char_length(black) <= 40);
alter table public.shared_puzzles add column if not exists white_elo    int  check (white_elo between 100 and 4000);
alter table public.shared_puzzles add column if not exists black_elo    int  check (black_elo between 100 and 4000);
alter table public.shared_puzzles add column if not exists white_title  text check (char_length(white_title) <= 4);
alter table public.shared_puzzles add column if not exists black_title  text check (char_length(black_title) <= 4);
alter table public.shared_puzzles add column if not exists time_control text check (char_length(time_control) <= 20);
alter table public.shared_puzzles add column if not exists site         text check (site in ('Lichess', 'Chess.com'));

create index if not exists shared_puzzles_created_at on public.shared_puzzles (created_at);

alter table public.shared_puzzles enable row level security;

drop policy if exists "anyone can read" on public.shared_puzzles;
create policy "anyone can read" on public.shared_puzzles for select to anon, authenticated using (true);

drop policy if exists "anyone can add" on public.shared_puzzles;
do $$ begin
  -- Once connect.sql has been run, only players with a connected chess account can add.
  if to_regprocedure('public.has_chess_account()') is null then
    create policy "anyone can add" on public.shared_puzzles for insert to anon, authenticated with check (true);
  end if;
end $$;

-- Only these columns can be written; id and created_at always come from the database.
revoke all on public.shared_puzzles from anon, authenticated;
grant select on public.shared_puzzles to anon, authenticated;
grant insert (fen, solution, category, themes, move_no, side, last_move, mate, best_win, played_win, time_class,
              white, black, white_elo, black_elo, white_title, black_title, time_control, site)
  on public.shared_puzzles to anon, authenticated;

-- Puzzles shared before names were kept: a player's browser may fill in the players' names on
-- a row that has none, and change nothing else (no other column, and never a named row).
drop policy if exists "anyone can name an unnamed puzzle" on public.shared_puzzles;
create policy "anyone can name an unnamed puzzle" on public.shared_puzzles for update to anon, authenticated
  using (white is null and black is null) with check (true);
grant update (white, black, white_elo, black_elo, white_title, black_title, time_control, site)
  on public.shared_puzzles to anon, authenticated;
