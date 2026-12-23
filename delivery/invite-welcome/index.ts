// "Here's your invite link" email, sent once to each subscriber right after they confirm.
// Buttondown webhook (event subscriber.confirmed) -> this function -> Resend.
// Buttondown's own confirm/welcome emails can't be edited on the Basic plan, so this is the
// email that carries each person's link: https://internsignal.com/?ref=<their referral_code>.
//
// Safe to call by anyone: it trusts nothing in the body but the subscriber id, re-reads that
// subscriber from Buttondown, sends only to a confirmed subscriber, and only once ever
// (public.invite_welcome). Follows the invite program's switches (referral_settings enabled + emails_on).
// It also saves the fields the student picked on the signup form (metadata "fields" -> tags f-mechanical, ...)
// and, while free_week_settings.enabled is true, starts their free first week of instant alerts if they asked for it on the form (metadata "plan" = "week"; tag "free-week";
// one per person ever, table public.free_weeks; the `alerts` function ends it). Club members, who get a month
// from their club, and anyone who already has alerts don't get a week.
// Secrets: BUTTONDOWN_API_KEY, RESEND_API_KEY; optional REFERRAL_FROM, REPLY_TO.
import { createClient } from "npm:@supabase/supabase-js@2";
import { OTHER_ALERT_TAGS, parsePicks, picksText, WEEK_DAYS, WEEK_TAG, withPicks } from "../_shared/alert-rules.ts";
import { addDays, normEmail } from "../_shared/referral-rules.ts";
import { readyToSend } from "../_shared/mail-footer.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const CONFIRMED = ["regular", "premium", "gifted", "trialed"];

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Chicago" });
export function inviteEmail(code: string, subId: string, picks: string[], weekEnds: string | null, hasAlerts = false) {
  const link = `https://internsignal.com/?ref=${code}&src=email-invite-welcome`;
  const progress = `https://internsignal.com/invite.html?ref=${code}`;
  const alerts = "https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03?client_reference_id=em-welcome";
  const fields = `https://internsignal.com/fields.html?s=${subId}`;
  const day = weekEnds ? fmtDate(weekEnds) : "";
  const about = picksText(picks);
  const change = picks.length ? "Change your fields" : "Pick just your fields";
  const btn = (href: string, label: string) => `<a href="${href}" style="display:inline-block;background:#1f6feb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">${label}</a>`;
  return {
    subject: weekEnds ? "You're in. Your free week of instant alerts is on" : "You're in. Here's your invite link",
    text: `You're on the InternSignal list. The free roundup of new engineering internships and co-ops comes every Monday.\n\n` + (weekEnds
      ? `Instant alerts are on for you, free, until ${day}. You'll get an email when we spot a new role, usually within minutes of it opening. No card, and it ends on its own.\n\nYou'll hear about: ${about}.\n${change}: ${fields}\n\n`
      : hasAlerts ? "" : `Don't want to wait for Monday? Instant alerts email you when we spot a new role, usually within minutes of it opening. $9.99 a month, cancel anytime:\n${alerts}\n\n`)
      + `Know other engineering students hunting for internships? Send them your invite link:\n${link}\n\nWhen 3 of them join with their school email and confirm it, you get a month of instant alerts free. On the paid plan? Your next month is on us. On the free roundup? Alerts turn on for a month, no card.\n\nSee who's joined: ${progress}`,
    html: `<div style="font:16px/1.6 Inter,Arial,sans-serif;color:#0f172a;max-width:560px">
<p style="font-size:22px;font-weight:700;margin:0 0 12px">You're in.</p>
` + (weekEnds
      ? `<p><b>Instant alerts are on for you, free, until ${day}.</b> You'll get an email when we spot a new role, usually within minutes of it opening. No card, and it ends on its own.</p>
<p>You'll hear about: <b>${about.replace(/&/g, "&amp;")}</b>.</p>
<p>${btn(fields, change)}</p>
<p>The free roundup comes every Monday, and you keep that after the week ends.</p>
`
      : `<p>The free roundup of new engineering internships and co-ops comes every Monday.</p>
` + (hasAlerts ? "" : `<p><b>Don't want to wait for Monday?</b> Instant alerts email you when we spot a new role, usually within minutes of it opening. $9.99 a month, cancel anytime. <a href="${alerts}" style="color:#1f6feb">Get instant alerts</a></p>
`)) + `<p style="margin-top:28px"><b>Invite 3 friends, get a month of instant alerts free.</b> It starts when 3 engineering students join with their school email and confirm it. On the paid plan, your next month is on us. On the free roundup, alerts turn on for a month, no card.</p>
<p style="margin:18px 0 6px;color:#475569;font-size:14px">Your invite link</p>
<p style="margin:0 0 18px"><a href="${link}" style="font-family:Menlo,Consolas,monospace;color:#1f6feb">internsignal.com/?ref=${code}</a></p>
<p><a href="${progress}" style="color:#1f6feb">See who's joined</a></p>
<p style="color:#64748b;font-size:13px;margin-top:28px">InternSignal by Calstead Studios</p></div>`,
  };
}

