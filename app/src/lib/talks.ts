import type { ArtName } from '../art';
import type { Done, Scenario, Style } from './types';

// Same names, words and pictures as TALKS and STYLES in docs/account/skills.js. min = spoken minutes.
export const TALKS: { key: Scenario; name: string; what: string; min: number; art: ArtName }[] = [
  { key: 'behavioral', name: 'Interview', what: '“Tell me about a time…” with follow-ups when your answer is missing something.', min: 10, art: 't-interview' },
  { key: 'call', name: 'Career call', what: 'They have the kind of job you want. Learn what makes a candidate competitive, without asking for a job.', min: 10, art: 't-coffee' },
  { key: 'screen', name: 'Phone screen', what: 'The quick first call: who you are, why this role, when you can start.', min: 5, art: 't-call' },
  { key: 'project', name: 'Project talk', what: 'Someone in your field picks one thing on your résumé and keeps asking why.', min: 15, art: 't-project' },
  { key: 'message', name: 'LinkedIn note', what: 'Write to a person who gets forty of these. See if they would answer, and why.', min: 0, art: 't-note' },
];
export const talk = (k: Scenario) => TALKS.find((t) => t.key === k)!;
export const STYLES: [Style, string, string][] = [
  ['friendly', 'Friendly', 'Warm and patient. Good for a first try.'], ['neutral', 'Neutral', 'Polite and hard to read, like most first interviews.'],
  ['rushed', 'In a rush', 'Has another meeting in ten minutes. Get to the point.'], ['skeptical', 'Skeptical', 'Asks for proof of what you say you did.'],
];
/** A gap they can talk about, not a rule they can't change. Same list as delivery/_shared/practice-rules.ts. */
export const fair = (w: string) => !/citizen|resident|sponsor|visa|clearance|itar|gpa|locat|relocat|far from|miles|commut|\bpay\b|unpaid/i.test(w);
export const shortDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The heading over a report: "71. Up 6 from last time." */
export function headline(d: Pick<Done, 'score' | 'redo' | 'scenario' | 'mode' | 'at'>, done: Done[]): string {
  const was = d.redo ? undefined : done.find((x) => !x.redo && x.scenario === d.scenario && x.mode === d.mode && x.at < d.at);
  const say = d.redo ? 'Second try.' : !was ? 'Your first score.' : d.score > was.score ? `Up ${d.score - was.score} from last time.` : d.score < was.score ? `Down ${was.score - d.score} from last time.` : 'Same as last time.';
  return `${d.score}. ${say}`;
}
