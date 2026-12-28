# Playbook delivery

Runs on the Calstead Supabase project (calstead-portal, ref zlndifxflsisksppjnso) as two Edge Functions.
Deployed copies inline the `_shared` files next to `index.ts` (imports `./stamp.ts`, `./util.ts`).

1. A buyer pays through a Stripe Payment Link (metadata `product` = playbook | bundle | season;
   after payment it redirects to https://internsignal.com/thanks.html).
2. Stripe calls `playbook-webhook` (event `checkout.session.completed`). It checks the Stripe
   signature, records the order in `public.playbook_orders` (RLS on, no public access), makes a
   random token (only its SHA-256 is stored) and emails the buyer a 7-day link through Resend.
   Bundle and season buyers are tagged `paid-season` in Buttondown.
3. `playbook-download?t=…` checks the token (expiry, max 10 downloads), loads `master.pdf` from the
   private `playbook` storage bucket and returns it stamped with the buyer's email on every page
   (footer + faint diagonal mark + PDF metadata).

Function secrets (Supabase dashboard > Edge Functions > Secrets):
- `STRIPE_WEBHOOK_SECRET` (whsec_…, from the Stripe webhook endpoint)
- `RESEND_API_KEY`
- `BUTTONDOWN_API_KEY` (optional; bundle/season tagging)
- `FROM_EMAIL` (optional, default `InternSignal <playbook@internsignal.com>`), `REPLY_TO` (optional)

To update the guide: upload a new PDF over `playbook/master.pdf`. Future downloads use it.
To resend a link: clear `emailed_at` for the order and resend the event from the Stripe dashboard.

## Invite link email (`invite-welcome` function)

Buttondown's own confirm and welcome emails can't carry a per-person link on the Basic plan, so right after
someone confirms, Buttondown's webhook (Settings > API > Webhooks, event `subscriber.confirmed`) calls
`invite-welcome`, which emails them "You're in. Here's your invite link" from founder@internsignal.com with
`internsignal.com/?ref=<their referral_code>`. One email per subscriber ever (table `public.invite_welcome`);
it follows the invite program's `referral_settings` switches. Deploy with verify_jwt off.

```sql
create table if not exists public.invite_welcome (
  subscriber_id text primary key, email text not null, referral_code text not null,
  sent_at timestamptz not null default now());
alter table public.invite_welcome enable row level security;
```

## Unsubscribed but still paying (`unsub-billing` function)

Unsubscribing in Buttondown stops the emails but not the Stripe plan. Buttondown's webhook (event
`subscriber.unsubscribed`) calls `unsub-billing`, which emails anyone with a live monthly plan a link to
internsignal.com/billing/, at most once a week. It never cancels a plan itself (Gabe's choice, Dec 21, 2026).
Deploy with verify_jwt off.

```sql
alter table public.playbook_orders add column if not exists unsub_notice_at timestamptz;
```

## Invite program (`referral` function)

Invite 3 friends, get one free month of instant alerts. Rules Gabe agreed (Dec 19, 2026): a friend counts
only if they sign up through the inviter's link with a school email (`.edu`), are new to the list, and
confirm their email. One free month per person, ever.

- Invite link: `https://internsignal.com/?ref=CODE`, where CODE is Buttondown's own per-subscriber
  `referral_code` (Buttondown > Settings > General > Referrals must be on). The weekly roundup prints each
  reader's link with `{{ subscriber.referral_code }}` when `alerts.json` has `"referrals": true`.
  Progress page: `https://internsignal.com/invite.html?ref=CODE`.
- `referral` (verify_jwt off; deployed copy inlines `_shared/referral-rules.ts`):
  `GET ?ref=` progress, `POST {action:"join"}` records the friend, then the page submits the normal Buttondown signup form
  (tags `weekly` + `invited`; API-created subscribers get blocked by the spam firewall),
  `POST {action:"sweep"}` (hourly, `.github/workflows/referrals.yml`) marks confirmed friends as counted,
  starts free months (Buttondown tag `referral-month`, 30 days), ends them, and sends the two reward emails
  through Resend (unlocked; ending in 3 days with the $9.99 a month alerts link).
- Someone on the $9.99 plan or in its free week gets the free month on the plan: the sweep moves the Stripe
  subscription's `trial_end` one month past the current period with no proration, so the next charge lands a month
  later. `metadata.referral_month` on the subscription stops a retry from adding a second month. Stripe's
  `trial_will_end` then fires 3 days before the new date and `playbook-webhook` sends the reminder. People with no
  plan, or a cancelled one, get the `referral-month` tag for 30 days instead.
- Needs the secret `STRIPE_API_KEY`: a restricted key with only Subscriptions = Write. Without it, plan rewards wait.
- `alter table public.referral_rewards add column if not exists stripe_subscription text;`
- A friend's link opens the free-week pop-up. Starting the free week or confirming the roundup email both count.
- The invite link is in the free-week and monthly welcome emails (`_shared/emails.ts`), so `invite-welcome` skips buyers.
- Tables: `referrals`, `referral_rewards`, `referral_settings` (RLS on, no public access).
- Switches, in `referral_settings`: `enabled` (site sections, joins, sweep), `emails_on` (reward emails).
  Both start false. `notify.py` sends instant alerts to `paid-season` OR `referral-month`.

## Club codes (`club` function)

Student clubs get a code. The first 10 members (per code, `club_codes.seats`) who sign up at
`internsignal.com/club.html?c=CODE` with that school's email (`club_codes.email_domain`, subdomains ok)
and confirm it get one free month of instant alerts (Gabe chose one month, Dec 20, 2026). Seats go to
whoever confirms first. One club perk per person, ever. Members already on the list start at once.
The confirmation page asks for a LinkedIn Page follow; it is not required (LinkedIn can't tell us who followed).

- Tables: `club_settings` (one row: `enabled`, `emails_on`, `last_sweep`), `club_codes`, `club_redemptions`
  (RLS on, no public access).
- Reward: Buttondown tag `club-month`; `notify.py` sends alerts to `paid-season`, `referral-month` or `club-month`.
- Sweep: hourly in `.github/workflows/referrals.yml`, and `confirmed.html` nudges it after each confirmation.
- Emails (Resend): "free month is on" (asks for a LinkedIn follow) and a 3-day "ending" note with the $9.99 a month alerts link.

Add a club:

```sql
insert into club_codes (code, club, school, email_domain, contact_email)
values ('aiaa-purdue', 'AIAA Purdue', 'Purdue University', 'purdue.edu', 'officer@purdue.edu');
```

Switch on: `update club_settings set enabled = true, emails_on = true where id = 1;`
Pause one club: `update club_codes set active = false where code = '...';`
Who claimed: `select code, status, count(*) from club_redemptions group by 1, 2 order by 1;`

## Free week with a card (`playbook-webhook`)

Gabe, Dec 23, 2026: the free week takes a card and becomes $9.99 a month unless cancelled. It replaces the no-card week below.

- The last slide of `/start/` shows the price, the first charge date and an unticked consent box, then opens a Stripe payment link
  ($9.99 monthly price, 7-day trial, redirect `https://internsignal.com/thanks.html?p=trial`) with the email and
  `client_reference_id=<source>__d_<draft>__f_<fields>`. `playbook-webhook` turns that draft into the account
  (`match_plan_started`, in `match/signup.sql`), and thanks.html signs the browser in (`match` action `claim`). Trial length lives in three places: the link, `TRIAL_DAYS`, the site copy.
- `checkout.session.completed` with `payment_status: no_payment_required` turns alerts on (tag `paid-season` + field tags),
  saves `trial_ends_at`, and emails the terms, first charge date and cancel link.
- `customer.subscription.trial_will_end` (Stripe sends it 3 days before) emails the reminder. **The Stripe webhook must be
  subscribed to this event**, and to `customer.subscription.deleted`, which turns alerts off.
- California also wants a yearly reminder for plans that keep renewing: due from December 2027, not built.

```sql
alter table public.playbook_orders add column if not exists trial_ends_at timestamptz, add column if not exists trial_reminded_at timestamptz;
```

## Field picks and the no-card free week (`alerts` function, plus `invite-welcome`)

Offered Dec 22-23, 2026 only. The site no longer starts these; the code stays so people who signed up for one still get it.
Once `free_weeks` has no open rows, `free_week_settings.enabled` can go off.
The form sends the choice as `metadata__plan` = `week` or `roundup`; only `week` starts one. Everyone can choose which
fields they hear about.

- Picks: the signup form sends `metadata__fields` ("mechanical,aerospace"). On confirm, `invite-welcome` turns them
  into Buttondown tags `f-mechanical`, `f-aerospace`, and so on. No `f-` tag means every field. People change
  them at `internsignal.com/fields.html?s=<subscriber id>`, linked from the welcome email and every alert.
- `notify.py` sends people without picks one email with every new role, and pickers one email per set of fields.
- Week: `invite-welcome` adds the tag `free-week` and a `free_weeks` row (one per person ever; not for club members or
  anyone who already has alerts). `alerts` `{action:"sweep"}` (hourly, `referrals.yml`) emails a reminder 2 days before
  the end and takes the tag off at the end.
- Stop new weeks: `update free_week_settings set enabled = false where id = 1;` and also change the site copy that
  promises it (index, subscribed, confirmed, terms, pages.py).
- Deploy both with verify_jwt off.

```sql
create table public.free_week_settings (id int primary key default 1 check (id = 1), enabled boolean not null default false, last_sweep timestamptz);
insert into public.free_week_settings (id) values (1);
create table public.free_weeks (
  email text primary key, subscriber_id text not null, started_at timestamptz not null default now(),
  ends_at timestamptz not null, ending_emailed_at timestamptz, ended_at timestamptz);
alter table public.free_week_settings enable row level security;
alter table public.free_weeks enable row level security;
```

## Mailing address and opt-outs (`_shared/mail-footer.ts`)

US law (CAN-SPAM) wants a postal address and an opt-out on marketing email. `club-outreach`, `club`, `referral`,
`invite-welcome` and `alerts` add both to every email, and send nothing if the address can't be read.

- The address is in `public.mail_settings`, not in this public repo. Change it:
  `update mail_settings set postal_address = '...' where id = 1;`
- Someone replies "unsubscribe" or "no thanks": within 10 business days, run
  `insert into email_optouts (email) values (lower('...')) on conflict do nothing;` and unsubscribe them in Buttondown too
  (that is what stops the roundup and alerts).
- To deploy one of these without copying code around, deploy a one-line `index.ts` that imports the pushed file pinned to a
  commit: `import "https://raw.githubusercontent.com/gholden18/internsignal/<full sha>/delivery/club/index.ts";`
- `club-outreach` (verify_jwt off) sends the cold club emails: rows in `public.club_outreach` with `approved = true`.
  Don't put the address or opt-out in `body`; the function adds them.

```sql
create table public.mail_settings (id int primary key default 1 check (id = 1), postal_address text not null);
create table public.email_optouts (email text primary key check (email = lower(email)), note text, created_at timestamptz not null default now());
alter table public.mail_settings enable row level security;
alter table public.email_optouts enable row level security;
```

## Student accounts and AI matching (`match` function, `match_push.py`, `docs/account/`)

Gabe, Dec 23, 2026: every student can make an account, add a résumé that gets broken into editable blocks, and say what
they want. Each new role is compared with every profile, and a strong fit sends a high alert.

- **Sign-in** is one email with a 6-digit code and a link (each works once, for 1 hour), from `login@internsignal.com` so
  it doesn't get lost among the alerts. 5 wrong codes an hour per address, then only the link works. Kept in our own tables. Supabase Auth on this project
  belongs to the Calstead client portal, so students never get mixed in with portal clients.
- **Who has a plan** (`planOn`): a subscription in `playbook_orders` counts only while Stripe says `active` or `trialing`
  (`STRIPE_API_KEY`), so a failed card or a cancelled plan hides the matches even if a webhook is missed. Checked again
  every 30 minutes, or at once when Stripe says a plan ended. Free months and club months are Buttondown tags. To give
  someone an account, set `plan_on = true, plan_checked = '2099-01-01'`.
- **Account menu** (top right of `docs/account/`; `/billing/` opens it): upgrade, next charge, cancel, undo a cancel, card,
  receipts, log out, delete. Cancelling runs to the end of what's paid for. Deleting an account stops the plan at once
  first, and refuses to delete if Stripe doesn't confirm. Card and receipts open Stripe's page already signed in, which
  needs "Customer portal: write" on the restricted `STRIPE_API_KEY`; without it people sign in there with an emailed code.
- **Résumé**: the file goes to the AI once and is not stored. The student checks the blocks before anything is saved.
- **Jobs**: `match_push.py` runs at the end of every `notify.py`. It signs its requests with `MATCH_KEY`, or with
  `BUTTONDOWN_API_KEY` if that isn't set, which the scanner and the function both already have (they must be the same key).
- **Matching**: plain rules first (`_shared/match-rules.ts`: citizenship, degree, graduation, term, country, field, skipped
  companies), then the AI scores what's left. A new profile gets its 40 closest open roles read. 80+ is strong, 65+ is good.
- **Playbook** (`book` action; paid since Dec 24, 2026): the full text is in `public.playbook_chapters` (`match/book.sql`), never in
  this public repo. It opens for anyone `planOn` says yes to, and for people confirmed on the email list by Dec 24, 2026, who had it
  while it was free (`match_accounts.book_free`). Everyone else gets Chapter 2 on `/playbook/`. To update it: export the Claude Doc to
  XML outside the repo, run `python playbook.py playbook.xml chapters.json`, commit only `docs/playbook/`, and save the changed
  chapters' `html` from chapters.json into the table. The current XML is in the project files: `internship-playbook/product/web/`.
- **Emails** go only to people whose instant alerts are on (Buttondown tags). Everyone else sees matches on the page.
  "Send only high alerts" adds the tag `matches-only`, which `notify.py` leaves out of the regular alerts.
- **Cost**: Claude Haiku 5.5 (`MATCH_MODEL` changes it). `match_settings.daily_ai_calls` is a hard daily stop.
  `select * from match_usage order by day desc;` shows calls and tokens.

Launch: 1) run `delivery/match/schema.sql`; 2) add the secret `ANTHROPIC_API_KEY`; 3) deploy `match` with verify_jwt off;
4) try it with your own address: `update match_settings set testers = '{you@school.edu}', emails_on = true;`
5) merge, and set `"matching": true` in `alerts.json` (loading every open role takes about 90 minutes at 25 a minute, and cost about $1 in Dec 2026);
6) `update match_settings set enabled = true;`. Pause everything: `enabled = false, emails_on = false`.

