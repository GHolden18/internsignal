// Pure rules for accounts and AI matching: cleaning what a student typed, and the plain checks that
// run before any AI does. No network.
import { ENGINEERING, FIELDS } from "./alert-rules.ts";

export const LEVELS = ["bachelors", "masters", "phd"] as const;
export const YEARS = ["freshman", "sophomore", "junior", "senior", "graduate"] as const;
export const SEASONS = ["summer", "fall", "spring", "winter"] as const;
export const AUTH = ["citizen", "resident", "visa"] as const;
export const STRONG = 80, GOOD = 65, SHOW = 50;
/** The score slider: email me at this score or higher. null if it isn't a number. */
export const alertScore = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(SHOW, Math.min(95, Math.round(v / 5) * 5)) : null);

/** Why a role was "Not for me", in words the AI can use. */
export const REASONS = { work: "wrong kind of work", place: "wrong place", company: "not this company", level: "asks for more than they have" } as const;
export type Mark = { mark: string; reason: string | null; company: string; title: string; location: string; skills: string[] | null };
/** Companies they told us to stop showing. */
export const skipped = (marks: Mark[]) => new Set(marks.filter((m) => m.mark === "hidden" && m.reason === "company").map((m) => m.company));
/** What a student did with earlier matches, newest first, as the AI sees it. null when there is nothing to learn from. */
export function lessons(marks: Mark[]) {
  const pick = (mark: string, n: number) => marks.filter((m) => m.mark === mark).slice(0, n)
    .map((m) => ({ title: m.title, company: m.company, location: m.location, skills: (m.skills ?? []).slice(0, 5), ...(m.reason ? { reason: REASONS[m.reason as keyof typeof REASONS] } : {}) }));
  const out = { applied: pick("applied", 10), saved: pick("saved", 8), not_for_me: pick("hidden", 12) };
  return out.applied.length + out.saved.length + out.not_for_me.length ? out : null;
}

/** The résumé, broken into parts the student can edit. */
export const BLOCKS = ["education", "skill", "work", "research", "project", "class", "activity", "leadership", "volunteer", "cert", "award", "publication", "language", "other"] as const;
export type Block = { kind: string; title: string; org: string; dates: string; text: string };

export type Profile = {
  name: string; school: string; major: string; level: string; year: string; grad: string; gpa: string;
  fields: string[]; positions: string; terms: string[]; kinds: string[];
  states: string; remote: boolean; abroad: boolean; auth: string;
  dream: string; avoid: string; notes: string; blocks: Block[];
};
export type Facts = {
  summary: string; skills: string[]; majors: string[]; levels: string[]; grad_from: string; grad_to: string; gpa_min: number;
  citizenship: "citizen" | "us_person" | "none"; no_sponsorship: boolean; terms: string[]; countries: string[]; remote: boolean; pay: string;
};
export type Job = { id: string; company: string; title: string; location: string; url: string; fields: string[]; facts: Facts | null };

const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const some = (v: unknown, from: readonly string[]) => (Array.isArray(v) ? from.filter((x) => v.includes(x)) : []);
const one = (v: unknown, from: readonly string[]) => (from.includes(String(v)) ? String(v) : "");

export const cleanBlocks = (v: unknown): Block[] => (Array.isArray(v) ? v : []).slice(0, 60)
  .map((b: any) => ({ kind: one(b?.kind, BLOCKS) || "other", title: text(b?.title, 140), org: text(b?.org, 140), dates: text(b?.dates, 60), text: text(b?.text, 1200) }))
  .filter((b) => b.title || b.org || b.text);

