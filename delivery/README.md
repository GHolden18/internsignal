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
