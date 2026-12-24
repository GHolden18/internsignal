// Stripe webhook for every InternSignal purchase. On a paid Checkout Session it:
//  - saves the order (all products) in playbook_orders,
//  - playbook/bundle: makes a 7-day stamped download link,
//  - season/bundle: turns on instant alerts (Buttondown subscriber, tag "paid-season",
//    type "regular" so a paying buyer skips the double opt-in),
//  - sends one receipt-style email that matches what was bought.
// monthly ($9.99 subscription): same as season, plus the subscription id is saved; when Stripe sends
// customer.subscription.deleted (cancelled at period end, or unpaid), the paid-season tag comes off.
// Free week with a card: a monthly checkout with a 7-day trial arrives with payment_status
// "no_payment_required" or "paid", with amount_subtotal 0. Alerts go on at once, the welcome email gives the first charge date and how to
// cancel, and Stripe's customer.subscription.trial_will_end (3 days before) sends the reminder.
// Secrets: STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, BUTTONDOWN_API_KEY; optional FROM_EMAIL, REPLY_TO.
import { createClient } from "npm:@supabase/supabase-js@2";
import { parsePicks, withPicks } from "../_shared/alert-rules.ts";
import { buyerEmail, endedEmail, trialEmail, trialEndingEmail } from "../_shared/emails.ts";
import { draftFromRef, isTrial, picksFromRef, productOf, randomToken, sha256Hex, TRIAL_DAYS, verifyStripe } from "../_shared/util.ts";

const LINK_DAYS = 7;
const env = (k: string) => Deno.env.get(k) ?? "";
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

async function sendEmail(to: string, e: { subject: string; html: string; text: string }): Promise<boolean> {
  const key = env("RESEND_API_KEY");
  if (!key) { console.error("RESEND_API_KEY not set"); return false; }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env("FROM_EMAIL") || "InternSignal <playbook@internsignal.com>",
      to: [to], reply_to: env("REPLY_TO") || "founder@calsteadstudios.com", ...e,
    }),
  });
  if (!r.ok) console.error("resend failed", r.status, await r.text());
  return r.ok;
}

type Alerts = { status: "on" | "failed"; subId?: string; code?: string };
/** Make sure the buyer is an active subscriber tagged paid-season, with the fields they picked (null = didn't say, keep what they have). */
async function turnOnAlerts(email: string, picks: string[] | null = null): Promise<Alerts> {
  const key = env("BUTTONDOWN_API_KEY");
  if (!key) { console.error("BUTTONDOWN_API_KEY not set"); return { status: "failed" }; }
  const tagged = (tags: string[]) => Array.from(new Set([...(picks ? withPicks(tags, picks) : tags), "paid-season"]));
  const h = { Authorization: `Token ${key}`, "Content-Type": "application/json" };
  const url = `https://api.buttondown.com/v1/subscribers/${encodeURIComponent(email)}`;
  const got = await fetch(url, { headers: h });
  let r: Response;
  if (got.ok) {
    const s = await got.json();
    const patch: Record<string, unknown> = { tags: tagged(s.tags ?? []) };
    // A buyer who never confirmed (or unsubscribed earlier) has just paid for alerts: make them active.
    if (["unactivated", "unsubscribed", "blocked"].includes(s.type)) patch.type = "regular";
    r = await fetch(url, { method: "PATCH", headers: h, body: JSON.stringify(patch) });
  } else {
    r = await fetch("https://api.buttondown.com/v1/subscribers", { method: "POST", headers: h, body: JSON.stringify({ email_address: email, type: "regular", tags: tagged([]) }) });
    // The spam firewall may accept a new address but mark it "blocked". A paying buyer is real: unblock.
    if (r.ok) {
      const made = await r.clone().json().catch(() => ({}));
      if (made.type && made.type !== "regular") r = await fetch(url, { method: "PATCH", headers: h, body: JSON.stringify({ type: "regular" }) });
    }
  }
  if (!r.ok) { console.error("buttondown failed", r.status, await r.text()); return { status: "failed" }; }
  const sub = await r.json().catch(() => ({}));
  return { status: "on", subId: sub.id, code: sub.referral_code || undefined };
}

