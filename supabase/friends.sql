-- Friends: two players who both said yes see each other's brilliant moves on the Friends page.
-- Paste this into the Supabase SQL editor (after setup.sql, accounts.sql and connect.sql). Running
-- it again is safe, and it changes no saved puzzles or games. The last line prints "ready".
--
-- What a friend can see, and nothing else: the Chess.com and Lichess names you connected, and the
-- brilliant moves in your own games with the two players' names, ratings and titles, the time
-- control and the date. Never your email, your other puzzles or mistakes, or whole games.
-- Nothing is copied: the moves are read from your saved games each time, so they are gone for a
-- friend the moment you remove them, and with your account when you delete it.

create table if not exists public.friendships (
  id        uuid primary key default gen_random_uuid(),
  asker     uuid not null references auth.users (id) on delete cascade,
  asked     uuid not null references auth.users (id) on delete cascade,
  site      text not null, -- the name the asker typed, for their list of requests
  username  text not null,
  -- declined: the asker is not told. dropped: declined, and the asker took the request back.
  state     text not null default 'pending' check (state in ('pending', 'friends', 'declined', 'dropped')),
  made_at   timestamptz not null default now(),
  check (asker <> asked)
);
create unique index if not exists friendships_pair on public.friendships (least(asker, asked), greatest(asker, asked));
create index if not exists friendships_asker on public.friendships (asker);
create index if not exists friendships_asked on public.friendships (asked);
-- How many names a player looked up today, so nobody can go through a list of names.
create table if not exists public.friend_lookups (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  day       date not null,
  n         int not null
);
-- Only the functions below read or write these.
alter table public.friendships enable row level security;
alter table public.friend_lookups enable row level security;
revoke all on public.friendships, public.friend_lookups from public, anon, authenticated;

create index if not exists user_games_brilliant on public.user_games (user_id) where jsonb_typeof(data->'brilliant') = 'array';

create or replace function private.chess_names(player uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('site', site, 'user', username) order by site), '[]'::jsonb)
  from public.chess_connections where user_id = player;
$$;

-- Everything the Friends page shows to one player.
create or replace function private.friends_page(me uuid) returns jsonb
language sql stable set search_path = '' as $$
  with pals as (
    select id, case when asker = me then asked else asker end as pal
    from public.friendships where state = 'friends' and me in (asker, asked)
  ), moves as (
    -- Saved games are written by the player's own browser, so nothing in them is trusted to have
    -- the right shape, and only games of a chess account they have proved is theirs count.
    select p.id as friend, g.data as game, m.move,
      case when jsonb_typeof(g.data->'date') = 'number' then (g.data->>'date')::numeric else 0 end as played,
      row_number() over (partition by p.id order by case when jsonb_typeof(g.data->'date') = 'number' then (g.data->>'date')::numeric else 0 end desc, g.id) as nth
    from pals p
    join public.user_games g on g.user_id = p.pal and jsonb_typeof(g.data->'brilliant') = 'array'
    join public.chess_connections c on c.user_id = p.pal and lower(c.username) = lower(g.data->>'user')
      and c.site = case g.data->>'site' when 'Chess.com' then 'chesscom' when 'Lichess' then 'lichess' end
    cross join lateral jsonb_array_elements(case when jsonb_typeof(g.data->'brilliant') = 'array' then g.data->'brilliant' else '[]'::jsonb end) as m(move)
    where jsonb_typeof(m.move) = 'object' and pg_column_size(m.move) < 2000
  ), newest as (
    select * from moves where nth <= 40 order by played desc limit 120
  )
  select jsonb_build_object(
    'friends', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'names', private.chess_names(pal))) from pals), '[]'::jsonb),
    'asking', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'names', private.chess_names(asker)) order by made_at desc)
                        from public.friendships where asked = me and state = 'pending'), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'names', jsonb_build_array(jsonb_build_object('site', site, 'user', username))) order by made_at desc)
                      from public.friendships where asker = me and state in ('pending', 'declined')), '[]'::jsonb),
    'moves', coalesce((select jsonb_agg(jsonb_build_object(
        'friend', friend, 'site', game->'site', 'date', game->'date', 'side', game->'userColor',
        'user', left(game->>'user', 40), 'user_elo', game->'myRating', 'user_title', left(game->>'userTitle', 4),
        'opponent', left(game->>'opponent', 40), 'opponent_elo', game->'oppRating', 'opponent_title', left(game->>'opponentTitle', 4),
        'time_class', left(game->>'timeClass', 20), 'time_control', left(game->>'timeControl', 20),
        'fen', move->'fen', 'solution', move->'solution', 'last_move', move->'lastMove', 'move_no', move->'moveNo',
        'win', move->'win', 'mate', move->'mate') order by played desc) from newest), '[]'::jsonb));
