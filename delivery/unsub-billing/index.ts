// "You unsubscribed, but your paid plan is still on" email. Unsubscribing in Buttondown never touches
// Stripe, so a payer who unsubscribes would keep being charged for alerts they no longer get.
// Buttondown webhook (event subscriber.unsubscribed) -> this function -> Resend.
//
// Safe to call by anyone: it trusts only the subscriber id in the body, re-reads that subscriber from
// Buttondown, and emails only someone who is unsubscribed AND has a live monthly plan in
// playbook_orders, at most once a week (playbook_orders.unsub_notice_at). It never cancels anything.
// Secrets: BUTTONDOWN_API_KEY, RESEND_API_KEY; optional REPLY_TO.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const PORTAL = "https://internsignal.com/billing/";
const WEEK = 7 * 864e5;

export function stillBilledEmail() {
  return {
    subject: "Your InternSignal plan is still active",
    text: `You unsubscribed, so we've stopped sending you internship alerts. Your $9.99 a month plan is separate, and it's still active.\n\nTo stop being charged, cancel on your billing page: ${PORTAL}\nSign in with this email address. You'll get a sign-in link from Calstead Studios, our parent company.\n\nAlready cancelled? You can ignore this.\nUnsubscribed by accident? Reply to this email and we'll turn your alerts back on.\n\nInternSignal by Calstead Studios · internsignal.com`,
    html: `<div style="font:16px/1.6 Inter,Arial,sans-serif;color:#0f172a;max-width:560px">
<p style="font-size:22px;font-weight:700;margin:0 0 12px">Your paid plan is still active.</p>
<p>You unsubscribed, so we've stopped sending you internship alerts. Your $9.99 a month plan is separate, and <b>you'll keep being charged until you cancel it</b>.</p>
<p style="margin:20px 0"><a href="${PORTAL}" style="display:inline-block;background:#1f6feb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Cancel on your billing page</a></p>
<p>Sign in with this email address. You'll get a sign-in link from Calstead Studios, our parent company.</p>
<p>Already cancelled? You can ignore this.<br>Unsubscribed by accident? Reply to this email and we'll turn your alerts back on.</p>
<p style="color:#64748b;font-size:13px;margin-top:28px">InternSignal by Calstead Studios · internsignal.com</p></div>`,
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  if (body.event_type !== "subscriber.unsubscribed") return json({ ignored: true });
  const id = String(body.data?.subscriber ?? body.data?.subscriber_id ?? body.data?.id ?? "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return json({ error: "no subscriber id" }, 400);

  const r = await fetch(`https://api.buttondown.com/v1/subscribers/${encodeURIComponent(id)}`, { headers: { Authorization: `Token ${env("BUTTONDOWN_API_KEY")}` } });
  if (!r.ok) { console.error("bd get", r.status, await r.text()); return json({ error: "subscriber lookup failed" }, 502); }
  const s = await r.json();
  // Answers stay the same for payers and non-payers, so a caller can't learn who pays.
  if (s.type !== "unsubscribed") { console.log("not unsubscribed:", s.type); return json({ ok: true }); }

  const email = String(s.email_address ?? "").trim().toLowerCase();
  // Their account's high alerts are emails too. The matches stay: they're part of the plan. Alerts can be turned back on there.
  const { error: pingErr } = await db.from("match_accounts").update({ ping: false }).eq("email", email);
  if (pingErr) console.error("account", pingErr);
  const { data: rows, error } = await db.from("playbook_orders").select("id, unsub_notice_at")
    .eq("email", email).eq("product", "monthly").eq("alerts", "on").not("stripe_subscription", "is", null);
  if (error) { console.error(error); return json({ error: "db" }, 500); }
  if (!rows?.length) { console.log("no live plan"); return json({ ok: true }); }
  const recent = rows.find((o) => o.unsub_notice_at && Date.now() - Date.parse(o.unsub_notice_at) < WEEK);
  if (recent) { console.log("already told this week"); return json({ ok: true }); }

  // Claim before sending so a retried webhook can't send twice.
  const order = rows[0];
  let claim = db.from("playbook_orders").update({ unsub_notice_at: new Date().toISOString() }).eq("id", order.id);
  claim = order.unsub_notice_at ? claim.eq("unsub_notice_at", order.unsub_notice_at) : claim.is("unsub_notice_at", null);
  const { data: got, error: claimErr } = await claim.select("id");
  if (claimErr) { console.error(claimErr); return json({ error: "db" }, 500); }
  if (!got?.length) return json({ ok: true });

  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "InternSignal <founder@internsignal.com>", to: [email], reply_to: env("REPLY_TO") || "founder@calsteadstudios.com", ...stillBilledEmail() }),
  }).catch((e) => { console.error(e); return null; });
  if (!sent?.ok) {
    if (sent) console.error("resend", sent.status, await sent.text());
    await db.from("playbook_orders").update({ unsub_notice_at: order.unsub_notice_at }).eq("id", order.id); // let the retry try again
    return json({ error: "send failed" }, 502);
  }
  console.log("sent still-billed notice for order", order.id);
  return json({ ok: true });
});
