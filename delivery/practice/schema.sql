-- Skills tab: practice sessions, the monthly minute cap and what practice costs us. Like the match_* tables, row-level
-- security is on with no policies, so only our own functions (which connect as the database owner) can use them.

create table public.practice_settings (
  id int primary key default 1 check (id = 1),
  stage text not null default 'off' check (stage in ('off', 'testers', 'on')), -- who sees the Skills tab
  testers text[] not null default '{}',            -- lowercase emails that get full access without the Skills plan
  voice_on boolean not null default false,         -- talking out loud; needs the OPENAI_API_KEY secret
  price_ids text[] not null default '{}',          -- Stripe prices that include Skills; the first one is what "Add Skills" sells
  price_text text not null default '$19.99',       -- must match that Stripe price
  month_minutes int not null default 120,          -- voice minutes per paid month; unused ones don't roll over
  session_minutes int not null default 15,
  trial_minutes int not null default 10,           -- one session this long during a free week
  typed_a_day int not null default 5,              -- typed sessions cost pennies, so they use no minutes
  month_budget numeric not null default 25);       -- US dollars for all students together; practice stops for the month at this
insert into public.practice_settings (id) values (1);

create table public.practice_students (
  account_id uuid primary key references public.match_accounts on delete cascade,
  agreed_at timestamptz,                           -- said they're 18 or older and know their partner is an AI
  tier text not null default 'none' check (tier in ('full', 'trial', 'none')),
  tier_checked timestamptz,
  period_start timestamptz,                        -- minutes count from here
  paid_until timestamptz);                         -- went back to the regular plan: Skills runs until here

create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.match_accounts on delete cascade,
  job_id text references public.match_jobs on delete set null,
  scenario text not null, style text not null, mode text not null check (mode in ('text', 'voice')),
  state text not null default 'planning' check (state in ('planning', 'ready', 'live', 'done', 'dropped')),
  role text not null default '', company text not null default '',
  partner jsonb not null default '{}', plan jsonb not null default '{}',
  transcript jsonb not null default '[]',          -- [{who: "I" or "S", t: seconds, text}]. Words only: audio is never stored
  report jsonb, score int,
  redo_of uuid references public.practice_sessions on delete set null,
  limit_s int not null,                            -- held from the monthly minutes until the session ends
  used_s int,                                      -- counted by our clock, not the browser's
  voice_id text,                                   -- the voice service's id for the call
  created_at timestamptz not null default now(), started_at timestamptz, ends_at timestamptz, ended_at timestamptz);
create index on public.practice_sessions (account_id, created_at desc);
create index on public.practice_sessions (job_id);
create index on public.practice_sessions (redo_of);
-- One session at a time, enforced here so two quick clicks can't both start one.
create unique index practice_one_open on public.practice_sessions (account_id) where state in ('planning', 'ready', 'live');

create table public.practice_usage (                -- kept apart from sessions, so deleting an account doesn't hide what it cost
  month date primary key, calls int not null default 0, tokens_in bigint not null default 0, tokens_out bigint not null default 0,
  voice_s bigint not null default 0, usd numeric not null default 0);

alter table public.practice_settings enable row level security;
alter table public.practice_students enable row level security;
alter table public.practice_sessions enable row level security;
alter table public.practice_usage enable row level security;
revoke all on table public.practice_settings, public.practice_students, public.practice_sessions, public.practice_usage from public, anon, authenticated;
