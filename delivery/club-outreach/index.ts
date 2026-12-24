// Sends the club outreach emails in public.club_outreach through Resend, from founder@calsteadstudios.com.
// Only rows a person approved (approved = true) whose send_after has passed, oldest first, at most `limit` per call
// (default 10). Rows are added with SQL; see delivery/README.md. POST {"limit": 10}.
// Plain-text body; the HTML part is the same text with links made clickable. No click tracking, so links stay as written.
// Every email gets our mailing address and an opt-out line. Nothing goes out without the address, or to anyone in email_optouts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { optedOut, postalAddress, STOP_OUTREACH } from "../_shared/mail-footer.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const FROM = env("OUTREACH_FROM") || "InternSignal <founder@calsteadstudios.com>";
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
export function toHtml(text: string): string {
  const linked = esc(text).replace(/https:\/\/[^\s<()]*[^\s<().,;:!?]/g, (u) => `<a href="${u}">${u.replace(/^https:\/\//, "")}</a>`);
  return `<div style="font:15px/1.55 Arial,sans-serif;color:#111">${linked.split("\n\n").map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("")}</div>`;
}

// Anyone can call this, so the answer never says who was emailed.
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  const address = await postalAddress(db);
  if (!address) return json({ error: "no mailing address in mail_settings, nothing sent" }, 500);
  const limit = Math.min(Math.max(Number(body.limit) || 10, 1), 20);
  const { data: rows } = await db.from("club_outreach").select("*").eq("approved", true).is("sent_at", null)
    .lte("send_after", new Date().toISOString()).order("id").limit(limit);
  const out: unknown[] = [];
  for (const r of rows ?? []) {
    const stop = await optedOut(db, r.to_email);
    if (stop) {
      if (stop === true) await db.from("club_outreach").update({ approved: false, error: "opted out" }).eq("id", r.id);
      out.push({ id: r.id, ok: false, error: stop === true ? "opted out" : "opt-out check failed" });
      continue;
    }
    const text = `${r.body}\n\n${address}\n${STOP_OUTREACH}`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [r.to_email], reply_to: "founder@calsteadstudios.com", subject: r.subject, text, html: toHtml(text) }),
    });
    const t = await res.text();
    if (res.ok) {
      const id = JSON.parse(t).id ?? null;
      await db.from("club_outreach").update({ sent_at: new Date().toISOString(), resend_id: id, error: null }).eq("id", r.id);
      out.push({ id: r.id, ok: true });
    } else {
      await db.from("club_outreach").update({ error: `${res.status} ${t.slice(0, 300)}` }).eq("id", r.id);
      out.push({ id: r.id, ok: false, error: res.status });
    }
  }
  return json({ sent: out });
});
