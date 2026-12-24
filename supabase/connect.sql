-- Connected chess accounts: a signed-in player proves which Chess.com or Lichess account is
-- theirs, and only then can their games go in. Paste this into the Supabase SQL editor (after
-- setup.sql and accounts.sql). Running it again is safe, and it changes no saved puzzles or games.
-- The last line prints whether this database can reach both sites: both should say ok.
--
--   Lichess:   the player signs in on lichess.org, which sends the site a one-time code. This
--              database trades the code in (it only works for this site) and asks who it is for.
--   Chess.com: sign-in there needs Chess.com's approval, so the player puts a code made for
--              them in the Location field of their Chess.com profile, and this database looks.
--
-- Everything is checked here and not in the browser, so nobody can claim an account by
-- changing the page. No password or key for either site is ever stored.

create extension if not exists http with schema extensions;

create table if not exists public.chess_connections (
  user_id       uuid not null references auth.users (id) on delete cascade,
  site          text not null check (site in ('chesscom', 'lichess')),
  username      text not null check (char_length(username) between 2 and 40),
  connected_at  timestamptz not null default now(),
  primary key (user_id, site)
);
-- The code a player puts in their Chess.com profile: one per player, useless to anyone else.
create table if not exists public.chess_codes (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  code      text not null,
  tried_at  timestamptz
);
-- Only the functions below read or write these.
alter table public.chess_connections enable row level security;
alter table public.chess_codes enable row level security;
revoke all on public.chess_connections, public.chess_codes from public, anon, authenticated;

-- Helpers, out of reach of the site's key.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Where the site lives: the same addresses as in js/address.js. Lichess only accepts a sign-in
-- that came back to the exact address it started from. If the site gets a new address, add it at the
-- end of this list and run the script again. The first one stays first.
create or replace function private.site_addresses() returns text[] language sql immutable set search_path = '' as
$$ select array['https://nimajnebula.github.io/chess-tactics-trainer/'] $$;
drop function if exists private.site_address();

-- One request to Chess.com or Lichess: { status, body }, with status 0 when it can't be reached.
-- Chess.com asks apps to name a contact in the User-Agent: add an email or username here if you like.
create or replace function private.ask(method text, uri text, token text default null, form text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  head extensions.http_header[] := array[row('User-Agent', 'chess-account-check/1.0')::extensions.http_header,
                                         row('Accept', 'application/json')::extensions.http_header];
  res extensions.http_response;
  body jsonb;
begin
  if token is not null then
    head := head || row('Authorization', 'Bearer ' || token)::extensions.http_header;
  end if;
  -- Supabase stops a request after 8 seconds, and connecting Lichess takes three of these.
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '2500');
  res := extensions.http(row(method, uri, head, case when form is not null then 'application/x-www-form-urlencoded' end, form)::extensions.http_request);
  begin
    body := res.content::jsonb;
  exception when others then body := null;
  end;
  return jsonb_build_object('status', res.status, 'body', body);
exception when others then
  return jsonb_build_object('status', 0, 'body', null);
end;
$$;

create or replace function private.chess_accounts_of(player uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'connections', coalesce((select jsonb_agg(jsonb_build_object('site', site, 'user', username) order by site)
                             from public.chess_connections where user_id = player), '[]'::jsonb),
    'code', (select code from public.chess_codes where user_id = player));
$$;

