// Pure rules for the Skills tab: the conversations, the rubrics, the minute cap, and the checks on what the AI returns. No network.
import type { Block, Profile } from "./match-rules.ts";

export type Line = { who: "I" | "S"; t: number; end?: number; text: string }; // I = interviewer (the AI), S = student; seconds from the start
export type Partner = { name: string; job: string };
export type Plan = { questions: string[]; gap_question: string; profile_facts: string[]; posting_facts: string[]; story: string; notes: string[] };

// ---------- conversations ----------
export const STYLES = {
  friendly: "Warm and patient. Smiles in the voice, gives them time.",
  neutral: "Polite and hard to read. Gives no sign of how it is going.",
  rushed: "Has another meeting in ten minutes. Short sentences, moves on quickly, still polite.",
  skeptical: "Wants proof. Asks how they know, or what they did themselves. Never rude.",
} as const;
/** kind = which rubric scores it. minutes = length out loud. turns = most answers when typed. */
export const SCENARIOS = {
  behavioral: { kind: "interview", minutes: 10, turns: 9, who: "the hiring manager for this role", what: "a behavioral interview. The questions ask for real examples: \"Tell me about a time...\"" },
  call: { kind: "call", minutes: 10, turns: 10, who: "someone two to five years into this kind of job, who once was a student like them", what: "an informational call that the student asked for. The student leads it and asks the questions" },
  screen: { kind: "interview", minutes: 5, turns: 6, who: "a recruiter", what: "a five-minute phone screen: who they are, why this role, when they can start, and one thing from their résumé" },
  project: { kind: "interview", minutes: 15, turns: 11, who: "an experienced person in the student's own field", what: "a deep dive into one thing on their résumé. Pick the most relevant project, job or piece of work, stay on it, and keep asking why and how" },
  message: { kind: "message", minutes: 0, turns: 1, who: "a busy person on this team who gets forty LinkedIn notes a week", what: "a written LinkedIn note" },
} as const;
export type Scenario = keyof typeof SCENARIOS;
export type Style = keyof typeof STYLES;
export const isScenario = (v: unknown): v is Scenario => typeof v === "string" && Object.hasOwn(SCENARIOS, v);
export const isStyle = (v: unknown): v is Style => typeof v === "string" && Object.hasOwn(STYLES, v);
/** Each partner's voice out loud. OpenAI lists gleam, halo and delta as feminine, and meridian, vesper, ripple and cinder as masculine. Marin, its default, sounds like a woman.
 *  Keep them in step with the drawings in docs/account/skills.js: Dana, Priya, Elena and Grace are drawn as women, the others as men. */
export const VOICES: Record<string, string> = { Dana: "delta", Marcus: "vesper", Priya: "gleam", Elena: "marin", Sam: "cinder", Theo: "meridian", Grace: "halo", Omar: "ripple" };
export const NAMES = Object.keys(VOICES);
export const REDO_MINUTES = 2, REDO_TURNS = 2, NOTE_MAX = 200; // LinkedIn's limit on a free account

/** The match's drawbacks that make a fair interview question. Citizenship, visas, GPA and distance never do. */
export const fairGaps = (watch: string[]) => watch.filter((w) => !/citizen|resident|sponsor|visa|clearance|itar|gpa|locat|relocat|far from|miles|commut|\bpay\b|unpaid/i.test(w));
/** What the AI sees of the profile here: no name, and nothing an interviewer may not ask about. */
export function practiceProfile(p: Profile) {
  const { major, level, year, grad, positions, notes } = p;
  return Object.fromEntries(Object.entries({ major, level, year, grad, wants: positions, notes, resume: p.blocks }).filter(([, v]) => v.length));
}

// ---------- the minute cap ----------
export type Tier = "full" | "trial" | "none";
export type Caps = { month_minutes: number; session_minutes: number; trial_minutes: number };
export const MIN_CALL_S = 120; // a call shorter than this isn't worth starting
/**
 * Seconds this voice session may run, or 0 for no. used_s counts finished sessions since the paid month began plus what
 * open ones are holding, so nobody can start two calls on the same minutes. A free week gets one session.
 */
export function callLimit(tier: Tier, wantMinutes: number, usedS: number, sessionsEver: number, c: Caps): number {
  if (tier === "none" || (tier === "trial" && sessionsEver > 0)) return 0;
  const want = Math.min(wantMinutes, c.session_minutes, tier === "trial" ? c.trial_minutes : Infinity) * 60;
  const s = Math.min(want, tier === "trial" ? want : c.month_minutes * 60 - usedS);
  return s >= Math.min(MIN_CALL_S, want) ? Math.floor(s) : 0;
}
/** Seconds used, by our own clock. Never more than the limit: the call is cut off there. */
export const secondsUsed = (startedAt: Date, now: Date, limitS: number) => Math.max(0, Math.min(limitS, Math.ceil((now.getTime() - startedAt.getTime()) / 1000)));

