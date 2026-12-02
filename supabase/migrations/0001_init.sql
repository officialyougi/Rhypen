-- Rhypen: goal index and the robot's activity log.
-- The chain is the source of truth for money; this only stores names and the
-- human-readable "what Rhypen did, and why" feed. Only the keeper (service
-- role) writes. The app reads with the public key.

create table if not exists public.goals (
  vault text primary key,
  owner text not null,
  name text not null,
  target numeric not null,
  due_at timestamptz not null,
  profile smallint not null default 1,
  created_block bigint,
  created_at timestamptz not null default now()
);
create index if not exists goals_owner_idx on public.goals (owner);

create table if not exists public.activity (
  id bigserial primary key,
  vault text not null,
  title text not null,
  detail text not null default '',
  amount text not null default '',
  tone text not null default 'bloom',
  tx_hash text,
  created_at timestamptz not null default now()
);
create index if not exists activity_vault_idx on public.activity (vault, created_at desc);

create table if not exists public.keeper_runs (
  id bigserial primary key,
  market text,
  goals int,
  failures int,
  dry_run boolean,
  created_at timestamptz not null default now()
);

alter table public.goals enable row level security;
alter table public.activity enable row level security;
alter table public.keeper_runs enable row level security;

-- Everything here mirrors public onchain data, so it is readable by anyone.
drop policy if exists "read goals" on public.goals;
create policy "read goals" on public.goals for select using (true);
drop policy if exists "read activity" on public.activity;
create policy "read activity" on public.activity for select using (true);
-- No insert/update/delete policies: only the service role (keeper) can write.
