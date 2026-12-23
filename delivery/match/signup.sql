-- Signing up from /start/: answers wait in match_drafts until Stripe says the free week began.
alter table public.match_accounts add column verified boolean not null default false; -- has signed in from an emailed link
update public.match_accounts set verified = true;

create table public.match_drafts (
  id text primary key,                         -- rides along to Stripe in client_reference_id
  token_hash text not null unique,             -- the secret stays in the student's browser
  profile jsonb not null, ip_hash text not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz, claimed_at timestamptz,
  account_id uuid references public.match_accounts on delete cascade); -- set only when the payment made a new account
create index on public.match_drafts (ip_hash, created_at);
create table public.match_guest_reads (ip_hash text not null, created_at timestamptz not null default now());
create index on public.match_guest_reads (ip_hash, created_at);
alter table public.match_drafts enable row level security;
alter table public.match_guest_reads enable row level security;

-- Called by playbook-webhook when a plan starts. Returns made | login | none.
-- An email that already has an account never gets signed in this way: its owner uses an emailed link.
create function public.match_plan_started(p_draft text, p_email text) returns text language plpgsql set search_path = '' as $$
declare d public.match_drafts; acc uuid; result text := 'none';
begin
  select * into d from public.match_drafts where id = p_draft and paid_at is null for update;
  if found then
    insert into public.match_accounts (email, profile, ready, rescore) values (lower(p_email), d.profile, true, true)
      on conflict (email) do nothing returning id into acc;
    if acc is null then
      update public.match_accounts set profile = d.profile, ready = true, rescore = true where email = lower(p_email) and not ready;
    end if;
    update public.match_drafts set paid_at = now(), account_id = acc, profile = '{}' where id = d.id;
    result := case when acc is null then 'login' else 'made' end;
  end if;
  update public.match_accounts set plan_on = true, plan_checked = now() where email = lower(p_email);
  return result;
end $$;
revoke execute on function public.match_plan_started(text, text) from public, anon, authenticated;
grant execute on function public.match_plan_started(text, text) to service_role;
