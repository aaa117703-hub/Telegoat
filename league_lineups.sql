-- تشكيلات الدوري: شغّل هذا الملف مرة واحدة في Supabase SQL Editor

create table if not exists public.league_selections (
  round      int  not null,
  team       text not null,
  starters   jsonb not null default '[]'::jsonb,
  bench      jsonb not null default '[]'::jsonb,
  captain    bigint,
  updated_at timestamptz not null default now(),
  primary key (round, team)
);

create table if not exists public.league_round_locks (
  round     int primary key,
  locked    boolean not null default false,
  locked_at timestamptz
);

alter table public.league_selections  enable row level security;
alter table public.league_round_locks enable row level security;

drop policy if exists league_selections_all  on public.league_selections;
drop policy if exists league_round_locks_all on public.league_round_locks;

create policy league_selections_all  on public.league_selections
  for all to public using (true) with check (true);
create policy league_round_locks_all on public.league_round_locks
  for all to public using (true) with check (true);
