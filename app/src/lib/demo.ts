import type { Billing, Job, Match, Me, Profile } from './types';

// Made-up student, companies and roles for previews and screenshots. Only used when EXPO_PUBLIC_DEMO=1.
const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
const role = (id: string, title: string, company: string, location: string, fields: string[], h: number): Job =>
  ({ id, title, company, location, fields, first_seen: ago(h), url: 'https://internsignal.com/' });
export const demoJobs: Job[] = [
  role('d1', 'Test Engineering Intern, Summer 2027', 'Example Rockets', 'Denver, CO', ['mechanical', 'systems'], 0.4),
  role('d2', 'Mechanical Design Intern', 'Sample Robotics', 'Austin, TX', ['mechanical'], 3),
  role('d3', 'Brand Marketing Intern', 'Placeholder Foods', 'Chicago, IL', ['marketing'], 5),
  role('d4', 'Manufacturing Co-op, Fall 2027', 'Demo Motors', 'Ames, IA', ['industrial', 'mechanical'], 9),
  role('d5', 'Financial Analyst Intern', 'Example Bank', 'Minneapolis, MN', ['finance'], 20),
  role('d6', 'Data Science Intern', 'Sample Health', 'Remote, US', ['data'], 28),
  role('d7', 'Propulsion Intern', 'Demo Aerospace', 'Long Beach, CA', ['aerospace', 'mechanical'], 50),
];
const match = (id: string, score: number, why: string[], watch: string[], fix: string, pay: string | null = null): Match => {
  const j = demoJobs.find((x) => x.id === id)!;
  return { id, score, why, watch, fix, pay, mark: null, reason: null, closed: false, company: j.company, title: j.title, location: j.location, url: j.url };
};
const profile: Profile = {
  name: 'Sam Sample', school: 'Example State', major: 'Mechanical engineering', level: 'bachelors', year: 'junior', grad: '2028-05', gpa: '',
  fields: ['mechanical', 'aerospace'], positions: 'Test engineering, propulsion', terms: ['summer 2027'], kinds: ['internship'],
  states: 'Colorado, Texas', remote: true, abroad: false, auth: '', dream: '', avoid: '', notes: 'I want hands-on test work, not a desk job.',
  blocks: [
    { kind: 'activity', title: 'Suspension lead', org: 'Baja team', dates: '2025 to now', text: 'Designed and tested the rear suspension.' },
    { kind: 'work', title: 'Shop assistant', org: 'Campus machine shop', dates: '2025', text: 'Ran the mill and lathe.' },
  ],
};
let me: Me = {
  email: 'sam@example.edu', profile, ready: true, ping: true, min_score: 80, matches_only: false, plan: true, owes: false, again: false, working: false, roles: demoJobs.length,
  matches: [
    match('d1', 91, ['Your Baja testing is the same kind of work.', 'Denver is on your list.'], ['Asks for LabVIEW, which isn’t on your résumé.'], 'If you logged test data for Baja, say how much and with what tool.', '$32 an hour'),
    match('d2', 84, ['You designed and built a suspension.', 'Austin is on your list.'], [], ''),
    match('d7', 73, ['Propulsion is one of the positions you want.'], ['Needs a US citizen or permanent resident.'], ''),
    match('d4', 58, ['Your shop time fits the floor work.'], ['This is a fall co-op. You asked for summer.'], ''),
  ],
};
const plan: Billing = { state: 'active', store: process.env.EXPO_PUBLIC_DEMO_STORE === 'apple' ? 'apple' : 'website', until: ago(-24 * 20) };

export async function demoApi(b: Record<string, any>): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 150));
  switch (b.action) {
    case 'verify': if (b.code !== '123456') throw new Error("That code isn't right, or it has expired. Use the newest email."); return { ok: true, session: 'demo' };
    case 'me': return JSON.parse(JSON.stringify(me));
    case 'mark': me = { ...me, matches: me.matches.map((m) => (m.id === b.job_id ? { ...m, mark: b.mark, reason: b.reason } : m)) }; break;
    case 'alerts': me = { ...me, min_score: b.min_score }; break;
    case 'save': me = { ...me, ready: true, profile: b.profile, ping: b.ping, matches_only: b.matches_only }; return { ok: true, working: false };
    case 'billing': return plan;
    case 'resume': return { ok: true, found: { gpa: '3.6', name: 'Someone Else' }, blocks: [{ kind: 'education', title: 'BS, Mechanical engineering', org: 'Example State', dates: '2024 to 2028', text: '' }, ...profile.blocks] };
  }
  return { ok: true };
}
