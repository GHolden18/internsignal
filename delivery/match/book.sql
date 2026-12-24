-- The full playbook, one row per chapter. Paid (Gabe, Dec 24, 2026), so the text is never in this public repo.
create table public.playbook_chapters (
  id text primary key, pos int not null, label text not null, title text not null, html text not null,
  updated_at timestamptz not null default now());
alter table public.playbook_chapters enable row level security; -- no policies: only the `match` function reads it

-- Was confirmed on the email list while the playbook was free, so keeps it without a plan.
alter table public.match_accounts add column book_free boolean not null default false;