/** Tell the owner when a paid buyer's alerts couldn't be turned on, so a person can add them. */
async function warnOwner(email: string, product: string, session: string): Promise<void> {
  await sendEmail(env("REPLY_TO") || "founder@calsteadstudios.com", {
    subject: `Action needed: add ${email} to InternSignal alerts`,
    html: `<p>A ${product} buyer paid, but Buttondown refused to add them to alerts (usually its spam firewall).</p><p>Buyer: <b>${email}</b><br>Order: ${session}</p><p>Fix: in Buttondown, add or unblock this subscriber with the tag <b>paid-season</b>.</p>`,
    text: `A ${product} buyer paid, but Buttondown refused to add them to alerts.\nBuyer: ${email}\nOrder: ${session}\nFix: in Buttondown, add or unblock this subscriber with the tag paid-season.`,
  }).catch((e) => console.error(e));
}

/** Take the paid-season tag off when a monthly plan ends. Returns "ended" or "failed". */
async function turnOffAlerts(email: string): Promise<string> {
  const key = env("BUTTONDOWN_API_KEY");
  if (!key) return "failed";
  const h = { Authorization: `Token ${key}`, "Content-Type": "application/json" };
  const url = `https://api.buttondown.com/v1/subscribers/${encodeURIComponent(email)}`;
  const got = await fetch(url, { headers: h });
  if (got.status === 404) return "ended";
  if (!got.ok) return "failed";
  const s = await got.json();
  const tags = (s.tags ?? []).filter((t: string) => t !== "paid-season");
  const r = await fetch(url, { method: "PATCH", headers: h, body: JSON.stringify({ tags }) });
  if (!r.ok) { console.error("buttondown untag failed", r.status, await r.text()); return "failed"; }
  return "ended";
}

async function subscriptionEnded(sub: { id: string }) {
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: row } = await db.from("playbook_orders").select("id, email, alerts").eq("stripe_subscription", sub.id).maybeSingle();
  if (!row) return json({ ignored: "unknown subscription" });
  if (row.alerts === "ended") return json({ ok: true, duplicate: true });
  // Another live paid plan for the same email keeps alerts on.
  const { data: others } = await db.from("playbook_orders").select("id").eq("email", row.email).eq("alerts", "on").neq("id", row.id);
  const result = others?.length ? "ended" : await turnOffAlerts(row.email).catch(() => "failed");
  if (result === "failed") return json({ error: "untag" }, 500); // Stripe retries
  await db.from("playbook_orders").update({ alerts: "ended" }).eq("id", row.id);
  // Have the account look its plan up again now, not at its next half-hourly check. (Accounts we gave away are dated 2099.)
  const { error } = await db.from("match_accounts").update({ plan_checked: null }).eq("email", row.email).lt("plan_checked", "2090-01-01");
  if (error) console.error("account", error);
  await sendEmail(row.email, endedEmail()).catch((e) => console.error(e));
  return json({ ok: true, ended: sub.id });
}

