// InternSignal invite program. Each subscriber's invite link is
//   https://internsignal.com/?ref={{ subscriber.referral_code }}   (Buttondown's own per-subscriber code)
// When 3 friends sign up through it with a school (.edu) email and confirm that email,
// the inviter gets one free month of instant alerts. One free month per person, ever.
//   - On the $9.99 plan or in its free week: their next charge moves back a month in Stripe (trial_end, no proration).
//   - No plan, or one they've cancelled: Buttondown tag "referral-month" for 30 days, which notify.py sends to
//     alongside "paid-season". No card, ends on its own.
//
//   GET  ?ref=CODE                      -> progress for that link (counts only, no emails)
//   POST {action:"join", email, ref}    -> record a friend's invite; the page then submits the normal Buttondown
//                                          signup form (same path and spam checks as every other signup)
//   POST {action:"sweep"}               -> count confirmed friends, start/end free months, send reward emails
//                                          (hourly from GitHub Actions; safe to call any time)
//
// Everything is off until referral_settings.enabled = true; reward emails also need emails_on = true.
// Secrets: BUTTONDOWN_API_KEY, RESEND_API_KEY, STRIPE_API_KEY (restricted key, Subscriptions: write);
// optional REFERRAL_FROM, REPLY_TO. Without STRIPE_API_KEY, rewards for people on a plan wait; nothing is lost.
import { createClient } from "npm:@supabase/supabase-js@2";
import { addDays, CONFIRMED, ENDING_NOTICE_DAYS, isStudentEmail, judgeFriend, NEEDED, normEmail, plusMonth, REWARD_DAYS, validCode, validEmail } from "../_shared/referral-rules.ts";
import { readyToSend } from "../_shared/mail-footer.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const REWARD_TAG = "referral-month";
const ALERTS_LINK = "https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03";

// ---------- Buttondown ----------
const bd = (path: string, init: RequestInit = {}) => fetch(`https://api.buttondown.com/v1${path}`, {
  ...init, headers: { Authorization: `Token ${env("BUTTONDOWN_API_KEY")}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
});
type Sub = { id: string; email_address: string; type: string; tags: string[]; referral_code?: string };

async function subscriberByCode(code: string): Promise<Sub | null> {
  const r = await bd(`/subscribers?referral_code=${encodeURIComponent(code)}`);
  if (!r.ok) { console.error("bd code lookup", r.status, await r.text()); return null; }
  const page = await r.json();
  // Only trust an exact match on the code, whatever the filter returns.
  return (page.results ?? []).find((s: Sub) => (s.referral_code ?? "").toLowerCase() === code.toLowerCase()) ?? null;
}
async function subscriber(idOrEmail: string): Promise<Sub | null | "error"> {
  const r = await bd(`/subscribers/${encodeURIComponent(idOrEmail)}`);
  if (r.status === 404) return null;
  if (!r.ok) { console.error("bd get", r.status, await r.text()); return "error"; }
  return await r.json();
}
async function setTags(id: string, tags: string[]): Promise<boolean> {
  const r = await bd(`/subscribers/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ tags }) });
  if (!r.ok) console.error("bd tags", r.status, await r.text());
  return r.ok;
}

