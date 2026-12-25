import type { Billing, Job, Match, Me, Profile, Store } from './types';

export const STRONG = 80, GOOD = 65;
export const grade = (n: number) => (n >= STRONG ? 'Strong' : n >= GOOD ? 'Good' : 'Possible');
export const listed = (s: string | null | undefined) => (s ?? '').trim();

/** The next five terms a student can pick, like the website: "summer 2027". */
export function nextTerms(now = new Date()): string[] {
  const out: string[] = [];
  for (let y = now.getFullYear(); out.length < 5; y++) {
    for (const [s, m] of [['spring', 0], ['summer', 4], ['fall', 7]] as const) if (new Date(y, m + 1) > now && out.length < 5) out.push(`${s} ${y}`);
  }
  return out;
}
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The hill over the slider: every open match adds a small bump at its score. 450 wide, 84 high, like the website. */
export function hill(scores: number[]): string {
  const at = Array.from({ length: 91 }, (_, i) => scores.reduce((a, x) => a + Math.exp(-((50 + i / 2 - x) ** 2) / 8), 0));
  const k = 76 / Math.max(...at, 1);
  return `M0,84 L${at.map((y, i) => `${i * 5},${(82 - y * k).toFixed(1)}`).join(' L')} L450,84Z`;
}

export const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '');
export function ago(iso: string, now = Date.now()): string {
  const h = (now - Date.parse(iso)) / 36e5;
  if (!Number.isFinite(h)) return '';
  if (h < 1) return 'Just now';
  if (h < 24) return `${Math.floor(h)}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'Yesterday' : d < 30 ? `${d}d ago` : '30d+';
}

export const canSave = (p: Profile) => p.fields.length > 0 || p.positions.trim() !== '' || p.notes.trim() !== '';

/** The line under the greeting on Matches. */
export function status(me: Me): string {
  if (me.working) return 'Looking through every open role. This takes about a minute.';
  if (me.owes) return "Your matches are paused because your last payment didn't go through.";
  if (!me.plan) return me.again ? 'Your plan has ended.' : "This email isn't on a plan.";
  if (!me.ready) return "Say what you want, and we'll start matching.";
  const n = me.matches.filter((m) => m.score >= STRONG && !m.closed && m.mark !== 'applied' && m.mark !== 'hidden').length;
  return n ? `${n} strong ${n === 1 ? 'match' : 'matches'} right now.` : 'Nothing strong right now. We check every new role.';
}

/** What the scores are learning from, under the first match. */
export function learned(matches: Match[]): string {
  const count = (k: string) => matches.filter((m) => m.mark === k).length, up = count('applied') + count('saved'), down = count('hidden');
  return up + down ? `Learning from ${[up ? `${up} you saved or applied to` : '', down ? `${down} you passed on` : ''].filter(Boolean).join(' and ')}. New scores take that into account.` : 'Press any of these three, and future scores learn what you like.';
}

// Same tests as the homepage (docs/index.html).
export const isCoop = (j: Job) => /co-?op/i.test(j.title);
export const isIntern = (j: Job) => /intern/i.test(j.title) || !isCoop(j);
export const term = (j: Job) => { const m = j.title.match(/\b(summer|fall|spring|winter)\b/i)?.[1]; return m ? cap(m.toLowerCase()) : ''; };

const PROPER = /^(English|French|Spanish|German|Italian|Russian|Chinese|Japanese|Korean|Arabic|American|African|Asian|Latin|European|Islamic|Jewish)$/;
/** Their year, school and major in a playbook template, like mine() on the account page. */
export function mine(s: string, p: Pick<Profile, 'year' | 'school' | 'major'>): string {
  const major = p.major.trim().split(' ').map((w) => (/^[A-Z][a-z]+$/.test(w) && !PROPER.test(w) ? w.toLowerCase() : w)).join(' ');
  if (p.year) s = s.split('[year]').join(p.year);
  if (p.school) s = s.split('[School]').join(p.school);
  return major ? s.replace(/\ba \[major\]/g, () => (/^[aeiou]/i.test(major) && !/^uni/i.test(major) ? 'an ' : 'a ') + major).split('[major]').join(major) : s;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** "May 2028", "5/2028" or "2028-05" to "2028-05". '' = left blank, null = can't tell. */
export function month(s: string): string | null {
  const t = s.trim().toLowerCase();
  if (!t) return '';
  const y = t.match(/\b20[2-3]\d\b/)?.[0], w = t.match(/[a-z]{3,}/)?.[0], n = t.replace(y ?? '', '').match(/\d{1,2}/)?.[0];
  const m = w ? MONTHS.findIndex((x) => x.startsWith(w)) + 1 : Number(n);
  return y && m >= 1 && m <= 12 ? `${y}-${String(m).padStart(2, '0')}` : null;
}
export const monthName = (s: string) => { const [y, m] = s.split('-'); return y && m ? `${cap(MONTHS[+m - 1] ?? '')} ${y}` : ''; };

/** Who bills this person right now. null = nobody, so there is nothing to manage. */
export const biller = (b: Billing): Store | null => (['trial', 'active', 'ending', 'owes'].includes(b.state) ? b.store ?? 'website' : null);
