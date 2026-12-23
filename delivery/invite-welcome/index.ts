// "Here's your invite link" email, sent once to each subscriber right after they confirm.
// Buttondown webhook (event subscriber.confirmed) -> this function -> Resend.
// Buttondown's own confirm/welcome emails can't be edited on the Basic plan, so this is the
// email that carries each person's link: https://internsignal.com/?ref=<their referral_code>.
//
// Safe to call by anyone: it trusts nothing in the body but the subscriber id, re-reads that
// subscriber from Buttondown, sends only to a confirmed subscriber, and only once ever
// (public.invite_welcome). Follows the invite program's switches (referral_settings enabled + emails_on).
// Secrets: BUTTONDOWN_API_KEY, RESEND_API_KEY; optional REFERRAL_FROM, REPLY_TO.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const CONFIRMED = ["regular", "premium", "gifted", "trialed"];

export function inviteEmail(code: string) {
  const link = `https://internsignal.com/?ref=${code}&src=email-invite-welcome`;
  const progress = `https://internsignal.com/invite.html?ref=${code}`;
  const alerts = "https://internsignal.com/?src=em-welcome#pricing";
  return {
    subject: "You're in. Here's your invite link",
    text: `You're on the InternSignal list. The free roundup of new engineering internships and co-ops comes every Monday.\n\nDon't want to wait for Monday? Instant alerts email you minutes after a role opens. $9.99 a month, cancel anytime:\n${alerts}\n\nKnow other engineering students hunting for internships? Send them your invite link:\n${link}\n\nWhen 3 of them join with their school email and confirm it, you get a month of instant alerts free: an email minutes after a new role opens. It starts on its own and there's nothing to cancel.\n\nSee who's joined: ${progress}`,
    html: `<div style="font:16px/1.6 Inter,Arial,sans-serif;color:#0f172a;max-width:560px">
<p style="font-size:22px;font-weight:700;margin:0 0 12px">You're in.</p>
<p>The free roundup of new engineering internships and co-ops comes every Monday.</p>
<p><b>Don't want to wait for Monday?</b> Instant alerts email you minutes after a role opens. $9.99 a month, cancel anytime. <a href="${alerts}" style="color:#1f6feb">Get instant alerts</a></p>
<p><b>Invite 3 friends, get a month of instant alerts free.</b> When 3 engineering students join with their school email and confirm it, you get an email minutes after a new role opens, for a month. It starts on its own and there's nothing to cancel.</p>
<p style="margin:18px 0 6px;color:#475569;font-size:14px">Your invite link</p>
<p style="margin:0 0 18px"><a href="${link}" style="font-family:Menlo,Consolas,monospace;color:#1f6feb">internsignal.com/?ref=${code}</a></p>
<p><a href="${progress}" style="display:inline-block;background:#1f6feb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">See who's joined</a></p>
<p style="color:#64748b;font-size:13px;margin-top:28px">InternSignal by Calstead Studios</p></div>`,
  };
}

Deno.serve(async (req) => {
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
  const e = inviteEmail(String(s.referral_code).toLowerCase());
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("REFERRAL_FROM") || "InternSignal <founder@internsignal.com>", to: [s.email_address], reply_to: env("REPLY_TO") || "founder@calsteadstudios.com", ...e }),
  });
  if (!sent.ok) {
    console.error("resend", sent.status, await sent.text());
    await db.from("invite_welcome").delete().eq("subscriber_id", s.id ?? id); // let Buttondown's retry try again
    return json({ error: "send failed" }, 502);
  }
  return json({ sent: true });
});
