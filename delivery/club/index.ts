// InternSignal club codes. Each student club gets a code (e.g. "aiaa-purdue") and a link:
//   https://internsignal.com/club.html?c=CODE
// The first `seats` members (default 10) who sign up with that school's email (e.g. @purdue.edu)
// and confirm it get free instant alerts for `free_days` (default 30; Gabe chose one month, Dec 20 2026).
// Reward = Buttondown tag "club-month", which notify.py sends to alongside paid-season and referral-month.
// One club perk per person, ever. Seats go to whoever CONFIRMS first, so typos and fake signups can't hold them.
//
//   GET  ?c=CODE                       -> club name, school, seats left (no emails)
//   POST {action:"join", email, code}  -> subscribe (Buttondown double opt-in) and record it
//   POST {action:"sweep"}              -> confirmed -> start free month (if a seat is left), end finished months,
//                                         send emails. Hourly from GitHub Actions and from confirmed.html.
//
// Off until club_settings.enabled = true (and each code's active = true); emails also need emails_on.
// Secrets: BUTTONDOWN_API_KEY, RESEND_API_KEY; optional REFERRAL_FROM, REPLY_TO.
import { createClient } from "npm:@supabase/supabase-js@2";
import { addDays, CONFIRMED, DEAD, ENDING_NOTICE_DAYS, normEmail, PENDING_DAYS, validEmail } from "../_shared/referral-rules.ts";
import { readyToSend } from "../_shared/mail-footer.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const TAG = "club-month";
const ALERTS_LINK = "https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03";
const LINKEDIN = "https://www.linkedin.com/company/internsignal";

export const normCode = (c: unknown) => String(c ?? "").trim().toLowerCase();
export const validClubCode = (c: string) => /^[a-z0-9-]{3,40}$/.test(c);
/** jane@purdue.edu and jane@ecn.purdue.edu both match purdue.edu. */
export function matchesDomain(email: string, domain: string): boolean {
  const d = email.slice(email.lastIndexOf("@") + 1), want = domain.toLowerCase();
  return d === want || d.endsWith("." + want);
}