-- Makes the player's code the first time, and leaves a few seconds between tries.
create or replace function private.may_try(player uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.chess_codes set tried_at = clock_timestamp()
    where user_id = player and (tried_at is null or tried_at < clock_timestamp() - interval '3 seconds');
  return found;
end;
$$;

-- The signed-in player's connected accounts, and their code.
create or replace function public.my_chess_accounts() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.chess_codes (user_id, code)
    values (auth.uid(), 'WS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
    on conflict (user_id) do nothing;
  return private.chess_accounts_of(auth.uid());
end;
$$;

-- Looks for the player's code in the Chess.com profile they say is theirs.
create or replace function public.connect_chesscom(username text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mine text;
  res jsonb;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if username is null or username !~ '^[A-Za-z0-9_-]{3,25}$' then return '{"error": "no_player"}'; end if;
  perform public.my_chess_accounts();
  if not private.may_try(me) then return '{"error": "too_fast"}'; end if;
  select code into mine from public.chess_codes where user_id = me;
  res := private.ask('GET', 'https://api.chess.com/pub/player/' || lower(username));
  if (res->>'status')::int = 404 then return '{"error": "no_player"}'; end if;
  if (res->>'status')::int <> 200 or res->'body'->>'username' is null then return '{"error": "unreachable"}'; end if;
  if position(mine in upper(concat_ws(' ', res->'body'->>'location', res->'body'->>'name'))) = 0 then
    return '{"error": "no_code"}';
  end if;
  insert into public.chess_connections as c (user_id, site, username) values (me, 'chesscom', res->'body'->>'username')
    on conflict (user_id, site) do update set username = excluded.username, connected_at = now();
  return private.chess_accounts_of(me);
end;
$$;

-- Trades in the one-time code Lichess sent the player back with, asks whose it is, and throws
-- the key away again.
-- came_from: the site address the player came back to, if it is not the first one.
drop function if exists public.connect_lichess(text, text);
create or replace function public.connect_lichess(code text, verifier text, came_from text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  home text := coalesce(came_from, (private.site_addresses())[1]);
  res jsonb;
  token text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if code is null or code !~ '^[A-Za-z0-9_]+$' or char_length(code) > 1000 or verifier is null or verifier !~ '^[A-Za-z0-9_-]{43,128}$'
     or home <> all (private.site_addresses()) then
    return '{"error": "refused"}';
  end if;
  perform public.my_chess_accounts();
  if not private.may_try(me) then return '{"error": "too_fast"}'; end if;
  res := private.ask('POST', 'https://lichess.org/api/token', null,
    'grant_type=authorization_code&client_id=winning-side&code=' || code || '&code_verifier=' || verifier
    || '&redirect_uri=' || extensions.urlencode(home::varchar));
  if (res->>'status')::int between 400 and 499 then return '{"error": "refused"}'; end if;
  token := res->'body'->>'access_token';
  if token is null then return '{"error": "unreachable"}'; end if;
  res := private.ask('GET', 'https://lichess.org/api/account', token);
  perform private.ask('DELETE', 'https://lichess.org/api/token', token);
  if (res->>'status')::int <> 200 or res->'body'->>'username' is null then return '{"error": "unreachable"}'; end if;
  insert into public.chess_connections as c (user_id, site, username) values (me, 'lichess', res->'body'->>'username')
    on conflict (user_id, site) do update set username = excluded.username, connected_at = now();
  return private.chess_accounts_of(me);
end;
$$;

-- An account keeps at least one connected chess account: the last can be replaced, not removed.
create or replace function public.disconnect_chess(which text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if (select count(*) from public.chess_connections where user_id = me) < 2 then return '{"error": "last_one"}'; end if;
  delete from public.chess_connections where user_id = me and site = which;
  return private.chess_accounts_of(me);
end;
$$;

-- For the rule below: does the player adding this have a connected account?
create or replace function public.has_chess_account() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.chess_connections where user_id = auth.uid()) $$;

revoke all on function private.site_addresses(), private.ask(text, text, text, text), private.chess_accounts_of(uuid),
  private.may_try(uuid) from public, anon, authenticated;
revoke all on function public.my_chess_accounts(), public.connect_chesscom(text), public.connect_lichess(text, text, text),
  public.disconnect_chess(text), public.has_chess_account() from public, anon;
grant execute on function public.my_chess_accounts(), public.connect_chesscom(text), public.connect_lichess(text, text, text),
  public.disconnect_chess(text), public.has_chess_account() to authenticated;

-- Puzzles for everyone (Move of the day, Other players, Survival) now come only from signed-in
-- players with a connected account. Everyone can still read and play them.
drop policy if exists "anyone can add" on public.shared_puzzles;
drop policy if exists "connected players can add" on public.shared_puzzles;
create policy "connected players can add" on public.shared_puzzles for insert to authenticated
  with check ((select public.has_chess_account()));

-- Can this database reach both sites? Both should say ok.
select case when private.ask('GET', 'https://api.chess.com/pub/player/erik')->>'status' = '200' then 'ok' else 'NOT REACHABLE' end as "Chess.com",
       case when private.ask('GET', 'https://lichess.org/api/account')->>'status' = '401' then 'ok' else 'NOT REACHABLE' end as "Lichess";
