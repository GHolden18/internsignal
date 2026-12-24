// Instant-alert settings and the free first week.
//
//   GET  ?s=SUBSCRIBER_ID                 -> their picked fields, and whether alerts are on (never an email address)
//   POST {action:"save", s, fields:[..]}  -> save the fields they want alerts for (empty = every field)
//   POST {action:"sweep"}                 -> end finished free weeks, send the "keep your alerts" email (hourly, GitHub Actions)
//
// Free weeks START in invite-welcome, when a new subscriber confirms their email (free_week_settings.enabled).
// Turning that switch off stops new weeks; the sweep still finishes the ones already running.
// Secrets: BUTTONDOWN_API_KEY, RESEND_API_KEY; optional REFERRAL_FROM, REPLY_TO.
import { createClient } from "npm:@supabase/supabase-js@2";
import { OTHER_ALERT_TAGS, parsePicks, picksFromTags, validSubId, WEEK_NOTICE_DAYS, WEEK_TAG, withPicks } from "../_shared/alert-rules.ts";
import { CONFIRMED } from "../_shared/referral-rules.ts";
import { readyToSend } from "../_shared/mail-footer.ts";
import { limiter } from "../_shared/limit.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

const allowed = limiter(30); // a minute. Each call asks Buttondown, which limits us in turn

type Sub = { id: string; email_address: string; type: string; tags: string[] };
const bd = (path: string, init: RequestInit = {}) => fetch(`https://api.buttondown.com/v1${path}`, {
  ...init, headers: { Authorization: `Token ${env("BUTTONDOWN_API_KEY")}`, "Content-Type": "application/json" },
});
async function subscriber(id: string): Promise<Sub | null | "error"> {
  const r = await bd(`/subscribers/${encodeURIComponent(id)}`);
  if (r.status === 404) return null;
  if (!r.ok) { console.error("bd get", r.status, await r.text()); return "error"; }
  return await r.json();
}
async function setTags(id: string, tags: string[]): Promise<boolean> {
  const r = await bd(`/subscribers/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ tags }) });
  if (!r.ok) console.error("bd tags", r.status, await r.text());
  return r.ok;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Chicago" });
export function endingEmail(endsAt: string, subId: string) {
  const buy = "https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03?client_reference_id=em-freeweek-end";
  const fields = `https://internsignal.com/fields.html?s=${subId}`;
  const day = fmtDate(endsAt);
  return {
    subject: `Your free instant alerts end ${day}`,
    text: `Your free week of instant alerts ends on ${day}. Nothing will be charged, and you'll still get the free roundup every Monday.\n\nWant to keep hearing about new roles as we spot them? Instant alerts are $9.99 a month, renewing monthly until you cancel:\n${buy}\n\nGetting too many, or the wrong kind? Pick only the fields you want:\n${fields}`,
    html: `<div style="font:16px/1.6 Inter,Arial,sans-serif;color:#0f172a;max-width:560px">
<p style="font-size:22px;font-weight:700;margin:0 0 12px">Your free week ends ${day}.</p>
<p>Nothing will be charged, and you'll still get the free roundup every Monday.</p>
<p><b>Want to keep hearing about new roles as we spot them?</b> Instant alerts are $9.99 a month, renewing monthly until you cancel.</p>
<p><a href="${buy}" style="display:inline-block;background:#1f6feb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Keep instant alerts</a></p>
<p>Getting too many, or the wrong kind? <a href="${fields}" style="color:#1f6feb">Pick only the fields you want</a>.</p>
<p style="color:#64748b;font-size:13px;margin-top:28px">InternSignal by Calstead Studios</p></div>`,
  };
}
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

async function view(s: Sub) {
  const { data: week } = await db.from("free_weeks").select("ends_at").eq("subscriber_id", s.id).is("ended_at", null).maybeSingle();
  const other = OTHER_ALERT_TAGS.some((t) => s.tags.includes(t));
  return { ok: true, fields: picksFromTags(s.tags), alerts: other || s.tags.includes(WEEK_TAG), week_ends: other ? null : week?.ends_at ?? null };
}

async function sweep() {
  const out = { ended: 0, emails: 0 };
  const { data: live } = await db.from("free_weeks").select("*").is("ended_at", null).limit(500);
  for (const w of live ?? []) {
    const left = Date.parse(w.ends_at) - Date.now();
    if (left > WEEK_NOTICE_DAYS * 864e5 || (left > 0 && w.ending_emailed_at)) continue;
    const s = await subscriber(w.subscriber_id);
    if (s === "error") continue;
    if (left <= 0) {
      if (s && !(await setTags(s.id, s.tags.filter((t) => t !== WEEK_TAG)))) continue; // paid and earned tags untouched
      await db.from("free_weeks").update({ ended_at: new Date().toISOString() }).eq("email", w.email);
      out.ended++;
      continue;
    }
    // Skip people who left the list, or whose alerts carry on anyway (they bought, or earned a free month).
    if (!s || !CONFIRMED.has(s.type) || OTHER_ALERT_TAGS.some((t) => s.tags.includes(t))) continue;
    // Mark first, so a crash can't email someone twice; undo if the send is refused.
    await db.from("free_weeks").update({ ending_emailed_at: new Date().toISOString() }).eq("email", w.email);
    if (await sendEmail(s.email_address, endingEmail(w.ends_at, s.id))) out.emails++;
    else await db.from("free_weeks").update({ ending_emailed_at: null }).eq("email", w.email);
  }
  return out;
}

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (!allowed(req)) return json({ error: "Too many tries. Wait a minute and try again." }, 429);
  const isGet = req.method === "GET";
  if (!isGet && req.method !== "POST") return json({ error: "method" }, 405);
  const body = isGet ? {} : await req.json().catch(() => ({}));
  if (body.action === "sweep") {
    const { data: st } = await db.from("free_week_settings").select("last_sweep").eq("id", 1).single();
    if (st?.last_sweep && Date.now() - Date.parse(st.last_sweep) < 60e3) return json({ skipped: "recent" });
    await db.from("free_week_settings").update({ last_sweep: new Date().toISOString() }).eq("id", 1);
    return json(await sweep());
  }
  if (!isGet && body.action !== "save") return json({ error: "unknown action" }, 400);
  const id = String((isGet ? new URL(req.url).searchParams.get("s") : body.s) ?? "");
  if (!validSubId(id)) return json({ error: "This link doesn't look right. Open it from one of our emails." }, 400);
  const s = await subscriber(id);
  if (s === "error") return json({ error: "Something went wrong. Try again in a minute." }, 502);
  if (!s) return json({ error: "This link doesn't look right. Open it from one of our emails." }, 404);
  s.tags = s.tags ?? [];
  if (isGet) return json(await view(s));
  s.tags = withPicks(s.tags, parsePicks(body.fields));
  if (!(await setTags(s.id, s.tags))) return json({ error: "Something went wrong. Try again in a minute." }, 502);
  return json(await view(s));
}
Deno.serve(handler);
