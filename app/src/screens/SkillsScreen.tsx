import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View, type ScrollViewInstance } from 'react-native';
import Report from '../components/Report';
import { Spoken, Typed } from '../components/Stage';
import { Button, Card, Pic, Pick, Say, Scene, Stats, Tiles } from '../components/ui';
import { type Trip, useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import { fair, headline, shortDay, STYLES, talk, TALKS } from '../lib/talks';
import type { Line, Report as Read, Scenario, Session, Skills, Style } from '../lib/types';
import { type Call, dial, letGo, listen } from '../lib/voice';
import { c, f, type } from '../theme';

type Now = { session: Session; lines: Line[]; report?: Read };
type View_ = 'home' | 'setup' | 'typed' | 'spoken' | 'report';

/** Practice conversations, typed or out loud, then a report. The same server as the website's Skills tab (delivery/practice). */
export default function SkillsScreen({ trip }: { trip?: Trip }) {
  const { me, skills, setSkills, loadSkills, api } = useStore();
  const { agreed, setCalling } = useNav();
  const S = skills!; // the tab isn't there without it
  const [view, setView] = useState<View_>('home');
  const [chosen, setChosen] = useState<Scenario>('behavioral');
  const [style, setStyle] = useState<Style>('neutral');
  const [aloud, setAloud] = useState(S.voice);
  const [adult, setAdult] = useState(false);
  const [now, setNow] = useState<Now | null>(null);
  const [call, setCall] = useState<Call | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const live = useRef<Call | null>(null), working = useRef(false), scroll = useRef<ScrollViewInstance>(null);
  const roles = me?.plan ? me.matches.filter((m) => m.score >= 50 && !m.closed && m.mark !== 'hidden') : [];
  const [job, setJob] = useState<string | null>(roles[0]?.id ?? null);

  const post = useCallback(<T,>(body: Record<string, unknown> & { action: string }) => api<T>(body, 'practice'), [api]);
  const go = (v: View_) => { setView(v); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const home = async () => { setNow(null); await loadSkills(); go('home'); };
  /** One thing at a time: a second tap does nothing while the first is on its way. */
  const run = async (what: () => Promise<void>) => {
    if (working.current) return;
    working.current = true; setBusy(true); setNote('');
    try { await what(); } catch (e) { setNote((e as Error).message); }
    working.current = false; setBusy(false);
  };

  useEffect(() => { if (trip?.job && !live.current) { setJob(trip.job); setChosen('behavioral'); setNote(''); setNow(null); setView('setup'); } }, [trip]);
  // The phone cuts the microphone when the app isn't in front, so end the call and score what was said.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'background') live.current?.hang(); });
    return () => { sub.remove(); live.current?.hang(); };
  }, []);
  useEffect(() => () => setCalling(false), [setCalling]);

  const finish = (at: Now, more: { lines?: Line[]; text?: string } = {}) => run(async () => {
    const d = await post<{ short?: boolean; session: Session; report: Read }>({ action: 'end', id: at.session.id, ...more });
    if (d.short) { await home(); setNote('That one was too short to score, so nothing was saved. Answer at least two questions next time.'); return; }
    setNow({ session: d.session, lines: at.lines, report: d.report }); await loadSkills(); go('report');
  });

  const start = (body: { redo: string } | { scenario: Scenario; style: Style; job_id: string | null }) => {
    const voice = S.voice && aloud && !('scenario' in body && body.scenario === 'message');
    if (!S.agreed && !adult) return setNote("Turn on the switch that says you're 18 or older first.");
    const begin = () => run(async () => {
      const mic = voice ? await listen() : null;
      let made = false, over = false;
      try {
        const d = await post<{ session: Session; lines: Line[] }>({ action: 'start', mode: voice ? 'voice' : 'text', agree: true, ...body });
        made = true;
        const at: Now = { session: d.session, lines: d.lines };
        setNow(at); setSkills({ ...S, agreed: true });
        if (!mic) return go('typed');
        setCalling(true); go('spoken');
        const on = await dial(mic, d.session.limit_s, {
          connect: (sdp) => post<{ sdp: string }>({ action: 'connect', id: d.session.id, sdp }),
          started: () => setHeard((h) => ({ ...h, on: true })),
          heard: (l) => { if (l.who === 'I') setHeard((h) => ({ ...h, said: l.text })); },
          ended: (lines) => { over = true; live.current = null; setCall(null); setCalling(false); const ended = { ...at, lines }; setNow(ended); finish(ended, { lines }); },
        });
        if (!over) { live.current = on; setCall(on); }
      } catch (e) {
        if (mic) letGo(mic);
        setCalling(false);
        if (made || (e as Error).message.includes('already have a session')) { await home(); }
        throw e;
      }
    });
    setHeard({ on: false, said: '' });
    // Typed practice goes to the same AI as the rest. Out loud, a second company hears them, so it asks once more.
    agreed(() => { if (voice) agreed(begin, true); else begin(); });
  };
  const [heard, setHeard] = useState({ on: false, said: '' });

  const say = async (text: string) => {
    if (!now) return;
    const before = now.lines, at = { ...now, lines: text ? [...before, { who: 'S' as const, text }] : before };
    setNow(at);
    const d = await post<{ text: string; finished: boolean; worried: boolean }>({ action: 'say', id: at.session.id, text, n: before.length });
    setNow({ ...at, lines: [...at.lines, { who: 'I', text: d.text }] });
    if (d.worried) setSkills({ ...S, open: null });
    return d;
  };
  const read = (id: string) => run(async () => { const d = await post<{ session: Session; report: Read; lines: Line[] }>({ action: 'report', id }); setNow(d); go('report'); });
  const again = () => now && start({ scenario: now.session.scenario, style: now.session.style, job_id: roles.some((m) => m.id === job) ? job : null });

  if (view === 'spoken' && now) return <Spoken session={now.session} call={call} on={heard.on} said={heard.said} busy={busy} note={note} score={() => finish(now, { lines: now.lines })} leave={() => run(home)} />;
  if (view === 'typed' && now) return <Typed key={now.session.id} session={now.session} lines={now.lines} busy={busy} note={note} say={say} score={(text) => finish(now, text === undefined ? {} : { text })} leave={() => run(home)} />;

  const last = S.done.find((d) => !d.redo), front = view === 'home' && S.tier !== 'none';
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 32 }}>
        {view === 'report' && now?.report
          ? <Scene title={headline({ ...now.session, score: now.report.score }, S.done)} sub={`${talk(now.session.scenario).name}${now.session.role ? ` for ${now.session.role}` : ''}, ${shortDay(now.session.at)}.`} art="wide-interview" />
          : view === 'setup' ? null
          : <Scene tall={front} title="Sit down before the real one." art={front ? 'hero-interview' : 'wide-interview'}>
              {front ? <Button look="sun" title="Start the interview" onPress={() => { setChosen('behavioral'); setNote(''); go('setup'); }} /> : null}
            </Scene>}
        <View style={{ padding: 16, gap: 18 }}>
          {view === 'report' && now?.report ? (
            <Report key={now.session.id} session={now.session} report={now.report} busy={busy} note={note} back={() => { setNote(''); setNow(null); go('home'); }}
              redo={() => start({ redo: now.session.id })} again={() => again()}
              erase={() => run(async () => { setSkills(await post<Skills>({ action: 'erase', id: now.session.id })); setNow(null); go('home'); })} />
          ) : view === 'setup' ? (
            <Setup S={S} chosen={chosen} roles={roles} job={job} setJob={setJob} style={style} setStyle={setStyle} aloud={aloud} setAloud={setAloud} adult={adult} setAdult={(v) => { setAdult(v); setNote(''); }}
              busy={busy} note={note} start={() => start({ scenario: chosen, style, job_id: roles.some((m) => m.id === job) ? job : null })} back={() => { setNote(''); go('home'); }} />
          ) : S.tier === 'none' ? (
            <Card style={{ gap: 8 }}><Text style={type.h2}>Skills isn’t on this plan</Text><Text style={type.body}>Practice interviews and calls with an AI partner that has read the posting and your résumé.</Text></Card>
          ) : (
            <>
              {S.done.length ? <Stats list={[S.voice ? [S.left, 'Minutes left'] : [TALKS.length, 'Conversations'], [last ? last.score : '–', 'Last score'], [S.sessions_now, 'Sessions this month']]} /> : null}
              {S.open ? (
                <Card style={s.warm}>
                  <Text style={type.h2}>{S.open.mode === 'voice' ? 'Your last call was cut off' : 'You left a session open'}</Text>
                  <Text style={type.body}>{talk(S.open.scenario).name}{S.open.role ? ` for ${S.open.role}` : ''}. {S.open.mode === 'voice' ? 'Clear it to start a new one.' : 'Pick it up, or throw it away and start fresh.'}</Text>
                  {S.open.mode === 'voice' ? null : <Button title="Pick it up" disabled={busy} onPress={() => run(async () => { setNow(await post<Now>({ action: 'report', id: S.open!.id })); go('typed'); })} />}
                  <Button look="line" title={S.open.mode === 'voice' ? 'Clear it' : 'Throw it away'} disabled={busy} onPress={() => run(async () => { await post({ action: 'drop', id: S.open!.id }); await loadSkills(); })} />
                </Card>
              ) : null}
              <Say bad text={note} />
              <Tiles list={TALKS.map((t) => { const d = S.done.find((x) => !x.redo && x.scenario === t.key); return { art: t.art, name: t.name, line: d ? `Last score ${d.score}` : t.min ? `${t.min} min` : 'Write one', onPress: () => { setChosen(t.key); setNote(''); go('setup'); } }; })} />
              {last ? <Past S={S} read={read} busy={busy} /> : null}
              <Text style={type.small}>
                Practice partners are AI and made up. We never score your accent, your voice or your nerves, and a practice score never changes your matches.
                {S.voice ? ` You have ${S.left} of ${S.minutes} spoken minutes left. Unused minutes don't carry over. Typing uses none.` : ''}
                {S.trial_used ? ' Your free week includes one session. The rest start with your first paid month.' : ''}{S.until ? ` You have Skills until ${shortDay(S.until)}.` : ''}
              </Text>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Past({ S, read, busy }: { S: Skills; read: (id: string) => void; busy: boolean }) {
  const scores = S.done.filter((d) => !d.redo), k = scores[0]!, line = scores.filter((d) => d.scenario === k.scenario && d.mode === k.mode).slice(0, 5).reverse();
  return (
    <>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <Text style={s.big}>{k.score}</Text>
        <Text style={[type.h3, { textAlign: 'center' }]}>{k.fix}</Text>
        <Button small look="text" title="See your last report" disabled={busy} onPress={() => read(k.id)} />
      </View>
      {line.length > 1 ? (
        <Card>
          <Text style={[type.h3, { textAlign: 'center' }]}>Your {talk(k.scenario).name.toLowerCase()} scores</Text>
          <View style={s.bars}>
            {line.map((d, i) => (
              <View key={d.id} style={{ flex: 1, maxWidth: 72, alignItems: 'center' }} accessible accessibilityLabel={`${d.score} on ${shortDay(d.at)}`}>
                <Text style={type.h3}>{d.score}</Text>
                <View style={{ width: '100%', height: Math.round(d.score * 0.8), marginVertical: 6, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: i === line.length - 1 ? c.accent : '#9dbcf0' }} />
                <Text style={type.small}>{shortDay(d.at)}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
      <Card style={{ gap: 4 }}>
        <Text style={type.h3}>Past sessions</Text>
        {S.done.map((d) => (
          <View key={d.id} style={s.past}>
            <View style={{ flex: 1 }}><Text style={type.label}>{talk(d.scenario).name}{d.redo ? ', one question again' : ''}</Text><Text style={type.small}>{[d.role, d.company, shortDay(d.at)].filter(Boolean).join(' · ')}</Text></View>
            <Button small look="line" title={`${d.score}, read it`} label={`${d.score}, read it: ${talk(d.scenario).name}, ${shortDay(d.at)}`} disabled={busy} onPress={() => read(d.id)} />
          </View>
        ))}
      </Card>
    </>
  );
}

function Setup({ S, chosen, roles, job, setJob, style, setStyle, aloud, setAloud, adult, setAdult, busy, note, start, back }: {
  S: Skills; chosen: Scenario; roles: { id: string; title: string; company: string; why: string[]; watch: string[] }[]; job: string | null; setJob: (j: string | null) => void;
  style: Style; setStyle: (s: Style) => void; aloud: boolean; setAloud: (v: boolean) => void; adult: boolean; setAdult: (v: boolean) => void;
  busy: boolean; note: string; start: () => void; back: () => void;
}) {
  const t = talk(chosen), msg = chosen === 'message', m = roles.find((x) => x.id === job), gap = m?.watch.find(fair);
  return (
    <Card style={{ gap: 20 }}>
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Pic name={t.art} width={200} />
        <Text style={[type.hero, { color: c.ink, textAlign: 'center' }]} accessibilityRole="header">{t.name}</Text>
        <Text style={[type.body, { color: c.muted, textAlign: 'center' }]}>{t.what}</Text>
      </View>
      <Pick label="Practice for" list={[['', 'The kind of role I want'] as const, ...roles.slice(0, 8).map((r) => [r.id, `${r.title}, ${r.company}`] as const)]} value={m ? m.id : ''} set={(k) => setJob(k || null)} />
      {m && !msg && (m.why.length || gap) ? (
        <View style={{ gap: 6 }}><Text style={type.label}>Be ready to talk about</Text>{[m.why[0], gap].filter(Boolean).map((x) => <Text key={x} style={type.body}>• {x}</Text>)}</View>
      ) : null}
      {S.voice && !msg ? <Pick label="How do you want to do it?" list={[['loud', 'Out loud'], ['typed', 'Typed']] as const} value={aloud ? 'loud' : 'typed'} set={(k) => setAloud(k === 'loud')} /> : null}
      {msg ? null : (
        <View style={{ gap: 8 }}><Pick label="Who’s on the other side?" list={STYLES.map(([k, n]) => [k, n] as const)} value={style} set={(k) => { if (k) setStyle(k); }} />
          <Text style={type.small}>{STYLES.find(([k]) => k === style)![2]}</Text></View>
      )}
      {S.agreed ? null : (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Text style={[type.label, { flex: 1 }]}>I’m 18 or older</Text><Switch value={adult} onValueChange={setAdult} accessibilityLabel="I'm 18 or older" trackColor={{ true: c.accent, false: '#cbd5e1' }} /></View>
          <Text style={type.small}>Your practice partner is an AI. We keep the words of each session so you can read your report, never a recording, and you can erase them anytime.</Text>
        </View>
      )}
      <Say bad text={note} />
      <Button look="sun" title={busy ? 'Setting it up, about 15 seconds' : msg ? 'Write it' : S.voice && aloud ? `Start, ${t.min} minutes` : 'Start'} busy={busy} onPress={start} />
      <Button small look="text" title="Back" disabled={busy} onPress={back} />
    </Card>
  );
}
const s = StyleSheet.create({
  warm: { backgroundColor: c.warm, borderColor: c.warm, gap: 12 },
  big: { fontFamily: f.head, fontSize: 72, lineHeight: 74, letterSpacing: -3.4, color: c.accent },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 12, marginTop: 14 },
  past: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 2, borderTopColor: c.line },
});
