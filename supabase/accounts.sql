-- Sign-in and cloud sync: each player's puzzles, games and profile. Paste this into the
-- Supabase SQL editor once (after setup.sql). Running it again is safe.
--
-- Every row belongs to one signed-in player (user_id) and only that player can read, add,
-- change or delete it. Signed-out visitors (the public key on its own) can't see any of it.
-- updated_at is set by the database on every write; the site uses it to download only the
-- rows that changed since its last visit.

create table if not exists public.user_puzzles (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null check (char_length(id) between 1 and 200),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 32000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.user_games (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null check (char_length(id) between 1 and 200),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 64000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- Linked Chess.com and Lichess usernames, settings and the days with a review (for the streak).
create table if not exists public.user_profiles (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 32000),
  updated_at  timestamptz not null default now()
);

create index if not exists user_puzzles_changed on public.user_puzzles (user_id, updated_at);
create index if not exists user_games_changed on public.user_games (user_id, updated_at);

-- The time of every write comes from the database, never from the browser.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch on public.user_puzzles;
create trigger touch before insert or update on public.user_puzzles for each row execute function public.touch_updated_at();
drop trigger if exists touch on public.user_games;
create trigger touch before insert or update on public.user_games for each row execute function public.touch_updated_at();
drop trigger if exists touch on public.user_profiles;
create trigger touch before insert or update on public.user_profiles for each row execute function public.touch_updated_at();

-- Only the signed-in owner of a row can see or change it.
alter table public.user_puzzles enable row level security;
alter table public.user_games enable row level security;
alter table public.user_profiles enable row level security;

drop policy if exists "own rows" on public.user_puzzles;
create policy "own rows" on public.user_puzzles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.user_games;
create policy "own rows" on public.user_games for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.user_profiles;
create policy "own rows" on public.user_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.user_puzzles, public.user_games, public.user_profiles from anon, authenticated;
grant select, insert, update, delete on public.user_puzzles, public.user_games, public.user_profiles to authenticated;

-- Who shared each puzzle in shared_puzzles, so that deleting an account deletes them too.
-- Only the database writes here, from the sign-in of whoever adds the puzzle, and nobody can
-- read it with the site's key: other players can't see who shared a puzzle, or claim one.
-- Puzzles shared while signed out, or before this was set up, have no row here and stay.
create table if not exists public.shared_puzzle_owners (
  puzzle_id   bigint primary key references public.shared_puzzles (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade
);
create index if not exists shared_puzzle_owners_user on public.shared_puzzle_owners (user_id);
alter table public.shared_puzzle_owners enable row level security; -- and no policy: no access
revoke all on public.shared_puzzle_owners from public, anon, authenticated;

create or replace function public.note_shared_by() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.shared_puzzle_owners (puzzle_id, user_id) values (new.id, auth.uid());
  end if;
  return null;
end;
$$;
drop trigger if exists note_shared_by on public.shared_puzzles;
create trigger note_shared_by after insert on public.shared_puzzles for each row execute function public.note_shared_by();

-- When the owner's row goes (their account was deleted), the puzzle goes.
create or replace function public.delete_shared_puzzle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shared_puzzles where id = old.puzzle_id;
  return null;
end;
$$;
drop trigger if exists delete_shared_puzzle on public.shared_puzzle_owners;
create trigger delete_shared_puzzle after delete on public.shared_puzzle_owners for each row execute function public.delete_shared_puzzle();

revoke all on function public.note_shared_by(), public.delete_shared_puzzle() from public, anon, authenticated;

-- "Delete account" in Settings: a signed-in player deletes their own sign-in, and every row
-- above goes with it (on delete cascade), with the puzzles they shared. It takes no arguments, so it can only ever delete
-- the player who calls it.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