/** Three days before a free week turns into a paid month: say what will be charged, when, and how to stop it. */
async function trialEnding(sub: { id: string; trial_end?: number | null; cancel_at_period_end?: boolean; cancel_at?: number | null; items?: { data?: { price?: { unit_amount?: number | null } }[] } }) {
  if (!sub.trial_end) return json({ ignored: "no trial" });
  if (sub.cancel_at_period_end || sub.cancel_at) return json({ ignored: "already cancelled" });
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: row, error } = await db.from("playbook_orders").select("id, email, trial_reminded_at").eq("stripe_subscription", sub.id).maybeSingle();
  if (error) { console.error(error); return json({ error: "db" }, 500); } // Stripe retries
  if (!row) { console.error("trial ending, but no order for", sub.id); return json({ ignored: "unknown subscription" }); }
  if (row.trial_reminded_at) return json({ ok: true, duplicate: true });
  // Inviting 3 friends moves the first charge back a month (the referral function). Ignore a notice about the old date.
  const { data: reward } = await db.from("referral_rewards").select("ends_at").eq("stripe_subscription", sub.id).maybeSingle();
  if (reward && Date.parse(reward.ends_at) - sub.trial_end * 1000 > 864e5) return json({ ignored: "charge was moved back" });
  const cents = sub.items?.data?.[0]?.price?.unit_amount; // what this plan really costs: $9.99, or more with Skills
  if (!(await sendEmail(row.email, trialEndingEmail(new Date(sub.trial_end * 1000).toISOString(), reward ? "month" : "week", cents ? `$${(cents / 100).toFixed(2)}` : undefined)))) return json({ error: "email" }, 500);
  await db.from("playbook_orders").update({ trial_reminded_at: new Date().toISOString() }).eq("id", row.id);
  return json({ ok: true, reminded: sub.id });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.text();
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret || !(await verifyStripe(body, req.headers.get("stripe-signature"), secret))) return json({ error: "bad signature" }, 400);

  const event = JSON.parse(body);
  if (event.type === "customer.subscription.deleted") return await subscriptionEnded(event.data.object);
  if (event.type === "customer.subscription.trial_will_end") return await trialEnding(event.data.object);
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) return json({ ignored: event.type });
  const s = event.data.object;
  const trial = isTrial(s);
  if (s.payment_status !== "paid" && !trial) return json({ waiting: s.payment_status });
  const email: string | undefined = (s.customer_details?.email ?? s.customer_email)?.trim().toLowerCase();
  const product = productOf(s);
  const ref = picksFromRef(s.client_reference_id);
  let picks = ref === null ? null : parsePicks(ref);
  if (!email || !product) { console.error("no email or product", s.id); return json({ ignored: "unknown product" }); }

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  // The answers typed on /start/ have the full list: Stripe's reference holds 200 characters, too few for many fields.
  const draft = draftFromRef(s.client_reference_id);
  if (draft) {
    const { data: d } = await db.from("match_drafts").select("profile").eq("id", draft).maybeSingle();
    if (d?.profile?.fields?.length) picks = parsePicks(d.profile.fields);
  }
  const { data: existing } = await db.from("playbook_orders").select("id, emailed_at, alerts").eq("stripe_session", s.id).maybeSingle();
  if (existing?.emailed_at) {
    // Already emailed. If turning on alerts failed last time, retry just that step.
    if (existing.alerts !== "failed") return json({ ok: true, duplicate: true });
    const again = (await turnOnAlerts(email, picks).catch(() => ({ status: "failed" }))).status;
    await db.from("playbook_orders").update({ alerts: again }).eq("id", existing.id);
    return again === "on" ? json({ ok: true, alerts: again }) : json({ error: "alerts" }, 500);
  }

  const hasPlaybook = product === "playbook" || product === "bundle";
  const hasAlerts = product !== "playbook";
  const on: Alerts | null = hasAlerts ? await turnOnAlerts(email, picks).catch((e): Alerts => { console.error(e); return { status: "failed" }; }) : null;
  const alerts = on?.status ?? null;
  if (hasAlerts) { // the student's account, with what they typed on /start/. A problem here must not hold up the order.
    const { error } = await db.rpc("match_plan_started", { p_draft: draft, p_email: email });
    if (error) console.error("account", error);
  }
  const trialEnds = trial ? new Date((s.created + TRIAL_DAYS * 86400) * 1000).toISOString() : null;

  const token = randomToken();
  const row = {
    stripe_session: s.id, email, product, alerts,
    stripe_subscription: s.subscription ?? null,
    trial_ends_at: trialEnds,
    amount_cents: s.amount_subtotal ?? s.amount_total ?? null,
    token_hash: await sha256Hex(token),
    // Season-only orders have no playbook: their token can never download anything.
    max_downloads: hasPlaybook ? 10 : 0,
    expires_at: new Date(Date.now() + LINK_DAYS * 864e5).toISOString(),
  };
  const { data: saved, error } = existing
    ? await db.from("playbook_orders").update(row).eq("id", existing.id).select("id").single()
    : await db.from("playbook_orders").insert(row).select("id").single();
  if (error) { console.error(error); return json({ error: "db" }, 500); }

  const link = hasPlaybook ? `${env("SUPABASE_URL")}/functions/v1/playbook-download?t=${token}` : null;
  const { data: inv } = await db.from("referral_settings").select("enabled").eq("id", 1).maybeSingle();
  const code = inv?.enabled ? on?.code : undefined;
  const paid = s.amount_total == null ? undefined : { subtotal: s.amount_subtotal ?? s.amount_total, total: s.amount_total };
  if (!(await sendEmail(email, trialEnds ? trialEmail(trialEnds, on?.subId, code, picks) : buyerEmail(product, link, LINK_DAYS, code, paid, picks)))) return json({ error: "email" }, 500); // Stripe retries
  await db.from("playbook_orders").update({ emailed_at: new Date().toISOString() }).eq("id", saved.id);
  if (alerts === "failed") { await warnOwner(email, product, s.id); return json({ error: "alerts" }, 500); } // Stripe retries the alerts step
  return json({ ok: true, product, alerts });
});
