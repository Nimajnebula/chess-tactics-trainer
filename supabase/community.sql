-- The community numbers at the bottom of Today: players online, puzzles solved, puzzles shared and,
-- once enough players qualify, how much their ratings changed in their first month. Paste this into
-- the Supabase SQL editor (after setup.sql, accounts.sql and connect.sql). Running it again is
-- safe and keeps the count. The last line prints "ready".
--
-- The site only ever gets totals, never who is online.

-- The signed-in accounts with the site open right now: one row for each open page, so someone with
-- a phone and a computer counts once, and closing one of them does not take them off. A row goes
-- when the page is closed or left, or two minutes after its last call.
create table if not exists public.online_pages (
  user_id  uuid not null references auth.users (id) on delete cascade,
  page     uuid not null,
  seen_at  timestamptz not null default now(),
  primary key (user_id, page)
);
create index if not exists online_pages_seen on public.online_pages (seen_at);
-- The first version counted browsers, signed in or not.
drop table if exists public.site_visitors;

-- One row: every puzzle solved so far, and how many of them in the current hour.
create table if not exists public.site_totals (
  only_row  boolean primary key default true check (only_row),
  solved    bigint not null default 0,
  hour      timestamptz not null default now(),
  in_hour   int not null default 0
);

-- Each player's rating change in their first month, worked out from their saved games. points is
-- empty while they don't qualify. Deleting an account deletes its row.
create table if not exists public.rating_changes (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  points      int,
  checked_at  timestamptz not null default now()
);

-- Only the function below reads or writes these.
alter table public.online_pages enable row level security;
alter table public.site_totals enable row level security;
alter table public.rating_changes enable row level security;
revoke all on public.online_pages, public.site_totals, public.rating_changes from public, anon, authenticated;

-- The count starts with what players solved before it was kept, from the puzzles saved in accounts.
insert into public.site_totals (solved)
  select coalesce(sum(least((data->>'solved')::numeric, 1000)), 0)::bigint
  from public.user_puzzles where jsonb_typeof(data->'solved') = 'number' and (data->>'solved')::numeric > 0
  on conflict do nothing;

-- One player's rating change over their first 30 days here, or null if they don't qualify. It takes:
--   * practice on 4 or more different days of that month,
--   * 30 or more games in that month, at one speed on one site, on an account they proved is theirs,
--   * 5 or more games at that speed in the 90 days before, to know where they started.
-- It compares the average rating of the last 5 games before with the last 5 of the month. With more
-- than one speed, the one they played most counts. Ratings of different sites or speeds are never mixed.
create or replace function private.first_month_change(player uuid) returns int
language sql stable set search_path = '' as $$
  with me as (
    select u.created_at as t0, u.created_at + interval '30 days' as t1 from auth.users u where u.id = player
  ), practice as (
    select count(distinct d.day) as days
    from me, public.user_profiles p
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(p.data->'days') = 'array' then p.data->'days' else '[]'::jsonb end) as d(day)
    where p.user_id = player and d.day between to_char(me.t0, 'YYYY-MM-DD') and to_char(me.t1, 'YYYY-MM-DD')
  ), games as (
    -- Saved games are written by the player's own browser, so nothing in them is trusted to have the right shape.
    select g.id, g.data->>'site' as site, g.data->>'timeClass' as speed,
      case when jsonb_typeof(g.data->'date') = 'number' then (g.data->>'date')::numeric end as played,
      case when jsonb_typeof(g.data->'myRating') = 'number' then (g.data->>'myRating')::numeric end as rating
    from public.user_games g
    join public.chess_connections c on c.user_id = player and lower(c.username) = lower(g.data->>'user')
      and c.site = case g.data->>'site' when 'Chess.com' then 'chesscom' when 'Lichess' then 'lichess' end
    where g.user_id = player and g.data->>'timeClass' in ('bullet', 'blitz', 'rapid', 'classical')
  ), sorted as (
    select site, speed, rating, during, row_number() over (partition by site, speed, during order by played desc, id) as nth,
      count(*) over (partition by site, speed, during) as n
    from (select games.*, played >= extract(epoch from t0) * 1000 as during from games, me
          where rating between 100 and 4000
            and played >= extract(epoch from t0 - interval '90 days') * 1000 and played < extract(epoch from t1) * 1000) x
  ), speeds as (
    select max(n) filter (where during) as n,
      avg(rating) filter (where during and nth <= 5) - avg(rating) filter (where not during and nth <= 5) as points
    from sorted group by site, speed
    having max(n) filter (where during) >= 30 and max(n) filter (where not during) >= 5
  )
  select round(speeds.points)::int from speeds, practice, me
  where practice.days >= 4 and me.t1 < now() order by speeds.n desc, speeds.points limit 1;
