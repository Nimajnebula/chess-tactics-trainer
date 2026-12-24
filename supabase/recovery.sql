-- "Forgot your password?" without email: a recovery key, shown to the player once when they create
-- their account. With their email and that key they can choose a new password. Paste this into the
-- Supabase SQL editor (after accounts.sql). Running it again is safe, and keys already given out
-- keep working. The last line should say ready.
--
-- Only a fingerprint (hash) of each key is kept, so nobody can read a key here, you included. A key
-- is 20 random letters and digits, far too many to guess, and it works once: using it gives a new one.
--
-- Someone lost their password and their key? If you are sure it is them, run this with their email,
-- and send them the key it prints:
--     select private.recovery_key_for('player@example.com');

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.recovery_keys (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  hash     text not null,
  made_at  timestamptz not null default now()
);
alter table public.recovery_keys enable row level security; -- and no policy: only the functions below
revoke all on public.recovery_keys from public, anon, authenticated;

-- However it was typed: small letters, spaces and dashes make no difference.
create or replace function private.key_hash(key text) returns text
language sql immutable set search_path = '' as
$$ select encode(sha256(convert_to(upper(regexp_replace(key, '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex') $$;

-- A new key for this player, like 7KQM-2XWP-..., replacing the one before. No 0, 1, I or O, which look alike.
create or replace function private.new_recovery_key(player uuid) returns text
language plpgsql set search_path = '' as $$
declare
  letters constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  bytes bytea := extensions.gen_random_bytes(20);
  key text := '';
begin
  for i in 0..19 loop
    key := key || case when i > 0 and i % 4 = 0 then '-' else '' end || substr(letters, get_byte(bytes, i) % 32 + 1, 1);
  end loop;
  insert into public.recovery_keys as k (user_id, hash) values (player, private.key_hash(key))
    on conflict (user_id) do update set hash = excluded.hash, made_at = now();
  return key;
end;
$$;

-- For you, in the SQL editor.
create or replace function private.recovery_key_for(address text) returns text
language plpgsql set search_path = '' as $$
declare player uuid;
begin
  select id into player from auth.users where lower(email) = lower(trim(address));
  if player is null then return 'No account has that email.'; end if;
  return private.new_recovery_key(player);
end;
$$;

-- The signed-in player's new key: when the account is made, and from Settings.
create or replace function public.make_recovery_key() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return jsonb_build_object('key', private.new_recovery_key(auth.uid()));
end;
$$;

-- A new password for whoever has the key. Every device is signed out, and the answer holds the next
-- key. A wrong email and a wrong key get the same answer, so nobody can find out who has an account.
create or replace function public.reset_password(address text, recovery_key text, new_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare player uuid;
begin
  if new_password is null or char_length(new_password) < 6 then return '{"error": "short"}'; end if;
  if octet_length(new_password) > 72 then return '{"error": "long"}'; end if;
  delete from public.recovery_keys k using auth.users u
    where u.id = k.user_id and lower(u.email) = lower(trim(address)) and k.hash = private.key_hash(recovery_key)
    returning k.user_id into player;
  if player is null then return '{"error": "wrong"}'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = player;
  delete from auth.sessions where user_id = player;
  return jsonb_build_object('key', private.new_recovery_key(player));
end;
$$;

revoke all on function private.key_hash(text), private.new_recovery_key(uuid), private.recovery_key_for(text) from public, anon, authenticated;
revoke all on function public.make_recovery_key(), public.reset_password(text, text, text) from public, anon, authenticated;
grant execute on function public.make_recovery_key() to authenticated;
grant execute on function public.reset_password(text, text, text) to anon, authenticated;

-- May this database change a password and sign devices out? It should say ready.
select case when has_table_privilege('auth.users', 'update') and has_table_privilege('auth.sessions', 'delete')
  then 'ready' else 'NOT ALLOWED' end as "Recovery keys";