$$;

create or replace function public.my_friends() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return private.friends_page(auth.uid());
end;
$$;

-- Asks the player who connected this chess account. If they already asked you, you are friends.
create or replace function public.ask_friend(which text, player text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  tries int;
  them public.chess_connections;
  pair public.friendships;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not public.has_chess_account() then return '{"error": "no_account"}'; end if;
  if which is null or which not in ('chesscom', 'lichess') or player is null or player !~ '^[A-Za-z0-9_-]{2,30}$' then return '{"error": "no_player"}'; end if;
  insert into public.friend_lookups as l (user_id, day, n) values (me, current_date, 1)
    on conflict (user_id) do update set n = case when l.day = current_date then l.n + 1 else 1 end, day = current_date
    returning n into tries;
  if tries > 60 then return '{"error": "too_many"}'; end if;
  select * into them from public.chess_connections c where c.site = which and lower(c.username) = lower(player)
    order by (c.user_id = me), c.connected_at desc limit 1;
  if not found then return '{"error": "no_player"}'; end if;
  if them.user_id = me then return '{"error": "yourself"}'; end if;

  select * into pair from public.friendships f
    where least(f.asker, f.asked) = least(me, them.user_id) and greatest(f.asker, f.asked) = greatest(me, them.user_id) for update;
  if not found then
    insert into public.friendships (asker, asked, site, username) values (me, them.user_id, which, them.username) on conflict do nothing;
  elsif pair.state = 'friends' then return '{"error": "already"}';
  elsif pair.asker = me then
    -- Asked before. A request that was declined stays declined, and still looks unanswered.
    update public.friendships set state = case when state = 'dropped' then 'declined' else state end where id = pair.id;
  elsif pair.state = 'dropped' then
    update public.friendships set asker = me, asked = them.user_id, site = which, username = them.username, state = 'pending', made_at = now() where id = pair.id;
  else
    update public.friendships set state = 'friends' where id = pair.id;
  end if;
  return private.friends_page(me);
end;
$$;

-- Yes or no to a request sent to you.
create or replace function public.answer_friend(which uuid, yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.friendships set state = case when yes then 'friends' else 'declined' end
    where id = which and asked = auth.uid() and state = 'pending';
  return private.friends_page(auth.uid());
end;
$$;

-- Ends a friendship, or takes back a request you sent.
create or replace function public.remove_friend(which uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  update public.friendships set state = 'dropped' where id = which and asker = me and state = 'declined';
  delete from public.friendships where id = which and ((state = 'friends' and me in (asker, asked)) or (state = 'pending' and asker = me));
  return private.friends_page(me);
end;
$$;

revoke all on function private.chess_names(uuid), private.friends_page(uuid) from public, anon, authenticated;
revoke all on function public.my_friends(), public.ask_friend(text, text), public.answer_friend(uuid, boolean), public.remove_friend(uuid) from public, anon;
grant execute on function public.my_friends(), public.ask_friend(text, text), public.answer_friend(uuid, boolean), public.remove_friend(uuid) to authenticated;

select 'ready' as "Friends";
