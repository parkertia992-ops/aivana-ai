
-- Aivana AI: espacio de trabajo privado por usuario.

create table if not exists public.aivana_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.aivana_workspaces enable row level security;

drop policy if exists "Users can read their own Aivana workspace"
  on public.aivana_workspaces;

create policy "Users can read their own Aivana workspace"
  on public.aivana_workspaces
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own Aivana workspace"
  on public.aivana_workspaces;

create policy "Users can create their own Aivana workspace"
  on public.aivana_workspaces
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own Aivana workspace"
  on public.aivana_workspaces;

create policy "Users can update their own Aivana workspace"
  on public.aivana_workspaces
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update
on public.aivana_workspaces
to authenticated;
