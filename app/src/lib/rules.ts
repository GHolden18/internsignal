import type { Billing, Me, Profile, Store } from './types';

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
  return h < 24 * 14 ? `${Math.floor(h / 24)}d ago` : day(iso);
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

/** Who bills this person right now. null = nobody, so there is nothing to manage. */
export const biller = (b: Billing): Store | null => (['trial', 'active', 'ending', 'owes'].includes(b.state) ? b.store ?? 'website' : null);
