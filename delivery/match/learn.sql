-- Tips and learning: a "fix this first" tip per match, and what a student's Save / I applied / Not for me taught us.
alter table public.match_results
  add column fix text not null default '',        -- one résumé fix to make before applying
  add column reason text check (reason in ('work', 'place', 'company', 'level')), -- why it was "Not for me", if they said
  add column marked_at timestamptz;
alter table public.match_accounts add column learned_at timestamptz; -- marks up to here are already in the scores

-- Outreach messages: written once per match when the student asks, then kept.
alter table public.match_results add column message jsonb;
alter table public.match_accounts
  add column message_day date,
  add column message_count int not null default 0;
