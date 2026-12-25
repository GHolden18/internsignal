// What the `match` function sends and takes (delivery/match/index.ts, delivery/_shared/match-rules.ts).
export type Block = { kind: string; title: string; org: string; dates: string; text: string };
export type Profile = {
  name: string; school: string; major: string; level: string; year: string; grad: string; gpa: string;
  fields: string[]; positions: string; terms: string[]; kinds: string[];
  states: string; remote: boolean; abroad: boolean; auth: string;
  dream: string; avoid: string; notes: string; blocks: Block[];
};
export type Mark = 'saved' | 'applied' | 'hidden';
export type Reason = 'work' | 'place' | 'level' | 'company';
/** A LinkedIn note and a longer message, written from their résumé. */
export type Message = { people: string; search: string; note: string; message: string };
export type Match = {
  id: string; score: number; why: string[]; watch: string[]; fix: string; mark: Mark | null; reason: Reason | null;
  company: string; title: string; location: string; url: string; pay: string | null; closed: boolean; message: Message | null;
};
export type Me = {
  email: string; profile: Profile; ready: boolean; ping: boolean; min_score: number; matches_only: boolean;
  plan: boolean; owes: boolean; again: boolean; working: boolean; roles: number; matches: Match[];
};
/** Where a plan was bought. It can only be changed there. The server doesn't send this yet: every plan today is from the website. */
export type Store = 'website' | 'apple';
export type Billing = { store?: Store; state: 'trial' | 'active' | 'ending' | 'owes' | 'free' | 'none' | 'unknown'; until?: string | null };
export type Job = { id: string; title: string; company: string; location: string; url: string; fields: string[]; first_seen: string };
export type Openings = { jobs: Job[]; tracked: number; updated: string };
/** The free chapter and the list of the others, from the public playbook page. */
export type FreeBook = { html: string; others: { title: string; line: string }[] };

// The Skills tab: what the `practice` function sends (delivery/practice/index.ts).
export type Scenario = 'behavioral' | 'call' | 'screen' | 'project' | 'message';
export type Style = 'friendly' | 'neutral' | 'rushed' | 'skeptical';
export type Session = {
  id: string; scenario: Scenario; style: Style; mode: 'text' | 'voice'; state: string; role: string; company: string;
  partner: { name: string; job: string }; redo: boolean; score: number | null; at: string; limit_s: number; turns: number; brief: string;
};
/** S = the student, I = the practice partner. */
export type Line = { who: 'S' | 'I'; text: string; t?: number; end?: number };
export type Done = { id: string; scenario: Scenario; mode: 'text' | 'voice'; role: string; company: string; score: number; fix: string; at: string; redo: boolean };
export type Skills = {
  show: boolean; tier: 'none' | 'trial' | 'full'; voice: boolean; agreed: boolean; sessions_now: number; minutes: number; left: number;
  trial_used: boolean; until: string | null; open: Session | null; done: Done[];
};
export type Report = {
  score: number; fix: string; said: string; better: string; redo: string; chapter: string; chapter_name: string;
  levels: { name: string; level: number; why: string; quotes: string[] }[]; resume_add: { title: string; line: string } | null; best: string; reply: string;
  stats: { share?: number; pace?: number; longest?: number; average?: number; i?: number; we?: number };
};
