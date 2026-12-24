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
export type Match = {
  id: string; score: number; why: string[]; watch: string[]; fix: string; mark: Mark | null; reason: Reason | null;
  company: string; title: string; location: string; url: string; pay: string | null; closed: boolean;
};
export type Me = {
  email: string; profile: Profile; ready: boolean; ping: boolean; min_score: number; matches_only: boolean;
  plan: boolean; owes: boolean; again: boolean; working: boolean; roles: number; matches: Match[];
};
/** Where a plan was bought. It can only be changed there. The server doesn't send this yet: every plan today is from the website. */
export type Store = 'website' | 'apple';
export type Billing = { store?: Store; state: 'trial' | 'active' | 'ending' | 'owes' | 'free' | 'none' | 'unknown'; until?: string | null };
export type Job = { id: string; title: string; company: string; location: string; url: string; fields: string[]; first_seen: string };
