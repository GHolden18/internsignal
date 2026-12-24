-- InternSignal's tables are only for our own functions. Row-level security already hides every row from the public
-- API; taking the table rights away as well means one missing policy or switched-off rule can't expose students.
-- (The functions connect as the database owner or the service role, which keep their rights.)
revoke all on table
  public.match_settings, public.match_accounts, public.match_logins, public.match_sessions, public.match_jobs,
  public.match_results, public.match_usage, public.match_drafts, public.match_guest_reads,
  public.referrals, public.referral_rewards, public.referral_settings,
  public.club_codes, public.club_outreach, public.club_redemptions, public.club_settings,
  public.free_weeks, public.free_week_settings, public.invite_welcome,
  public.practice_settings, public.practice_students, public.practice_sessions, public.practice_usage, public.playbook_chapters
from public, anon, authenticated;