// ---------- Stripe ----------
type Plan = { id: string; status: string; ends: number; cancelling: boolean; rewarded?: string };
async function stripeSub(id: string, change?: Record<string, string>): Promise<Plan | null> {
  const key = env("STRIPE_API_KEY");
  if (!key) { console.error("STRIPE_API_KEY not set: a reward is waiting for", id); return null; }
  const r = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(id)}`, {
    method: change ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Stripe-Version": "2026-11-18.endive", ...(change ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: change ? new URLSearchParams(change) : undefined,
  });
  if (!r.ok) { console.error("stripe", r.status, await r.text()); return null; }
  const s = await r.json();
  return { id: s.id, status: s.status, ends: s.items?.data?.[0]?.current_period_end ?? s.current_period_end ?? s.trial_end, cancelling: !!(s.cancel_at_period_end || s.cancel_at), rewarded: s.metadata?.referral_month };
}
/** Move a plan's next charge back one month. The mark on the subscription makes a retry safe: it can't add a second month. */
async function skipAMonth(p: Plan, code: string): Promise<number | null> {
  if (p.rewarded) return p.ends;
  const next = plusMonth(p.ends);
  return (await stripeSub(p.id, { trial_end: String(next), proration_behavior: "none", "metadata[referral_month]": code })) ? next : null;
}

// ---------- email ----------
async function sendEmail(to: string, e: { subject: string; html: string; text: string }): Promise<boolean> {
  const mail = await readyToSend(db, to, e);
  if (typeof mail === "string") return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("REFERRAL_FROM") || "InternSignal <founder@internsignal.com>", to: [to], reply_to: env("REPLY_TO") || "founder@calsteadstudios.com", ...mail }),
  });
  if (!r.ok) console.error("resend", r.status, await r.text());
  return r.ok;
}
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Chicago" });
const wrap = (inner: string) => `<div style="font:16px/1.6 Inter,Arial,sans-serif;color:#0f172a;max-width:560px">${inner}<p style="color:#64748b;font-size:13px;margin-top:28px">InternSignal by Calstead Studios</p></div>`;
export const unlockEmail = (endsAt: string) => ({
  subject: "Your free month of instant alerts is on",
  text: `Three of your friends joined InternSignal with their school email, so instant alerts are on for you, free, until ${fmtDate(endsAt)}.\n\nYou'll get an email minutes after a new engineering internship or co-op opens. Nothing to set up and nothing to cancel: it just ends on ${fmtDate(endsAt)}.\n\nThanks for spreading the word.`,
  html: wrap(`<p style="font-size:22px;font-weight:700;margin:0 0 12px">Your free month is on.</p><p>Three of your friends joined InternSignal with their school email, so <b>instant alerts are on for you, free, until ${fmtDate(endsAt)}</b>.</p><p>You'll get an email minutes after a new engineering internship or co-op opens. Nothing to set up and nothing to cancel: it just ends on ${fmtDate(endsAt)}.</p><p>Thanks for spreading the word.</p>`),
});
export const planEmail = (nextCharge: string) => ({
  subject: "Your next month of instant alerts is on us",
  text: `Three of your friends joined InternSignal with their school email, so your next month is on us.\n\nYour next charge is now ${fmtDate(nextCharge)}, a month later than before. Your alerts keep coming, and there's nothing to set up. After that your plan carries on at $9.99 a month plus any sales tax until you cancel. We'll email you 3 days before that charge.\n\nCancel or manage your plan: https://internsignal.com/billing/\n\nThanks for spreading the word.`,
  html: wrap(`<p style="font-size:22px;font-weight:700;margin:0 0 12px">Your next month is on us.</p><p>Three of your friends joined InternSignal with their school email, so <b>your next charge is now ${fmtDate(nextCharge)}</b>, a month later than before.</p><p>Your alerts keep coming, and there's nothing to set up. After that your plan carries on at $9.99 a month plus any sales tax until you cancel. We'll email you 3 days before that charge.</p><p><a href="https://internsignal.com/billing/" style="color:#1f6feb">Cancel or manage your plan</a></p><p>Thanks for spreading the word.</p>`),
});
export const endingEmail = (endsAt: string) => ({
  subject: `Your free instant alerts end ${fmtDate(endsAt)}`,
  text: `Your free month of instant alerts ends on ${fmtDate(endsAt)}. After that you'll still get the free weekly roundup.\n\nWant to keep instant alerts? They are $9.99 a month, renewing monthly until you cancel: ${ALERTS_LINK}`,
  html: wrap(`<p style="font-size:22px;font-weight:700;margin:0 0 12px">Your free month ends ${fmtDate(endsAt)}.</p><p>After that you'll still get the free weekly roundup.</p><p>Want to keep instant alerts? They are $9.99 a month, renewing monthly until you cancel.</p><p><a href="${ALERTS_LINK}" style="display:inline-block;background:#1f6feb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Keep instant alerts</a></p>`),
});

// ---------- actions ----------
async function settings() {
  const { data } = await db.from("referral_settings").select("*").eq("id", 1).single();
  return data ?? { enabled: false, emails_on: false, last_sweep: null };
}

async function progress(code: string) {
  const { data: rows } = await db.from("referrals").select("status").eq("referrer_code", code.toLowerCase());
  const { data: reward } = await db.from("referral_rewards").select("ends_at, ended_at, stripe_subscription").eq("referrer_code", code.toLowerCase()).maybeSingle();
  const n = (s: string) => (rows ?? []).filter((r) => r.status === s).length;
  return { needed: NEEDED, counted: n("counted"), pending: n("pending"), reward: reward ? { ends_at: reward.ends_at, active: !reward.ended_at, plan: !!reward.stripe_subscription } : null };
}

