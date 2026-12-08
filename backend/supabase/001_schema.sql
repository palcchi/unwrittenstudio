-- Scaffold for a future authenticated project service. Not applied to the deployed GitHub Pages app.
create extension if not exists pgcrypto;

create table if not exists public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 160),
  document jsonb not null default '{}'::jsonb,
  document_version bigint not null default 1 check (document_version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.studio_project_members (
  project_id uuid not null references public.studio_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists public.studio_project_revisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.studio_projects(id) on delete cascade,
  editor_id uuid not null references auth.users(id),
  document_version bigint not null check (document_version > 0),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (project_id, document_version)
);
create index if not exists studio_members_user_idx on public.studio_project_members(user_id);
create index if not exists studio_revisions_project_idx on public.studio_project_revisions(project_id, document_version desc);

alter table public.studio_projects enable row level security;
alter table public.studio_project_members enable row level security;
alter table public.studio_project_revisions enable row level security;

create policy "owner or member can read project" on public.studio_projects
  for select to authenticated using (
    owner_id = auth.uid()
    or exists (select 1 from public.studio_project_members m where m.project_id = id and m.user_id = auth.uid())
  );
create policy "user can create owned project" on public.studio_projects
  for insert to authenticated with check (owner_id = auth.uid());
create policy "owner or editor can update project" on public.studio_projects
  for update to authenticated using (
    owner_id = auth.uid()
    or exists (select 1 from public.studio_project_members m where m.project_id = id and m.user_id = auth.uid() and m.role = 'editor')
  ) with check (
    owner_id = auth.uid()
    or exists (select 1 from public.studio_project_members m where m.project_id = id and m.user_id = auth.uid() and m.role = 'editor')
  );
create policy "only owner can delete project" on public.studio_projects
  for delete to authenticated using (owner_id = auth.uid());

-- Owner can list members through a trusted backend endpoint; avoid circular RLS policy recursion.
-- Membership management must run from a verified server endpoint, never direct arbitrary client inserts.
create policy "member can see own membership" on public.studio_project_members
  for select to authenticated using (user_id = auth.uid());
-- No client INSERT/UPDATE/DELETE membership policies: backend's privileged invite endpoint only.

create policy "authorized member can read revisions" on public.studio_project_revisions
  for select to authenticated using (exists (
    select 1 from public.studio_projects p where p.id = project_id and
      (p.owner_id = auth.uid() or exists (
        select 1 from public.studio_project_members m where m.project_id = p.id and m.user_id = auth.uid()
      ))
  ));
-- Prevent privilege escalation by changing the owning user directly through UPDATE.
create or replace function public.studio_prevent_owner_change()
returns trigger language plpgsql set search_path = '' as $
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'project ownership is immutable';
  end if;
  return new;
end $;
drop trigger if exists studio_project_owner_immutable on public.studio_projects;
create trigger studio_project_owner_immutable
  before update on public.studio_projects
  for each row execute function public.studio_prevent_owner_change();

-- Revision appends must be atomic with optimistic document version checks in a trusted RPC.
-- Do not expose unrestricted revision INSERT from browser clients.