$$;

-- How many players have to qualify before their average is shown. Everyone who qualifies counts,
-- whether their rating went up or down.
create or replace function private.players_needed() returns int language sql immutable set search_path = '' as $$ select 100 $$;

-- What the site calls every minute while a page is in view, signed in or not: "this many puzzles were
-- solved since the last call". The answer is the numbers to show. browser: a random number for the
-- open page, sent only while a signed-in player is using it. Without a sign-in it counts for nothing.
create or replace function public.site_numbers(browser uuid, just_solved int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  this_hour timestamptz := date_trunc('hour', now());
  more int := least(greatest(coalesce(just_solved, 0), 0), 50);
  next_player uuid;
  answer jsonb;
begin
  delete from public.online_pages where (user_id, page) in
    (select user_id, page from public.online_pages where seen_at < now() - interval '2 minutes' limit 200 for update skip locked);
  if browser is not null and auth.uid() is not null then
    update public.online_pages set seen_at = now() where user_id = auth.uid() and page = browser;
    if not found and (select count(*) from public.online_pages where user_id = auth.uid()) < 20 then
      -- From auth.users: a deleted account can still hold a sign-in for a while.
      insert into public.online_pages (user_id, page) select id, browser from auth.users where id = auth.uid() on conflict do nothing;
    end if;
  end if;

  -- One player's rating change at a time, each looked at again after a week, so no call is slow.
  select u.id into next_player from auth.users u
    left join public.rating_changes r on r.user_id = u.id
    where u.created_at < now() - interval '30 days'
      and exists (select 1 from public.chess_connections c where c.user_id = u.id)
      and (r.user_id is null or r.checked_at < now() - interval '7 days')
    order by r.checked_at nulls first limit 1;
  if next_player is not null then
    insert into public.rating_changes as r (user_id, points) values (next_player, private.first_month_change(next_player))
      on conflict (user_id) do update set points = excluded.points, checked_at = now();
  end if;

  -- The site's key is public, so a script could call this too: no more than 5000 solved puzzles are
  -- counted an hour. Raise it when the site gets that busy.
  if more > 0 then
    update public.site_totals set
      solved = solved + case when hour = this_hour then least(more, greatest(5000 - in_hour, 0)) else more end,
      in_hour = case when hour = this_hour then least(in_hour + more, 5000) else more end,
      hour = this_hour;
  end if;

  select jsonb_build_object(
    'online', (select count(distinct user_id) from public.online_pages where seen_at > now() - interval '2 minutes'),
    'solved', (select solved from public.site_totals),
    -- The same puzzles the site shows: from players' own games, since the clear of December 22, 2026.
    'shared', (select count(*) from public.shared_puzzles where category <> 'master' and created_at >= '2026-12-22 05:00+00'),
    'change', (select case when count(points) >= private.players_needed() then round(avg(points))::int end from public.rating_changes))
  into answer;
  return answer;
end;
$$;

-- What a page calls when it is closed or left. It can only take off the player who calls it.
create or replace function public.site_leave(browser uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.online_pages where user_id = auth.uid() and page = browser;
$$;

revoke all on function private.first_month_change(uuid), private.players_needed() from public, anon, authenticated;
revoke all on function public.site_leave(uuid) from public, anon;
grant execute on function public.site_leave(uuid) to authenticated;
revoke all on function public.site_numbers(uuid, int) from public;
grant execute on function public.site_numbers(uuid, int) to anon, authenticated;

select 'ready' as "Community numbers";