async function join(rawEmail: string, rawCode: string, ip: string) {
  const email = normEmail(rawEmail), code = String(rawCode ?? "").trim().toLowerCase();
  if (!validEmail(email)) return json({ error: "Please enter a valid email." }, 400);
  if (!validCode(code)) return json({ error: "That invite link doesn't look right." }, 400);
  // Light abuse guard: at most 10 invite signups an hour from one network.
  const since = new Date(Date.now() - 36e5).toISOString();
  const { count } = await db.from("referrals").select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", since);
  if ((count ?? 0) >= 10) return json({ error: "Too many signups from here. Try again later." }, 429);

  const inviter = await subscriberByCode(code);
  if (!inviter) return json({ error: "That invite link doesn't look right." }, 400);
  const student = isStudentEmail(email);
  const base = { referrer_code: code, referrer_id: inviter.id, referrer_email: normEmail(inviter.email_address), friend_email: email, student, ip };

  const { data: dup } = await db.from("referrals").select("id").eq("friend_email", email).maybeSingle();
  if (dup) return json({ ok: true, already: true, student });
  if (base.referrer_email === email) {
    await db.from("referrals").insert({ ...base, status: "self", decided_at: new Date().toISOString() });
    return json({ ok: true, already: true, student });
  }
  const existing = await subscriber(rawEmail.trim()) ;
  const existingNorm = existing === null && rawEmail.trim().toLowerCase() !== email ? await subscriber(email) : existing;
  if (existingNorm === "error") return json({ error: "Something went wrong. Try again in a minute." }, 502);
  if (existingNorm) {
    // Already on the list before this invite: it doesn't count.
    await db.from("referrals").insert({ ...base, friend_id: existingNorm.id, status: "already_subscribed", decided_at: new Date().toISOString() });
    return json({ ok: true, already: true, student });
  }
  // New to the list: record the invite, then the page submits the normal Buttondown signup form.
  // (Creating subscribers through the API trips Buttondown's spam firewall, which marks them "blocked"
  // so they never get the confirm email; the form is the path every other signup uses.)
  // The sweep finds them by this address and counts them once they confirm.
  await db.from("referrals").insert({ ...base, friend_raw: rawEmail.trim().toLowerCase(), status: student ? "pending" : "not_student", decided_at: student ? null : new Date().toISOString() });
  return json({ ok: true, subscribe: true, student });
}

