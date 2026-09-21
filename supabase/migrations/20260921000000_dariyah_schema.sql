-- Da'Riyah — DMF AI Visual Engine
-- Core schema for the creative-generation layer that turns songs, lyrics,
-- images, and briefs into synced, cinematic video.

create extension if not exists "pgcrypto";

create or replace function public.dariyah_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- dariyah_projects: top-level creative workspace, one per music video / visual
-- concept. Optionally linked to a DMF Studio music project.
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  music_project_id uuid,
  title text not null,
  vision text,
  status text not null default 'draft'
    check (status in ('draft', 'in_progress', 'ready_to_render', 'rendered', 'published', 'archived')),
  cover_asset_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dariyah_projects_user_id_idx on public.dariyah_projects(user_id);

create trigger dariyah_projects_set_updated_at
  before update on public.dariyah_projects
  for each row execute function public.dariyah_set_updated_at();

-- ---------------------------------------------------------------------------
-- dariyah_scenes: ordered narrative sections of a project (e.g. verse/chorus).
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_scenes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.dariyah_projects(id) on delete cascade,
  order_index integer not null default 0,
  title text,
  description text,
  source_text text,
  status text not null default 'draft'
    check (status in ('draft', 'storyboarded', 'generated', 'approved')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dariyah_scenes_project_id_idx on public.dariyah_scenes(project_id, order_index);

create trigger dariyah_scenes_set_updated_at
  before update on public.dariyah_scenes
  for each row execute function public.dariyah_set_updated_at();

-- ---------------------------------------------------------------------------
-- dariyah_shots: individual camera shots within a scene.
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_shots (
  id uuid primary key default gen_random_uuid(),
  scene_id uuid not null references public.dariyah_scenes(id) on delete cascade,
  order_index integer not null default 0,
  camera_movement text,
  duration_seconds numeric(6, 2),
  description text,
  status text not null default 'draft'
    check (status in ('draft', 'queued', 'generating', 'generated', 'approved', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dariyah_shots_scene_id_idx on public.dariyah_shots(scene_id, order_index);

create trigger dariyah_shots_set_updated_at
  before update on public.dariyah_shots
  for each row execute function public.dariyah_set_updated_at();

-- ---------------------------------------------------------------------------
-- dariyah_prompts: generation prompts attached to a shot (or standalone).
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_prompts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.dariyah_projects(id) on delete cascade,
  scene_id uuid references public.dariyah_scenes(id) on delete cascade,
  shot_id uuid references public.dariyah_shots(id) on delete cascade,
  prompt_text text not null,
  negative_prompt text,
  style text,
  model text,
  parameters jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists dariyah_prompts_project_id_idx on public.dariyah_prompts(project_id);
create index if not exists dariyah_prompts_shot_id_idx on public.dariyah_prompts(shot_id);

-- ---------------------------------------------------------------------------
-- dariyah_assets: uploaded or generated media (images, audio, video, refs).
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.dariyah_projects(id) on delete cascade,
  type text not null
    check (type in ('image', 'video', 'audio', 'character_reference', 'cover_art', 'other')),
  storage_path text not null,
  url text,
  source text not null default 'upload' check (source in ('upload', 'generated')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists dariyah_assets_project_id_idx on public.dariyah_assets(project_id);
create index if not exists dariyah_assets_type_idx on public.dariyah_assets(project_id, type);

alter table public.dariyah_projects
  add constraint dariyah_projects_cover_asset_id_fkey
  foreign key (cover_asset_id) references public.dariyah_assets(id) on delete set null;

-- ---------------------------------------------------------------------------
-- dariyah_generations: individual generation jobs (image-to-video, etc).
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_generations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.dariyah_projects(id) on delete cascade,
  shot_id uuid references public.dariyah_shots(id) on delete cascade,
  prompt_id uuid references public.dariyah_prompts(id) on delete set null,
  generation_type text not null
    check (generation_type in ('image_to_video', 'text_to_video', 'cover_animation', 'variation')),
  provider text,
  external_job_id text,
  status text not null default 'queued'
    check (status in ('queued', 'queued_no_provider', 'processing', 'completed', 'failed')),
  input jsonb not null default '{}'::jsonb,
  output_asset_id uuid references public.dariyah_assets(id) on delete set null,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dariyah_generations_project_id_idx on public.dariyah_generations(project_id);
create index if not exists dariyah_generations_shot_id_idx on public.dariyah_generations(shot_id);
create index if not exists dariyah_generations_status_idx on public.dariyah_generations(status);

create trigger dariyah_generations_set_updated_at
  before update on public.dariyah_generations
  for each row execute function public.dariyah_set_updated_at();

-- ---------------------------------------------------------------------------
-- dariyah_timelines: arrangement of scenes/shots synced to a song.
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_timelines (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.dariyah_projects(id) on delete cascade,
  name text not null default 'Main Timeline',
  audio_asset_id uuid references public.dariyah_assets(id) on delete set null,
  is_active boolean not null default true,
  tracks jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dariyah_timelines_project_id_idx on public.dariyah_timelines(project_id);

create trigger dariyah_timelines_set_updated_at
  before update on public.dariyah_timelines
  for each row execute function public.dariyah_set_updated_at();

-- ---------------------------------------------------------------------------
-- dariyah_renders: final render jobs producing publishable video output.
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_renders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.dariyah_projects(id) on delete cascade,
  timeline_id uuid not null references public.dariyah_timelines(id) on delete cascade,
  version_id uuid,
  provider text,
  external_job_id text,
  status text not null default 'queued'
    check (status in ('queued', 'queued_no_provider', 'processing', 'completed', 'failed')),
  render_settings jsonb not null default '{}'::jsonb,
  output_asset_id uuid references public.dariyah_assets(id) on delete set null,
  error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists dariyah_renders_project_id_idx on public.dariyah_renders(project_id);
create index if not exists dariyah_renders_timeline_id_idx on public.dariyah_renders(timeline_id);

-- ---------------------------------------------------------------------------
-- dariyah_versions: project snapshots / version history.
-- ---------------------------------------------------------------------------
create table if not exists public.dariyah_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.dariyah_projects(id) on delete cascade,
  version_number integer not null,
  label text,
  snapshot jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, version_number)
);

create index if not exists dariyah_versions_project_id_idx on public.dariyah_versions(project_id);

alter table public.dariyah_renders
  add constraint dariyah_renders_version_id_fkey
  foreign key (version_id) references public.dariyah_versions(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Row Level Security: every table is scoped to the owning project's user.
-- ---------------------------------------------------------------------------
alter table public.dariyah_projects enable row level security;
alter table public.dariyah_scenes enable row level security;
alter table public.dariyah_shots enable row level security;
alter table public.dariyah_prompts enable row level security;
alter table public.dariyah_assets enable row level security;
alter table public.dariyah_generations enable row level security;
alter table public.dariyah_timelines enable row level security;
alter table public.dariyah_renders enable row level security;
alter table public.dariyah_versions enable row level security;

create policy dariyah_projects_owner on public.dariyah_projects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy dariyah_scenes_owner on public.dariyah_scenes
  for all using (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_scenes.project_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_scenes.project_id and p.user_id = auth.uid()
  ));

create policy dariyah_shots_owner on public.dariyah_shots
  for all using (exists (
    select 1 from public.dariyah_scenes s
    join public.dariyah_projects p on p.id = s.project_id
    where s.id = dariyah_shots.scene_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_scenes s
    join public.dariyah_projects p on p.id = s.project_id
    where s.id = dariyah_shots.scene_id and p.user_id = auth.uid()
  ));

create policy dariyah_prompts_owner on public.dariyah_prompts
  for all using (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_prompts.project_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_prompts.project_id and p.user_id = auth.uid()
  ));

create policy dariyah_assets_owner on public.dariyah_assets
  for all using (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_assets.project_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_assets.project_id and p.user_id = auth.uid()
  ));

create policy dariyah_generations_owner on public.dariyah_generations
  for all using (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_generations.project_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_generations.project_id and p.user_id = auth.uid()
  ));

create policy dariyah_timelines_owner on public.dariyah_timelines
  for all using (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_timelines.project_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_timelines.project_id and p.user_id = auth.uid()
  ));

create policy dariyah_renders_owner on public.dariyah_renders
  for all using (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_renders.project_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_renders.project_id and p.user_id = auth.uid()
  ));

create policy dariyah_versions_owner on public.dariyah_versions
  for all using (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_versions.project_id and p.user_id = auth.uid()
  )) with check (exists (
    select 1 from public.dariyah_projects p
    where p.id = dariyah_versions.project_id and p.user_id = auth.uid()
  ));
