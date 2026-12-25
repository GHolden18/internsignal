import type { Billing, Done, Job, Line, Match, Me, Message, Openings, Profile, Report, Session, Skills } from './types';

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
export const demoOpenings: Openings = { jobs: demoJobs, tracked: 2356, updated: ago(0) };
const match = (id: string, score: number, why: string[], watch: string[], fix: string, pay: string | null = null): Match => {
  const j = demoJobs.find((x) => x.id === id)!;
  return { id, score, why, watch, fix, pay, mark: null, reason: null, closed: false, message: null, company: j.company, title: j.title, location: j.location, url: j.url };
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

const note = (company: string): Message => ({
  people: 'Look for test engineers, or students from your school who work there now.', search: 'test engineer Example State',
  note: `Hi [Name], I'm a junior at Example State and lead our Baja suspension. Your test work at ${company} is what I want to do. Open to a quick call?`,
  message: `Hi [Name],\n\nI just applied for an internship on your team at ${company}. I designed and tested the rear suspension on our Baja car, and I'd like to do that kind of work every day.\n\nWould you have 15 minutes to tell me what makes a student stand out?\n\nThank you,\nSam`,
});

// A made-up playbook page in the shape playbook.py makes, so every kind of block shows up.
export const demoBookPage = `<main><article><h2 id="chapter-2">2. Find your people</h2><p class="chap"><img class="pic" src="/art/t-people.svg" alt=""></p>
<p>The best first contact went to your school. <strong>Start there.</strong></p><h3>Find them on LinkedIn <span class="h3n">free</span></h3><ol><li><p>Open the company page.</p></li><li><p>Filter to your school.</p></li></ol>
<p>Then send <a href="#chapter-3">the first message</a>.</p></article><section id="rest"><ul><li id="chapter-3"><b>3. The first message</b><em>Message templates to copy, and when to follow up</em></li><li id="chapter-7"><b>7. The résumé that gets read</b><em>What readers skim for</em></li></ul></section></main>`;
const demoBook = `${demoBookPage.match(/<article>(.*)<\/article>/s)![1]}<h2 id="chapter-3">3. The first message</h2><p>Keep it short.</p><blockquote class="tpl"><p>Hi [Name], I’m a [major] student at [School]. Open to a quick 15-min call?</p></blockquote>
<div class="tw"><table><tr><th>Week</th><th>Do this</th></tr><tr><td>1</td><td>Pick 15 companies &amp; update your résumé.</td></tr></table></div><ul class="check"><li>Short</li><li>Curious</li></ul><div class="worked"><p>An example, worked through.</p></div>
<h2 id="chapter-7">7. The résumé that gets read</h2><p>Put the number first.</p>`;

const session = (id: string, more: Partial<Session> = {}): Session => ({ id, scenario: 'behavioral', style: 'neutral', mode: 'text', state: 'live', role: demoJobs[0]!.title, company: 'Example Rockets', partner: { name: 'Dana', job: 'test engineering manager' }, redo: false, score: null, at: ago(0), limit_s: 600, turns: 3, brief: '', ...more });
const done = (id: string, score: number, h: number, scenario: Done['scenario'] = 'behavioral'): Done => ({ ...session(id, { scenario, at: ago(h), mode: 'text' }), mode: 'text', score, fix: 'Say what you did before you say what the team did.' });
let skills: Skills = { show: process.env.EXPO_PUBLIC_DEMO_SKILLS !== '0', tier: 'full', voice: true, agreed: false, sessions_now: 3, minutes: 120, left: 104, trial_used: false, until: null, open: null, done: [done('s3', 71, 20), done('s2', 65, 70), done('s1', 58, 120), done('s0', 62, 150, 'call')] };
const report: Report = {
  score: 77, fix: 'Say what you did before you say what the team did.', said: 'We tested the suspension and it went well.', better: 'I designed the rear suspension, broke two versions on the track, and the third one finished the race.', redo: 'Tell me about a time a test failed.',
  chapter: 'chapter-7', chapter_name: 'The résumé that gets read', best: 'You gave a real number when they asked for one.', reply: '',
  levels: [{ name: 'Clear story', level: 4, why: 'It had a beginning and an end.', quotes: ['The third one finished the race.'] }, { name: 'Your own part', level: 3, why: 'You said “we” when it was you.', quotes: [] }, { name: 'Proof', level: 4, why: 'You named a result.', quotes: [] }],
  resume_add: { title: 'Suspension lead', line: 'Broke two prototypes on the track; the third finished the race.' }, stats: { average: 48, i: 9, we: 4 },
};
let lines: Line[] = [], now = session('n');
function practice(b: Record<string, any>): unknown {
  switch (b.action) {
    case 'home': return skills;
    case 'start': {
      const role = me.matches.find((m) => m.id === b.job_id), msg = b.scenario === 'message';
      now = session(`n${Date.now()}`, { scenario: b.scenario ?? 'behavioral', style: b.style ?? 'neutral', mode: b.mode, role: role?.title ?? '', company: role?.company ?? '', redo: !!b.redo, brief: msg ? 'Dana went to Example State and moved from cars to rockets.' : '' });
      lines = b.mode === 'voice' || msg ? [] : [{ who: 'I', text: 'Hi, I’m Dana. Tell me about a time a test failed.' }];
      skills = { ...skills, agreed: true };
      return { ok: true, session: now, lines };
    }
    case 'say': lines = [...lines, { who: 'S', text: b.text }, { who: 'I', text: 'What was your part in that?' }]; return { ok: true, text: 'What was your part in that?', finished: false, worried: false };
    case 'end': now = { ...now, state: 'done', score: report.score }; skills = { ...skills, sessions_now: skills.sessions_now + 1, done: [{ ...now, score: report.score, fix: report.fix }, ...skills.done] }; return { ok: true, session: now, report: now.scenario === 'message' ? { ...report, redo: '', reply: 'Yes. You asked for one small thing.' } : report };
    case 'report': { const d = skills.done.find((x) => x.id === b.id); return { ok: true, session: { ...session(b.id), ...d }, report: { ...report, score: d?.score ?? 0 }, lines }; }
    case 'erase': skills = { ...skills, done: skills.done.filter((d) => d.id !== b.id) }; return skills;
    case 'connect': throw new Error('Out loud needs the real server.');
  }
  return { ok: true };
}

export async function demoApi(b: Record<string, any>, fn: 'match' | 'practice'): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 150));
  if (fn === 'practice') return JSON.parse(JSON.stringify(practice(b)));
  switch (b.action) {
    case 'verify': if (b.code !== '123456') throw new Error("That code isn't right, or it has expired. Use the newest email."); return { ok: true, session: 'demo' };
    case 'me': return JSON.parse(JSON.stringify(me));
    case 'mark': me = { ...me, matches: me.matches.map((m) => (m.id === b.job_id ? { ...m, mark: b.mark, reason: b.reason } : m)) }; break;
    case 'alerts': me = { ...me, min_score: b.min_score }; break;
    case 'save': me = { ...me, ready: true, profile: b.profile, ping: b.ping, matches_only: b.matches_only }; return { ok: true, working: false };
    case 'billing': return plan;
    case 'book': return { ok: true, html: demoBook };
    case 'message': { const message = note(me.matches.find((m) => m.id === b.job_id)!.company); me = { ...me, matches: me.matches.map((m) => (m.id === b.job_id ? { ...m, message } : m)) }; return { ok: true, message }; }
    case 'resume': return { ok: true, found: { gpa: '3.6', name: 'Someone Else' }, blocks: [{ kind: 'education', title: 'BS, Mechanical engineering', org: 'Example State', dates: '2024 to 2028', text: '' }, ...profile.blocks] };
  }
  return { ok: true };
}