## Skills tab (`practice` function, `docs/account/skills.js`)

Practice interviews and calls, typed or out loud, with a score. Claude plans and scores, a smaller Claude plays the other person when it's typed, and OpenAI's GPT-Live plays them out loud (the browser talks to it directly; our server opens the call and hangs up). On for every student since Dec 27, 2026 (`practice_settings.stage`).

**Switches** (`update practice_settings set ...`): `stage` = `off`, `testers` (only the emails in `testers`, with full access) or `on`. `voice_on` needs the `OPENAI_API_KEY` secret too; without it everything is typed. Caps: `month_minutes` 120, `session_minutes` 15, `trial_minutes` 10 (a free week gets one session), `typed_a_day` 5. `month_budget` is the most we spend on all students together in a month, in dollars; practice stops there until the 1st. `select * from practice_usage` shows what was spent.

**Setup, once:** run `practice/schema.sql`, `practice/sweep.sql` and `match/lockdown.sql`, then deploy `practice` with verify_jwt off. The sweep runs every minute and hangs up calls that ran past their limit.

**Launch:**
1. Stripe: the $19.99 monthly price is `price_1UrRySKlHFAa6WPwFycWd47W` (made Dec 27, 2026). Its id goes in `price_ids`, and `price_text` must match. The Stripe key needs Subscriptions: write.
2. OpenAI: make an API key on an account with a card and a monthly limit, and save it as the `OPENAI_API_KEY` secret.
3. `update practice_settings set stage = 'testers', voice_on = true, testers = '{you@example.com}'` and make one real call. The first real call worked on Dec 24, 2026. Each partner's voice is set in `VOICES` (`_shared/practice-rules.ts`) and must match their drawing in `docs/account/skills.js`.
4. `update practice_settings set stage = 'on'`.

