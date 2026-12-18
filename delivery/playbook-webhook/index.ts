// Stripe webhook: on a paid Checkout Session for the playbook or bundle, make a
// 7-day download link and email it to the buyer. Bundle/season buyers are also
// tagged "paid-season" in Buttondown. Secrets: STRIPE_WEBHOOK_SECRET, RESEND_API_KEY,
// optional BUTTONDOWN_API_KEY, FROM_EMAIL, REPLY_TO.
import { createClient } from "npm:@supabase/supabase-js@2";
import { esc, productOf, randomToken, sha256Hex, verifyStripe } from "../_shared/util.ts";

const LINK_DAYS = 7;
const env = (k: string) => Deno.env.get(k) ?? "";
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

function emailHtml(link: string, product: string): string {
  const season = product === "bundle"
    ? `<p style="margin:0 0 16px">Your season of instant alerts is on too. They'll arrive at this same email address.</p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Inter,Arial,sans-serif;color:#0b1220">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px">InternSignal</p>
<h1 style="font-size:24px;margin:0 0 12px">Your Internship Playbook is ready.</h1>
<p style="margin:0 0 16px">Thanks for buying. Download your copy below. The link works for ${LINK_DAYS} days, so save the PDF somewhere you'll find it.</p>
${season}
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#1F6FEB;color:#fff;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:600;display:inline-block">Download the playbook</a></p>
<p style="margin:0 0 16px;color:#5b6475;font-size:14px">Your copy is licensed to you and marked with your email. Please don't share or repost it.</p>
<p style="margin:0;color:#5b6475;font-size:14px">Questions or a broken link? Just reply to this email.</p>
<p style="margin:32px 0 0;color:#8a93a3;font-size:12px">InternSignal by Calstead Studios · internsignal.com</p>
</div></body></html>`;
}

async function sendEmail(to: string, link: string, product: string): Promise<boolean> {
  const key = env("RESEND_API_KEY");
  if (!key) { console.error("RESEND_API_KEY not set"); return false; }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env("FROM_EMAIL") || "InternSignal <playbook@internsignal.com>",
      to: [to],
      reply_to: env("REPLY_TO") || "founder@calsteadstudios.com",
      subject: "Your Internship Playbook download",
      html: emailHtml(link, product),
      text: `Your Internship Playbook is ready.\n\nDownload (works for ${LINK_DAYS} days): ${link}\n\nYour copy is licensed to you and marked with your email. Please don't share or repost it.\nQuestions? Reply to this email.\n\nInternSignal by Calstead Studios`,
    }),
  });
  if (!r.ok) console.error("resend failed", r.status, await r.text());
  return r.ok;
}

async function tagSeason(email: string): Promise<void> {
  const key = env("BUTTONDOWN_API_KEY");
  if (!key) return;
  const h = { Authorization: `Token ${key}`, "Content-Type": "application/json" };
  const got = await fetch(`https://api.buttondown.com/v1/subscribers/${encodeURIComponent(email)}`, { headers: h });
  if (got.ok) {
    const s = await got.json();
    const tags = Array.from(new Set([...(s.tags ?? []), "paid-season"]));
    const r = await fetch(`https://api.buttondown.com/v1/subscribers/${encodeURIComponent(email)}`, { method: "PATCH", headers: h, body: JSON.stringify({ tags }) });
    if (!r.ok) console.error("buttondown patch failed", r.status);
  } else {
    const r = await fetch("https://api.buttondown.com/v1/subscribers", { method: "POST", headers: h, body: JSON.stringify({ email_address: email, tags: ["paid-season"] }) });
    if (!r.ok) console.error("buttondown create failed", r.status);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.text();
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret || !(await verifyStripe(body, req.headers.get("stripe-signature"), secret))) return json({ error: "bad signature" }, 400);

  const event = JSON.parse(body);
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) return json({ ignored: event.type });
  const s = event.data.object;
  if (s.payment_status !== "paid") return json({ waiting: s.payment_status });
  const email: string | undefined = s.customer_details?.email ?? s.customer_email;
  const product = productOf(s);
  if (!email || !product) { console.error("no email or product", s.id); return json({ ignored: "unknown product" }); }

  if (product === "season" || product === "bundle") await tagSeason(email).catch((e) => console.error(e));
  if (product === "season") return json({ ok: true, product });

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: existing } = await db.from("playbook_orders").select("id, emailed_at").eq("stripe_session", s.id).maybeSingle();
  if (existing?.emailed_at) return json({ ok: true, duplicate: true });

  const token = randomToken();
  const row = { stripe_session: s.id, email, product, token_hash: await sha256Hex(token), expires_at: new Date(Date.now() + LINK_DAYS * 864e5).toISOString() };
  const { data: saved, error } = existing
    ? await db.from("playbook_orders").update(row).eq("id", existing.id).select("id").single()
    : await db.from("playbook_orders").insert(row).select("id").single();
  if (error) { console.error(error); return json({ error: "db" }, 500); }

  const link = `${env("SUPABASE_URL")}/functions/v1/playbook-download?t=${token}`;
  if (!(await sendEmail(email, link, product))) return json({ error: "email" }, 500); // Stripe retries
  await db.from("playbook_orders").update({ emailed_at: new Date().toISOString() }).eq("id", saved.id);
  return json({ ok: true, product });
});