/** Save picked fields and start the free week, in one tag update. Returns when the week ends, or null for no week. */
async function setUpAlerts(s: { id: string; email_address: string; tags?: string[] }, picks: string[], wantsWeek: boolean): Promise<string | null> {
  const tags = s.tags ?? [], email = normEmail(s.email_address);
  let ends: string | null = null, started = false;
  const { data: st } = await db.from("free_week_settings").select("enabled").eq("id", 1).maybeSingle();
  if (wantsWeek && st?.enabled && !tags.includes("club") && !OTHER_ALERT_TAGS.some((t) => tags.includes(t))) {
    const { data: had } = await db.from("free_weeks").select("subscriber_id, ends_at, ended_at").eq("email", email).maybeSingle();
    // One week per person, ever. The same subscriber mid-week is just a retry of this email.
    if (had) ends = had.subscriber_id === s.id && !had.ended_at && Date.parse(had.ends_at) > Date.now() ? had.ends_at : null;
    else {
      ends = addDays(Date.now(), WEEK_DAYS);
      const { error } = await db.from("free_weeks").insert({ email, subscriber_id: s.id, ends_at: ends });
      if (error) { console.error("free week", error); ends = null; } else started = true;
    }
  }
  const want = [...new Set([...(picks.length ? withPicks(tags, picks) : tags), ...(ends ? [WEEK_TAG] : [])])];
  if (want.length === tags.length && want.every((t) => tags.includes(t))) return ends;
  const r = await fetch(`https://api.buttondown.com/v1/subscribers/${encodeURIComponent(s.id)}`, {
    method: "PATCH", headers: { Authorization: `Token ${env("BUTTONDOWN_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ tags: want }),
  });
  if (r.ok) return ends;
  console.error("bd tags", r.status, await r.text());
  if (started) await db.from("free_weeks").delete().eq("email", email); // don't promise, or use up, a week that never started
  return null;
}

async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  if (body.event_type !== "subscriber.confirmed") return json({ ignored: body.event_type ?? "no event" });
  const id = String(body.data?.subscriber ?? body.data?.subscriber_id ?? body.data?.id ?? "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return json({ error: "no subscriber id" }, 400);

  const { data: st } = await db.from("referral_settings").select("enabled, emails_on").eq("id", 1).single();
  if (!st?.enabled || !st?.emails_on) return json({ skipped: "invite program off" });
  const { data: done } = await db.from("invite_welcome").select("subscriber_id").eq("subscriber_id", id).maybeSingle();
  if (done) return json({ skipped: "already sent" });

  const r = await fetch(`https://api.buttondown.com/v1/subscribers/${encodeURIComponent(id)}`, { headers: { Authorization: `Token ${env("BUTTONDOWN_API_KEY")}` } });
  if (!r.ok) { console.error("bd get", r.status, await r.text()); return json({ error: "subscriber lookup failed" }, 502); }
  const s = await r.json();
  if (!CONFIRMED.includes(s.type) || !s.referral_code) return json({ skipped: `not ready (${s.type}, code ${s.referral_code ? "yes" : "no"})` });

  // Claim first so a retried webhook can't send twice.
  const { error: claim } = await db.from("invite_welcome").insert({ subscriber_id: s.id ?? id, email: s.email_address, referral_code: s.referral_code });
  if (claim) return json({ skipped: "already sent" });
  const picks = parsePicks(s.metadata?.fields);
  const e = inviteEmail(String(s.referral_code).toLowerCase(), s.id ?? id, picks, await setUpAlerts({ ...s, id: s.id ?? id }, picks, s.metadata?.plan === "week"),
    OTHER_ALERT_TAGS.some((t) => (s.tags ?? []).includes(t)));
  // Buyers already got their invite link in the welcome email from playbook-webhook.
  if ((s.tags ?? []).includes("paid-season")) return json({ skipped: "buyer email has the link" });
  const mail = await readyToSend(db, s.email_address, e);
  if (mail === "optout") return json({ skipped: "asked us not to email" });
  if (mail === "error") {
    await db.from("invite_welcome").delete().eq("subscriber_id", s.id ?? id); // let Buttondown's retry try again
    return json({ error: "footer unavailable" }, 502);
  }
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("REFERRAL_FROM") || "InternSignal <founder@internsignal.com>", to: [s.email_address], reply_to: env("REPLY_TO") || "founder@calsteadstudios.com", ...mail }),
  });
  if (!sent.ok) {
    console.error("resend", sent.status, await sent.text());
    await db.from("invite_welcome").delete().eq("subscriber_id", s.id ?? id); // let Buttondown's retry try again
    return json({ error: "send failed" }, 502);
  }
  return json({ sent: true });
}
Deno.serve(handler);