/** Whatever the browser sent -> only known keys, known choices and sane lengths. */
export function cleanProfile(raw: any): Profile {
  const r = raw && typeof raw === "object" ? raw : {};
  const gpa = Number.parseFloat(String(r.gpa ?? ""));
  return {
    name: text(r.name, 80), school: text(r.school, 120), major: text(r.major, 120),
    level: one(r.level, LEVELS), year: one(r.year, YEARS),
    grad: /^20\d\d-(0[1-9]|1[0-2])$/.test(String(r.grad)) ? String(r.grad) : "",
    gpa: gpa > 0 && gpa <= 5 ? String(Math.round(gpa * 100) / 100) : "",
    fields: some(r.fields, Object.keys(FIELDS)), positions: text(r.positions, 400),
    terms: (Array.isArray(r.terms) ? r.terms : []).map(String).filter((t: string) => /^(summer|fall|spring|winter) 20\d\d$/.test(t)).slice(0, 8),
    kinds: some(r.kinds, ["internship", "coop"]),
    states: text(r.states, 300), remote: r.remote !== false, abroad: r.abroad === true, auth: one(r.auth, AUTH),
    dream: text(r.dream, 400), avoid: text(r.avoid, 400), notes: text(r.notes, 2000), blocks: cleanBlocks(r.blocks),
  };
}

const list = (s: string) => s.toLowerCase().split(/[,;\n]/).map((x) => x.trim()).filter((x) => x.length > 1);
const plain = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** "SpaceX, Blue Origin" names this company? Whole words, so "GE" doesn't catch "Forge". */
export const names = (typed: string, company: string) => list(typed).some((n) => plain(n).trim() !== "" && plain(company).includes(plain(n)));
const STOP = new Set(["intern", "interns", "internship", "co", "op", "coop", "engineer", "engineering", "summer", "and", "or", "the", "of", "in"]);
const words = (s: string) => plain(s).trim().split(" ").filter((w) => w.length > 2 && !STOP.has(w));
export const titleHits = (positions: string, title: string) => words(positions).filter((w) => plain(title).includes(` ${w} `)).length;

const isCoop = (t: string) => /co-?op/i.test(t);

/** Why this role can't work for this student, or null. Only firm facts block a role; anything unclear goes to the AI. */
export function blocked(p: Profile, j: Job): string | null {
  const f = j.facts;
  if (names(p.avoid, j.company)) return "company you asked to skip";
  // "other" = the title names no field, so the AI decides. "engineering" = any kind of engineer.
  const open = j.fields.includes("other") || (j.fields.includes("engineering") && p.fields.some((x) => ENGINEERING.includes(x)));
  if (p.fields.length && !open && !p.fields.some((x) => j.fields.includes(x)) && !titleHits(p.positions, j.title)) return "different field";
  if (p.kinds.length === 1) {
    if (p.kinds[0] === "coop" && !isCoop(j.title)) return "not a co-op";
    if (p.kinds[0] === "internship" && isCoop(j.title) && !/intern/i.test(j.title)) return "co-op only";
  }
  if (!f) return null;
  if (!p.abroad && f.countries.length && !f.countries.includes("US")) return "outside the US";
  if (f.citizenship === "citizen" && (p.auth === "resident" || p.auth === "visa")) return "needs US citizenship";
  if (f.citizenship === "us_person" && p.auth === "visa") return "needs a US citizen or permanent resident";
  if (p.level && f.levels.length && !f.levels.includes(p.level)) return "different degree level";
  if (p.grad && f.grad_from && p.grad < f.grad_from) return "graduation date too early";
  if (p.grad && f.grad_to && p.grad > f.grad_to) return "graduation date too late";
  if (p.terms.length && f.terms.length && !f.terms.some((t) => p.terms.some((m) => m === t || t === m.split(" ")[0]))) return "different term";
  return null;
}

const skillText = (p: Profile) => plain(p.blocks.filter((b) => b.kind === "skill").map((b) => `${b.title} ${b.text}`).join(" "));

/** Rough order for picking which open roles the AI reads first when a profile is new or changed. */
export function rough(p: Profile, j: Job): number {
  return (names(p.dream, j.company) ? 6 : 0) + 3 * titleHits(p.positions, j.title)
    + 2 * p.fields.filter((x) => j.fields.includes(x)).length
    + (list(p.states).some((s) => plain(j.location).includes(plain(s)) || plain(j.location).endsWith(plain(s))) ? 2 : 0)
    + Math.min(3, (j.facts?.skills ?? []).filter((s) => skillText(p).includes(plain(s))).length);
}

