// Student accounts and AI matching (page: docs/account/). Deploy with verify_jwt off.
//
// Anyone:   GET                                       -> { enabled }
//           POST {action:"login", email}              -> emails a one-time sign-in link
//           POST {action:"verify", token}             -> { session }, from the link
//           POST {action:"verify", email, code}       -> { session }, from the 6-digit code in the same email
//           POST {action:"read", pdf|text}            -> résumé blocks, before there is an account (page: docs/start/)
//           POST {action:"draft", profile, email}          -> { id, token }: answers wait for the payment, 7 days at most
//           POST {action:"claim", token}              -> { session } once paid, or { waiting } or { login }
// Signed in (header x-session):
//           me | save {profile, ping, min_score, matches_only} | resume {pdf|text} | mark {job_id, mark, reason} | alerts {min_score} | message {job_id, again} | signout | book -> { html } or { locked }
//           billing -> { state, until, again } | cancel | keep | portal {card} -> { url } | delete (stops the plan first)
// Scanner (headers x-ts, x-sign; see match_push.py):
//           sync {open:[job ids]} -> { need:[ids whose descriptions we want] }, and scores anything waiting
//           jobs {jobs:[{id, company, title, location, url, fields, first_seen, text}]}
//
// These sign-ins are our own tables, not Supabase Auth, because Supabase Auth on this project belongs to the
// Calstead client portal. Secrets: ANTHROPIC_API_KEY, RESEND_API_KEY, BUTTONDOWN_API_KEY; STRIPE_API_KEY (restricted: Subscriptions write, Customer portal write); optional MATCH_KEY, MATCH_MODEL.
import postgres from "npm:postgres@4";
import { randomToken, sha256Hex, verifyStripe } from "../_shared/util.ts";
import { withFooter } from "../_shared/mail-footer.ts";
import { OTHER_ALERT_TAGS, WEEK_TAG } from "../_shared/alert-rules.ts";
import { alertScore, blocked, cleanBlocks, cleanFacts, cleanOutreach, cleanProfile, finish, forAI, GOOD, type Job, lessons, type Mark, type Profile, REASONS, rough, SHOW, skipped } from "../_shared/match-rules.ts";
import { isOutage, readPostings, readResume, scoreRoles, type Usage, writeOutreach } from "../_shared/match-ai.ts";
import { type Hit, highAlertEmail, planCancelledEmail, signInEmail } from "../_shared/match-emails.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const sql = postgres(env("SUPABASE_DB_URL"), { max: 4, idle_timeout: 20, prepare: false });
const SITE = env("MATCH_SITE") || "https://internsignal.com";
const CORS = { "Access-Control-Allow-Origin": SITE, "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, x-session" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const later = (p: Promise<unknown>) => { const q = p.catch((e) => console.error("background", e)); (globalThis as any).EdgeRuntime?.waitUntil(q); };
const LINK_MIN = 60, CODE_TRIES = 5, SESSION_DAYS = 60, RESUMES_A_DAY = 5, GUEST_READS_AN_HOUR = 20, DRAFT_DAYS = 7, MAX_PDF = 4_000_000, MAX_BODY = 6_000_000;
const GUEST_READS_A_DAY = 500; // everyone without an account together, so strangers can't use up the AI calls that paying students need
const OPEN_READ = 40;     // roles the AI scores when a profile is new or changed
const LEARN_AFTER = 3;    // new Save / I applied / Not for me marks before old matches are scored again
const MESSAGES_A_DAY = 25;
const BATCH = 10;         // roles per AI call
// Works without us: Stripe emails its own code. Used if the key can't open the page directly.
const PORTAL_LOGIN = "https://billing.stripe.com/p/login/5kQ7sM8TYdAWazAdk71ck00";
const RETRY = "Something went wrong. Try again in a minute.";

type Account = { id: string; email: string; profile: any; ready: boolean; rescore: boolean; ping: boolean; min_score: number; matches_only: boolean; plan_on: boolean; plan_checked: Date | null; book_free: boolean };

// ---------- AI spending guard ----------
async function underCap(): Promise<boolean> {
  const [r] = await sql`select s.daily_ai_calls > coalesce(u.calls, 0) as ok from match_settings s
    left join match_usage u on u.day = (now() at time zone 'utc')::date where s.id = 1`;
  if (!r?.ok) console.error("daily AI limit reached (match_settings.daily_ai_calls)");
  return !!r?.ok;
}
async function counted<T extends { usage: Usage }>(p: Promise<T>): Promise<T> {
  let u: Usage = { in: 0, out: 0 }, free = false;
  try { const r = await p; u = r.usage; return r; } catch (e) { free = isOutage(e); throw e; } finally {
    if (!free) await sql`insert into match_usage (day, calls, tokens_in, tokens_out) values ((now() at time zone 'utc')::date, 1, ${u.in}, ${u.out})
      on conflict (day) do update set calls = match_usage.calls + 1, tokens_in = match_usage.tokens_in + ${u.in}, tokens_out = match_usage.tokens_out + ${u.out}`;
  }
}

// ---------- email and plan ----------
async function send(to: string, mail: { subject: string; html: string; text: string }, from = env("REFERRAL_FROM") || "InternSignal <founder@internsignal.com>"): Promise<boolean> {
  const r = await fetch((env("RESEND_URL") || "https://api.resend.com") + "/emails", {
    method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], reply_to: env("REPLY_TO") || "founder@calsteadstudios.com", ...mail }),
  });
  if (!r.ok) console.error("resend", r.status, await r.text());
  return r.ok;
}
const bd = (path: string, init: RequestInit = {}) => fetch((env("BUTTONDOWN_URL") || "https://api.buttondown.com") + `/v1${path}`, {
  ...init, headers: { Authorization: `Token ${env("BUTTONDOWN_API_KEY")}`, "Content-Type": "application/json" },
});
/** Ask Stripe. null if it didn't answer or said no. */
async function stripe(path: string, method = "GET", form?: Record<string, string>): Promise<any | null> {
  const r = await fetch((env("STRIPE_URL") || "https://api.stripe.com") + `/v1/${path}`, {
    method, headers: { Authorization: `Bearer ${env("STRIPE_API_KEY")}`, ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: form ? new URLSearchParams(form) : undefined, signal: AbortSignal.timeout(8000),
  }).catch((e) => { console.error("stripe", e); return null; });
  if (!r?.ok) { if (r) console.error("stripe", method, path.split("/")[0], r.status, (await r.text()).slice(0, 300)); return null; }
  return await r.json();
}
const subPath = (id: string) => `subscriptions/${encodeURIComponent(id)}`;
type Sub = { id: string; customer: string; status: string; until: string | null; cancelling: boolean };
/** A subscription as Stripe has it now. null if we couldn't ask. `until` is the next charge, or the last day if it's cancelled. */
async function getSub(id: string): Promise<Sub | null> {
  const s = await stripe(subPath(id));
  if (!s) return null;
  const end = s.cancel_at ?? (s.status === "trialing" ? s.trial_end : null) ?? s.items?.data?.[0]?.current_period_end ?? s.current_period_end;
  return { id: s.id ?? id, customer: s.customer, status: s.status, until: end ? new Date(end * 1000).toISOString() : null, cancelling: !!(s.cancel_at_period_end || s.cancel_at) };
}
const PAID = ["active", "trialing"], UNPAID = ["past_due", "unpaid"]; // anything else is over
/** This email's plans that can still charge someone, straight from Stripe. */
async function chargeable(email: string): Promise<{ subs: Sub[]; sure: boolean }> {
  const all = await Promise.all((await openPlans(email)).map((p) => getSub(p.id)));
  return { subs: all.filter((s): s is Sub => !!s && [...PAID, ...UNPAID].includes(s.status)), sure: !all.includes(null) };
}
/** Subscriptions we haven't been told are over. Stripe may still say the card is failing. */
const openPlans = (email: string) => sql<{ id: string }[]>`select stripe_subscription as id from playbook_orders
  where email = ${email} and stripe_subscription is not null and alerts is distinct from 'ended'`;
/**
 * Does this person have a plan right now? A monthly plan counts while Stripe says it's active or in its free week, so
 * a failed card or a cancelled plan shuts the matches off even if a webhook is missed. Free months and club months are
 * Buttondown tags. Asked again after 30 minutes, or after 1 minute if the answer was no. Keeps the old answer on an error.
 */
async function planOn(a: Account): Promise<boolean> {
  if (a.plan_checked && Date.now() - a.plan_checked.getTime() < (a.plan_on ? 30 : 1) * 60e3) return a.plan_on;
  const plans = await openPlans(a.email), states = await Promise.all(plans.map(async (p) => (await getSub(p.id))?.status ?? null));
  let on = states.some((s) => s !== null && PAID.includes(s));
  if (!on && states.includes(null)) return a.plan_checked ? a.plan_on : true;
  if (!on) {
    const tags = await alertTags(a.email);
    if (!tags) return a.plan_on;
    // With an unpaid plan on record, its own tag is no proof of payment.
    on = [...OTHER_ALERT_TAGS, WEEK_TAG].some((t) => tags.includes(t) && !(plans.length && t === "paid-season"));
  }
  await sql`update match_accounts set plan_on = ${on}, plan_checked = now() where id = ${a.id}`;
  a.plan_on = on; a.plan_checked = new Date();
  return on;
}
/** Tags of an active subscriber, [] if there is none, null if Buttondown didn't answer. */
async function alertTags(email: string): Promise<string[] | null> {
  const r = await bd(`/subscribers/${encodeURIComponent(email)}`);
  if (r.status === 404) return [];
  if (!r.ok) { console.error("bd get", r.status); return null; }
  const s = await r.json();
  return s.type === "unsubscribed" ? [] : s.tags ?? [];
}
/** The matches-only tag keeps the regular alert emails away (notify.py leaves these people out). */
async function setMatchesOnly(email: string, on: boolean): Promise<boolean> {
  const r = await bd(`/subscribers/${encodeURIComponent(email)}`);
  if (r.status === 404) return !on;
  if (!r.ok) return false;
  const s = await r.json(), tags: string[] = s.tags ?? [];
  if (tags.includes("matches-only") === on) return true;
  const p = await bd(`/subscribers/${encodeURIComponent(s.id)}`, { method: "PATCH", body: JSON.stringify({ tags: on ? [...tags, "matches-only"] : tags.filter((t) => t !== "matches-only") }) });
  if (!p.ok) console.error("bd tags", p.status);
  return p.ok;
}

// ---------- the playbook ----------
const BOOK_WAS_FREE_UNTIL = Date.parse("2026-12-25T06:00:00Z"); // the end of Dec 24 in Iowa
/** The playbook was free until Dec 24, 2026. Anyone confirmed on the email list by then keeps it (Gabe). null if Buttondown didn't answer. */
async function keepsBook(a: Account): Promise<boolean | null> {
  if (a.book_free) return true;
  const r = await bd(`/subscribers/${encodeURIComponent(a.email)}`);
  if (r.status === 404) return false;
  if (!r.ok) { console.error("bd book", r.status); return null; }
  const s = await r.json();
  if (s.type === "unactivated" || !(Date.parse(s.creation_date) < BOOK_WAS_FREE_UNTIL)) return false;
  await sql`update match_accounts set book_free = true where id = ${a.id}`;
  return true;
}
async function book(a: Account): Promise<Response> {
  if (!(await planOn(a))) {
    const keeps = await keepsBook(a);
    if (keeps === null) return json({ error: RETRY }, 502);
    if (!keeps) return json({ ok: true, locked: true });
  }
  const parts = await sql`select html from playbook_chapters order by pos`;
  if (!parts.length) { console.error("playbook_chapters is empty"); return json({ error: RETRY }, 503); }
  return json({ ok: true, html: parts.map((p) => p.html).join("") });
}

// ---------- matching ----------
const today = () => new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
/** What they saved, applied to or passed on, newest first. */
const marksOf = (id: string) => sql<Mark[]>`select r.mark, r.reason, j.company, j.title, j.location, array(select jsonb_array_elements_text(j.facts->'skills')) as skills
  from match_results r join match_jobs j on j.id = r.job_id where r.account_id = ${id} and r.mark is not null order by r.marked_at desc nulls last limit 60`;
const role = (j: Job) => ({ id: j.id, company: j.company, title: j.title, location: j.location, ...j.facts });

/** Score these roles for one student and save the results. False if the AI was unavailable, so the caller can try again later. */
async function score(a: Account, jobs: Job[], isNew: boolean): Promise<boolean> {
  const p = cleanProfile(a.profile), marks = [...await marksOf(a.id)], skip = skipped(marks), history = lessons(marks);
  const saveRow = (j: Job, s: number, why: string[], watch: string[], fix = "") => sql`
    insert into match_results (account_id, job_id, score, why, watch, fix, is_new)
    select id, ${j.id}, ${s}, ${why}, ${watch}, ${fix}, ${isNew} from match_accounts where id = ${a.id}
    on conflict (account_id, job_id) do update set score = excluded.score, why = excluded.why, watch = excluded.watch, fix = excluded.fix`;
  const open: Job[] = [];
  for (const j of jobs) { const why = skip.has(j.company) ? "company you asked to skip" : blocked(p, j); if (!why) open.push(j); else if (isNew) await saveRow(j, 0, [], [why]); }
  for (let i = 0; i < open.length; i += BATCH) {
    if (!(await underCap())) return false;
    const batch = open.slice(i, i + BATCH);
    try {
      // The AI sometimes skips a role in a long list, so ask once more about any it left out.
      for (let left = batch, tries = 0; left.length && tries < 2; tries++) {
        const { data } = await counted(scoreRoles(forAI(p), today(), left.map(role), history));
        for (const r of data.roles) {
          const j = left.find((x) => x.id === r.id);
          if (!j) continue;
          left = left.filter((x) => x !== j);
          const f = finish(p, j, r.score, r.why, r.watch, r.fix);
          await saveRow(j, f.score, f.why, f.watch, f.fix);
        }
      }
    } catch (e) { console.error("score", e); if (isOutage(e)) return false; }
  }
  return true;
}

/** New or changed profile: look through everything open and score the closest roles. Keeps saved, applied and hidden marks. */
async function rescore(id: string) {
  const [a] = await sql<Account[]>`update match_accounts set rescore = false, rescored_at = null, learned_at = now() where id = ${id} and ready and rescore and plan_on returning *`;
  if (!a) return;
  const p = cleanProfile(a.profile), skip = skipped([...await marksOf(id)]);
  const all = await sql<Job[]>`select * from match_jobs j where closed_at is null and facts is not null
    and not exists (select 1 from match_results r where r.account_id = ${id} and r.job_id = j.id and r.mark = 'hidden')`;
  const top = all.filter((j) => !skip.has(j.company) && !blocked(p, j)).map((j) => ({ j, r: rough(p, j) })).sort((x, y) => y.r - x.r).slice(0, OPEN_READ).map((x) => x.j);
  await sql`delete from match_results where account_id = ${id} and mark is null and pinged_at is null`;
  await sql`update match_results set message = null where account_id = ${id} and message is not null`; // written from the old profile
  // Four calls at once, so a new student waits seconds instead of a minute.
  const parts: Job[][] = [];
  for (let i = 0; i < top.length; i += BATCH) parts.push(top.slice(i, i + BATCH));
  const done = await Promise.all(parts.map((x) => score(a, x, false)));
  if (done.includes(false)) { await sql`update match_accounts set rescore = true where id = ${id}`; return; } // work() picks it up again
  await sql`update match_accounts set rescored_at = now() where id = ${id}`;
}

async function ping(a: Account) {
  const [st] = await sql`select emails_on, (select postal_address from mail_settings where id = 1) as address,
    exists (select 1 from email_optouts where email = ${a.email}) as out from match_settings where id = 1`;
  if (!st.emails_on || !a.ping || st.out || !st.address) return;
  const [due] = await sql`select 1 from match_results where account_id = ${a.id} and is_new and pinged_at is null and score >= ${a.min_score} and created_at > now() - interval '6 hours' limit 1`;
  if (!due || !(await planOn(a))) return;
  // Mark first, so a crash can't email someone twice; undo if the send is refused.
  const ids = (await sql`update match_results set pinged_at = now() where account_id = ${a.id} and is_new and pinged_at is null
    and score >= ${a.min_score} and created_at > now() - interval '6 hours' and mark is null returning job_id`).map((r) => r.job_id);
  if (!ids.length) return;
  const hits = await sql<Hit[]>`select j.company, j.title, j.location, j.url, r.score, r.why, r.watch, r.fix from match_results r join match_jobs j on j.id = r.job_id
    where r.account_id = ${a.id} and r.job_id in ${sql(ids)} and j.closed_at is null order by r.score desc limit 6`;
  if (hits.length && !(await send(a.email, withFooter(highAlertEmail([...hits]), st.address)))) {
    await sql`update match_results set pinged_at = null where account_id = ${a.id} and job_id in ${sql(ids)}`;
  }
}

/** Score roles that opened in the last day for everyone who hasn't been compared with them yet, then send high alerts. */
async function work() {
  // One run at a time. The lock frees itself if a run dies.
  const [lock] = await sql`update match_settings set busy_until = now() + interval '3 minutes' where id = 1 and busy_until < now() returning id`;
  if (!lock) return;
  try {
    // A plan that stopped for a failed card may be paid again: look, so its high alerts come back without a visit.
    for (const a of await sql<Account[]>`select a.* from match_accounts a where not plan_on and plan_checked < now() - interval '6 hours'
      and exists (select 1 from playbook_orders o where o.email = a.email and o.stripe_subscription is not null and o.alerts is distinct from 'ended') limit 10`) await planOn(a);
    // Enough new marks, and they've stopped clicking: score the open roles again with what we learned.
    await sql`update match_accounts a set rescore = true where a.ready and a.plan_on and not a.rescore and (select count(*) filter (where r.marked_at > coalesce(a.learned_at, a.created_at)) >= ${LEARN_AFTER}
      and max(r.marked_at) < now() - interval '10 minutes' from match_results r where r.account_id = a.id and r.mark is not null)`;
    for (const { id } of await sql`select id from match_accounts where rescore and ready and plan_on limit 20`) await rescore(id);
    const waiting = await sql<Account[]>`select a.* from match_accounts a where a.plan_on and (a.ready and exists (
      select 1 from match_jobs j where j.closed_at is null and j.facts is not null and j.first_seen > now() - interval '24 hours' and j.first_seen > a.created_at
        and not exists (select 1 from match_results r where r.account_id = a.id and r.job_id = j.id))
      or a.ready and exists (select 1 from match_results r where r.account_id = a.id and r.is_new and r.pinged_at is null and r.score >= a.min_score and r.created_at > now() - interval '6 hours'))`;
    const started = Date.now();
    const next = async () => {
      for (let a = waiting.pop(); a && Date.now() - started < 90e3; a = waiting.pop()) {
        if (!(await planOn(a).catch(() => true))) continue; // plan ended
        const jobs = await sql<Job[]>`select * from match_jobs j where closed_at is null and facts is not null and first_seen > now() - interval '24 hours' and first_seen > (select created_at from match_accounts where id = ${a.id})
          and not exists (select 1 from match_results r where r.account_id = ${a.id} and r.job_id = j.id) order by first_seen desc limit 40`;
        try { if (jobs.length) await score(a, [...jobs], true); await ping(a); } catch (e) { console.error("match", a.id, e); }
      }
    };
    await Promise.all([next(), next(), next(), next()]);
  } finally { await sql`update match_settings set busy_until = now() where id = 1`; }
}

// ---------- scanner ----------
async function sync(open: string[], fields: Record<string, string[]> | null) {
  if (open.length > 200) { // a short list means the scanner had a bad run; don't close everything
    await sql`update match_jobs set closed_at = now() where closed_at is null and id <> all(${open})`;
    await sql`update match_jobs set closed_at = null where closed_at is not null and id = any(${open})`;
  }
  if (fields) { // sent when the scanner's field rules changed
    await sql`update match_jobs j set fields = v.f from (select key as id, array(select jsonb_array_elements_text(value)) as f from jsonb_each(${sql.json(fields)})) v
      where j.id = v.id and j.fields is distinct from v.f`;
  }
  const have = new Set((await sql`select id from match_jobs where facts is not null or tries >= 3`).map((r) => r.id));
  await sql`delete from match_logins where created_at < now() - interval '1 day'`;
  await sql`delete from match_sessions where expires_at < now()`;
  await sql`delete from match_drafts where created_at < now() - make_interval(days => ${DRAFT_DAYS})`;
  await sql`delete from match_guest_reads where created_at < now() - interval '1 day'`;
  later(work());
  return { need: open.filter((id) => !have.has(id)).slice(0, 25) };
}
async function addJobs(raw: any[]) {
  const jobs = raw.slice(0, 25).filter((j) => typeof j?.id === "string" && /^https:\/\//.test(j.url) && j.title && j.company);
  for (const j of jobs) {
    await sql`insert into match_jobs (id, company, title, location, url, fields, first_seen) values
      (${j.id}, ${j.company}, ${j.title}, ${j.location ?? ""}, ${j.url}, ${(j.fields ?? []).map(String)}, ${j.first_seen})
      on conflict (id) do update set title = excluded.title, location = excluded.location, url = excluded.url, fields = excluded.fields`;
  }
  const parts: any[][] = [];
  for (let i = 0; i < jobs.length; i += 5) parts.push(jobs.slice(i, i + 5));
  let read = 0;
  await Promise.all(parts.map(async (part) => {
    if (!(await underCap())) return;
    try {
      const { data } = await counted(readPostings(part.map((j) => ({ id: j.id, company: j.company, title: j.title, location: j.location ?? "", text: String(j.text ?? "").slice(0, 9000) }))));
      for (const f of data.jobs) {
        if (!part.some((j) => j.id === f.id)) continue;
        await sql`update match_jobs set facts = ${sql.json(cleanFacts(f) as any)} where id = ${f.id}`; read++;
      }
    } catch (e) { console.error("postings", e); if (!isOutage(e)) await sql`update match_jobs set tries = tries + 1 where id in ${sql(part.map((j) => j.id))}`; }
  }));
  later(work());
  return { read };
}

// ---------- students ----------
const ipHash = async (req: Request) => (await sha256Hex(env("SUPABASE_SERVICE_ROLE_KEY") + (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim())).slice(0, 32);
const isOpen = async () => (await sql`select enabled from match_settings where id = 1`)[0].enabled as boolean;
const SOON = "Accounts open soon. Check back in a day or two.";

/** Turn a résumé into blocks. `allowed` counts the read and returns an error to stop it. The file goes to the AI and nowhere else. */
async function readFile(body: any, allowed: () => Promise<string | null>): Promise<Response> {
  const pdf = typeof body.pdf === "string" ? body.pdf : "", txt = typeof body.text === "string" ? body.text.trim() : "";
  if (pdf ? pdf.length > MAX_PDF * 1.37 || !pdf.startsWith("JVBER") : txt.length < 80 || txt.length > 30000) {
    return json({ error: pdf ? "Upload a PDF under 4 MB. In Word or Google Docs, save it as a PDF first." : "Paste the whole résumé as text, or upload a PDF." }, 400);
  }
  const no = await allowed();
  if (no) return json({ error: no }, 429);
  if (!(await underCap())) return json({ error: "We can't read résumés right now. You can add it later, or try tomorrow." }, 503);
  try { // the student checks the result before anything is saved
    const { data } = await counted(readResume(pdf ? { pdf } : { text: txt }));
    if (!data.is_resume) return json({ error: "That doesn't look like a résumé. Try another file." }, 422);
    const p = cleanProfile(data);
    return json({ ok: true, found: { name: p.name, school: p.school, major: p.major, level: p.level, year: p.year, grad: p.grad, gpa: p.gpa }, blocks: cleanBlocks(data.blocks) });
  } catch (e) { console.error("resume", e); return json({ error: "We couldn't read that one. Try again, or paste the text instead." }, 502); }
}

// ---------- signing up (docs/start/) ----------
async function guestRead(req: Request, body: any) {
  if (!(await isOpen())) return json({ error: SOON }, 403);
  const ip = await ipHash(req);
  return await readFile(body, async () => {
    // One at a time, so many requests at the same moment can't all slip under the limit.
    return await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('match_guest_reads'))`;
      const [n] = await tx`select count(*) filter (where ip_hash = ${ip} and created_at > now() - interval '1 hour')::int as mine, count(*)::int as everyone
        from match_guest_reads where created_at > now() - interval '1 day'`;
      if (n.mine >= GUEST_READS_AN_HOUR) return "That's a lot of résumés from one place. Skip this step and add yours later, or try again in an hour.";
      if (n.everyone >= GUEST_READS_A_DAY) {
        console.error("daily limit on résumés read before signup reached");
        return "We've read a lot of résumés today. Skip this step for now and add yours after you sign up.";
      }
      await tx`insert into match_guest_reads (ip_hash) values (${ip})`;
      return null;
    }) as string | null;
  });
}
async function draft(req: Request, body: any) {
  if (!(await isOpen())) return json({ error: SOON }, 403);
  const ip = await ipHash(req);
  const [n] = await sql`select count(*)::int as n from match_drafts where ip_hash = ${ip} and created_at > now() - interval '1 hour'`;
  if (n.n >= 40) return json({ error: "Too many tries from one place. Wait an hour and try again." }, 429);
  // Paying twice for one account is worse than saying that an email has a plan.
  if ((await chargeable(String(body.email ?? "").trim().toLowerCase())).subs.length) return json({ error: "That email already has a plan. Log in instead, so you don't pay twice.", login: true }, 409);
  const id = crypto.randomUUID().replaceAll("-", ""), token = randomToken();
  await sql`insert into match_drafts (id, token_hash, profile, ip_hash) values (${id}, ${await sha256Hex(token)}, ${sql.json(cleanProfile(body.profile) as any)}, ${ip})`;
  return json({ ok: true, id, token });
}
/** Back from Stripe: sign in the browser that typed the answers. Works once, and only for an account this payment created. */
async function claim(token: unknown) {
  const hash = await sha256Hex(String(token ?? ""));
  const [d] = await sql`select paid_at, claimed_at, account_id from match_drafts where token_hash = ${hash}`;
  if (!d || d.claimed_at) return json({ ok: true, login: true });
  if (!d.paid_at) return json({ ok: true, waiting: true });
  const [won] = await sql`update match_drafts d set claimed_at = now() from match_accounts a where d.token_hash = ${hash} and d.claimed_at is null and a.id = d.account_id and not a.verified returning a.id`;
  if (!won) return json({ ok: true, login: true });
  later(rescore(won.id));
  return json({ ok: true, session: await newSession(won.id) });
}
async function newSession(account: string) {
  const session = randomToken();
  await sql`insert into match_sessions (token_hash, account_id, expires_at) values (${await sha256Hex(session)}, ${account}, now() + make_interval(days => ${SESSION_DAYS}))`;
  return session;
}
async function login(req: Request, raw: unknown) {
  const email = String(raw ?? "").trim().toLowerCase();
  if (!/^[^\s@,<>]+@[^\s@,<>]+\.[a-z]{2,}$/.test(email) || email.length > 200) return json({ error: "Enter a full email address." }, 400);
  const [st] = await sql`select enabled or ${email} = any(testers) as open from match_settings where id = 1`;
  if (!st.open) return json({ error: SOON }, 403);
  const ip = await ipHash(req);
  // match_logins holds a row per link, plus "code:" rows (the 6-digit codes) and "try:" rows (codes typed in).
  const [n] = await sql`select count(*) filter (where email = ${email})::int as mine, count(*)::int as ip from match_logins
    where token_hash not like '%:%' and created_at > now() - interval '1 hour' and (email = ${email} or ip_hash = ${ip})`;
  if (n.mine >= 6 || n.ip >= 100) return json({ error: "We've sent a lot of login emails here. Use the newest one, or wait an hour. Look in Updates, Promotions and spam." }, 429);
  const token = randomToken(), code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0");
  const hashes = [await sha256Hex(token), await codeHash(email, code)];
  for (const h of hashes) await sql`insert into match_logins (token_hash, email, ip_hash) values (${h}, ${email}, ${ip}) on conflict (token_hash) do update set created_at = now(), used_at = null`;
  // Its own sender, so it doesn't sit under the job alerts in the inbox.
  if (!(await send(email, signInEmail(token, code), "InternSignal Login <login@internsignal.com>").catch(() => false))) {
    await sql`delete from match_logins where token_hash in ${sql(hashes)}`; // an email that never left doesn't count
    return json({ error: "We couldn't send the email. Try again in a minute." }, 502);
  }
  return json({ ok: true });
}
const codeHash = async (email: string, code: string) => "code:" + await sha256Hex(`${env("SUPABASE_SERVICE_ROLE_KEY")}:${email}:${code}`);
async function verify(req: Request, body: any) {
  const byCode = body.code !== undefined, email = String(body.email ?? "").trim().toLowerCase();
  let attempt = "";
  if (byCode) { // a 6-digit code can be guessed, so an address gets a few tries an hour
    attempt = "try:" + crypto.randomUUID();
    await sql`insert into match_logins (token_hash, email, ip_hash, used_at) values (${attempt}, ${email.slice(0, 200)}, ${await ipHash(req)}, now())`;
    const [n] = await sql`select count(*)::int as n from match_logins where email = ${email} and token_hash like 'try:%' and created_at > now() - interval '1 hour'`;
    if (n.n > CODE_TRIES) return json({ error: "Too many wrong codes. Use the link in the email instead." }, 429);
  }
  const hash = byCode ? await codeHash(email, String(body.code).replace(/\D/g, "")) : await sha256Hex(String(body.token ?? ""));
  const [l] = await sql`update match_logins set used_at = now() where token_hash = ${hash} and used_at is null
    and created_at > now() - make_interval(mins => ${LINK_MIN}) returning email`;
  if (!l) return json({ error: byCode ? "That code isn't right, or it has expired. Use the newest email." : "That link has expired or was already used. Get a new one below." }, 401);
  if (byCode) await sql`delete from match_logins where token_hash = ${attempt}`;
  const [was] = await sql`select id from match_accounts where email = ${l.email} and not verified`;
  if (was) await sql`delete from match_sessions where account_id = ${was.id}`; // made by a payment: whoever holds the inbox owns it now
  const [a] = await sql`insert into match_accounts (email, verified) values (${l.email}, true) on conflict (email) do update set verified = true returning id`;
  return json({ ok: true, session: await newSession(a.id) });
}
async function me(a: Account) {
  const plan = await planOn(a).catch(() => a.plan_on);
  if (plan && a.ready && a.rescore) later(rescore(a.id)); // the plan just came on
  const matches = !plan ? [] : await sql`select r.job_id as id, r.score, r.why, r.watch, r.fix, r.message, r.is_new, r.mark, r.reason, r.created_at, j.company, j.title, j.location, j.url, j.fields, j.first_seen,
      j.facts->>'pay' as pay, j.closed_at is not null as closed from match_results r join match_jobs j on j.id = r.job_id
    where r.account_id = ${a.id} and (r.mark in ('saved', 'applied') or (r.mark = 'hidden' and j.closed_at is null) or (r.mark is null and r.score >= ${SHOW} and j.closed_at is null))
    order by r.mark is not distinct from 'hidden', r.score desc, j.first_seen desc limit 150`;
  const [s] = await sql`select rescore or rescored_at is null as working, (select count(*)::int from match_jobs where closed_at is null) as roles from match_accounts where id = ${a.id}`;
  const owes = !plan && (await chargeable(a.email)).subs.length > 0; // a plan that Stripe says isn't being paid
  return { ok: true, email: a.email, owes, again: !plan && !owes && await hadPlan(a.email), profile: cleanProfile(a.profile), ready: a.ready, ping: a.ping, min_score: a.min_score, matches_only: a.matches_only, plan, working: plan && a.ready && s.working, roles: s.roles, matches };
}

const hadPlan = async (email: string) => (await sql`select 1 from playbook_orders where email = ${email} and stripe_subscription is not null limit 1`).length > 0;
const NO_STRIPE = "We couldn't reach our payment company. Nothing changed. Try again in a minute.";
/** What the Account menu shows: trial | active | ending | owes | free (a free month or a gift) | none | unknown. */
async function billing(a: Account) {
  const { subs, sure } = await chargeable(a.email);
  const s = subs.find((x) => PAID.includes(x.status) && !x.cancelling) ?? subs.find((x) => PAID.includes(x.status)) ?? subs[0];
  if (s) return { ok: true, state: UNPAID.includes(s.status) ? "owes" : s.cancelling ? "ending" : s.status === "trialing" ? "trial" : "active", until: s.until };
  if (!sure) return { ok: true, state: "unknown" };
  return await planOn(a) ? { ok: true, state: "free" } : { ok: true, state: "none", again: await hadPlan(a.email) };
}
/** Stop every plan this person has. Paid-up plans run to the end of what's paid for, unless `now`. False if Stripe didn't confirm all of them. */
async function stopPlans(email: string, now: boolean): Promise<{ ok: boolean; until: string | null }> {
  const { subs, sure } = await chargeable(email);
  let ok = sure, until: string | null = null;
  for (const s of subs) {
    const atOnce = now || UNPAID.includes(s.status);
    if (!atOnce && s.cancelling) { until = s.until; continue; }
    const r = await (atOnce ? stripe(subPath(s.id), "DELETE") : stripe(subPath(s.id), "POST", { cancel_at_period_end: "true" }));
    if (!r) ok = false; else if (!atOnce) until = s.until;
  }
  return { ok, until };
}

/** A note and a message to send someone at the company, written from this student's profile. Kept, so reopening it is free. */
async function outreach(a: Account, job: string, again: boolean): Promise<Response> {
  if (!(await planOn(a))) return json({ error: "Messages come with premium." }, 403);
  const [j] = await sql<(Job & { message: any })[]>`select j.*, r.message from match_results r join match_jobs j on j.id = r.job_id where r.account_id = ${a.id} and r.job_id = ${job} and r.score >= ${GOOD}`;
  if (!j) return json({ error: "That match isn't on your list anymore. Refresh the page." }, 404);
  if (j.message && !again) return json({ ok: true, message: j.message });
  const [n] = await sql`update match_accounts set message_count = case when message_day = current_date then message_count + 1 else 1 end, message_day = current_date
    where id = ${a.id} and (message_day is distinct from current_date or message_count < ${MESSAGES_A_DAY}) returning message_count`;
  if (!n) return json({ error: "That's enough new messages for today. Personal ones work better than many, so send these first." }, 429);
  if (!(await underCap())) return json({ error: "We can't write messages right now. The playbook has templates you can use." }, 503);
  const p = cleanProfile(a.profile), { id: _i, url: _u, message: _m, facts, company, title, location } = j as any;
  try {
    let m = null;
    for (let i = 0; i < 2 && !m; i++) m = cleanOutreach((await counted(writeOutreach(forAI(p), { company, title, location, ...facts }))).data, p, company);
    if (!m) throw new Error("unusable outreach");
    await sql`update match_results set message = ${sql.json(m as any)} where account_id = ${a.id} and job_id = ${job}`;
    return json({ ok: true, message: m });
  } catch (e) { console.error("outreach", e); return json({ error: "We couldn't write that one. Try again in a minute." }, 502); }
}

async function student(req: Request, a: Account, body: any): Promise<Response> {
  switch (body.action) {
    case "me": return json(await me(a));
    case "save": {
      const profile: Profile = cleanProfile(body.profile);
      const min = alertScore(body.min_score) ?? a.min_score, only = body.matches_only === true;
      if (only !== a.matches_only && !(await setMatchesOnly(a.email, only))) {
        return json({ error: only ? "We couldn't turn off the regular alerts. You need instant alerts on for that." : RETRY }, only ? 409 : 502);
      }
      await planOn(a).catch(() => a.plan_on);
      // Only a real change to the profile is worth reading every role again.
      const [r] = await sql<Account[]>`update match_accounts set rescore = rescore or not ready or profile <> ${sql.json(profile as any)}, profile = ${sql.json(profile as any)}, ready = true,
        ping = ${body.ping !== false}, min_score = ${min}, matches_only = ${only} where id = ${a.id} returning *`;
      if (r.rescore) later(rescore(a.id));
      return json({ ok: true, working: r.rescore && r.plan_on });
    }
    case "resume": return await readFile(body, async () => {
      const [n] = await sql`update match_accounts set resume_reads = case when resume_day = current_date then resume_reads + 1 else 1 end, resume_day = current_date
        where id = ${a.id} and (resume_day is distinct from current_date or resume_reads < ${RESUMES_A_DAY}) returning resume_reads`;
      return n ? null : "That's enough résumés for today. You can still edit every block by hand.";
    });
    case "mark": {
      const mark = ["saved", "applied", "hidden"].includes(body.mark) ? body.mark : null;
      const reason = mark === "hidden" && Object.hasOwn(REASONS, String(body.reason)) ? String(body.reason) : null;
      await sql`update match_results set mark = ${mark}, reason = ${reason}, marked_at = ${mark ? sql`now()` : null} where account_id = ${a.id} and job_id = ${String(body.job_id)}`;
      return json({ ok: true });
    }
    case "message": return await outreach(a, String(body.job_id), body.again === true);
    case "alerts": {
      const min = alertScore(body.min_score);
      if (min === null) return json({ error: RETRY }, 400);
      await sql`update match_accounts set min_score = ${min} where id = ${a.id}`;
      return json({ ok: true, min_score: min });
    }
    case "book": return await book(a);
    case "signout":
      await sql`delete from match_sessions where token_hash = ${await sha256Hex(req.headers.get("x-session")!)}`;
      return json({ ok: true });
    case "billing": return json(await billing(a));
    case "cancel": {
      const r = await stopPlans(a.email, false);
      if (!r.ok) return json({ error: NO_STRIPE }, 502);
      // Look the plan up again, except on accounts we gave away (dated 2099).
      if (a.plan_checked && a.plan_checked.getUTCFullYear() < 2090) { a.plan_checked = null; await sql`update match_accounts set plan_checked = null where id = ${a.id}`; }
      if (r.until) later(send(a.email, planCancelledEmail(r.until)));
      return json(await billing(a));
    }
    case "keep": {
      const s = (await chargeable(a.email)).subs.find((x) => PAID.includes(x.status) && x.cancelling);
      if (s && !(await stripe(subPath(s.id), "POST", { cancel_at_period_end: "false" }))) return json({ error: NO_STRIPE }, 502);
      return json(await billing(a));
    }
    case "portal": { // Stripe's own page, already signed in: the card, or receipts. We never see card numbers.
      const s = (await chargeable(a.email)).subs[0], home = `${SITE}/account/#billing`;
      const p = s && await stripe("billing_portal/sessions", "POST", { customer: s.customer, return_url: home, ...(body.card === true ? { "flow_data[type]": "payment_method_update" } : {}) });
      return json({ ok: true, url: p?.url ?? PORTAL_LOGIN });
    }
    case "delete":
      if (!(await stopPlans(a.email, true)).ok) return json({ error: "We couldn't stop your plan, so we haven't deleted anything. Try again in a minute." }, 502);
      if (a.matches_only && !(await setMatchesOnly(a.email, false))) return json({ error: RETRY }, 502);
      await sql`delete from match_logins where email = ${a.email}`;
      await sql`delete from match_accounts where id = ${a.id}`; // sessions and matches go with it
      return json({ ok: true });
  }
  return json({ error: "unknown action" }, 400);
}

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method === "GET") { const [s] = await sql`select enabled from match_settings where id = 1`; return json({ enabled: s.enabled }); }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  // Turn away anything bigger than our largest real request (a 4 MB PDF) before reading it.
  const tooBig = () => json({ error: "That's too big. Upload a PDF under 4 MB." }, 413);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return tooBig();
  const raw = await req.text();
  if (raw.length > MAX_BODY) return tooBig();
  let body: any; try { body = JSON.parse(raw); } catch { body = null; }
  if (!body || typeof body !== "object") return json({ error: "bad request" }, 400);
  if (body.action === "sync" || body.action === "jobs") {
    const key = env("MATCH_KEY") || env("BUTTONDOWN_API_KEY"); // the scanner already holds the Buttondown key, so it can sign with that
    if (!key || !(await verifyStripe(raw, `t=${req.headers.get("x-ts")},v1=${req.headers.get("x-sign")}`, key))) return json({ error: "not allowed" }, 401);
    if (body.action === "sync") return json(await sync((Array.isArray(body.open) ? body.open : []).map(String).slice(0, 20000), body.fields && typeof body.fields === "object" ? body.fields : null));
    return json(await addJobs(Array.isArray(body.jobs) ? body.jobs : []));
  }
  if (body.action === "login") return await login(req, body.email);
  if (body.action === "verify") return await verify(req, body);
  if (body.action === "read") return await guestRead(req, body);
  if (body.action === "draft") return await draft(req, body);
  if (body.action === "claim") return await claim(body.token);
  const s = req.headers.get("x-session") ?? "";
  const [a] = s ? await sql<Account[]>`select a.* from match_accounts a join match_sessions s on s.account_id = a.id where s.token_hash = ${await sha256Hex(s)} and s.expires_at > now()` : [];
  if (!a) return json({ error: "Sign in again to continue.", signin: true }, 401);
  return await student(req, a, body);
}
Deno.serve(async (req) => { try { return await handler(req); } catch (e) { console.error(e); return json({ error: RETRY }, 500); } });
