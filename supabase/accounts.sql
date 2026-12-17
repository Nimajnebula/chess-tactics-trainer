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