// ---------- scoring ----------
type Row = { id: string; name: string; weight: number; levels: string };
export const RUBRICS: Record<string, Row[]> = {
  interview: [
    { id: "answer", name: "Answered the question", weight: 20, levels: "1 Didn't address it. 3 Addressed it, but wandered or missed a part. 5 Answered it directly, first, and completely." },
    { id: "story", name: "Told a clear story", weight: 25, levels: "1 No situation or outcome. 3 Situation and action are clear; task or result is missing or vague. 5 Situation, their task, their actions and the result, in order." },
    { id: "proof", name: "Backed it with specifics", weight: 25, levels: "1 Only general claims. 3 Some specifics, but \"we\" hides their part or there is no result to check. 5 Their own actions, named tools or choices, and a number or outcome that could be checked." },
    { id: "fit", name: "Connected it to the role", weight: 15, levels: "1 Nothing about the role. 3 General interest in the field or company. 5 Tied their experience to a duty in the posting, and was straight about any gap." },
    { id: "talk", name: "Easy to talk with", weight: 15, levels: "1 One-line or runaway answers, no questions. 3 Mostly right length; a generic question at the end. 5 Full but tight answers (about 45 to 120 seconds out loud, 60 to 200 words typed), picked up on follow-ups, asked a specific question." },
  ],
  call: [
    { id: "open", name: "Opened well", weight: 15, levels: "1 No introduction. 3 Introduced themselves, ran long or skipped the thanks. 5 Thanks, who they are and why this person, in about 30 seconds." },
    { id: "curious", name: "Was curious", weight: 30, levels: "1 Read a list or asked little. 3 Good questions, few follow-ups. 5 Open questions, and at least two follow-ups built on what the person said." },
    { id: "ask", name: "Asked for the right thing", weight: 20, levels: "1 Asked for a job or referral. 3 Asked for general advice. 5 Asked what makes a candidate competitive or what to work on, and didn't ask for a job." },
    { id: "listen", name: "Let them talk", weight: 15, levels: "1 Talked most of the call. 3 About even. 5 Let the other person do most of the talking." },
    { id: "close", name: "Closed it well", weight: 20, levels: "1 Just ended. 3 Said thanks. 5 Kept to the time, asked who else to talk to, and set a reason to stay in touch." },
  ],
  message: [
    { id: "who", name: "Said who you are", weight: 15, levels: "1 No introduction. 3 Name or school only. 5 Who they are in a few words that matter to this person." },
    { id: "specific", name: "Made it about them", weight: 30, levels: "1 Could go to anyone. 3 Names the company or field. 5 Names something specific about this team's work and what the student did that relates to it." },
    { id: "ask", name: "Asked for one small thing", weight: 25, levels: "1 Asked for a job or referral, or for nothing. 3 A vague ask, such as \"connect\" or \"pick your brain\". 5 One small, clear ask that is easy to say yes to." },
    { id: "short", name: "Kept it short", weight: 15, levels: "1 A wall of text. 3 Fits, with words to spare. 5 Under 200 characters and every word works." },
    { id: "human", name: "Sounded like a person", weight: 15, levels: "1 Buzzwords or flattery. 3 Polite but stiff. 5 Plain, like a note they would really send." },
  ],
};
// Trying one answer again is scored on that answer alone, so it never moves the score history.
RUBRICS.redo = RUBRICS.interview.slice(0, 3).map((r) => ({ ...r, weight: { answer: 30, story: 35, proof: 35 }[r.id]! }));
export const CHAPTERS = { "chapter-3": "The first message", "chapter-4": "The call", "chapter-7": "The résumé that gets read", "the-interview": "The interview" } as const;
const HOME_CHAPTER: Record<string, string> = { interview: "the-interview", redo: "the-interview", call: "chapter-4", message: "chapter-3" };

export type Level = { id: string; name: string; level: number; why: string; quotes: string[] };
export type Report = {
  score: number; levels: Level[]; best: string; fix: string; said: string; better: string; chapter: string; chapter_name: string;
  resume_add: { title: string; line: string } | null; redo: string; reply: string; stats: Stats;
};
export type Stats = { answers: number; words: number; average: number; i: number; we: number; share?: number; pace?: number; longest?: number };