// ---------- Buttondown ----------
const bd = (path: string, init: RequestInit = {}) => fetch(`https://api.buttondown.com/v1${path}`, {
  ...init, headers: { Authorization: `Token ${env("BUTTONDOWN_API_KEY")}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
});
type Sub = { id: string; email_address: string; type: string; tags: string[] };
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

// ---------- email ----------
async function sendEmail(to: string, e: { subject: string; html: string; text: string }): Promise<boolean> {
  const mail = await readyToSend(db, to, e);
  if (typeof mail === "string") return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("REFERRAL_FROM") || "InternSignal <invites@internsignal.com>", to: [to], reply_to: env("REPLY_TO") || "founder@calsteadstudios.com", ...mail }),
  });
  if (!r.ok) console.error("resend", r.status, await r.text());
  return r.ok;
}
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Chicago" });
const wrap = (inner: string) => `<div style="font:16px/1.6 Inter,Arial,sans-serif;color:#0f172a;max-width:560px">${inner}<p style="color:#64748b;font-size:13px;margin-top:28px">InternSignal by Calstead Studios</p></div>`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
export const unlockEmail = (club: string, endsAt: string) => ({
  subject: "Your free month of instant alerts is on",
  text: `Thanks for joining through ${club}. Instant alerts are on for you, free, until ${fmtDate(endsAt)}.\n\nYou'll get an email minutes after a new engineering internship or co-op opens. Nothing to set up and nothing to cancel: it just ends on ${fmtDate(endsAt)}.\n\nIf it's useful, a follow on LinkedIn helps a lot: ${LINKEDIN}`,
  html: wrap(`<p style="font-size:22px;font-weight:700;margin:0 0 12px">Your free month is on.</p><p>Thanks for joining through ${esc(club)}. <b>Instant alerts are on for you, free, until ${fmtDate(endsAt)}</b>.</p><p>You'll get an email minutes after a new engineering internship or co-op opens. Nothing to set up and nothing to cancel: it just ends on ${fmtDate(endsAt)}.</p><p>If it's useful, a <a href="${LINKEDIN}" style="color:#1f6feb">follow on LinkedIn</a> helps a lot.</p>`),
});
export const endingEmail = (endsAt: string) => ({
  subject: `Your free instant alerts end ${fmtDate(endsAt)}`,
  text: `Your free month of instant alerts ends on ${fmtDate(endsAt)}. After that you'll still get the free weekly roundup.\n\nWant to keep instant alerts? They are $9.99 a month, renewing monthly until you cancel: ${ALERTS_LINK}`,
  html: wrap(`<p style="font-size:22px;font-weight:700;margin:0 0 12px">Your free month ends ${fmtDate(endsAt)}.</p><p>After that you'll still get the free weekly roundup.</p><p>Want to keep instant alerts? They are $9.99 a month, renewing monthly until you cancel.</p><p><a href="${ALERTS_LINK}" style="display:inline-block;background:#1f6feb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Keep instant alerts</a></p>`),
});

// ---------- data ----------
async function settings() {
  const { data } = await db.from("club_settings").select("*").eq("id", 1).single();
  return data ?? { enabled: false, emails_on: false, last_sweep: null };
}
async function club(code: string) {
  const { data } = await db.from("club_codes").select("*").eq("code", code).eq("active", true).maybeSingle();
  return data;
}
async function seatsUsed(code: string): Promise<number> {
  const { count } = await db.from("club_redemptions").select("id", { count: "exact", head: true }).eq("code", code).in("status", ["active", "ended"]);
  return count ?? 0;
}

// Start a free month for one confirmed person, if their club still has a seat.
async function activate(row: { id: number; code: string; email: string; subscriber_id: string | null }, c: { seats: number; free_days: number }): Promise<"active" | "full" | "error"> {
  if ((await seatsUsed(row.code)) >= c.seats) {
    await db.from("club_redemptions").update({ status: "full" }).eq("id", row.id);
    return "full";
  }
  const s = await subscriber(row.subscriber_id ?? row.email);
  if (!s || s === "error") return "error";
  if (!(await setTags(s.id, Array.from(new Set([...(s.tags ?? []), TAG]))))) return "error";
  const now = new Date().toISOString();
  await db.from("club_redemptions").update({ status: "active", subscriber_id: s.id, started_at: now, ends_at: addDays(now, c.free_days) }).eq("id", row.id);
  return "active";
}

// ---------- actions ----------
async function info(code: string) {
  const c = await club(code);
  if (!c) return json({ enabled: true, found: false });
  const left = Math.max(0, c.seats - (await seatsUsed(code)));
  return json({ enabled: true, found: true, club: c.club, school: c.school, domain: c.email_domain, seats: c.seats, left, free_days: c.free_days });
}

async function join(rawEmail: string, rawCode: string, ip: string) {
  const email = normEmail(rawEmail), code = normCode(rawCode);
  if (!validEmail(email)) return json({ error: "Please enter a valid email." }, 400);
  if (!validClubCode(code)) return json({ error: "That club code doesn't look right." }, 400);
  const c = await club(code);
  if (!c) return json({ error: "That club code doesn't look right." }, 400);
  if (!matchesDomain(email, c.email_domain)) return json({ error: `Use your @${c.email_domain} school email for the ${c.club} code.` }, 400);
  const since = new Date(Date.now() - 36e5).toISOString();
  const { count } = await db.from("club_redemptions").select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", since);
  if ((count ?? 0) >= 10) return json({ error: "Too many signups from here. Try again later." }, 429);

  const { data: dup } = await db.from("club_redemptions").select("status").eq("email", email).maybeSingle();
  if (dup) return json({ ok: true, already: true, status: dup.status });
  if ((await seatsUsed(code)) >= c.seats) return json({ ok: false, full: true, error: `All ${c.seats} free months for ${c.club} are taken. You can still get the free weekly roundup.` }, 409);

  const existing = await subscriber(rawEmail.trim());
  if (existing === "error") return json({ error: "Something went wrong. Try again in a minute." }, 502);
  let subId: string;
  if (existing) {
    subId = existing.id;
  } else {
    const r = await bd("/subscribers", { method: "POST", body: JSON.stringify({
      email_address: rawEmail.trim(), tags: ["weekly", "club"], metadata: { club: code },
      referrer_url: `https://internsignal.com/club.html?c=${code}`, utm_source: "club", ip_address: ip || undefined,
    }) });
    if (!r.ok) { console.error("bd create", r.status, await r.text()); return json({ error: "Something went wrong. Try again in a minute." }, 502); }
    subId = (await r.json()).id;
  }
  const { data: row, error } = await db.from("club_redemptions").insert({ code, email, subscriber_id: subId, ip, status: "pending" }).select("id, code, email, subscriber_id").single();
  if (error || !row) return json({ ok: true, already: true });
  // Already on the list and confirmed: no email to confirm, so start right away.
  if (existing && CONFIRMED.has(existing.type)) {
    const got = await activate(row, c);
    if (got === "full") return json({ ok: false, full: true, error: `All ${c.seats} free months for ${c.club} are taken.` }, 409);
    return json({ ok: true, active: got === "active" });
  }
  return json({ ok: true, confirm: true });
}

async function sweep(emailsOn: boolean) {
  const out = { started: 0, full: 0, dead: 0, expired: 0, ended: 0, emails: 0 };
  const clubs = new Map<string, { club: string; seats: number; free_days: number }>();
  const { data: cs } = await db.from("club_codes").select("code, club, seats, free_days");
  for (const c of cs ?? []) clubs.set(c.code, c);

  // 1) Pending -> confirmed? Oldest first, so the first to confirm get the seats.
  const { data: pend } = await db.from("club_redemptions").select("id, code, email, subscriber_id, created_at").eq("status", "pending").order("created_at").limit(500);
  for (const p of pend ?? []) {
    const s = await subscriber(p.subscriber_id ?? p.email);
    if (s === "error") continue;
    if (!s || DEAD.has(s.type)) { await db.from("club_redemptions").update({ status: "dead" }).eq("id", p.id); out.dead++; continue; }
    if (CONFIRMED.has(s.type)) {
      const c = clubs.get(p.code); if (!c) continue;
      const got = await activate(p, c);
      if (got === "active") out.started++; else if (got === "full") out.full++;
      continue;
    }
    if (Date.now() - Date.parse(p.created_at) > PENDING_DAYS * 864e5) { await db.from("club_redemptions").update({ status: "expired" }).eq("id", p.id); out.expired++; }
  }
  // 2) Running months: emails and endings.
  const { data: live } = await db.from("club_redemptions").select("*").eq("status", "active");
  for (const w of live ?? []) {
    const now = Date.now(), ends = Date.parse(w.ends_at);
    if (now >= ends) {
      const s = await subscriber(w.subscriber_id ?? w.email);
      if (s === "error") continue;
      if (s && !(await setTags(s.id, (s.tags ?? []).filter((t) => t !== TAG)))) continue; // paid-season / referral-month untouched
      await db.from("club_redemptions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", w.id);
      out.ended++;
      continue;
    }
    if (!emailsOn) continue;
    if (w.unlock_emailed_at && (w.ending_emailed_at || ends - now >= ENDING_NOTICE_DAYS * 864e5)) continue; // nothing due
    const s = await subscriber(w.subscriber_id ?? w.email);
    if (!s || s === "error" || !CONFIRMED.has(s.type)) continue; // left the list: no more email
    const c = clubs.get(w.code);
    if (!w.unlock_emailed_at && (await sendEmail(w.email, unlockEmail(c?.club ?? "your club", w.ends_at)))) {
      await db.from("club_redemptions").update({ unlock_emailed_at: new Date().toISOString() }).eq("id", w.id); out.emails++;
    } else if (w.unlock_emailed_at && !w.ending_emailed_at && ends - now < ENDING_NOTICE_DAYS * 864e5 && (await sendEmail(w.email, endingEmail(w.ends_at)))) {
      await db.from("club_redemptions").update({ ending_emailed_at: new Date().toISOString() }).eq("id", w.id); out.emails++;
    }
  }
  await db.from("club_settings").update({ last_sweep: new Date().toISOString() }).eq("id", 1);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const st = await settings();
  const url = new URL(req.url);
  if (req.method === "GET") {
    if (!st.enabled) return json({ enabled: false });
    const code = normCode(url.searchParams.get("c"));
    if (!code) return json({ enabled: true });
    if (!validClubCode(code)) return json({ enabled: true, found: false });
    return await info(code);
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  if (!st.enabled) return json({ enabled: false, error: "Club codes aren't open yet." }, 403);
  if (body.action === "join") {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
    return await join(String(body.email ?? ""), String(body.code ?? ""), ip);
  }
  if (body.action === "sweep") {
    // Public but harmless: it only moves things forward, at most once a minute.
    if (st.last_sweep && Date.now() - Date.parse(st.last_sweep) < 60e3) return json({ skipped: "recent" });
    return json(await sweep(!!st.emails_on));
  }
  return json({ error: "unknown action" }, 400);
});
