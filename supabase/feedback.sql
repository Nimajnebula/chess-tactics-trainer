-- The Feedback button: what players write to you. Paste this into the Supabase SQL editor
-- once (after setup.sql). Running it again is safe, and it keeps every message.
-- Read the messages in the dashboard: Table Editor, then "feedback".
--
-- Anyone can send a message, signed in or not. Nobody can read, change or delete one with the
-- site's key: only you can, in the dashboard.

create table if not exists public.feedback (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  message     text not null check (char_length(btrim(message)) between 1 and 2000),
  name        text check (char_length(name) <= 40),
  page        text check (char_length(page) <= 200),
  position    text check (char_length(position) <= 100),
  device      text check (char_length(device) <= 300),
  -- Who sent it, when signed in: set by the database, never by the browser. Deleting the
  -- account deletes its messages.
  user_id     uuid default auth.uid() references auth.users (id) on delete cascade
);
create index if not exists feedback_created_at on public.feedback (created_at);
create index if not exists feedback_user on public.feedback (user_id);

alter table public.feedback enable row level security;
drop policy if exists "anyone can send" on public.feedback;
create policy "anyone can send" on public.feedback for insert to anon, authenticated with check (true);

revoke all on public.feedback from public, anon, authenticated;
grant insert (message, name, page, position, device) on public.feedback to anon, authenticated;

-- The site's key is public, so a script could send messages too: at most 100 an hour are kept.
create or replace function public.limit_feedback() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Too many messages' using errcode = 'PT429';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_feedback() from public, anon, authenticated;
drop trigger if exists limit_feedback on public.feedback;
create trigger limit_feedback before insert on public.feedback for each row execute function public.limit_feedback();