**Plan:** "Add Skills" moves the student's $9.99 subscription to the first price in `price_ids`. A new month starts that day, less what's left of the old one, and nothing changes if the card fails. In a free week nothing is due until it ends. "Go back" keeps Skills until the next charge. The Stripe calls were checked in Stripe's sandbox on Dec 27, 2026 (upgrade, failed card, going back, free week). `practice` pins its Stripe API version, because the September 2026 one changed how `billing_cycle_anchor` is sent.

Never sent to the AI: email, name, GPA, work status. Audio is never stored. Erasing a session removes its words, plan and score, and keeps the minutes.

## Limits and lockdown

What stops one person, or a bot, from running up costs or reading what isn't theirs:

- `match`: login emails (6 an hour per address, 100 per network), wrong codes (5 an hour), résumé reads (20 an hour per network
  before signup, 500 a day for everyone without an account, 5 a day per student), messages (25 a day), and `match_settings.daily_ai_calls`
  over all of it. Requests over 6 MB are refused.
- `hit` and `alerts`: 60 and 30 calls a minute per network, counted in memory (`_shared/limit.ts`). No address is stored.
- `x-forwarded-for` is safe to count by: Supabase overwrites it, so callers can't fake it (checked Dec 24, 2026).
- Database: row-level security on every table with no public policies, and `match/lockdown.sql` takes away the public API's table
  rights too. Add new InternSignal tables to that list.
- `/account/`, `/start/` and `thanks.html` carry a Content-Security-Policy that only lets them talk to this site and our Supabase
  project. A new outside service on those pages has to be added to it.
