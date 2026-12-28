// The Skills tab: practice interviews and calls, typed or out loud, with a score (page: docs/account/skills.js). Deploy with verify_jwt off.
//
// Signed in (header x-session, the same sessions as the `match` function):
//   home                                        -> { show } or everything the tab needs
//   start {scenario, style, mode, job_id, agree} -> a typed session, or a spoken one that waits for connect
//   start {redo: session id, mode}               -> one question from that session again
//   connect {id, sdp}                            -> { sdp }: opens the voice call and starts the clock
//   say {id, text, n}                            -> the other person's next line (typed only)
//   end {id, lines, text}                        -> { report }. lines = captions of a spoken session, text = a LinkedIn note
//   report {id} | drop {id} | erase {id}
//   upgrade | downgrade                          -> moves their Stripe plan to the price with Skills, or back at the end of the month
// Anyone: sweep -> closes voice calls that ran past their limit (delivery/practice/sweep.sql calls it)
//
// Switches are in practice_settings: stage (off | testers | on), voice_on, price_ids, caps and the monthly budget. See delivery/README.md.
// Secrets: ANTHROPIC_API_KEY, STRIPE_API_KEY (Subscriptions write); OPENAI_API_KEY for voice; optional PRICE_REGULAR, PRACTICE_MODEL, PRACTICE_CHAT_MODEL, PRACTICE_VOICE_MODEL.
import postgres from "npm:postgres@4";
import WebSocket from "npm:ws@8";
import { sha256Hex } from "../_shared/util.ts";
import { cleanProfile, SHOW } from "../_shared/match-rules.ts";
import { makePlan, nextLine, opening, scoreSession, type Setup, VOICE_MODEL, VOICE_USD_S, voiceBrief } from "../_shared/practice-ai.ts";
import {
  callLimit, cleanLines, cleanPlan, cleanReport, fairGaps, isScenario, isStyle, type Line, measure, NAMES, practiceProfile,
  REDO_MINUTES, REDO_TURNS, type Report, SCENARIOS, secondsUsed, type Tier,
} from "../_shared/practice-rules.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const sql = postgres(env("SUPABASE_DB_URL"), { max: 4, idle_timeout: 20, prepare: false });
const CORS = { "Access-Control-Allow-Origin": env("MATCH_SITE") || "https://internsignal.com", "Vary": "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, x-session" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const no = (error: string, status: number, more = {}) => json({ error, ...more }, status);
const RETRY = "Something went wrong. Try again in a minute.", GONE = "That session is over. Start a new one.";
const MAX_BODY = 400_000, MAX_ANSWER = 3000;
type Settings = { stage: string; testers: string[]; voice_on: boolean; price_ids: string[]; price_text: string; month_minutes: number; session_minutes: number; trial_minutes: number; typed_a_day: number; month_budget: number };
type Account = { id: string; email: string; profile: any };
type Session = { id: string; account_id: string; job_id: string | null; scenario: keyof typeof SCENARIOS; style: any; mode: "text" | "voice"; state: string; role: string; company: string; partner: any; plan: any; transcript: Line[]; report: Report | null; score: number | null; redo_of: string | null; limit_s: number; used_s: number | null; voice_id: string | null; created_at: Date; started_at: Date | null; ends_at: Date | null; ended_at: Date | null };

const settings = async () => { const [s] = await sql<Settings[]>`select * from practice_settings where id = 1`; return { ...s, month_budget: Number(s.month_budget), voice_on: s.voice_on && !!env("OPENAI_API_KEY") }; };

// ---------- what it costs us ----------
async function spent(usd: number, u = { in: 0, out: 0 }, voice = 0, calls = 1) {
  await sql`insert into practice_usage (month, calls, tokens_in, tokens_out, voice_s, usd) values (date_trunc('month', now() at time zone 'utc')::date, ${calls}, ${u.in}, ${u.out}, ${voice}, ${usd})
    on conflict (month) do update set calls = practice_usage.calls + excluded.calls, tokens_in = practice_usage.tokens_in + excluded.tokens_in, tokens_out = practice_usage.tokens_out + excluded.tokens_out,
      voice_s = practice_usage.voice_s + excluded.voice_s, usd = practice_usage.usd + excluded.usd`;
}
async function ai<T extends { usage: { in: number; out: number }; usd: number }>(p: Promise<T>): Promise<T> { const r = await p; await spent(r.usd, r.usage); return r; }
/** Is there budget left this month, counting what open voice calls could still use? */
async function inBudget(s: Settings, moreS = 0): Promise<boolean> {
  const [r] = await sql`select coalesce((select usd from practice_usage where month = date_trunc('month', now() at time zone 'utc')::date), 0)::float8 as usd,
    (select coalesce(sum(limit_s), 0) from practice_sessions where mode = 'voice' and used_s is null and state in ('ready', 'live'))::int as held`;
  const ok = r.usd + (r.held + moreS) * VOICE_USD_S < s.month_budget;
  if (!ok) console.error("practice budget for the month reached (practice_settings.month_budget)");
  return ok;
}

// ---------- who has Skills ----------
async function stripe(path: string, form?: Record<string, string>): Promise<any | null> {
  const r = await fetch((env("STRIPE_URL") || "https://api.stripe.com") + `/v1/${path}`, {
    method: form ? "POST" : "GET", headers: { Authorization: `Bearer ${env("STRIPE_API_KEY")}`, "Stripe-Version": "2026-11-18.endive", ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: form ? new URLSearchParams(form) : undefined, signal: AbortSignal.timeout(form ? 25000 : 8000),
  }).catch((e) => { console.error("stripe", e); return null; });
  if (!r?.ok) { if (r) console.error("stripe", path.split("/")[0], r.status, (await r.text()).slice(0, 300)); return null; }
  return await r.json();
}
type Sub = { id: string; item: string; price: string; status: string; start: Date; end: Date; cancelling: boolean; firstWeek: boolean };
/** This student's live plans, from Stripe. null if it didn't answer. */
async function plans(email: string): Promise<Sub[] | null> {
  const rows = await sql`select stripe_subscription as id, trial_ends_at from playbook_orders where email = ${email} and stripe_subscription is not null and alerts is distinct from 'ended'`;
  const got = await Promise.all(rows.map(async (r) => {
    const s = await stripe(`subscriptions/${encodeURIComponent(r.id)}`), i = s?.items?.data?.[0];
    return !s ? null : { id: s.id, item: i?.id, price: i?.price?.id, status: s.status, start: new Date((i?.current_period_start ?? s.current_period_start) * 1000), end: new Date((i?.current_period_end ?? s.current_period_end) * 1000),
      cancelling: !!(s.cancel_at_period_end || s.cancel_at),
      // Inviting friends moves the next charge back, which Stripe also calls a trial. Only the first one is the free week.
      firstWeek: s.status === "trialing" && !(r.trial_ends_at && r.trial_ends_at < new Date()) };
  }));
  return got.includes(null) ? null : (got as Sub[]).filter((s) => ["active", "trialing"].includes(s.status));
}
type Access = { tier: Tier; since: Date; tester: boolean; until: Date | null };
/** What this student may do. Asked of Stripe again after 30 minutes, or 1 minute if the answer was no. Keeps the old answer on an error. */
async function access(a: Account, s: Settings): Promise<Access> {
  const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0);
  if (s.testers.includes(a.email)) return { tier: "full", since: month, tester: true, until: null };
  await sql`insert into practice_students (account_id) values (${a.id}) on conflict do nothing`;
  const [row] = await sql`select * from practice_students where account_id = ${a.id}`;
  const was = { tier: row.tier as Tier, since: row.period_start ?? month, tester: false, until: row.paid_until };
  if (row.tier_checked && Date.now() - row.tier_checked.getTime() < (row.tier === "none" ? 1 : 30) * 60e3) return was;
  const all = await plans(a.email);
  if (!all) return was;
  const kept = row.paid_until > new Date(); // went back to the regular plan, but this month is paid for
  const mine = all.find((x) => s.price_ids.includes(x.price)) ?? (kept ? all[0] : undefined);
  const tier: Tier = !mine ? "none" : mine.firstWeek ? "trial" : "full", since = mine?.start ?? null;
  await sql`update practice_students set tier = ${tier}, tier_checked = now(), period_start = ${since} where account_id = ${a.id}`;
  return { tier, since: since ?? month, tester: false, until: kept ? row.paid_until : null };
}
/** Move the plan to the price with Skills, or back. The student pressed a button that says what it costs. */
async function changePlan(a: Account, s: Settings, up: boolean): Promise<Response> {
  const cant = "We couldn't reach our payment company. Nothing changed. Try again in a minute.";
  if (up && (s.stage !== "on" || !s.price_ids.length)) return no("Skills isn't for sale yet.", 403);
  const all = await plans(a.email);
  if (!all) return no(cant, 502);
  const sub = all.find((x) => s.price_ids.includes(x.price)) ?? all[0], has = !!sub && s.price_ids.includes(sub.price);
  if (!sub) return no("Skills is added to a premium plan. Turn premium on first, then add it.", 409, { premium: true });
  if (sub.cancelling) return no("Your plan is set to end. Press \"Keep my plan\" in the Account menu first, then try again.", 409);
  if (up !== has) {
    let price = s.price_ids[0];
    if (!up) { price = env("PRICE_REGULAR") || (await stripe(`subscriptions/${encodeURIComponent(sub.id)}`))?.metadata?.regular_price; if (!price) return no("We couldn't change it here. Reply to any email from us and we'll do it today.", 502); }
    const r = await stripe(`subscriptions/${encodeURIComponent(sub.id)}`, {
      "items[0][id]": sub.item, "items[0][price]": price, ...(up ? { "metadata[regular_price]": sub.price } : {}), // so we know what to go back to
      // In a free week nothing is due yet. Otherwise a new month starts today, less what's left of the old one, and the
      // plan only changes if the card goes through. Going back changes nothing until the next charge.
      ...(up && sub.status !== "trialing" ? { proration_behavior: "always_invoice", "billing_cycle_anchor[type]": "now", payment_behavior: "pending_if_incomplete" } : { proration_behavior: "none" }),
    });
    if (!r) return no(up ? "That didn't go through, so your plan hasn't changed. Check your card in the Account menu and try again." : cant, 502);
    if (r.pending_update || r.items?.data?.[0]?.price?.id !== price) return no("Your card didn't go through, so your plan hasn't changed. Update your card in the Account menu and try again.", 402);
  }
  await sql`insert into practice_students (account_id, paid_until) values (${a.id}, ${up ? null : sub.end}) on conflict (account_id) do update set tier_checked = null, paid_until = excluded.paid_until`;
  return json(await home(a, s));
}

// ---------- voice (OpenAI GPT-Live) ----------
const OPENAI = env("OPENAI_URL") || "https://api.openai.com";
async function openCall(s: Setup, minutes: number, sdp: string, account: string): Promise<{ id: string; sdp: string }> {
  const b = voiceBrief(s, minutes);
  const r = await fetch(`${OPENAI}/v1/live/sessions`, {
    method: "POST", headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      session: {
        model: VOICE_MODEL, instructions: b.instructions, speech_eagerness: "low", audio: { output: { voice: b.voice } }, store: false, safety_identifier: (await sha256Hex("practice:" + account)).slice(0, 64),
        input: [{ role: "developer", content: [{ type: "input_text", text: b.greeting }] }],
        // The browser can hang up and mute. It can't rewrite the brief.
        client: { data_channel: { allowed_client_events: ["session.close", "session.input_audio.mute", "session.input_audio.unmute"] } },
      },
      transport: { type: "webrtc", sdp },
    }),
  });
  if (!r.ok) throw new Error(`voice ${r.status} ${(await r.text()).slice(0, 300)}`);
  const d = await r.json();
  if (!d?.session?.id || !d?.transport?.sdp) throw new Error("voice: no answer");
  return { id: d.session.id, sdp: d.transport.sdp };
}
/** Hang up from our side. True if the service confirmed it, or says the call is already gone. */
const hangUp = (id: string) => new Promise<boolean>((done) => {
  const ws = new WebSocket(`${OPENAI.replace(/^http/, "ws")}/v1/live/sessions/${encodeURIComponent(id)}/attach`, { headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}` } });
  const stop = (ok: boolean) => { clearTimeout(timer); try { ws.close(); } catch { /* already closed */ } done(ok); };
  const timer = setTimeout(() => stop(false), 8000);
  ws.on("open", () => ws.send(JSON.stringify({ type: "session.close" })));
  ws.on("message", (m: unknown) => { try { if (JSON.parse(String(m)).type === "session.closed") stop(true); } catch { /* not ours */ } });
  ws.on("unexpected-response", (_q: unknown, r: any) => stop(r.statusCode === 404 || r.statusCode === 410));
  ws.on("error", (e: unknown) => { console.error("hang up", e); stop(false); });
});
/** Stop the clock, count the seconds once, and hang up if the browser may not have. */
async function closeCall(p: Session) {
  if (p.mode !== "voice" || !p.started_at) return;
  const [won] = await sql`update practice_sessions set used_s = ${secondsUsed(p.started_at, new Date(), p.limit_s)}, ended_at = now() where id = ${p.id} and used_s is null returning used_s`;
  if (won) await spent(won.used_s * VOICE_USD_S, undefined, won.used_s, 0);
  if (!won || !p.voice_id) return;
  for (let i = 0; i < 3; i++) if (await hangUp(p.voice_id)) return;
  console.error("couldn't confirm the end of a call", p.id); // the service ends it by itself after 2 hours
}
/** Close calls past their limit, and let go of sessions that were left open. Safe to run anytime. */
async function sweep(account: string | null = null) {
  const mine = account ? sql`and account_id = ${account}` : sql``;
  for (const p of await sql<Session[]>`select * from practice_sessions where mode = 'voice' and state = 'live' and used_s is null and ends_at < now() ${mine} limit 50`) await closeCall(p);
  await sql`delete from practice_sessions where state = 'planning' and created_at < now() - interval '3 minutes' ${mine}`;
  // A finished call has an hour to send its captions; a typed session keeps for a day.
  await sql`update practice_sessions set state = 'dropped', used_s = coalesce(used_s, 0), ended_at = coalesce(ended_at, now()) where (state = 'ready' and created_at < now() - interval '10 minutes'
    or state = 'live' and (mode = 'voice' and ended_at < now() - interval '1 hour' or mode = 'text' and created_at < now() - interval '1 day')) ${mine}`;
}

// ---------- sessions ----------
const setupOf = (p: Session): Setup => ({ scenario: p.scenario, style: p.style, partner: p.partner, plan: p.plan, role: p.role ? `${p.role}${p.company ? ` at ${p.company}` : ""}` : "", redo: !!p.redo_of });
const kindOf = (p: Session) => p.redo_of ? "redo" : SCENARIOS[p.scenario].kind;
const turnsOf = (p: Session) => p.redo_of ? REDO_TURNS : SCENARIOS[p.scenario].turns;
/** What the browser may see. Never the plan: it holds the coming questions and what a strong answer looks like. */
const view = (p: Session) => ({ id: p.id, scenario: p.scenario, style: p.style, mode: p.mode, state: p.state, role: p.role, company: p.company, partner: p.partner, redo: !!p.redo_of, score: p.score,
  at: p.created_at, ends_at: p.ends_at, closed: p.used_s !== null, limit_s: p.limit_s, turns: turnsOf(p), brief: p.scenario === "message" ? p.plan.story : "" });
const usedSince = async (a: Account, since: Date) => (await sql`select coalesce(sum(coalesce(used_s, limit_s)), 0)::int as s from practice_sessions
  where account_id = ${a.id} and mode = 'voice' and created_at >= ${since} and state <> 'planning'`)[0].s as number;

async function home(a: Account, s: Settings) {
  const tester = s.testers.includes(a.email);
  if (s.stage === "off" || !tester && (s.stage !== "on" || !s.price_ids.length)) return { ok: true, show: false };
  await sweep(a.id);
  const me = await access(a, s), used = await usedSince(a, me.since), full = me.tier === "full";
  const rows = await sql<Session[]>`select * from practice_sessions where account_id = ${a.id} and state in ('ready', 'live', 'done') order by created_at desc limit 40`;
  const [n] = await sql`select count(*) filter (where created_at >= ${me.since})::int as month, count(*)::int as ever from practice_sessions where account_id = ${a.id} and state <> 'planning'`;
  const [st] = await sql`select agreed_at from practice_students where account_id = ${a.id}`;
  return {
    ok: true, show: true, tier: me.tier, paid: !me.tester && me.tier !== "none", until: me.until, price: s.price_text, voice: s.voice_on, agreed: !!st?.agreed_at, sessions_now: n.month,
    minutes: me.tier === "trial" ? s.trial_minutes : s.month_minutes, left: full ? Math.max(0, Math.floor(s.month_minutes - used / 60)) : me.tier === "trial" && !n.ever ? s.trial_minutes : 0,
    trial_used: me.tier === "trial" && n.ever > 0, open: rows.filter((r) => r.state !== "done").map(view)[0] ?? null,
    done: rows.filter((r) => r.state === "done").map((r) => ({ ...view(r), fix: r.report?.fix ?? "" })),
  };
}

async function start(a: Account, s: Settings, body: any): Promise<Response> {
  const me = await access(a, s), voice = body.mode === "voice";
  if (me.tier === "none") return no("Practice comes with the Skills plan.", 403);
  let old: Session | undefined;
  if (body.redo) {
    [old] = await sql<Session[]>`select * from practice_sessions where id::text = ${String(body.redo)} and account_id = ${a.id} and state = 'done'`;
    if (!old?.report?.redo) return no("That question isn't there to try again. Start a new session.", 404);
  }
  const scenario = old?.scenario ?? body.scenario, style = old?.style ?? body.style;
  if (!isScenario(scenario) || !isStyle(style)) return no(RETRY, 400);
  if (voice && (!s.voice_on || scenario === "message")) return no("Talking out loud isn't on yet. You can type this one.", 403);
  if (body.agree === true) await sql`insert into practice_students (account_id, agreed_at) values (${a.id}, now()) on conflict (account_id) do update set agreed_at = coalesce(practice_students.agreed_at, now())`;
  if (!(await sql`select 1 from practice_students where account_id = ${a.id} and agreed_at is not null`).length) return no("Tick the box first: practice is for people 18 and older.", 403, { agree: true });

  await sweep(a.id);
  const minutes = old ? REDO_MINUTES : SCENARIOS[scenario].minutes;
  const [n] = await sql`select count(*)::int as ever, count(*) filter (where mode = 'text' and created_at > now() - interval '1 day')::int as typed from practice_sessions where account_id = ${a.id} and state <> 'planning'`;
  let limit = 0;
  if (voice) {
    limit = callLimit(me.tier, minutes, await usedSince(a, me.since), n.ever, s);
    if (!limit) return no(me.tier === "trial" ? "Your free week includes one practice session, and you've had it. The rest start with your first paid month." : "You're out of minutes for this month. You can still type your practice.", 403);
  } else {
    if (me.tier === "trial" && n.ever) return no("Your free week includes one practice session, and you've had it. The rest start with your first paid month.", 403);
    if (n.typed >= s.typed_a_day) return no("That's plenty for one day. Let it settle and come back tomorrow.", 429);
  }
  if (!(await inBudget(s, limit))) return no("Practice is full for this month. It opens again on the 1st.", 503);

  const profile = cleanProfile(a.profile);
  let job: any = null;
  if (old) job = { id: old.job_id, title: old.role, company: old.company };
  else if (body.job_id) {
    [job] = await sql`select j.id, j.title, j.company, j.location, j.facts, r.watch from match_results r join match_jobs j on j.id = r.job_id where r.account_id = ${a.id} and r.job_id = ${String(body.job_id)} and r.score >= ${SHOW}`;
    if (!job) return no("That match isn't on your list anymore. Refresh the page.", 404);
  }
  if (!job && !profile.blocks.length && !profile.positions && !profile.major) return no("Add your résumé or the positions you want to your profile first, so there's something to ask about.", 409, { profile: true });

  const [row] = await sql<Session[]>`insert into practice_sessions (account_id, job_id, scenario, style, mode, role, company, redo_of, limit_s) values
    (${a.id}, ${job?.id ?? null}, ${scenario}, ${style}, ${voice ? "voice" : "text"}, ${job?.title ?? ""}, ${job?.company ?? ""}, ${old?.id ?? null}, ${limit}) on conflict do nothing returning *`;
  if (!row) return no("You already have a session open. Finish it or throw it away first.", 409, { open: true });
  try {
    let partner, plan;
    if (old) { partner = old.partner; plan = { ...old.plan, questions: [old.report!.redo], gap_question: "", notes: [] }; }
    else {
      const name = NAMES[crypto.getRandomValues(new Uint32Array(1))[0] % NAMES.length];
      const facts = job?.facts ? { summary: job.facts.summary, skills: job.facts.skills, terms: job.facts.terms } : null;
      if (scenario === "message") { // nothing to plan: they write one note, and the scorer reads it
        partner = { name, job: "" };
        plan = { questions: [], gap_question: "", profile_facts: [], notes: [], posting_facts: facts ? [facts.summary, `Skills: ${facts.skills.join(", ")}`] : [],
          story: job ? facts?.summary ?? "" : `Works in the kind of job you want${profile.positions ? `: ${profile.positions}` : ""}.` };
      } else {
        const { data } = await ai(makePlan(scenario, practiceProfile(profile), job ? { title: job.title, company: job.company, location: job.location, ...facts } : null, fairGaps(job?.watch ?? [])));
        plan = cleanPlan(data); partner = { name, job: String(data.partner_job ?? "").trim().slice(0, 80) || SCENARIOS[scenario].who };
      }
    }
    const lines: Line[] = voice || scenario === "message" ? [] : [{ who: "I", t: 0, text: opening(setupOf({ ...row, partner, plan }), minutes) }];
    const [p] = await sql<Session[]>`update practice_sessions set partner = ${sql.json(partner)}, plan = ${sql.json(plan)}, transcript = ${sql.json(lines as any)}, state = ${voice ? "ready" : "live"}, started_at = ${voice ? null : sql`now()`}
      where id = ${row.id} and state = 'planning' returning *`;
    return p ? json({ ok: true, session: view(p), lines }) : no(RETRY, 502);
  } catch (e) {
    console.error("plan", e);
    await sql`delete from practice_sessions where id = ${row.id} and state = 'planning'`;
    return no("We couldn't set that up. Nothing was used. Try again in a minute.", 502);
  }
}

async function connect(a: Account, s: Settings, p: Session, sdp: unknown): Promise<Response> {
  if (p.mode !== "voice" || p.state !== "ready" || !s.voice_on) return no(GONE, 409);
  if (typeof sdp !== "string" || !sdp.startsWith("v=0") || sdp.length > 60000) return no(RETRY, 400);
  const [won] = await sql`update practice_sessions set state = 'live', started_at = now(), ends_at = now() + make_interval(secs => limit_s) where id = ${p.id} and state = 'ready' returning ends_at`;
  if (!won) return no(GONE, 409);
  try {
    const call = await openCall(setupOf(p), Math.round(p.limit_s / 60), sdp, a.id);
    const [still] = await sql`update practice_sessions set voice_id = ${call.id} where id = ${p.id} and used_s is null returning id`;
    if (!still) { await hangUp(call.id); return no(GONE, 409); } // thrown away while it was connecting
    return json({ ok: true, sdp: call.sdp, ends_at: won.ends_at });
  } catch (e) {
    console.error("connect", e);
    await sql`delete from practice_sessions where id = ${p.id}`; // no call, no minutes
    return no("The call didn't connect. No minutes were used. Try again, or type this one.", 502);
  }
}

async function say(p: Session, body: any): Promise<Response> {
  if (p.mode !== "text" || p.state !== "live" || p.scenario === "message") return no(GONE, 409);
  let lines = p.transcript;
  const words = String(body.text ?? "").trim().slice(0, MAX_ANSWER), at = Math.round((Date.now() - p.started_at!.getTime()) / 1000);
  if (lines.at(-1)?.who === "I") {
    if (!words) return no("Type your answer first.", 400);
    if (body.n !== lines.length) return no("This session moved on in another tab. Refresh the page.", 409);
    if (lines.filter((l) => l.who === "S").length >= turnsOf(p)) return no("That was the last answer. Get your score.", 409, { finished: true });
    // Saved before the AI answers, so nothing typed is ever lost. The length check stops two tabs answering at once.
    const [r] = await sql<Session[]>`update practice_sessions set transcript = transcript || ${sql.json([{ who: "S", t: at, text: words }])} where id = ${p.id} and state = 'live' and jsonb_array_length(transcript) = ${lines.length} returning *`;
    if (!r) return no("This session moved on in another tab. Refresh the page.", 409);
    lines = r.transcript;
  } // otherwise the last try failed after saving their answer: just get the reply
  if (!(await inBudget(await settings()))) return no("Practice is full for this month. You can still get your score.", 503, { finished: true });
  const left = turnsOf(p) - lines.filter((l) => l.who === "S").length;
  try {
    const { data } = await ai(nextLine(setupOf(p), lines, left)), text = String(data.say ?? "").trim().slice(0, 1200);
    if (!text) throw new Error("empty line");
    const worried = data.worried === true, finished = worried || data.finished === true || left <= 0;
    const [r] = await sql`update practice_sessions set transcript = transcript || ${sql.json([{ who: "I", t: at, text }])}, state = ${worried ? "dropped" : "live"}, ended_at = ${worried ? sql`now()` : null}
      where id = ${p.id} and state = 'live' and jsonb_array_length(transcript) = ${lines.length} returning jsonb_array_length(transcript) as n`;
    if (!r) return no("This session moved on in another tab. Refresh the page.", 409);
    return json({ ok: true, text, n: r.n, finished, worried, left });
  } catch (e) { console.error("say", e); return no("We lost the reply, but your answer is saved. Press Try again.", 502, { retry: true }); }
}

const ending = new Set<string>();
async function end(a: Account, p: Session, body: any): Promise<Response> {
  if (p.state === "done") return json({ ok: true, session: view(p), report: p.report });
  if (p.state !== "live") return no(GONE, 409);
  let lines = p.transcript;
  if (p.mode === "voice") {
    await closeCall(p);
    if (!lines.length) lines = cleanLines(body.lines, p.limit_s);
  } else if (p.scenario === "message" && !lines.length) {
    const note = String(body.text ?? "").trim().slice(0, 1500);
    if (note.length < 20) return no("Write your note first.", 400);
    lines = [{ who: "S", t: 0, text: note }];
  }
  if (lines !== p.transcript) await sql`update practice_sessions set transcript = ${sql.json(lines as any)} where id = ${p.id} and state = 'live'`;
  const stats = measure(lines, p.mode), kind = kindOf(p);
  if (kind !== "message" && (stats.words < 25 || !p.redo_of && stats.answers < 2)) {
    await sql`update practice_sessions set state = 'dropped', ended_at = now(), used_s = coalesce(used_s, 0) where id = ${p.id}`;
    return json({ ok: true, short: true });
  }
  if (!(await inBudget(await settings()))) return no("Practice is full for this month, so we can't score this one yet. We've kept it.", 503);
  if (ending.has(p.id)) return no("We're scoring it now. Give it a few seconds.", 409);
  ending.add(p.id);
  try {
    const blocks = cleanProfile(a.profile).blocks;
    let report: Report | null = null;
    for (let i = 0; i < 2 && !report; i++) {
      try { report = cleanReport((await ai(scoreSession(kind, setupOf(p), lines, p.mode, stats, blocks))).data, kind, lines, p.mode, p.plan, blocks); }
      catch (e) { console.error("score", e); if (i) throw e; }
    }
    const [r] = await sql<Session[]>`update practice_sessions set state = 'done', report = ${sql.json(report as any)}, score = ${report!.score}, ended_at = coalesce(ended_at, now()), used_s = coalesce(used_s, 0) where id = ${p.id} and state = 'live' returning *`;
    return r ? json({ ok: true, session: view(r), report }) : no(GONE, 409);
  } catch { return no("We couldn't score it just now. It's saved, so try again in a minute.", 502, { retry: true }); }
  finally { ending.delete(p.id); }
}

async function student(a: Account, s: Settings, body: any): Promise<Response> {
  if (body.action === "home") return json(await home(a, s));
  if (body.action === "downgrade") return await changePlan(a, s, false); // must work even while Skills is switched off
  if (s.stage === "off" || s.stage === "testers" && !s.testers.includes(a.email)) return no("Skills isn't open yet.", 403);
  if (body.action === "upgrade") return await changePlan(a, s, true);
  if (body.action === "start") return await start(a, s, body);
  const [p] = await sql<Session[]>`select * from practice_sessions where id::text = ${String(body.id)} and account_id = ${a.id}`;
  if (!p) return no(GONE, 404);
  switch (body.action) {
    case "connect": return await connect(a, s, p, body.sdp);
    case "say": return await say(p, body);
    case "end": return await end(a, p, body);
    case "report": return json({ ok: true, session: view(p), report: p.report, lines: ["live", "done"].includes(p.state) ? p.transcript : [] });
    case "drop":
      if (p.state === "live") await closeCall(p);
      await sql`update practice_sessions set state = 'dropped', transcript = '[]', used_s = coalesce(used_s, 0), ended_at = coalesce(ended_at, now()) where id = ${p.id} and state in ('ready', 'live')`;
      return json({ ok: true });
    case "erase": // the words and the score go; that it happened, and its minutes, stay
      await sql`update practice_sessions set state = 'dropped', transcript = '[]', plan = '{}', report = null, score = null where id = ${p.id} and state = 'done'`;
      return json(await home(a, s));
  }
  return no("unknown action", 400);
}

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return no("method", 405);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return no("That's too long.", 413);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return no("That's too long.", 413);
  let body: any; try { body = JSON.parse(raw); } catch { body = null; }
  if (!body || typeof body !== "object") return no("bad request", 400);
  if (body.action === "sweep") { await sweep(); return json({ ok: true }); }
  const x = req.headers.get("x-session") ?? "";
  const [a] = x ? await sql<Account[]>`select a.id, a.email, a.profile from match_accounts a join match_sessions s on s.account_id = a.id where s.token_hash = ${await sha256Hex(x)} and s.expires_at > now()` : [];
  if (!a) return no("Sign in again to continue.", 401, { signin: true });
  return await student(a, await settings(), body);
}
Deno.serve(async (req) => { try { return await handler(req); } catch (e) { console.error(e); return no(RETRY, 500); } });