async function sweep(emailsOn: boolean) {
  const out = { counted: 0, dead: 0, expired: 0, granted: 0, ended: 0, emails: 0 };
  // 1) Pending friends: confirmed -> counted.
  const { data: pend } = await db.from("referrals").select("id, friend_id, friend_raw, friend_email, created_at").eq("status", "pending").limit(500);
  for (const p of pend ?? []) {
    const s = await subscriber(p.friend_id ?? p.friend_raw ?? p.friend_email);
    if (s === "error") continue;
    const verdict = judgeFriend(s ? s.type : null, p.created_at);
    if (verdict === "wait") continue;
    await db.from("referrals").update({ status: verdict, decided_at: new Date().toISOString() }).eq("id", p.id);
    out[verdict]++;
  }
  // 2) Inviters who reached 3 and have never had a free month -> start it.
  const { data: counted } = await db.from("referrals").select("referrer_code, referrer_id, referrer_email").eq("status", "counted");
  const tally = new Map<string, { n: number; id: string; email: string }>();
  for (const c of counted ?? []) { const t = tally.get(c.referrer_code) ?? { n: 0, id: c.referrer_id, email: c.referrer_email }; t.n++; tally.set(c.referrer_code, t); }
  const { data: had } = await db.from("referral_rewards").select("referrer_code");
  const already = new Set((had ?? []).map((h) => h.referrer_code));
  for (const [code, t] of tally) {
    if (t.n < NEEDED || already.has(code)) continue;
    const s = await subscriber(t.id);
    if (!s || s === "error" || !["regular", "premium", "gifted", "trialed"].includes(s.type)) continue;
    // On a Stripe plan? Then the free month goes on the plan.
    const { data: order, error } = await db.from("playbook_orders").select("id, stripe_subscription").eq("email", s.email_address.toLowerCase())
      .eq("alerts", "on").not("stripe_subscription", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) { console.error(error); continue; }
    let from = Date.now();
    if (order) {
      const plan = await stripeSub(order.stripe_subscription);
      if (!plan) continue; // try again next hour
      if (["active", "trialing"].includes(plan.status) && !plan.cancelling) {
        const next = await skipAMonth(plan, code);
        if (!next) continue;
        const ends = new Date(next * 1000).toISOString();
        const { error: e } = await db.from("referral_rewards").insert({ referrer_code: code, referrer_id: s.id, referrer_email: s.email_address, ends_at: ends, stripe_subscription: plan.id });
        if (e) { console.error(e); continue; }
        // The first charge moved, so the "3 days before" reminder is due again.
        await db.from("playbook_orders").update({ trial_ends_at: ends, trial_reminded_at: null }).eq("id", order.id);
        out.granted++;
        continue;
      }
      // Already cancelled: the free month follows the time they have left.
      if (plan.cancelling && plan.ends * 1000 > from) from = plan.ends * 1000;
    }
    if (!(await setTags(s.id, Array.from(new Set([...(s.tags ?? []), REWARD_TAG]))))) continue;
    const ends = addDays(from, REWARD_DAYS);
    await db.from("referral_rewards").insert({ referrer_code: code, referrer_id: s.id, referrer_email: s.email_address, ends_at: ends });
    out.granted++;
  }
  // 3) Free months: emails and endings.
  const { data: live } = await db.from("referral_rewards").select("*").is("ended_at", null);
  for (const w of live ?? []) {
    const now = Date.now(), ends = Date.parse(w.ends_at);
    const plan = !!w.stripe_subscription; // Stripe ends these itself, and playbook-webhook sends the reminder
    if (now >= ends && plan) { await db.from("referral_rewards").update({ ended_at: new Date().toISOString() }).eq("referrer_code", w.referrer_code); out.ended++; continue; }
    if (now >= ends) {
      const s = await subscriber(w.referrer_id);
      if (s === "error") continue;
      if (s && !(await setTags(s.id, (s.tags ?? []).filter((t) => t !== REWARD_TAG)))) continue; // paid-season (if they bought) is untouched
      await db.from("referral_rewards").update({ ended_at: new Date().toISOString() }).eq("referrer_code", w.referrer_code);
      out.ended++;
      continue;
    }
    if (!emailsOn) continue;
    if (w.unlock_emailed_at && (plan || w.ending_emailed_at || ends - now >= ENDING_NOTICE_DAYS * 864e5)) continue; // nothing due
    const s = await subscriber(w.referrer_id);
    if (!s || s === "error" || !CONFIRMED.has(s.type)) continue; // left the list: no more email
    if (!w.unlock_emailed_at && (await sendEmail(w.referrer_email, (plan ? planEmail : unlockEmail)(w.ends_at)))) {
      await db.from("referral_rewards").update({ unlock_emailed_at: new Date().toISOString() }).eq("referrer_code", w.referrer_code); out.emails++;
    } else if (!plan && w.unlock_emailed_at && !w.ending_emailed_at && ends - now < ENDING_NOTICE_DAYS * 864e5 && (await sendEmail(w.referrer_email, endingEmail(w.ends_at)))) {
      await db.from("referral_rewards").update({ ending_emailed_at: new Date().toISOString() }).eq("referrer_code", w.referrer_code); out.emails++;
    }
  }
  await db.from("referral_settings").update({ last_sweep: new Date().toISOString() }).eq("id", 1);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const st = await settings();
  const url = new URL(req.url);
  if (req.method === "GET") {
    const code = url.searchParams.get("ref") ?? "";
    if (!st.enabled) return json({ enabled: false });
    if (!code) return json({ enabled: true });
    if (!validCode(code)) return json({ error: "bad code" }, 400);
    return json({ enabled: true, ...(await progress(code)) });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  if (!st.enabled) return json({ enabled: false, error: "Invites aren't open yet." }, 403);
  if (body.action === "join") {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
    return await join(String(body.email ?? ""), String(body.ref ?? ""), ip);
  }
  if (body.action === "sweep") {
    // Public but harmless: it only moves things forward, at most once every 5 minutes.
    if (st.last_sweep && Date.now() - Date.parse(st.last_sweep) < 5 * 60e3) return json({ skipped: "recent" });
    return json(await sweep(!!st.emails_on));
  }
  return json({ error: "unknown action" }, 400);
});
