-- Early-access goal reservations. Anyone can add one; nobody can read them
-- from the browser (emails stay private). Read them in the Supabase dashboard.
create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  owner text not null,
  email text,
  name text not null,
  target numeric not null,
  due_at timestamptz not null,
  profile text not null,
  pay_to text not null,
  sign_in text
);
alter table public.reservations enable row level security;
drop policy if exists "anyone can reserve" on public.reservations;
create policy "anyone can reserve" on public.reservations for insert to anon, authenticated with check (true);
