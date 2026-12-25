-- Login, step 1: who may open each test cycle, and invitations not yet accepted.
-- Safe to run at any time: it only adds two tables. Nothing changes for the running app.
create table if not exists public.members (
  cycle text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null default '',
  role text not null check (role in ('manager','tester')),
  tester text,                                   -- the tester's name in that test cycle (testers only)
  created_at timestamptz not null default now(),
  primary key (cycle, user_id)
);
create index if not exists members_user on public.members (user_id);
create table if not exists public.invites (
  cycle text not null,
  email text not null,
  role text not null check (role in ('manager','tester')),
  tester text,
  created_at timestamptz not null default now(),
  primary key (cycle, email)
);
-- Row level security on, with no policies: only the server (secret / service role key) can read or write them.
alter table public.members enable row level security;
alter table public.invites enable row level security;