const norm = (s: string) => ` ${s.toLowerCase().normalize("NFKD").replace(/[\p{M}\u2018\u2019']/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const said = (lines: Line[]) => lines.filter((l) => l.who === "S").map((l) => l.text);
/** Is this quote really in what the student said? */
export const wasSaid = (quote: string, lines: Line[]) => norm(quote).trim() !== "" && norm(said(lines).join(" ")).includes(norm(quote));
/** Every number in this text also appears in the source, so a rewrite can't invent one. */
const numbersFrom = (text: string, source: string) => { const have = new Set(source.replaceAll(",", "").match(/\d+(\.\d+)?/g)); return (text.replaceAll(",", "").match(/\d+(\.\d+)?/g) ?? []).every((n) => have.has(n)); };

/** Measured by code, never by the AI. Times only mean something out loud. */
export function measure(lines: Line[], mode: "text" | "voice"): Stats {
  const mine = lines.filter((l) => l.who === "S"), all = norm(mine.map((l) => l.text).join(" ")), words = all.trim() ? all.trim().split(" ").length : 0;
  const count = (re: RegExp) => (all.match(re) ?? []).length;
  const out: Stats = { answers: mine.length, words, average: mine.length ? Math.round(words / mine.length) : 0, i: count(/ (i|ive|im|id)(?= )/g), we: count(/ (we|weve)(?= )/g) };
  if (mode === "text") return out;
  const len = (l: Line) => Math.max(0, (l.end ?? l.t) - l.t), me = mine.reduce((a, l) => a + len(l), 0), total = lines.reduce((a, l) => a + len(l), 0);
  return me && total ? { ...out, share: Math.round(me / total * 100), pace: Math.round(words / me * 60), longest: Math.round(Math.max(...mine.map(len))) } : out;
}

const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s*[\u2013\u2014]\s*/g, ", ").trim().slice(0, max);
const strs = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => text(x, max)).filter(Boolean).slice(0, n) : []);

/** The AI's plan, cleaned. Throws when there is nothing to ask. */
export function cleanPlan(raw: any): Plan {
  const p = { questions: strs(raw?.questions, 5, 300), gap_question: text(raw?.gap_question, 300), profile_facts: strs(raw?.profile_facts, 14, 200), posting_facts: strs(raw?.posting_facts, 12, 200), story: text(raw?.story, 900), notes: strs(raw?.notes, 8, 300) };
  if (!p.questions.length) throw new Error("plan has no questions");
  return p;
}

/**
 * The AI's scoring, checked. A quote that isn't in the transcript is thrown out, and a level above 2 needs a quote that is.
 * Code adds up the score. Throws when a criterion is missing, so the caller can ask again.
 */
export function cleanReport(raw: any, kind: string, lines: Line[], mode: "text" | "voice", plan: Plan, blocks: Block[]): Report {
  const words = said(lines).join("\n"), known = words + "\n" + plan.profile_facts.join("\n") + "\n" + blocks.map((b) => `${b.title} ${b.org} ${b.dates} ${b.text}`).join("\n");
  const levels = RUBRICS[kind].map((r) => {
    const x = (Array.isArray(raw?.levels) ? raw.levels : []).find((l: any) => l?.id === r.id), n = Math.round(Number(x?.level));
    if (!(n >= 1 && n <= 5)) throw new Error(`no level for ${r.id}`);
    const quotes = strs(x.quotes, 2, 300).filter((q) => wasSaid(q, lines));
    let level = quotes.length ? n : Math.min(n, 2);
    if (kind === "message" && r.id === "short" && words.length > NOTE_MAX) level = Math.min(level, 2);
    return { id: r.id, name: r.name, level, why: text(x.why, 260), quotes };
  });
  const quote = text(raw.said, 600), better = text(raw.better, 700), line = text(raw.resume_add?.line, 300), title = text(raw.resume_add?.title, 140);
  const pair = kind !== "call" && wasSaid(quote, lines) && better && numbersFrom(better, known) && (kind !== "message" || better.length <= NOTE_MAX);
  const chapter = Object.hasOwn(CHAPTERS, String(raw.chapter)) ? String(raw.chapter) : HOME_CHAPTER[kind];
  return {
    score: Math.round(RUBRICS[kind].reduce((a, r, i) => a + r.weight * levels[i].level / 5, 0)),
    levels, best: text(raw.best, 300), fix: text(raw.fix, 300), said: pair ? quote : "", better: pair ? better : "",
    chapter, chapter_name: CHAPTERS[chapter as keyof typeof CHAPTERS],
    resume_add: line && kind !== "message" && wasSaid(String(raw.resume_add?.quote ?? ""), lines) && numbersFrom(line, known) ? { title, line } : null,
    // Only a question that was really asked can be tried again.
    redo: kind === "interview" ? [...plan.questions, plan.gap_question][Number(raw.redo)] ?? "" : "",
    reply: kind === "message" ? text(raw.reply, 400) : "", stats: measure(lines, mode),
  };
}

/** A listener's "Mm-hmm" while the other person talks. It can arrive in pieces, like "Mm-h" and "mm." */
const NOD = /^(m+|h+m+|m+[- ]?h+m*|uh[- ]?huh)[.,!]?$/i;
/** The captions of a call, checked. A nod in the middle of an answer doesn't split it in two. */
export const cleanLines = (v: unknown, limitS: number): Line[] => (Array.isArray(v) ? v : []).slice(0, 400)
  .map((l: any) => { const t = Math.max(0, Math.min(limitS, Number(l?.t) || 0)); return { who: l?.who === "S" ? "S" as const : "I" as const, t, end: Math.max(t, Math.min(limitS, Number(l?.end) || t)), text: text(l?.text, 4000) }; })
  .filter((l) => l.text && !(l.who === "I" && NOD.test(l.text)))
  .reduce<Line[]>((out, l) => {
    const last = out.at(-1);
    if (last?.who !== l.who) out.push(l);
    else { last.text = (last.text + (/^[,.!?;:]/.test(l.text) ? "" : " ") + l.text).slice(0, 4000); last.end = Math.max(last.end ?? last.t, l.end ?? l.t); }
    return out;
  }, []);
