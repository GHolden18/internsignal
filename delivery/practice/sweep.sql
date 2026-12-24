-- Ends voice calls that ran past their limit, even if the student's browser is gone. Every minute this looks for one, and
-- only then calls the function. The "sweep" action needs no password: all it can do is close calls that are already over.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('practice-sweep', '* * * * *', $$
  select net.http_post(url := 'https://zlndifxflsisksppjnso.supabase.co/functions/v1/practice', body := '{"action":"sweep"}'::jsonb)
  where exists (select 1 from public.practice_sessions where mode = 'voice' and state = 'live' and used_s is null and ends_at < now())
$$);
