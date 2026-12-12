-- Run this once in Supabase: SQL Editor → New query → paste → Run.
-- Creates the parts table and locks it so every signed-in user only sees and edits their own rows.

create table if not exists public.parts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pn          text not null,
  equipment   text,
  qty         numeric not null default 1,
  unit        text default 'ea',
  loc         text not null,
  ordered     date,
  status      text default 'Ordered',
  notes       text,
  created_at  timestamptz not null default now()
);

create index if not exists parts_user_idx on public.parts (user_id, ordered desc);

alter table public.parts enable row level security;

drop policy if exists "own parts select" on public.parts;
drop policy if exists "own parts insert" on public.parts;
drop policy if exists "own parts update" on public.parts;
drop policy if exists "own parts delete" on public.parts;

create policy "own parts select" on public.parts for select to authenticated using (user_id = auth.uid());
create policy "own parts insert" on public.parts for insert to authenticated with check (user_id = auth.uid());
create policy "own parts update" on public.parts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own parts delete" on public.parts for delete to authenticated using (user_id = auth.uid());

-- Let signed-in users reach the table through the app's API (row-level security above still limits them to their own rows).
grant select, insert, update, delete on public.parts to authenticated;
revoke all on public.parts from anon;
