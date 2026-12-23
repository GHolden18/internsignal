-- InternSignal accounts and AI matching. Every table has RLS on and no policies, so only the
-- `match` function (which connects as the database owner) can read or write them.

create table public.match_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,      -- anyone can sign in
  emails_on boolean not null default false,    -- high-alert emails go out
  testers text[] not null default '{}',        -- lowercase emails that can sign in while enabled is false
  daily_ai_calls int not null default 5000,    -- hard stop on AI spending; resets at midnight UTC
  busy_until timestamptz not null default now());
insert into public.match_settings (id) values (1);

create table public.match_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  created_at timestamptz not null default now(),
  profile jsonb not null default '{}',         -- what the student typed, plus their résumé as editable blocks (never the file)
  resume_reads int not null default 0,
  resume_day date,
  ready boolean not null default false,        -- profile saved at least once
  rescore boolean not null default false,      -- match again against everything open
  rescored_at timestamptz,
  ping boolean not null default true,
  min_score int not null default 80,
  matches_only boolean not null default false, -- skip the regular alerts, send only high alerts
  plan_on boolean not null default false,      -- has instant alerts (Buttondown tag), as of plan_checked
  plan_checked timestamptz);

create table public.match_logins (
  token_hash text primary key, email text not null, ip_hash text not null,
  created_at timestamptz not null default now(), used_at timestamptz);
create index on public.match_logins (email, created_at);
create index on public.match_logins (ip_hash, created_at);

create table public.match_sessions (
  token_hash text primary key,
  account_id uuid not null references public.match_accounts on delete cascade,
  created_at timestamptz not null default now(), expires_at timestamptz not null);

create table public.match_jobs (
  id text primary key, company text not null, title text not null, location text not null default '', url text not null,
  fields text[] not null default '{}', first_seen timestamptz not null,
  facts jsonb,                                 -- what the AI read from the description
  tries int not null default 0, closed_at timestamptz);
create index on public.match_jobs (first_seen) where closed_at is null;

create table public.match_results (
  account_id uuid not null references public.match_accounts on delete cascade,
  job_id text not null references public.match_jobs on delete cascade,
  score int not null, why text[] not null default '{}', watch text[] not null default '{}',
  is_new boolean not null default false,       -- opened after the profile was saved, so it can trigger an email
  created_at timestamptz not null default now(), pinged_at timestamptz,
  mark text check (mark in ('saved', 'applied', 'hidden')),
  primary key (account_id, job_id));

create table public.match_usage (
  day date primary key, calls int not null default 0, tokens_in bigint not null default 0, tokens_out bigint not null default 0);

alter table public.match_settings enable row level security;
alter table public.match_accounts enable row level security;
alter table public.match_logins enable row level security;
alter table public.match_sessions enable row level security;
alter table public.match_jobs enable row level security;
alter table public.match_results enable row level security;
alter table public.match_usage enable row level security;