/** Facts the AI pulled from a posting, checked before they can block anyone. */
export function cleanFacts(r: any): Facts {
  const month = (v: unknown) => (/^20\d\d-(0[1-9]|1[0-2])$/.test(String(v)) ? String(v) : "");
  const strs = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => text(x, max)).filter(Boolean).slice(0, n) : []);
  const gpa = Number(r.gpa_min);
  return {
    summary: text(r.summary, 700), skills: strs(r.skills, 14, 50), majors: strs(r.majors, 12, 60), levels: some(r.levels, LEVELS),
    grad_from: month(r.grad_from), grad_to: month(r.grad_to), gpa_min: gpa > 0 && gpa <= 4 ? gpa : 0,
    citizenship: (["citizen", "us_person"].includes(r.citizenship) ? r.citizenship : "none") as Facts["citizenship"],
    no_sponsorship: r.no_sponsorship === true,
    terms: strs(r.terms, 6, 20).map((t) => t.toLowerCase()).filter((t) => /^(summer|fall|spring|winter)( 20\d\d)?$/.test(t)),
    countries: strs(r.countries, 10, 2).map((c) => c.toUpperCase()), remote: r.remote === true, pay: text(r.pay, 80),
  };
}

/** GPA is the one hard number worth a visible warning instead of a silent block: schools and companies round it. */
export function finish(p: Profile, j: Job, score: number, why: string[], watch: string[], fix = "") {
  let s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const w = watch.map((x) => text(x, 160)).filter(Boolean);
  const min = j.facts?.gpa_min ?? 0;
  if (min && p.gpa && Number(p.gpa) < min) { s = Math.min(s, 60); if (!w.some((x) => /gpa/i.test(x))) w.unshift(`Asks for a ${min} GPA.`); }
  if (!p.auth && j.facts && j.facts.citizenship !== "none" && !w.some((x) => /citizen|resident/i.test(x))) {
    w.unshift(j.facts.citizenship === "citizen" ? "Needs US citizenship." : "Needs a US citizen or permanent resident.");
  }
  if (p.auth === "visa" && j.facts?.no_sponsorship && !w.some((x) => /sponsor|visa/i.test(x))) w.unshift("Says it doesn't sponsor visas.");
  return { score: s, why: why.map((x) => text(x, 160)).filter(Boolean).slice(0, 3), watch: w.slice(0, 3), fix: s >= SHOW && p.blocks.length ? text(fix, 260) : "" };
}

export const NOTE_MAX = 200; // LinkedIn's limit on a free account
export type Outreach = { people: string; search: string; note: string; message: string };
/** The AI's outreach, cleaned. null when it can't be used. A note over the limit becomes the playbook's short one. */
export function cleanOutreach(raw: any, p: Profile, company: string): Outreach | null {
  const say = (v: unknown, max: number) => text(v, max).replace(/\s*[\u2013\u2014]\s*/g, ", ");
  const search = say(raw?.search, 40).replace(/["\n]/g, ""), message = say(raw?.message, 1600).replaceAll("[Your name]", p.name || "[Your name]");
  let note = say(raw?.note, 600);
  if (!note.includes("[Name]") || !message.includes("[Name]")) return null;
  if (note.length > NOTE_MAX) note = `Hi [Name], I'm a student interested in ${search || "your team"} at ${company}. I'd love to connect and learn from your path there.`;
  return note.length > NOTE_MAX ? null : { people: say(raw?.people, 220), search, note, message };
}

/** What the AI sees about a student: never their name or email. */
export const forAI = (p: Profile) => {
  const { name: _n, remote, abroad, states, ...others } = p;
  // Only say what narrows the search: a bare "remote: true" reads as "wants remote only".
  const rest = { ...others, preferred_places: states, remote_roles: remote ? "" : "doesn't want remote roles", outside_us: abroad ? "open to roles outside the US" : "" };
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => (Array.isArray(v) ? v.length : v !== "")));
};
